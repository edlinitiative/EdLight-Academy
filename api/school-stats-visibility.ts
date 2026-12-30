/**
 * POST /api/school-stats-visibility  { show: boolean }   (signed in)
 *
 * Réglages › Confidentialité › "Apparaître parmi les meilleurs de mon école",
 * and the "Me masquer" action under "Les meilleurs de l'école".
 *
 * Saves `users/{uid}.showInSchoolTop` (the field the nightly
 * api/cron-school-stats.ts reads) and, when the student hides, removes their
 * row AT ONCE instead of at the next nightly run, from the `schoolStats`
 * document the cron listed them in (server-only `schoolStatsMembers/{uid}`)
 * and from the one their current profile school maps to. Showing again only takes effect at the next run (the
 * row is rebuilt from the data, never re-added by hand).
 *
 * The student's school comes from their own profile, never from the body, so
 * nobody can edit another school's document through this endpoint.
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getDb } from './_lib/firebaseAdmin';
import { requireAuth } from './_lib/requireAuth';
import { memberTag, schoolStatsId } from '../shared/schoolStats';

type Snap = { exists: boolean; get: (f: string) => unknown };
type DocRef = { get: () => Promise<Snap>; set: (d: unknown, o?: unknown) => Promise<unknown> };
export type VisibilityDb = {
  doc: (path: string) => DocRef;
  runTransaction: <T>(fn: (tx: { get: (r: DocRef) => Promise<Snap>; update: (r: DocRef, d: unknown) => void }) => Promise<T>) => Promise<T>;
};

export async function setSchoolTopVisibility(db: VisibilityDb, uid: string, show: boolean): Promise<{ removed: boolean }> {
  await db.doc(`users/${uid}`).set({ showInSchoolTop: show }, { merge: true });
  if (show) return { removed: false };
  // Every document the row can be in: the one the cron last listed them in
  // (schoolStatsMembers, server-written — exact even if the student changed
  // school since), and the one their current profile school maps to (rows
  // published before that map existed).
  const [member, profile] = await Promise.all([
    db.doc(`schoolStatsMembers/${uid}`).get(),
    db.doc(`users/${uid}/gamification/profile`).get(),
  ]);
  const school = profile.exists ? ((profile.get('leaderboard') ?? {}) as { school?: unknown }).school : null;
  const mapped = member.exists ? member.get('statsId') : null;
  const ids = [...new Set([
    typeof mapped === 'string' ? mapped : '',
    schoolStatsId(typeof school === 'string' ? school : ''),
  ].filter((id) => id && !id.includes('/')))];
  if (!ids.length) return { removed: false };
  const refs = ids.map((id) => db.doc(`schoolStats/${id}`));
  return db.runTransaction(async (tx) => {
    const snaps = await Promise.all(refs.map((r) => tx.get(r)));
    let removed = false;
    snaps.forEach((snap, i) => {
      if (!snap.exists) return;
      const tag = memberTag(uid, String(snap.get('weekId') ?? ''));
      const top = snap.get('topStudents');
      if (!Array.isArray(top)) return;
      const kept = (top as Array<{ tag?: string }>).filter((s) => s?.tag !== tag);
      if (kept.length === top.length) return;
      tx.update(refs[i], { topStudents: kept });
      removed = true;
    });
    return { removed };
  });
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'method_not_allowed' });
    return;
  }
  const uid = await requireAuth(req, res);
  if (!uid) return;
  let body: { show?: unknown };
  try {
    body = (typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body) || {};
  } catch {
    res.status(400).json({ error: 'invalid_input' });
    return;
  }
  if (typeof body.show !== 'boolean') {
    res.status(400).json({ error: 'invalid_input' });
    return;
  }
  try {
    const out = await setSchoolTopVisibility(getDb() as unknown as VisibilityDb, uid, body.show);
    res.status(200).json({ ok: true, show: body.show, ...out });
  } catch (err) {
    console.error('[school-stats-visibility] error:', err);
    res.status(500).json({ error: 'save_failed' });
  }
}
