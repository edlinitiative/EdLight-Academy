/**
 * Pure view helpers of the compact Mon Bac (Ted, 2026-12-29: "less of a long
 * read"). No React, so they are tested on their own:
 *
 *   dayLine          the one line under the week strip for the tapped day
 *   frequentChapters chapters most asked across every subject of the scope
 *   tileValue        what a subject tile shows ("12 /20", "62 %", nothing)
 *   tileStatus       the tile's status dot (amber / green / none)
 *   compactStanding  the standing folded into one short line beside the title
 */
import { normalizeSubject } from '../../utils/examUtils';
import { practisableCountsOfExam } from '../../data/questionChapters';
import type { WeekDay } from '../../utils/studyCalendar';

type T = (fr: string, ht: string) => string;

// ── Day strip ─────────────────────────────────────────────────────────────

export type DayLine = {
  /** practice / mock / bacBlanc / rest, or 'done' / 'missed' for a past day, 'none' without a plan item. */
  kind: 'practice' | 'mock' | 'bacBlanc' | 'rest' | 'done' | 'missed' | 'none';
  /** The day is today (its line is the start: tapping it does what the primary does). */
  today: boolean;
  /** Subject of a practice or mock day, raw (display name applied by the caller). */
  subject?: string;
  minutes?: number;
  questions?: number;
};

/** The line for one day of the strip. Past days say what happened, not what was planned. */
export function dayLine(day: WeekDay, today: string): DayLine {
  const isToday = day.date === today;
  if (!isToday && day.date < today) {
    if (day.state === 'done') return { kind: 'done', today: false };
    if (day.state === 'missed') return { kind: 'missed', today: false };
    return { kind: day.state === 'rest' ? 'rest' : 'none', today: false };
  }
  const it = day.item;
  if (!it) return { kind: 'none', today: isToday };
  return {
    kind: it.kind,
    today: isToday,
    ...(it.subject ? { subject: it.subject } : {}),
    ...(it.minutes ? { minutes: it.minutes } : {}),
    ...(it.questions ? { questions: it.questions } : {}),
  };
}

/** "2 h", "2 h 30", "45 min" (whole hours drop the minutes). */
export function hoursLabel(min: number | null | undefined, t: T): string {
  if (!min) return '';
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? t(`${h} h ${String(m).padStart(2, '0')}`, `${h} è ${String(m).padStart(2, '0')}`) : t(`${h} h`, `${h} è`);
}

// ── Chapitres fréquents ───────────────────────────────────────────────────

export type FrequentChapter = { chapterId: string; subject: string; title: string; questions: number; papers: number; lastYear: number | null };

const yearOf = (raw: unknown): number | null => {
  const m = String(raw ?? '').match(/(19|20)\d{2}/);
  return m ? Number(m[0]) : null;
};

/**
 * Chapters by how many practisable questions the scope's listed papers ask,
 * across every subject, most first. Only titled chapters with at least `min`
 * questions (a set of 5 must exist), at most `max`. A chapter's subject is the
 * paper subject that asks it most.
 */
export function frequentChapters(
  index: any[] | null | undefined,
  inScope: (entry: any) => boolean,
  opts: {
    titleOf: (chapterId: string) => string;
    min?: number;
    max?: number;
    countsOfExam?: (examId: string) => Record<string, number>;
    normalize?: (raw: string) => string;
  },
): FrequentChapter[] {
  const { titleOf, min = 5, max = 12, countsOfExam = practisableCountsOfExam, normalize = normalizeSubject } = opts;
  const acc = new Map<string, { questions: number; papers: number; lastYear: number | null; bySubject: Map<string, number> }>();
  for (const e of index ?? []) {
    if (!inScope(e)) continue; // scopeFilter already keeps listed papers only
    const examId = String(e?.exam_id ?? e?.id ?? '');
    if (!examId) continue;
    const subject = normalize(String(e?.subject ?? ''));
    const year = yearOf(e?.year);
    for (const [chapterId, n] of Object.entries(countsOfExam(examId) ?? {})) {
      if (!chapterId || !(n > 0)) continue;
      const cur = acc.get(chapterId) ?? { questions: 0, papers: 0, lastYear: null, bySubject: new Map() };
      cur.questions += n;
      cur.papers += 1;
      if (year != null && (cur.lastYear == null || year > cur.lastYear)) cur.lastYear = year;
      if (subject) cur.bySubject.set(subject, (cur.bySubject.get(subject) ?? 0) + n);
      acc.set(chapterId, cur);
    }
  }
  const out: FrequentChapter[] = [];
  const sorted = Array.from(acc.entries()).sort(([ia, a], [ib, b]) => b.questions - a.questions
    || (b.lastYear ?? 0) - (a.lastYear ?? 0) || ia.localeCompare(ib));
  for (const [chapterId, c] of sorted) {
    if (c.questions < min) break; // sorted: nothing after reaches min either
    const title = titleOf(chapterId);
    if (!title) continue; // untitled taxonomy ids stay out (SPEC §9.9)
    const subject = Array.from(c.bySubject.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? '';
    out.push({ chapterId, subject, title, questions: c.questions, papers: c.papers, lastYear: c.lastYear });
    if (out.length >= max) break;
  }
  return out;
}

// ── Subject tiles ─────────────────────────────────────────────────────────

export type TileSubject = { pct: number | null; note20: number | null; weak: number; verify: number; statusLoaded: boolean };

/**
 * The tile's value. Estimate mode speaks /20 only (a subject under 10
 * questions shows nothing rather than a % beside the /20s); readiness mode
 * speaks %; light mode and unmeasured subjects show nothing (never a 0).
 */
export function tileValue(s: TileSubject, mode: 'estimate' | 'readiness' | 'none'): { value: string; unit: ' /20' | ' %'; bar: number } | null {
  if (mode === 'none' || s.pct == null) return null;
  if (mode === 'estimate') return s.note20 != null ? { value: String(s.note20), unit: ' /20', bar: s.note20 * 5 } : null;
  return { value: String(s.pct), unit: ' %', bar: s.pct };
}

/** amber = something to work on or check, green = up to date, null = not measured yet. */
export function tileStatus(s: TileSubject, mode: 'estimate' | 'readiness' | 'none'): 'warn' | 'ok' | null {
  if (mode === 'none' || s.pct == null || !s.statusLoaded) return null;
  return s.weak > 0 || s.verify > 0 ? 'warn' : 'ok';
}

// ── Collapsed header ──────────────────────────────────────────────────────

/** "≈ 12/20  /  182 j", "62 %  /  182 j", "182 j", or '' (nothing to fold). */
export function compactStanding(s: { mode: string; estimate20?: number; pct?: number; daysLeft: number | null }, sep: string): string {
  const days = s.daysLeft != null ? `${s.daysLeft} j` : '';
  const head = s.mode === 'estimate' && s.estimate20 != null ? `≈ ${s.estimate20}/20`
    : s.mode === 'readiness' && s.pct != null ? `${s.pct} %` : '';
  if (s.mode === 'none') return '';
  return [head, days].filter(Boolean).join(sep);
}
