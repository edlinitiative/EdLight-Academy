/**
 * Entraînement du jour (Ted, 2026-12-28: "it's hard for someone to sit for 3
 * hours… answer 10 questions per day… a practice plan that may not involve
 * full exams").
 *
 * Each day, 10 real past-exam questions (the standalone ones the exam builder
 * already draws, utils/customExam isStandaloneQuestion), chosen for the student:
 *
 *   ~50 %  their weakest subjects (readiness, scored subjects first)
 *   ~30 %  their Matières (profile favorite_subjects) or the série's core
 *   ~20 %  questions they missed in earlier papers (re-tries)
 *
 * A subject short of questions is topped up from the other core subjects.
 * Deterministic per student per day: the seed is uid + local date, and the
 * built set is saved locally (registerLocalExam) so reopening shows the same
 * questions. The paper is a normal exam document: it runs in ExamTake in
 * "Résultat immédiat" mode with no timer, and its result carries a
 * per-subject breakdown so readiness credits each question's own subject.
 */
import { isStandaloneQuestion, CUSTOM_EXAM_PREFIX } from './customExam';
import { hashSeed, mulberry32, seededShuffle } from './seededDraw';
import { subjectDisplayName } from './examUtils';

/** Entry points: the Examens row, the results nudge and Mon plan's calendar.
 *  On since R2 (2026-12-28), with the calendar and its reminders. */
export const DAILY_PRACTICE_ENABLED = true;

export const DAILY_COUNT = 10;
export const DAILY_MINUTES = 15;

/** Local calendar date "2026-12-28". */
export function localDateKey(d: Date = new Date()): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

/** The day's paper id: same for the same student on the same day. */
export function dailyExamId(uid: string | null | undefined, date: string): string {
  return `${CUSTOM_EXAM_PREFIX}daily-${date}-${hashSeed(uid || 'guest').toString(36)}`;
}
export const isDailyExamId = (id: unknown) => String(id ?? '').startsWith(`${CUSTOM_EXAM_PREFIX}daily-`);

/** Local "done" flag for a day (works for guests and offline). */
export const dailyDoneKey = (uid: string | null | undefined, date: string) => `edlight:daily:${uid || 'guest'}:${date}`;

export type DailyQuota = { weak: number; preferred: number; retry: number };

/** 10 → 5 weak / 3 preferred / 2 re-tries; missing re-tries go to preferred. */
export function dailyQuota(count: number, missedAvailable: number): DailyQuota {
  const weak = Math.round(count * 0.5);
  const retry = Math.min(Math.round(count * 0.2), Math.max(0, missedAvailable));
  return { weak, preferred: count - weak - retry, retry };
}

export type DailyFocus = { weak: string[]; preferred: string[] };

/**
 * Which subjects the day focuses on. Weak: two of the three lowest scored
 * subjects (else of the first core subjects), rotated by date so a week
 * covers more than two. Preferred: the student's Matières, else the série's
 * highest-coefficient subjects, not repeating a weak one when others exist.
 * Only subjects that have questions (`available`).
 */
export function dailyFocus({ scored, favorites, core, available, date }: {
  scored: [string, number][];
  favorites: string[];
  core: string[];
  available: Set<string>;
  date: string;
}): DailyFocus {
  const rng = mulberry32(hashSeed(`focus:${date}`));
  const has = (s: string) => available.has(s);
  const weakest = scored.filter(([s]) => has(s)).sort((a, b) => a[1] - b[1]).map(([s]) => s);
  const coreAvail = core.filter(has);
  const pool = weakest.length ? weakest.slice(0, 3) : coreAvail.slice(0, 3);
  const weak = seededShuffle(pool, rng).slice(0, 2);
  const favs = favorites.filter(has);
  const base = favs.length ? favs : coreAvail;
  const notWeak = base.filter((s) => !weak.includes(s));
  const preferred = (notWeak.length ? notWeak : base).slice(0, 2);
  return { weak, preferred };
}

export type DailyCandidate = { subject: string; q: any; examId: string };

const keyOf = (c: DailyCandidate) => String(c.q?.question ?? '').trim().slice(0, 160);

/**
 * Assemble the day's paper from standalone candidates per subject (`pools`)
 * and re-try candidates (`missed`). Pure and seeded.
 */
export function buildDailyExam({ pools, missed, focus, core, seed, examId, count = DAILY_COUNT, title = 'Entraînement du jour', level }: {
  pools: Record<string, DailyCandidate[]>;
  missed: DailyCandidate[];
  focus: DailyFocus;
  core: string[];
  seed: string;
  examId: string;
  count?: number;
  title?: string;
  level: string;
}): any {
  const rng = mulberry32(hashSeed(`daily:${seed}`));
  const used = new Set<string>();
  const queues: Record<string, DailyCandidate[]> = {};
  for (const s of Object.keys(pools).sort()) queues[s] = seededShuffle(pools[s].filter((c) => isStandaloneQuestion(c.q)), rng);
  const take = (subject: string): DailyCandidate | null => {
    const list = queues[subject] ?? [];
    while (list.length) {
      const c = list.shift()!;
      if (!used.has(keyOf(c))) { used.add(keyOf(c)); return c; }
    }
    return null;
  };
  const picked: DailyCandidate[] = [];
  const fill = (subjects: string[], n: number) => {
    let got = 0;
    while (got < n) {
      let progressed = false;
      for (const s of subjects) {
        if (got >= n) break;
        const c = take(s);
        if (c) { picked.push(c); got++; progressed = true; }
      }
      if (!progressed) break;
    }
    return got;
  };

  const retryPool = seededShuffle(missed.filter((m) => isStandaloneQuestion(m.q)), rng);
  const quota = dailyQuota(count, retryPool.length);
  let retryGot = 0;
  for (const c of retryPool) {
    if (retryGot >= quota.retry) break;
    if (used.has(keyOf(c))) continue;
    used.add(keyOf(c)); picked.push({ ...c, q: { ...c.q, _retry: true } }); retryGot++;
  }
  const weakGot = fill(focus.weak, quota.weak);
  fill(focus.preferred, quota.preferred + (quota.weak - weakGot) + (quota.retry - retryGot));
  // Still short: the other core subjects, then anything left.
  if (picked.length < count) {
    const others = [...core, ...Object.keys(queues)].filter((s, i, a) => a.indexOf(s) === i);
    fill(others, count - picked.length);
  }

  const order: string[] = [];
  for (const c of picked) if (!order.includes(c.subject)) order.push(c.subject);
  const sections = order.map((s) => ({
    section_title: subjectDisplayName(s),
    instructions: '',
    questions: picked.filter((c) => c.subject === s).map((c, i) => ({
      ...c.q,
      number: i + 1,
      points: Number(c.q.points) > 0 ? Number(c.q.points) : 1,
      _source: { exam_id: c.examId },
    })),
  }));
  return {
    exam_id: examId,
    exam_title: title,
    subject: order.join(', '),
    level: level === 'terminale' ? 'baccalaureat' : level === 'university' ? 'universite' : level === '9e' ? '9eme_af' : level,
    duration_minutes: null, // no clock: about 15 min at the student's pace
    total_points: sections.reduce((n, s) => n + s.questions.reduce((m: number, q: any) => m + q.points, 0), 0),
    tracks: ['ALL'],
    custom: true,
    daily: true,
    sections,
  };
}

/** Standalone questions of a fetched paper, as candidates. */
export function candidatesFromPaper(paper: any, subject: string): DailyCandidate[] {
  const examId = String(paper?.exam_id ?? paper?.id ?? '');
  const out: DailyCandidate[] = [];
  for (const sec of paper?.sections || []) {
    for (const q of sec?.questions || []) if (isStandaloneQuestion(q, sec)) out.push({ subject, q, examId });
  }
  return out;
}

/**
 * Questions missed in an earlier paper: `results[i].status` lines up with the
 * paper's flattened questions (the exam take flow saves it that way).
 */
export function missedFromResult(flatQuestions: any[], results: any[], subject: string, examId: string): DailyCandidate[] {
  const out: DailyCandidate[] = [];
  (results || []).forEach((r: any, i: number) => {
    const q = flatQuestions[i];
    if (!q || !r || (r.status !== 'incorrect' && r.status !== 'partial')) return;
    if (isStandaloneQuestion(q)) out.push({ subject, q, examId });
  });
  return out;
}

// ── Progression nudge: "Prêt pour un examen blanc de Mathématiques" ──────────
/** One place for the thresholds (Ted: practise enough before a real exam). */
export const MOCK_READY = { minQuestions: 30, minCorrect: 0.6, windowDays: 14 } as const;

export type MockReadiness = { questions: number; correct: number; rate: number; ready: boolean };

/**
 * Practice questions answered per subject over the last `windowDays`, from
 * the per-subject breakdowns saved with daily / mixed results and from
 * single-subject custom papers. Ready when ≥ 30 questions at ≥ 60 % correct.
 */
export function mockReadinessBySubject(results: any[], normalize: (raw: string) => string, now = Date.now()): Record<string, MockReadiness> {
  const since = now - MOCK_READY.windowDays * 86_400_000;
  const acc: Record<string, { q: number; c: number }> = {};
  for (const r of results || []) {
    const t = Number(r?.submitted_at_ms ?? 0);
    if (!t || t < since) continue;
    const id = String(r?.exam_id ?? r?.id ?? '');
    if (!id.startsWith(CUSTOM_EXAM_PREFIX)) continue; // practice papers only
    if (r.subjectBreakdown && typeof r.subjectBreakdown === 'object') {
      for (const [raw, b] of Object.entries<any>(r.subjectBreakdown)) {
        const s = normalize(raw); if (!s) continue;
        const a = (acc[s] ??= { q: 0, c: 0 });
        a.q += (Number(b?.correct) || 0) + (Number(b?.incorrect) || 0);
        a.c += Number(b?.correct) || 0;
      }
    } else {
      const s = normalize(String(r?.subject ?? '')); if (!s || s.includes(',')) continue;
      const a = (acc[s] ??= { q: 0, c: 0 });
      a.q += (Number(r?.summary?.correctCount) || 0) + (Number(r?.summary?.incorrectCount) || 0) + (Number(r?.summary?.unanswered) || 0);
      a.c += Number(r?.summary?.correctCount) || 0;
    }
  }
  const out: Record<string, MockReadiness> = {};
  for (const [s, a] of Object.entries(acc)) {
    const rate = a.q > 0 ? a.c / a.q : 0;
    out[s] = { questions: a.q, correct: a.c, rate, ready: a.q >= MOCK_READY.minQuestions && rate >= MOCK_READY.minCorrect };
  }
  return out;
}
