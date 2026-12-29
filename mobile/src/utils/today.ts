/**
 * ONE "today" (R12 decision 1), pure: what the Home and Examens bottom bars
 * offer, in this order.
 *
 *   diagnostic         a guest who has not taken "Mesurer mon niveau", or a
 *                      diagnostic opened but not one answer given yet (R14
 *                      decision 2): "20 questions / 25 min", and the start
 *                      reopens that saved paper
 *   diagnostic-resume  that diagnostic has answers (draft.answered > 0):
 *                      "Reprendre", meta "Q 7/20 / 18 min" (the question the
 *                      student is on, the minutes left at 25 min / 20 q.)
 *   weak-set           the day the diagnostic was taken: the weakest chapter's
 *                      set IS that day's Entraînement du jour (the first "à
 *                      travailler" chapter at the daily's size, else the first
 *                      "à vérifier" chapter's 5-question check). Finishing it
 *                      marks the daily done (ExamTake, `countsAsDaily`).
 *   daily              today's plan item: Entraînement du jour, or an Examen
 *                      blanc / Bac blanc day (`variant`)
 *   done               today's item is finished: Mon plan
 *
 * resolveToday returns null while the guest's diagnostic mark is still being
 * read (no flash of the wrong action). Icons are names (`icon`), mapped to
 * the app-wide glyphs by hooks/useToday: diagnostic = Gauge, daily = Target,
 * Mon plan = Calendar, Examen blanc = FileText.
 *
 * Also here: tomorrowPreview, the done state's "Demain" line.
 */
import type { DiagnosticSummary, DiagnosticWeak } from './diagnosticSummary';
import { isDiagnosticDay } from './diagnosticSummary';
import { subjectLabel } from './subjectName';
import type { CalendarItem } from './studyCalendar';
import { dailyMinutesFor, localDateKey, todayDailySize, type DailySize } from './dailyPractice';
import { weakestChapterTitle } from './reminderFocus';
import type { SkillMap } from './skills';

export type TodayKind = 'diagnostic' | 'diagnostic-resume' | 'weak-set' | 'daily' | 'done';
export type TodayIcon = 'gauge' | 'target' | 'calendar' | 'file';

/** What the primary action starts (hooks/useToday turns it into a screen). */
export type TodayStart =
  | { action: 'diagnostic' }
  | { action: 'resume'; examId: string; level: string }
  | { action: 'weak-set'; chapterId?: string; subject?: string; title: string; count: number; check: boolean }
  | { action: 'daily'; item: CalendarItem | null }
  | { action: 'plan' };

export type Today = {
  kind: TodayKind;
  /** The button's words ("Mesurer mon niveau", "Reprendre", "Entraînement du jour", "Mon plan"…). */
  label: string;
  /** What it is, for a hero title ("Mesurer mon niveau", "Entraînement du jour", the chapter). */
  title: string;
  icon: TodayIcon;
  /** One data line ("Q 7/20 / 18 min", "10 questions / 15 min", "Fait / 8/10"), or null. */
  meta: string | null;
  /** The same facts as numbers, for icon displays (Accueil cards): never
   *  parse `meta` back. Null when the line has no such fact. */
  questions?: number | null;
  minutes?: number | null;
  /** The subject key the task works on (weak set, practice / mock day), else null. */
  subject?: string | null;
  /** 'daily' only: which plan item today is. */
  variant?: 'practice' | 'mock' | 'bacBlanc';
  start: TodayStart;
  accessibilityLabel: string;
};

/** The half-done diagnostic, from its saved draft. */
export type DiagnosticDraft = { examId: string; level: string; answered: number; total: number };

export type TodayInput = {
  isAuthenticated: boolean;
  /** The diagnostic done-mark (usePracticeSessions diagnosticDoneKey) has been read. */
  diagnosticLoaded: boolean;
  diagnosticDone: boolean;
  diagnosticDraft: DiagnosticDraft | null;
  /** The stored diagnostic summary (utils/diagnosticSummary). */
  summary: DiagnosticSummary | null;
  /** Display title of a weak skill (relabelled from the course catalogue); default its stored label. */
  weakTitle?: (w: DiagnosticWeak) => string;
  /** Today's daily: its finished score, and its real size (todayDailySize). */
  daily: { done: { correct: number; total: number } | null; size: DailySize };
  /** Today's plan item (useStudyCalendar todayItem). */
  todayItem: CalendarItem | null;
  /** A mock / Bac blanc day ticked "fait" (useStudyCalendar isDone). */
  todayItemDone?: boolean;
  ht?: boolean;
  now?: number;
};

export const DIAGNOSTIC_QUESTIONS = 20;
export const DIAGNOSTIC_TOTAL_MINUTES = 25;
export const CHECK_SET_COUNT = 5;
const SEP = ' / ';

/** Minutes left in the diagnostic at the usual pace (25 min for 20 questions), at least 1. */
export function diagnosticMinutesLeft(answered: number, total: number): number {
  const n = total > 0 ? total : DIAGNOSTIC_QUESTIONS;
  const left = Math.max(0, n - Math.max(0, answered));
  return Math.max(1, Math.ceil((left * DIAGNOSTIC_TOTAL_MINUTES) / n));
}

export function resolveToday(input: TodayInput): Today | null {
  const tr = (fr: string, ht: string) => (input.ht ? ht : fr);
  const now = input.now ?? Date.now();
  const make = (t: Omit<Today, 'accessibilityLabel'>): Today => ({
    ...t,
    accessibilityLabel: [t.label === t.title ? t.label : `${t.label} : ${t.title}`, t.meta].filter(Boolean).join(', '),
  });
  const diagTitle = tr('Mesurer mon niveau', 'Mezire nivo mwen');
  const dailyTitle = tr('Entraînement du jour', 'Antrènman jodi a');

  if (!input.isAuthenticated && !input.diagnosticLoaded) return null;

  const diagMeta = tr(`${DIAGNOSTIC_QUESTIONS} questions${SEP}${DIAGNOSTIC_TOTAL_MINUTES} min`, `${DIAGNOSTIC_QUESTIONS} kesyon${SEP}${DIAGNOSTIC_TOTAL_MINUTES} min`);

  // 1. The diagnostic in progress comes first (it was started, never handed
  // in). "Reprendre" only once something was answered; an opened, untouched
  // paper is still "Mesurer mon niveau" (it reopens that same paper).
  const draft = input.diagnosticDraft;
  if (draft && !input.diagnosticDone && !((draft.answered || 0) > 0)) {
    return make({
      kind: 'diagnostic', label: diagTitle, title: diagTitle, icon: 'gauge', meta: diagMeta,
      questions: DIAGNOSTIC_QUESTIONS, minutes: DIAGNOSTIC_TOTAL_MINUTES,
      start: { action: 'resume', examId: draft.examId, level: draft.level },
    });
  }
  if (draft && !input.diagnosticDone) {
    // A draft saved before the total was recorded still resumes a 20-question diagnostic.
    const total = draft.total > 0 ? draft.total : DIAGNOSTIC_QUESTIONS;
    const answered = Math.max(0, draft.answered || 0);
    const meta = `Q ${Math.min(answered + 1, total)}/${total}${SEP}${diagnosticMinutesLeft(answered, total)} min`;
    return make({
      kind: 'diagnostic-resume', label: tr('Reprendre', 'Kontinye'), title: diagTitle, icon: 'gauge', meta,
      questions: Math.max(0, total - answered), minutes: diagnosticMinutesLeft(answered, total),
      start: { action: 'resume', examId: draft.examId, level: draft.level },
    });
  }

  // 2. A guest's first step on every tab.
  if (!input.isAuthenticated && !input.diagnosticDone) {
    return make({
      kind: 'diagnostic', label: diagTitle, title: diagTitle, icon: 'gauge', meta: diagMeta,
      questions: DIAGNOSTIC_QUESTIONS, minutes: DIAGNOSTIC_TOTAL_MINUTES,
      start: { action: 'diagnostic' },
    });
  }

  const done = input.daily.done;
  const doneMeta = done && done.total > 0 ? tr(`Fait${SEP}${done.correct}/${done.total}`, `Fèt${SEP}${done.correct}/${done.total}`) : tr('Fait', 'Fèt');
  const planDone = () => make({
    kind: 'done', label: tr('Mon plan', 'Plan mwen'), title: dailyTitle, icon: 'calendar', meta: doneMeta, start: { action: 'plan' },
  });

  // 3. Result day: the weakest chapter's set is the daily.
  const summary = input.summary;
  if (summary && isDiagnosticDay(summary, now)) {
    if (done) return planDone();
    const work = summary.weakest[0] ?? null;
    const target = work ?? summary.verify?.[0] ?? null;
    if (target) {
      const check = !work;
      const count = check ? CHECK_SET_COUNT : todayDailySize(input.daily.size).count;
      const minutes = check ? dailyMinutesFor(count) : todayDailySize(input.daily.size).minutes;
      const title = (input.weakTitle?.(target) || target.label || '').trim() || dailyTitle;
      // R18: the button says the action, the same name every day ("one
      // today"); the chapter is the title of the hero's row. The take screen
      // is titled by the label (R20), its subject line names the chapter.
      return make({
        kind: 'weak-set', label: dailyTitle, title, icon: 'target',
        meta: tr(`${count} questions${SEP}${minutes} min`, `${count} kesyon${SEP}${minutes} min`),
        questions: count, minutes, subject: target.subject ?? null,
        start: { action: 'weak-set', chapterId: target.chapterId, subject: target.subject, title, count, check },
      });
    }
  }

  // 4. Today's plan item, then Mon plan once it is done.
  const item = input.todayItem;
  const variant: Today['variant'] = item?.kind === 'mock' && item.subject ? 'mock' : item?.kind === 'bacBlanc' ? 'bacBlanc' : 'practice';
  const itemDone = variant === 'practice' ? !!done : !!input.todayItemDone;
  if (itemDone) return planDone();
  if (variant !== 'practice') {
    const label = variant === 'mock' ? tr('Examen blanc', 'Egzamen blan') : tr('Bac blanc', 'Bak blan');
    const mins = item?.minutes || 120;
    return make({
      kind: 'daily', variant, label, title: label, icon: 'file',
      meta: mins >= 60 ? tr(`${Math.round(mins / 60)} h`, `${Math.round(mins / 60)} è`) : `${mins} min`,
      minutes: mins, subject: variant === 'mock' ? (item?.subject ?? null) : null,
      start: { action: 'daily', item },
    });
  }
  const size = todayDailySize(input.daily.size);
  return make({
    kind: 'daily', variant, label: dailyTitle, title: dailyTitle, icon: 'target',
    meta: tr(`${size.count} questions${SEP}${size.minutes} min`, `${size.count} kesyon${SEP}${size.minutes} min`),
    questions: size.count, minutes: size.minutes, subject: item?.kind === 'practice' ? (item.subject ?? null) : null,
    start: { action: 'daily', item },
  });
}

// ── "Demain" (done state) ────────────────────────────────────────────────────

export type TomorrowPreview = {
  kind: 'practice' | 'mock' | 'bacBlanc';
  /** The weakest tagged chapter of tomorrow's subject, else the subject's name; null for a Bac blanc. */
  chapterTitle: string | null;
  /** True when chapterTitle is a chapter (not the subject's name). */
  isChapter: boolean;
  subject: string | null;
  /** Questions of tomorrow's set (practice), else null. */
  count: number | null;
  minutes: number | null;
};

/**
 * Tomorrow's plan item for the done state's "Demain / chapitre / n questions"
 * line: the plan (useStudyCalendar `items`, the same item ExamTake's
 * "Demain :" reads) and the skill model's weakest chapter of its subject
 * (the chapter the reminder names, utils/reminderFocus). Null when tomorrow
 * is a rest day or has no item. `subjectName` gives display names.
 */
export function tomorrowPreview(
  cal: { items: CalendarItem[]; daily?: { count?: number; minutes?: number } | null },
  opts: {
    skills?: SkillMap | null; ht?: boolean; now?: number; subjectName?: (s: string) => string;
    /** MB4 (2): today's focus chapters: tomorrow names another weak chapter of its subject when there is one. */
    avoid?: readonly string[];
  } = {},
): TomorrowPreview | null {
  const now = opts.now ?? Date.now();
  const d = new Date(now);
  const tomorrow = localDateKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1));
  const item = (cal.items ?? []).find((c) => c.date === tomorrow);
  if (!item || item.kind === 'rest') return null;
  const name = (s: string) => (opts.subjectName ? opts.subjectName(s) : subjectLabel(s));
  if (item.kind === 'bacBlanc') return { kind: 'bacBlanc', chapterTitle: null, isChapter: false, subject: null, count: null, minutes: item.minutes || null };
  const subject = item.subject ?? null;
  if (item.kind === 'mock') return { kind: 'mock', chapterTitle: subject ? name(subject) : null, isChapter: false, subject, count: null, minutes: item.minutes || null };
  const chapter = subject ? weakestChapterTitle(opts.skills ?? {}, subject, { ht: opts.ht, now, avoid: opts.avoid }) : null;
  const count = item.questions ?? todayDailySize(cal.daily ?? null).count;
  return {
    kind: 'practice',
    chapterTitle: chapter ?? (subject ? name(subject) : null),
    isChapter: !!chapter,
    subject,
    count,
    minutes: item.minutes || dailyMinutesFor(count),
  };
}

// ── MB2 (5): the daily says its real mix ─────────────────────────────────────

/**
 * "Économie + 2 matières" when today's set also draws on other subjects
 * (interleaved), "Économie" when it is all one subject; the first of
 * `subjects` when no lead is given; '' with nothing known.
 */
export function dailyMixLabel(
  lead: string | null | undefined,
  subjects: readonly string[] | null | undefined,
  t: (fr: string, ht: string) => string = (fr) => fr,
  nameOf: (s: string) => string = subjectLabel,
): string {
  const list = Array.from(new Set((subjects ?? []).filter(Boolean)));
  const head = lead || list[0] || '';
  if (!head) return '';
  const others = list.filter((s) => s !== head).length;
  if (!others) return nameOf(head);
  return others === 1
    ? t(`${nameOf(head)} + 1 matière`, `${nameOf(head)} + 1 matyè`)
    : t(`${nameOf(head)} + ${others} matières`, `${nameOf(head)} + ${others} matyè`);
}
