/**
 * Hourly: keep the public counters in `siteStats/public` true.
 *
 * The homepage used to show a hand-typed student count ("284+ élèves
 * inscrits") that went stale; Ted asked for it to be live (2026-12-27). This
 * job counts the real numbers and writes them where the site already reads
 * its public stats:
 *
 *   students_total   every Firebase Authentication account
 *   exams            exam papers a student can browse (index entries not hidden)
 *   exam_questions   the questions in those papers
 *   counted_at       when this ran
 *
 * Read-only on everything except that one document. Protected by CRON_SECRET
 * like the other crons.
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getAuthAdmin, getDb } from './_lib/firebaseAdmin';

const INDEX_URL = process.env.PUBLIC_SITE_ORIGIN
  ? `${process.env.PUBLIC_SITE_ORIGIN}/exam_catalog_index.json`
  : 'https://academy.edlight.org/exam_catalog_index.json';

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i += 1) mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return mismatch === 0;
}

function authorized(req: VercelRequest): boolean {
  const secret = process.env.CRON_SECRET || '';
  if (!secret) return false;
  const bearer = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const headerSecret = (req.headers['x-cron-secret'] as string) || '';
  return (!!bearer && timingSafeEqual(bearer, secret)) || (!!headerSecret && timingSafeEqual(headerSecret, secret));
}

/** Every Authentication account, paged 1,000 at a time. */
export async function countAccounts(): Promise<number> {
  const auth = getAuthAdmin();
  let total = 0;
  let pageToken: string | undefined;
  do {
    const page = await auth.listUsers(1000, pageToken);
    total += page.users.length;
    pageToken = page.pageToken;
  } while (pageToken);
  return total;
}

type IndexEntry = { hidden?: boolean; _questionCount?: number };

/** Browsable papers and their questions, from the published exam index. */
export function countExams(index: IndexEntry[]): { exams: number; questions: number } {
  const visible = index.filter((e) => e && !e.hidden);
  return {
    exams: visible.length,
    questions: visible.reduce((sum, e) => sum + (Number(e._questionCount) || 0), 0),
  };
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
    const students = await countAccounts();
    const update: Record<string, unknown> = { students_total: students, counted_at: new Date().toISOString() };
    try {
      const r = await fetch(INDEX_URL, { headers: { 'cache-control': 'no-cache' } });
      if (r.ok) {
        const { exams, questions } = countExams((await r.json()) as IndexEntry[]);
        if (exams > 0) {
          update.exams = exams;
          update.exam_questions = questions;
        }
      }
    } catch {
      // The exam counts keep their last value if the index can't be read.
    }
    await getDb().doc('siteStats/public').set(update, { merge: true });
    res.status(200).json({ ok: true, ...update });
  } catch (err) {
    res.status(500).json({ error: 'count_failed', message: err instanceof Error ? err.message : String(err) });
  }
}
