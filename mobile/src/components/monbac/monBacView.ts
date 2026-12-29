/**
 * Pure view helpers of the compact Mon Bac (Ted, 2026-12-29: "less of a long
 * read"). No React, so they are tested on their own:
 *
 *   dayLine          the one line under the week strip for the tapped day
 *   frequentChapters MB2: the chapters most worth the student's time (one ranking with Home)
 *   tileValue        what a subject tile shows ("≈ 12 /20", "≈ 62 %", nothing)
 *   tileStatus       the tile's status dot (amber / green / none)
 *   subjectStatus    MB2: the tile's status word ("1 à travailler", "À vérifier", "À jour", none)
 *   chapterStatusWord MB2: a subject-page chapter row's status word
 *   compactStanding  the standing folded into one short line beside the title
 */
import { normalizeSubject } from '../../utils/examUtils';
import { practisableCountsOfExam } from '../../data/questionChapters';
import type { WeekDay } from '../../utils/studyCalendar';
import type { Coefficients } from '../courses/subjectOrder';
import type { SkillState } from '../../utils/skills';
import {
  chapterFrequency, paperCountsInScope, subjectQuestionTotals, subjectQuestionPapers, rankAskedChapters, subjectMark, SUBJECT_NOTE_MIN_QUESTIONS, SUBJECT_PCT_MIN_QUESTIONS,
  type ChapterNeed, type RankedChapter,
} from '../../utils/monBac';

type T = (fr: string, ht: string) => string;

// ── Day strip ─────────────────────────────────────────────────────────────

export type DayLine = {
  /** practice / mock / bacBlanc / rest, or 'done' / 'missed' for a past day, 'none' without a plan item. */
  kind: 'practice' | 'mock' | 'bacBlanc' | 'rest' | 'done' | 'missed' | 'none' | 'diagnostic';
  /** The day is today (its line is the start: tapping it does what the primary does). */
  today: boolean;
  /** Subject of a practice or mock day, raw (display name applied by the caller). */
  subject?: string;
  minutes?: number;
  questions?: number;
};

/**
 * The line for one day of the strip. Past days say what happened, not what
 * was planned. MB2 (one today): before the diagnostic (`firstStep`
 * 'diagnostic', from useToday) today's line is "Mesurer mon niveau", the
 * primary's own start (kind 'diagnostic'), whatever the plan says.
 */
export function dayLine(day: WeekDay, today: string, opts: { firstStep?: 'diagnostic' | null } = {}): DayLine {
  const isToday = day.date === today;
  if (isToday && opts.firstStep === 'diagnostic') return { kind: 'diagnostic', today: true };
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

export type FrequentChapter = RankedChapter;

/**
 * MB2: the chapters most worth the student's time across the scope's
 * subjects, the ONE ranking Home's final week uses too (utils/monBac
 * rankAskedChapters: coefficient × the chapter's share of its subject's
 * questions, official papers over "modèle" × the student's need; mastered
 * chapters drop; ≤ `perSubject` per subject, ≤ `max`). Only titled chapters
 * with at least `min` practisable questions (a set of 5 must exist).
 */
export function frequentChapters(
  index: any[] | null | undefined,
  inScope: (entry: any) => boolean,
  opts: {
    titleOf: (chapterId: string) => string;
    coefficients?: Coefficients;
    stateOf?: (chapterId: string) => ChapterNeed;
    min?: number;
    max?: number;
    perSubject?: number;
    /** MB4: papers with questions a subject needs (default SUBJECT_MIN_PAPERS). */
    minPapers?: number;
    countsOfExam?: (examId: string) => Record<string, number>;
    normalize?: (raw: string) => string;
  },
): FrequentChapter[] {
  const {
    titleOf, coefficients = {}, stateOf = () => 'new', min = 5, max = 12, perSubject = 3, minPapers,
    countsOfExam = practisableCountsOfExam, normalize = normalizeSubject,
  } = opts;
  const paperCounts = paperCountsInScope(index, inScope, normalize);
  const subjects = Object.keys(coefficients).length ? Object.keys(coefficients) : Object.keys(paperCounts);
  const bySubject = subjects.map((subject) => ({ subject, rows: chapterFrequency(index, inScope, subject, countsOfExam, normalize) }));
  const subjectTotals = subjectQuestionTotals(index, inScope, normalize);
  const subjectPapers = subjectQuestionPapers(index, inScope, normalize);
  return rankAskedChapters({ bySubject, coefficients, subjectTotals, paperCounts, subjectPapers, minPapers, stateOf, titleOf, min, max, perSubject });
}

// ── Subject tiles ─────────────────────────────────────────────────────────

export type TileSubject = { pct: number | null; note20: number | null; questions?: number; weak: number; verify: number; statusLoaded: boolean };

/**
 * The tile's value (MB2, utils/monBac subjectMark): always "≈"; /20 in
 * estimate mode with ≥ 20 answered questions, else % with ≥ 10, else nothing
 * (never a 0). `note20` (already gated at 20 by useMonBac) wins when given.
 */
export function tileValue(s: TileSubject, mode: 'estimate' | 'readiness' | 'none', t: T = (fr) => fr):
  { value: string; unit: ' /20' | ' %'; bar: number; approx: true; spoken: string } | null {
  if (mode === 'none' || s.pct == null) return null;
  // Callers without a question count: the gate already applied upstream (note20 / pct).
  const questions = s.questions ?? (s.note20 != null ? SUBJECT_NOTE_MIN_QUESTIONS : SUBJECT_PCT_MIN_QUESTIONS);
  const m = subjectMark({ pct: s.pct, questions }, mode, t);
  return m ? { value: m.value, unit: m.unit, bar: m.bar, approx: true, spoken: m.spoken } : null;
}

/**
 * A progress row's value text: "≈ 62 %" / "≈ 12 /20", exactly one "≈" (a
 * mark that already carries it is not prefixed again; R1 saw "≈ ≈ 62 %").
 */
export function progressValueText(m: { value: string; unit: string }): string {
  const v = String(m.value).replace(/^(≈\s*)+/, '').trim();
  return `≈ ${v}${m.unit}`;
}

/** amber = something to work on or check, green = up to date, null = not measured yet. */
export function tileStatus(s: TileSubject, mode: 'estimate' | 'readiness' | 'none'): 'warn' | 'ok' | null {
  if (mode === 'none' || s.pct == null || !s.statusLoaded) return null;
  return s.weak > 0 || s.verify > 0 ? 'warn' : 'ok';
}

export type StatusWord = { tone: 'warn' | 'ok'; word: string };

/**
 * MB2 (7): the subject's status word. Amber + "1 à travailler" / "À
 * vérifier" when there is work; "À jour" only when nothing is to work AND
 * its mark is at or above the target (/20 against target20 in estimate mode,
 * else % against targetPct); otherwise no status at all.
 */
export function subjectStatus(
  s: TileSubject,
  target20: number | null,
  targetPct: number | null,
  mode: 'estimate' | 'readiness' | 'none',
  t: T = (fr) => fr,
): StatusWord | null {
  if (mode === 'none' || !s.statusLoaded) return null;
  if (s.weak > 0) return { tone: 'warn', word: t(`${s.weak} à travailler`, `${s.weak} pou travay`) };
  if (s.verify > 0) return { tone: 'warn', word: t('À vérifier', 'Pou verifye') };
  const m = tileValue(s, mode);
  if (!m) return null;
  const atTarget = m.unit === ' /20'
    ? target20 != null && s.note20 != null && s.note20 >= target20
    : targetPct != null && s.pct != null && s.pct >= targetPct;
  return atTarget ? { tone: 'ok', word: t('À jour', 'Ajou') } : null;
}

/**
 * MB2 (8): a chapter row's status on the subject page, from the skill model:
 * weak → amber "À travailler", refresh → amber "À revoir", learning → accent
 * "En progrès", mastered → green "Maîtrisé", never practised → nothing.
 */
export function chapterStatusWord(state: SkillState | null | undefined, t: T = (fr) => fr): { tone: 'warn' | 'accent' | 'ok'; word: string } | null {
  switch (state) {
    case 'weak': return { tone: 'warn', word: t('À travailler', 'Pou travay') };
    case 'refresh': return { tone: 'warn', word: t('À revoir', 'Pou revize') };
    case 'learning': return { tone: 'accent', word: t('En progrès', 'Ap pwogrese') };
    case 'mastered': return { tone: 'ok', word: t('Maîtrisé', 'Metrize') };
    default: return null;
  }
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
