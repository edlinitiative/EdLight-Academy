/**
 * Local reminders driven by Mon plan — PURE (scheduling lives in
 * services/notificationService syncPlanReminders).
 *
 * Over the next 14 days, at most ONE plan nudge a day, at the student's hour:
 *
 *   plan-today      the day's item, with its own copy:
 *                   "Entraînement du jour" / "Nombres complexes / 10 questions / 15 min"
 *                   (the weakest chapter of the day's subject when chapter
 *                   tags exist, else the subject; R10: "/" separates the
 *                   parts in every reminder, never "·")
 *                   (+ " / N erreurs à revoir" only for the reviews that day's
 *                   set will hold: at most dailyMix(n).review, counting the
 *                   earlier days' sets as having taken theirs)
 *   plan-review     "Erreurs à revoir" on a day with no plan item (Sunday)
 *                   when missed questions come due
 *   plan-mock       the evening before an examen blanc / Bac blanc (20h)
 *   plan-milestone  J-100, J-30, J-7 before the exam, 9h
 *
 * Today is skipped once its item is done (or the hour has passed). Hours are
 * kept inside 7h–21h (no night pings). Ids are stable ("plan:today:<date>"),
 * so one day's reminder can be cancelled the moment its work is done.
 */
import type { CalendarItem, PlanExamKind } from './studyCalendar';
import { addDays, milestones } from './studyCalendar';
import { nextReviewAt, isExamReviewId, type ReviewMap } from './review';
import { localDateKey, DAILY_COUNT, DAILY_MINUTES, dailyMix } from './dailyPractice';

export type PlanReminderType = 'plan-today' | 'plan-review' | 'plan-mock' | 'plan-milestone';
export const PLAN_REMINDER_TYPES: readonly PlanReminderType[] = ['plan-today', 'plan-review', 'plan-mock', 'plan-milestone'];

export type PlannedReminder = {
  id: string;
  at: Date;
  title: string;
  body: string;
  /**
   * What the reminder is about, in one phrase ("Électricité", "Physique",
   * "Bac blanc"): the line a preview of it shows ("Demain 18 h : …",
   * notificationService.tomorrowReminderTopic). Not sent with it.
   */
  topic: string;
  data: { type: PlanReminderType; date: string; kind?: CalendarItem['kind'] };
};

export const REMINDER_HORIZON_DAYS = 14;
export const DEFAULT_REMINDER_HOUR = 18;
export const QUIET = { from: 21, to: 7 } as const;
const MOCK_EVE_HOUR = 20;
const MILESTONE_HOUR = 9;

export const planReminderId = (type: PlanReminderType, date: string) => `plan:${type.slice(5)}:${date}`;

/** The separator between the parts of a reminder body ("Physique / 10 questions / 15 min"). */
export const REMINDER_SEP = ' / ';

/** Keep a reminder hour out of the night. */
export function clampHour(hour: number): number {
  const h = Math.round(Number.isFinite(hour) ? hour : DEFAULT_REMINDER_HOUR);
  return Math.min(QUIET.from, Math.max(QUIET.to, h));
}

/** Missed questions coming due, per local day, from today (overdue counts today). */
export function reviewDueByDay(map: ReviewMap, now: Date, days = REMINDER_HORIZON_DAYS): Record<string, number> {
  const today = localDateKey(now);
  const last = addDays(today, days - 1);
  const out: Record<string, number> = {};
  for (const [id, e] of Object.entries(map ?? {})) {
    // A past-exam item without its paper can't be rebuilt in any set.
    if (isExamReviewId(id) && !e?.examId) continue;
    const at = nextReviewAt(e);
    if (at == null) continue;
    const day = at <= now.getTime() ? today : localDateKey(new Date(at));
    if (day > last) continue;
    out[day] = (out[day] ?? 0) + 1;
  }
  return out;
}

export type PlanReminderInput = {
  now: Date;
  hour: number;
  /** The calendar from today (studyCalendar.generateCalendar). */
  items: CalendarItem[];
  isDone: (date: string) => boolean;
  subjectName: (s: string) => string;
  /**
   * The weakest chapter's title for a practice day (the day's subject as the
   * plan stores it, normalized, and its date), or null when chapters are not tagged / not known:
   * the reminder then names the subject.
   */
  focusChapter?: (subject: string, date: string) => string | null | undefined;
  examKind: PlanExamKind;
  examDate: string | null;
  /** Short school name for the pré-fac milestone ("FMP"). */
  schoolShort?: string | null;
  reviewsByDay?: Record<string, number>;
  /** Overall readiness % for the milestone body, when known. */
  readiness?: number | null;
  readinessTarget?: number;
  ht: boolean;
  horizonDays?: number;
  /** Reviews one daily set holds (default: dailyMix(item.questions).review). */
  reviewSlots?: number;
};

function at(date: string, hour: number, minute = 0): Date {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d, hour, minute, 0, 0);
}

export function buildPlanReminders(input: PlanReminderInput): PlannedReminder[] {
  const { now, items, isDone, subjectName, ht } = input;
  const t = (fr: string, h: string) => (ht ? h : fr);
  const hour = clampHour(input.hour);
  const horizon = input.horizonDays ?? REMINDER_HORIZON_DAYS;
  const today = localDateKey(now);
  const lastDay = addDays(today, horizon - 1);
  const reviews = input.reviewsByDay ?? {};
  // Reviews due and not yet taken by an earlier day's set. Each practice day
  // takes up to `slots`; any other day is assumed to clear the pile (Home's
  // review), so a promise is never bigger than what the set will hold.
  let pending = 0;
  const out: PlannedReminder[] = [];
  const future = (d: Date) => d.getTime() > now.getTime();

  const reviewTail = (n: number) => (n > 0
    ? t(`${REMINDER_SEP}${n} erreur${n > 1 ? 's' : ''} à revoir`, `${REMINDER_SEP}${n} erè pou revize`)
    : '');

  for (const item of items) {
    if (item.date > lastDay) break;
    if (item.date < today) continue;
    const name = item.subject ? subjectName(item.subject) : '';
    const qn = item.questions ?? DAILY_COUNT;
    const mins = item.kind === 'practice' ? (item.minutes || DAILY_MINUTES) : item.minutes;
    const slots = input.reviewSlots ?? dailyMix(qn).review;
    pending += reviews[item.date] ?? 0;
    const n = item.kind === 'practice' ? Math.min(slots, pending) : pending;
    pending = item.kind === 'practice' ? pending - n : 0;
    const when = at(item.date, hour);
    const done = isDone(item.date);

    if (!done && future(when)) {
      if (item.kind === 'practice') {
        const focus = String((item.subject && input.focusChapter?.(item.subject, item.date)) || '').trim();
        const lead = focus || name;
        const size = t(`${qn} questions${REMINDER_SEP}${mins} min`, `${qn} kesyon${REMINDER_SEP}${mins} min`);
        out.push({
          id: planReminderId('plan-today', item.date), at: when,
          title: t('Entraînement du jour', 'Antrènman jodi a'),
          body: (lead ? `${lead}${REMINDER_SEP}${size}` : size) + reviewTail(n),
          topic: lead || t('Entraînement du jour', 'Antrènman jodi a'),
          data: { type: 'plan-today', date: item.date, kind: item.kind },
        });
      } else if (item.kind === 'mock') {
        out.push({
          id: planReminderId('plan-today', item.date), at: when,
          title: t('Examen blanc aujourd’hui', 'Egzamen blan jodi a'),
          body: `${name || t('Examen blanc', 'Egzamen blan')}${REMINDER_SEP}2 h`,
          topic: name ? `${t('Examen blanc', 'Egzamen blan')}${REMINDER_SEP}${name}` : t('Examen blanc', 'Egzamen blan'),
          data: { type: 'plan-today', date: item.date, kind: item.kind },
        });
      } else if (item.kind === 'bacBlanc') {
        out.push({
          id: planReminderId('plan-today', item.date), at: when,
          title: input.examKind === '9e' ? t('Examen blanc du 9e aujourd’hui', 'Egzamen blan 9yèm jodi a') : t('Bac blanc aujourd’hui', 'Bak blan jodi a'),
          body: t(`Toutes les matières${REMINDER_SEP}3 h`, `Tout matyè yo${REMINDER_SEP}3 è`),
          topic: input.examKind === '9e' ? t('Examen blanc du 9e', 'Egzamen blan 9yèm') : t('Bac blanc', 'Bak blan'),
          data: { type: 'plan-today', date: item.date, kind: item.kind },
        });
      } else if (n > 0) {
        // Rest day: only the missed questions that came due.
        out.push({
          id: planReminderId('plan-review', item.date), at: when,
          title: t('Erreurs à revoir', 'Erè pou revize'),
          body: t(`${n} question${n > 1 ? 's' : ''}${REMINDER_SEP}5 min`, `${n} kesyon${REMINDER_SEP}5 min`),
          topic: t('Erreurs à revoir', 'Erè pou revize'),
          data: { type: 'plan-review', date: item.date },
        });
      }
    }

    // The evening before a mock / Bac blanc.
    if (item.kind === 'mock' || item.kind === 'bacBlanc') {
      const eve = addDays(item.date, -1);
      const eveAt = at(eve, hour >= MOCK_EVE_HOUR ? Math.max(QUIET.to, hour - 1) : MOCK_EVE_HOUR);
      if (eve >= today && future(eveAt) && !isDone(item.date)) {
        out.push({
          id: planReminderId('plan-mock', item.date), at: eveAt,
          title: item.kind === 'mock' ? t('Demain : examen blanc', 'Demen : egzamen blan') : (input.examKind === '9e' ? t('Demain : examen blanc du 9e', 'Demen : egzamen blan 9yèm') : t('Demain : Bac blanc', 'Demen : Bak blan')),
          body: item.kind === 'mock' ? `${name}${REMINDER_SEP}2 h` : t(`Toutes les matières${REMINDER_SEP}3 h`, `Tout matyè yo${REMINDER_SEP}3 è`),
          topic: item.kind === 'mock' ? (name ? `${t('Examen blanc', 'Egzamen blan')}${REMINDER_SEP}${name}` : t('Examen blanc', 'Egzamen blan')) : (input.examKind === '9e' ? t('Examen blanc du 9e', 'Egzamen blan 9yèm') : t('Bac blanc', 'Bak blan')),
          data: { type: 'plan-mock', date: item.date, kind: item.kind },
        });
      }
    }
  }

  // J-100 / J-30 / J-7.
  const examLabel = input.examKind === 'bac' ? 'Bac' : input.examKind === '9e' ? t('9e', '9yèm') : input.examKind === 'school' ? (input.schoolShort || t('Concours', 'Konkou')) : null;
  if (examLabel) {
    for (const m of milestones(input.examDate, today)) {
      const when = at(m.date, MILESTONE_HOUR);
      if (!future(when)) continue;
      const target = input.readinessTarget ?? 80;
      out.push({
        id: planReminderId('plan-milestone', m.date), at: when,
        title: t(`${examLabel} dans ${m.days} jours`, `${examLabel} nan ${m.days} jou`),
        body: input.readiness != null
          ? t(`Prêt à ${input.readiness} %${REMINDER_SEP}objectif ${target}`, `Prè a ${input.readiness} %${REMINDER_SEP}objektif ${target}`)
          : t('Mon plan', 'Plan mwen'),
        topic: t(`${examLabel} dans ${m.days} jours`, `${examLabel} nan ${m.days} jou`),
        data: { type: 'plan-milestone', date: m.date },
      });
    }
  }

  return out.sort((a, b) => a.at.getTime() - b.at.getTime());
}
