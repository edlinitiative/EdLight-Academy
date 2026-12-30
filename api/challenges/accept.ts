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
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { requireAuthDecoded } from '../_lib/requireAuth';
import { checkRateLimit } from '../_lib/rateLimit';
import { getDb } from '../_lib/firebaseAdmin';
import { cleanAvatar } from '../../src/arena-art/avatars/avatarConfig';
import { sendExpoPushToUser } from '../_lib/expoPush';
import { blockState } from '../_lib/friends';
import { decideDuelScore } from '../../shared/duelGrading';
import { serverDuelBank } from '../_lib/duelBank';

/** Duel stakes — winner takes WIN_XP, a tie pays TIE_XP to each side. */
const WIN_XP = 20;
const TIE_XP = 10;

function isValidAlias(name: unknown): boolean {
  return /\p{L}/u.test(String(name ?? ''));
}

/** Same privacy-safe derivation as create.ts / award.ts. */
function defaultAlias(name: string | undefined): string | null {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length || !isValidAlias(parts[0])) return null;
  const first = parts[0].slice(0, 30);
  const lastInitial = parts.length > 1 ? ` ${parts[parts.length - 1][0].toUpperCase()}.` : '';
  return `${first}${lastInitial}`;
}

/** ISO-8601 week id — identical logic to leaderboardService/award.ts. */
function weekId(date = new Date()): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - dayNum + 3);
  const firstThursday = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  const firstDayNum = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - firstDayNum + 3);
  const week = 1 + Math.round((d.getTime() - firstThursday.getTime()) / (7 * 86_400_000));
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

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

  // Opponent's public name — stored alias first, else token derivation.
  let opponentName: string | null = null;
  try {
    const entry = (await db.doc(`leaderboards/all-time/entries/${uid}`).get()).data();
    if (entry && entry.hidden !== true && isValidAlias(entry.displayName)) {
      opponentName = String(entry.displayName).slice(0, 40);
    }
  } catch {
    /* best-effort */
  }
  if (!opponentName) opponentName = defaultAlias(tokenName);

  // Their chosen avatar (users/{uid}.avatar), re-sanitized; absent → the
  // card draws the seeded face.
  let opponentAvatar: string | null = null;
  try {
    opponentAvatar = cleanAvatar((await db.doc(`users/${uid}`).get()).data()?.avatar);
  } catch {
    /* best-effort */
  }

  try {
    // One attempt, transactionally: reject if already played, expired, or own.
    const outcome = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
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

    // ── Duel XP — winner's weekly + all-time entries (increment, capped). ──
    const tie = outcome.opponentScore === outcome.challengerScore;
    const winnerUid = tie
      ? null
      : outcome.opponentScore > outcome.challengerScore
        ? uid
        : outcome.challengerUid;
    const id = weekId();
    const payout = async (toUid: string, xp: number) => {
      const patch = { uid: toUid, xp: FieldValue.increment(xp), updatedAt: FieldValue.serverTimestamp() };
      await Promise.all([
        db.doc(`leaderboards/${id}/entries/${toUid}`).set({ ...patch, weekId: id }, { merge: true }),
        db.doc(`leaderboards/all-time/entries/${toUid}`).set(patch, { merge: true }),
        // Server-only award, so the gamification profile (which drives the
        // level the student SEES, via levelInfo) must be bumped here too.
        // Every other XP path writes the profile client-side and only posts
        // the delta to the board — skipping this write is exactly the
        // board-vs-profile drift the 2026-08-11 data audit flagged.
        db.doc(`users/${toUid}/gamification/profile`).set(
          { xp: FieldValue.increment(xp), updatedAt: FieldValue.serverTimestamp() },
          { merge: true },
        ),
      ]);
    };
    let callerXp = 0;
    try {
      if (tie) {
        await Promise.all([payout(uid, TIE_XP), payout(outcome.challengerUid, TIE_XP)]);
        callerXp = TIE_XP;
      } else if (winnerUid) {
        await payout(winnerUid, WIN_XP);
        callerXp = winnerUid === uid ? WIN_XP : 0;
      }
    } catch (err) {
      // The duel result is already recorded — XP payout is best-effort.
      console.error('[challenges/accept] payout error:', err);
    }

    // ── Tell the challenger their duel came back ────────────────────────
    //
    // Without this the duel only ran one way: you sent a link and never found
    // out what happened unless you thought to re-open your own link. The
    // comeback is the half that makes it a rivalry rather than a broadcast.
    //
    // Best-effort and deliberately after the payout: the result is already
    // recorded, and a push that fails must not fail the opponent's request.
    try {
      const u = (await db.doc(`users/${outcome.challengerUid}`).get()).data() as any ?? {};
      const ht = (u?.prefs?.language || u?.language) === 'ht';
      const who = opponentName || (ht ? 'Yon zanmi' : 'Un ami');
      const line = `${outcome.opponentScore}/${outcome.total} ${ht ? 'kont' : 'contre'} ${outcome.challengerScore}/${outcome.total}`;
      const beaten = outcome.opponentScore > outcome.challengerScore;
      await sendExpoPushToUser(outcome.challengerUid, {
        title: tie
          ? (ht ? `Egalite ak ${who}` : `Égalité avec ${who}`)
          : beaten
            ? (ht ? `${who} bat ou` : `${who} t'a battu`)
            : (ht ? `Ou bat ${who}` : `Tu as battu ${who}`),
        body: beaten
          ? `${line} · ${ht ? 'Pran revanj ou' : 'Prends ta revanche'}`
          : `${line} · ${ht ? 'Defye yon lòt moun' : 'Défie quelqu\'un d\'autre'}`,
        data: { type: 'duel-result', code, tab: 'trivia' },
      });
    } catch (err) {
      console.error('[challenges/accept] push error:', err);
    }

    res.status(200).json({
      ok: true,
      result: tie ? 'tie' : winnerUid === uid ? 'won' : 'lost',
      challengerScore: outcome.challengerScore,
      opponentScore: outcome.opponentScore,
      total: outcome.total,
      xpAwarded: callerXp,
    });
  } catch (err) {
    console.error('[challenges/accept] error:', err);
    res.status(500).json({ error: 'write_failed' });
  }
}
