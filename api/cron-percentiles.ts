/**
 * Daily: the "Top X %" aggregate (SPEC-PERCENTILE, shared/percentile.ts).
 *
 * Reads the standings phones published in the last 7 days
 * (`users/{uid}.examStanding`, one doc read per active student), drops the
 * students who turned off "Apparaître dans le classement"
 * (`users/{uid}/gamification/profile.leaderboard.optedIn === false`, read with a
 * field mask), and writes ONE public document:
 *
 *   siteStats/percentiles = { v, generatedAtMs, windowDays, minN,
 *                             groups: { 'bac:SMP:Mathématiques': { n, hist[20] }, … } }
 *
 * Only groups of ≥ 50 eligible students are written, as 5-point histograms:
 * no uid, alias, school or exact value. It ships dark: until a group reaches
 * 50 the document holds no groups and the app shows no rank.
 *
 * Protected by CRON_SECRET like the other crons. Returns counts only.
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getDb } from './_lib/firebaseAdmin';
import { percentilesDoc, PERCENTILES_DOC, STANDING_MAX_AGE_DAYS } from '../shared/percentile';

/** Most standings read per run (bounds the read cost). */
export const SCAN_CAP = 20_000;
const PAGE_SIZE = 500;
/** Profiles per getAll call. */
const OPT_CHUNK = 300;

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i += 1) mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return mismatch === 0;
}

function authorized(req: VercelRequest): boolean {
  const secret = process.env.CRON_SECRET || '';
  if (!secret) return false; // refuse to run unprotected
  const bearer = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const headerSecret = (req.headers['x-cron-secret'] as string) || '';
  return (!!bearer && timingSafeEqual(bearer, secret)) || (!!headerSecret && timingSafeEqual(headerSecret, secret));
}

// The slice of the Admin SDK this job uses, so a test can hand it a fake.
type Snap = { id: string; get: (field: string) => unknown; exists?: boolean };
type Query = {
  where: (f: string, op: '>', v: number) => Query;
  orderBy: (f: string) => Query;
  select: (...f: string[]) => Query;
  startAfter: (s: Snap) => Query;
  limit: (n: number) => Query;
  get: () => Promise<{ docs: Snap[] }>;
};
export type PercentilesDb = {
  collection: (path: string) => Query;
  doc: (path: string) => { set: (data: unknown) => Promise<unknown> };
  getAll: (...args: unknown[]) => Promise<Snap[]>;
};

/** Standings updated in the last 7 days, paged by `updatedAtMs`, at most `cap`. */
export async function collectStandings(
  db: PercentilesDb, now: number, { cap = SCAN_CAP, pageSize = PAGE_SIZE } = {},
): Promise<{ standings: Array<{ uid: string; standing: unknown }>; capped: boolean }> {
  const since = now - STANDING_MAX_AGE_DAYS * 86_400_000;
  const standings: Array<{ uid: string; standing: unknown }> = [];
  let last: Snap | null = null;
  for (;;) {
    const want = Math.min(pageSize, cap - standings.length);
    if (want <= 0) return { standings, capped: true };
    let q = db.collection('users')
      .where('examStanding.updatedAtMs', '>', since)
      .orderBy('examStanding.updatedAtMs')
      .select('examStanding');
    if (last) q = q.startAfter(last);
    const page = await q.limit(want).get();
    for (const d of page.docs) standings.push({ uid: d.id, standing: d.get('examStanding') });
    if (page.docs.length < want) return { standings, capped: false };
    last = page.docs[page.docs.length - 1];
  }
}

/** The uids among `uids` whose board switch is off (the same switch hides them from the classement). */
export async function optedOutUids(db: PercentilesDb, uids: string[]): Promise<Set<string>> {
  const out = new Set<string>();
  for (let i = 0; i < uids.length; i += OPT_CHUNK) {
    const chunk = uids.slice(i, i + OPT_CHUNK);
    const refs = chunk.map((uid) => db.doc(`users/${uid}/gamification/profile`));
    const snaps = await db.getAll(...refs, { fieldMask: ['leaderboard'] });
    snaps.forEach((s, j) => {
      const board = s.exists === false ? null : (s.get('leaderboard') as { optedIn?: unknown } | undefined);
      if (board && board.optedIn === false) out.add(chunk[j]);
    });
  }
  return out;
}

export async function runPercentiles(db: PercentilesDb, now: number, opts: { cap?: number; pageSize?: number } = {}) {
  const { standings, capped } = await collectStandings(db, now, opts);
  const out = await optedOutUids(db, standings.map((s) => s.uid));
  const kept = standings.filter((s) => !out.has(s.uid)).map((s) => s.standing);
  const doc = percentilesDoc(kept, now);
  await db.doc(`siteStats/${PERCENTILES_DOC}`).set(doc);
  return { scanned: standings.length, optedOut: out.size, capped, groups: Object.keys(doc.groups).length };
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    res.status(405).json({ error: 'method_not_allowed' });
    return;
  }
  if (!authorized(req)) {
    res.status(401).json({ error: 'unauthorized' });
    return;
  }
  try {
    const counts = await runPercentiles(getDb() as unknown as PercentilesDb, Date.now());
    res.status(200).json({ ok: true, ...counts });
  } catch (err) {
    console.error('[cron-percentiles] error:', err);
    res.status(500).json({ error: 'percentiles_failed' });
  }
}
