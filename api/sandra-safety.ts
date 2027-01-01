import type { VercelRequest, VercelResponse } from '@vercel/node';
import { FieldValue } from 'firebase-admin/firestore';
import { requireAdminUser, requireAuth } from './_lib/requireAuth';
import { checkRateLimit } from './_lib/rateLimit';
import { getDb } from './_lib/firebaseAdmin';
import { ROUND_TTL_MS } from './_lib/assessmentLock';

/**
 * /api/sandra-safety — the two small things around Sandra that are not chat.
 *
 * POST { action: 'report', replyText, prompt?, conversationId? }
 *   "Signaler" under a reply. Stored in `sandraReports` (server only).
 * POST { action: 'round', open: boolean }
 *   A duel, trivia round or game started / ended on this device, so /api/chat
 *   refuses meanwhile. Expires by itself after ROUND_TTL_MS.
 * GET (admin) → { reports: [...] } newest first.
 */
const clip = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : '');

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  try {
    if (req.method === 'GET') {
      const admin = await requireAdminUser(req, res);
      if (!admin) return;
      const snap = await getDb().collection('sandraReports').orderBy('createdAt', 'desc').limit(100).get();
      res.status(200).json({
        reports: snap.docs.map((d) => {
          const r = d.data();
          return { ...r, id: d.id, createdAt: r.createdAt?.toMillis?.() ?? null };
        }),
      });
      return;
    }
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method Not Allowed' });
      return;
    }
    const uid = await requireAuth(req, res);
    if (!uid) return;
    const body = req.body || {};
    if (body.action !== 'report' && body.action !== 'round') {
      res.status(400).json({ error: 'invalid_action' });
      return;
    }
    const { allowed } = await checkRateLimit(uid, body.action === 'report' ? 'sandra-report' : 'sandra-round');
    if (!allowed) {
      res.status(429).json({ error: 'rate_limit_exceeded' });
      return;
    }
    const db = getDb();

    if (body.action === 'round') {
      const ref = db.collection('sandraRounds').doc(uid);
      if (body.open === true) await ref.set({ until: Date.now() + ROUND_TTL_MS });
      else await ref.delete();
      res.status(200).json({ ok: true });
      return;
    }

    const replyText = clip(body.replyText, 6000);
    if (!replyText) {
      res.status(400).json({ error: 'invalid_report' });
      return;
    }
    // "verified": the reported text really is one of Sandra's stored replies in
    // a conversation of the caller's; otherwise it is only what the client sent.
    const conversationId = clip(body.conversationId, 200);
    let verified = false;
    if (conversationId && !conversationId.includes('/')) {
      const snap = await db.collection('chatConversations').doc(conversationId).get();
      const data = snap.exists ? snap.data() || {} : {};
      verified = data.uid === uid && Array.isArray(data.messages)
        && data.messages.some((m: any) => m?.role === 'assistant' && String(m.text).trim() === replyText);
    }
    await db.collection('sandraReports').add({
      uid,
      replyText,
      prompt: clip(body.prompt, 2000),
      conversationId,
      verified,
      createdAt: FieldValue.serverTimestamp(),
    });
    res.status(200).json({ ok: true });
  } catch (error) {
    console.error('sandra-safety:', error instanceof Error ? error.message : error);
    res.status(500).json({ error: 'internal' });
  }
}
