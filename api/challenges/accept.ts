/**
 * Vercel serverless function: POST /api/challenges/accept
 * ────────────────────────────────────────────────────────
 * The opponent's single attempt at a "Défi d'un ami". Transactionally records
 * their score on the challenge (one attempt ever — the write is rejected if an
 * opponent is already set), then awards duel XP to the winner's weekly +
 * all-time leaderboard entries via the same increment pattern as
 * /api/leaderboard/award. Ties pay both sides half.
 *
 * Request body (Authorization: Bearer <Firebase ID token>):
 *   { code: string, score: number, answers?: (string|null)[], bankHash?: string }
 *
 * Server grading (P0 validation D-8): with `answers`, the opponent's score is
 * graded here against the bank the duel was minted on (shared/duelGrading);
 * the posted `score` is used only for older builds, clamped and recorded as
 * opponent.scoreSource 'client'. An opponent whose bank hash differs from the
 * duel's is refused with 409 bank_mismatch (D-9) — they would be answering
 * different questions.
 *
 * This is the path of app builds that play a duel on the device. Newer clients
 * use api/challenges/play. With DUEL_SERVER_PLAY_ONLY=true it answers 426.
 *
 * Response 200:
 *   { ok: true, result: 'won' | 'lost' | 'tie',
 *     challengerScore, opponentScore, total, xpAwarded }
 *   xpAwarded is what the CALLER earned (0 on a loss).
 *
 * Errors: 404 not_found · 409 already_played · 409 bank_mismatch · 410 expired ·
 *         403 blocked (only when the CALLER blocked the challenger; when the
 *         challenger blocked the caller it is the neutral 410 expired) ·
 *         400 self_challenge / invalid input · 429 rate limited.
 *
 * NOTE: rate limiting uses the 'challenge-accept' bucket — add it to LIMITS in
 * api/_lib/rateLimit.ts (see CHALLENGE_INTEGRATION.md).
 */

import type { VercelRequest, VercelResponse } from '@vercel/node';
import { Timestamp } from 'firebase-admin/firestore';
import { requireAuthDecoded } from '../_lib/requireAuth';
import { checkRateLimit } from '../_lib/rateLimit';
import { getDb } from '../_lib/firebaseAdmin';
import { blockState } from '../_lib/friends';
import { decideDuelScore } from '../../shared/duelGrading';
import { serverDuelBank } from '../_lib/duelBank';
import { duelIdentity, serverPlayOnly, settleDuel } from '../_lib/duels';

interface AcceptBody {
  code?: unknown;
  score?: unknown;
  answers?: unknown;
  bankHash?: unknown;
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'method_not_allowed' });
    return;
  }

  const decoded = await requireAuthDecoded(req, res);
  if (!decoded) return;
  const { uid, name: tokenName } = decoded;

  // Phase 2: only server-played rounds (api/challenges/play) count.
  if (serverPlayOnly()) {
    res.status(426).json({ error: 'update_required' });
    return;
  }

  const { allowed, remaining, resetAt } = await checkRateLimit(uid, 'challenge-accept');
  if (!allowed) {
    res.setHeader('X-RateLimit-Remaining', '0');
    res.setHeader('Retry-After', String(Math.ceil((resetAt - Date.now()) / 1000)));
    res.status(429).json({ error: 'rate_limit_exceeded', message: 'Trop de requêtes. Réessayez plus tard.' });
    return;
  }
  res.setHeader('X-RateLimit-Remaining', String(remaining));

  const body: AcceptBody = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
  if (!/^[2-9A-Z]{8}$/.test(code)) {
    res.status(400).json({ error: 'invalid_code' });
    return;
  }
  const score = Math.round(Number(body.score));
  if (!Number.isFinite(score) || score < 0) {
    res.status(400).json({ error: 'invalid_score' });
    return;
  }

  const db = getDb();
  const ref = db.doc(`challenges/${code}`);

  const { name: opponentName, avatar: opponentAvatar } = await duelIdentity(db, uid, tokenName);

  try {
    // One attempt, transactionally: reject if already played, expired, or own.
    const outcome = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      // A server-played attempt is under way: its answers have been shown, so
      // it can only be finished there, never restated here.
      if ((await tx.get(db.doc(`users/${uid}/duelSessions/${code}`))).exists) return { error: 409 as const };
      if (!snap.exists) return { error: 404 as const };
      const c = snap.data() as any;
      if (c.challengerUid === uid) return { error: 400 as const, code: 'self_challenge' };
      if (c.opponent || c.status === 'played') return { error: 409 as const };
      // Mes amis › Bloquer: neither side of a block can play the other's duel.
      // Only the blocker hears "blocked" (they can unblock). A student the
      // challenger blocked gets exactly what a closed duel answers — 410
      // expired — so a block is never revealed to the blocked side.
      const expMs = c.expiresAt instanceof Timestamp ? c.expiresAt.toMillis() : Number(c.expiresAt) || 0;
      const challengerUid = String(c.challengerUid || '');
      if (/^[A-Za-z0-9_-]{1,128}$/.test(challengerUid)) {
        const blocks = await blockState(db, uid, challengerUid);
        // The blocker hears "blocked"; the blocked student only ever sees the
        // same answer a closed duel gives. Residual: the duel doc is readable, so a
        // determined student could notice it had not expired (no PII leaks).
        if (blocks.iBlocked) return { error: 403 as const, code: 'blocked' };
        if (blocks.blockedMe) return { error: 410 as const };
      }
      if (expMs && Date.now() > expMs) return { error: 410 as const };

      const total = Number(c.total) || 0;
      const decision = decideDuelScore({
        serverBank: serverDuelBank(String(c.categoryId || '')),
        duelHash: typeof c.bankHash === 'string' ? c.bankHash : null,
        clientHash: body.bankHash,
        idxs: Array.isArray(c.questionIdxs) ? c.questionIdxs : [],
        picks: body.answers,
        clientScore: score,
        total,
      });
      if (!decision.ok) {
        return decision.error === 'bank_mismatch'
          ? { error: 409 as const, code: 'bank_mismatch' }
          : { error: 400 as const, code: decision.error };
      }
      const oppScore = decision.score;
      tx.update(ref, {
        opponent: {
          uid, name: opponentName, ...(opponentAvatar ? { avatar: opponentAvatar } : {}),
          score: oppScore, scoreSource: decision.source, playedAt: Timestamp.now(),
        },
        status: 'played',
      });
      return {
        challengerUid: c.challengerUid as string,
        challengerScore: Number(c.challengerScore) || 0,
        challengerSource: c.challengerScoreSource as string | undefined,
        opponentSource: decision.source,
        opponentScore: oppScore,
        total,
      };
    });

    if ('error' in outcome) {
      const messages: Record<number, string> = {
        404: 'not_found',
        400: outcome.code || 'bad_request',
        403: outcome.code || 'forbidden',
        409: outcome.code || 'already_played',
        410: 'expired',
      };
      // `error` is optional on the transaction's failure shape, so it can be
      // absent. Without a default this line crashed the handler — res.status
      // throws on undefined — turning a handled rejection into a 500 with no
      // body, which is the hardest kind of failure to read from the client.
      const status = outcome.error ?? 400;
      res.status(status).json({ error: messages[status] ?? 'bad_request' });
      return;
    }

    // An untimed attempt carries no points, so this one is decided on correct answers.
    const { winner, xpAwarded } = await settleDuel(db, {
      code,
      challengerUid: outcome.challengerUid,
      opponentUid: uid,
      opponentName,
      challenger: { score: outcome.challengerScore, source: outcome.challengerSource },
      opponent: { score: outcome.opponentScore, source: outcome.opponentSource },
      total: outcome.total,
    });

    res.status(200).json({
      ok: true,
      result: winner === 'tie' ? 'tie' : winner === 'opponent' ? 'won' : 'lost',
      challengerScore: outcome.challengerScore,
      opponentScore: outcome.opponentScore,
      total: outcome.total,
      xpAwarded,
    });
  } catch (err) {
    console.error('[challenges/accept] error:', err);
    res.status(500).json({ error: 'write_failed' });
  }
}
