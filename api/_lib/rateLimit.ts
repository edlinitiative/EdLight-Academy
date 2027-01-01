/**
 * Firestore-backed sliding-window rate limiter for AI endpoints.
 *
 * Documents live in `_rateLimits/{uid}_{endpoint}`.  The collection name starts
 * with `_` so Firestore security rules can deny all client-side access.
 *
 * Design:
 *  - One document per (user, endpoint) — keyed by uid + endpoint name.
 *  - The document stores a `windowStart` timestamp and a hit `count`.
 *  - When a new window begins the document is overwritten from scratch.
 *  - The check (is this request under the cap?) and the increment happen
 *    inside one Firestore transaction — reading the count and writing it back
 *    used to be two separate calls, which let concurrent requests each read a
 *    count under the cap and each pass, overshooting `limit.max` by however
 *    many raced. `FieldValue.increment()` still does the arithmetic (so a
 *    transaction retry never double-applies a write it already queued), but
 *    the DECISION now happens on a value read inside the same transaction as
 *    the write, not on a snapshot read moments earlier.
 *  - Cost-bearing LLM endpoints (see COST_ENDPOINTS) FAIL CLOSED on any
 *    Firestore error — a broken limiter must never silently uncap paid model
 *    spend. Any other endpoint fails open (a blip shouldn't break the feature).
 */

import { getDb, isAdminConfigured } from './firebaseAdmin';
import { FieldValue } from 'firebase-admin/firestore';

interface Limit { max: number; windowSec: number }

const LIMITS: Record<string, Limit> = {
  'classes-read': { max: 300, windowSec: 3600 },
  'classes-write': { max: 90, windowSec: 3600 },
  // Parent progress links (api/progress-share). The public read is keyed by a
  // hashed caller address, not a uid: guessing a 192-bit token is hopeless, so
  // this bounds scraping and Firestore read cost. Not paid, so it fails open.
  'progress-share-view': { max: 120, windowSec: 3600 },
  'progress-share-write': { max: 60, windowSec: 3600 },
  // School ambassador dashboard and admin tools (api/ambassadors).
  'ambassadors-read': { max: 120, windowSec: 3600 },
  'ambassadors-write': { max: 120, windowSec: 3600 },
  'competition-read': { max: 1200, windowSec: 3600 },
  'competition-write': { max: 120, windowSec: 3600 },
  'grade-essay':    { max: 20, windowSec: 3600 },
  'grade-scaffold': { max: 30, windowSec: 3600 },
  'generate-plan':  { max: 5,  windowSec: 3600 },
  'generate-quiz':  { max: 10, windowSec: 3600 },
  'chat':           { max: 30, windowSec: 3600 },
  'email-plan':     { max: 3,  windowSec: 86400 },
  // Sandra's "Signaler" and the game-in-progress signal (api/sandra-safety).
  'sandra-report':  { max: 20, windowSec: 3600 },
  'sandra-round':   { max: 600, windowSec: 3600 },
  // Admin essay-grader calibration (api/essay-calibration): one bucket per
  // admin, counted per STEP call. A step grades at most 4 copies, so this caps
  // a run at ~480 grader calls an hour. Paid (LLM): fails closed.
  'essay-calibration': { max: 120, windowSec: 3600 },
  // Server-authoritative leaderboard XP awards (api/leaderboard/award). Not a
  // paid endpoint, so it fails OPEN on a Firestore blip (never in COST_ENDPOINTS)
  // — a rate-limiter outage must not break legit XP accrual. The cap is generous
  // enough for heavy play yet bounds abuse volume (paired with the per-request
  // xpDelta ceiling in the endpoint itself).
  'leaderboard-award': { max: 120, windowSec: 3600 },
  // Referral redemption (api/referrals/redeem). Not a paid endpoint, so it fails
  // OPEN on a Firestore blip (never in COST_ENDPOINTS). The cap only bounds abuse
  // volume — the real anti-double-reward protection is the transactional
  // one-referral-per-user guard inside the endpoint.
  'referrals-redeem': { max: 20, windowSec: 3600 },
  // "Défi d'un ami" duels (api/challenges/*). Not paid endpoints — fail OPEN.
  // accept's real one-attempt protection is the transaction in the endpoint.
  'challenge-create': { max: 30, windowSec: 3600 },
  'challenge-accept': { max: 30, windowSec: 3600 },
  // api/challenges/play: two requests per question, so ~20 a round.
  'challenge-play': { max: 900, windowSec: 3600 },
  // "Mes amis" (api/friends). Not paid — fail OPEN. `friends-find` bounds
  // friend-code guessing (31^6 codes); `friends-contacts` is per DAY and each
  // call carries at most 400 hashes, so ~3,200 address-book entries a day: a
  // real phone fits, a mass email/number sweep from one account does not. It
  // FAILS CLOSED (see FAIL_CLOSED_ENDPOINTS): no limiter, no lookup.
  'friends-read': { max: 300, windowSec: 3600 },
  'friends-write': { max: 120, windowSec: 3600 },
  'friends-find': { max: 30, windowSec: 3600 },
  'friends-contacts': { max: 8, windowSec: 86400 },
  // Public volunteer-instructor application intake (api/instructor-apply),
  // keyed by IP rather than uid (no auth wall). Not paid — fails OPEN; the
  // honeypot in the endpoint is the first line against bots.
  'instructor-apply': { max: 5, windowSec: 86400 },

  // ── The Arena ────────────────────────────────────────────────────────────
  // A tournament decides prize money, so these are the endpoints where an
  // uncapped limiter is not a degraded feature but a compromised result.
  // `arena-answer` is generous on purpose: a legitimate player submits once per
  // question across ~25 questions, and a retry after a network timeout is both
  // normal and idempotent — the cap exists to stop a script, not a bad
  // connection.
  'arena-register': { max: 10, windowSec: 3600 },
  'arena-answer':   { max: 120, windowSec: 3600 },
  'arena-presence': { max: 240, windowSec: 3600 },
  // Authoring and the claim flow. Tight: both are admin or once-per-person
  // actions, and both sit next to prize money.
  'arena-questions': { max: 300, windowSec: 3600 },
  'arena-claim':     { max: 20, windowSec: 3600 },
  // Stating where a school is (api/arena/school-location). Admin-only, and the
  // realistic job is one sitting that types in all 94 seeded schools, so the
  // cap has to clear that comfortably in an hour. Declared rather than left
  // out: an undeclared `arena-` bucket fails CLOSED, so a missing line here is
  // not a loose limit, it is an endpoint that never runs.
  'arena-schools':   { max: 300, windowSec: 3600 },
  'arena-doors-close': { max: 20, windowSec: 3600 },
  // The run console. `arena-state` moves the tournament between states — a
  // seven-step machine plus mistakes, so 60 an hour is far more than a real
  // night needs and far less than a loop. `arena-control` is the clock
  // override and the recompute button: a host who has to force every one of 25
  // questions must still be able to, which is why this one is not tight.
  'arena-state':   { max: 60, windowSec: 3600 },
  'arena-control': { max: 300, windowSec: 3600 },

  // ── Tournois (user-created tournaments, api/tournois/*) ─────────────────
  // No prize money, so these fail OPEN like the duels. `tournois-play` covers
  // one request per question (30 live, 20 × rounds) plus retries; `tournois-tick`
  // is keyed by caller address because spectators tick without signing in, and
  // a whole classroom behind one school router shares it.
  'tournois-create': { max: 10, windowSec: 86400 },
  'tournois-join':   { max: 60, windowSec: 3600 },
  'tournois-play':   { max: 600, windowSec: 3600 },
  'tournois-tick':   { max: 15000, windowSec: 3600 },
  // Avatar editor saves (api/users/avatar): a few saves per session is normal.
  'users-avatar':    { max: 30, windowSec: 3600 },
};

// Endpoints that spend money per call (paid LLM / email). If the limiter can't
// reach Firestore, these DENY the request rather than risk uncapped cost.
const COST_ENDPOINTS = new Set<string>([
  'grade-essay',
  'grade-scaffold',
  'generate-plan',
  'generate-quiz',
  'chat',
  'email-plan',
  'essay-calibration',
]);

// Not paid, but uncapped they would let someone test addresses against the
// student directory, so a limiter outage denies them too.
const FAIL_CLOSED_ENDPOINTS = new Set<string>(['friends-contacts']);

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number; // epoch ms when the window resets
}

export async function checkRateLimit(
  uid: string,
  endpoint: string,
): Promise<RateLimitResult> {
  // Skip if Firebase Admin is not configured (local dev without service account)
  if (!isAdminConfigured()) return { allowed: true, remaining: 999, resetAt: 0 };

  const limit = LIMITS[endpoint];
  if (!limit) {
    // An unconfigured bucket normally fails OPEN, so a feature never breaks
    // because its limit was forgotten. That trade is wrong for the tournament:
    // an uncapped arena endpoint is not a degraded feature, it is a result
    // somebody can buy. Anything under the `arena-` prefix must be declared
    // above or it does not run at all.
    if (endpoint.startsWith('arena-')) {
      return { allowed: false, remaining: 0, resetAt: Date.now() + 60_000 };
    }
    return { allowed: true, remaining: 999, resetAt: 0 };
  }

  const now = Date.now();
  const windowMs = limit.windowSec * 1000;
  const windowStart = Math.floor(now / windowMs) * windowMs;
  const resetAt = windowStart + windowMs;

  try {
    const db = getDb();
    const ref = db.collection('_rateLimits').doc(`${uid}_${endpoint}`);

    // CORRECTION, from an external audit: the check (read the count) and the
    // increment used to be two separate Firestore calls, `ref.get()` then
    // `ref.update()`. `FieldValue.increment()` makes the WRITE atomic, but
    // the DECISION above it was not: two requests arriving close enough
    // together both read a count under the cap, both passed the check, and
    // both then incremented — so the real ceiling was "however many
    // concurrent requests happened to race", not `limit.max`. A single
    // transaction makes the read and the write one atomic step: Firestore
    // retries whichever one loses the race against fresh data instead of
    // letting it commit against a snapshot the other has already moved past.
    return await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const data = snap.data();

      if (!data || data.windowStart !== windowStart) {
        // First hit in this window — write the document
        tx.set(ref, {
          uid,
          endpoint,
          count: 1,
          windowStart,
          updatedAt: FieldValue.serverTimestamp(),
        });
        return { allowed: true, remaining: limit.max - 1, resetAt };
      }

      if (data.count >= limit.max) {
        return { allowed: false, remaining: 0, resetAt };
      }

      tx.update(ref, {
        count: FieldValue.increment(1),
        updatedAt: FieldValue.serverTimestamp(),
      });

      return { allowed: true, remaining: limit.max - (data.count + 1), resetAt };
    });
  } catch (err) {
    // Cost endpoints fail CLOSED (deny) so a Firestore blip can't uncap paid
    // model spend; everything else stays lenient.
    // Arena endpoints join the cost-bearing ones in failing closed: a limiter
    // that is down during a tournament must not quietly become no limiter.
    const failClosed = COST_ENDPOINTS.has(endpoint) || FAIL_CLOSED_ENDPOINTS.has(endpoint) || endpoint.startsWith('arena-');
    console.warn(
      `[rateLimit] Firestore error, ${failClosed ? 'DENYING' : 'allowing'} request:`,
      err,
    );
    return { allowed: !failClosed, remaining: 0, resetAt };
  }
}
