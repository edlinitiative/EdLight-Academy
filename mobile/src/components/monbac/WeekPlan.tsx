/**
 * Mon Bac (b): this week of the plan as a tappable Monday → Sunday strip
 * (Ted, 2026-12-29), drawn by THE shared WeekStrip (R4: one design with
 * Accueil; markers differ in SHAPE, not only colour).
 * The selected day (today by default)
 * gets a quiet fill, and ONE line under the strip says that day's item from
 * the study calendar: Entraînement / Examen blanc / Bac blanc / Repos, or
 * what happened on a past day. Today's line is the page's start (design
 * pack: no floating bar): titled the way Mon plan titles its day row
 * (components/home/accueil planDayTitle, the same item Accueil shows), with
 * the real set size, a chevron, tap = Mon plan's Commencer. Other days'
 * lines are information only. Before the diagnostic today's line is
 * "Mesurer mon niveau" (MB2). The day's line is a list row like every other
 * Examens card (P4-R5): Accueil's first-card style, 40pt drawing, 15 / 13 type.
 */
import React from 'react';
import { View } from 'react-native';
import { META_SEP } from '../bd';
import { type IllustrationName } from '../illustrations';
import { DayCard, ExamSectionTitle } from './ExamensKit';
import StatusTag from '../ui/StatusTag';
import { subjectDisplayName } from '../../utils/examUtils';
import { localDateKey } from '../../utils/dailyPractice';
import type { MonBac } from '../../hooks/useMonBac';
import { dayLine, hoursLabel } from './monBacView';
import { planDayTitle, type TodayTask } from '../home/accueil';
import WeekStrip from '../ui/WeekStrip';
import { tapLight } from '../../utils/haptics';

export default function WeekPlan({ plan, t, onToday, onPlan, is9e, todayTask, todayFirst, todayDone: todayDoneIn, bacBlanc, onBacBlanc, planLink = true, busy, mockPaper }: {
  plan: NonNullable<MonBac['plan']>;
  ht: boolean;
  t: (fr: string, ht: string) => string;
  onToday: () => void;
  onPlan: () => void;
  is9e?: boolean;
  /**
   * P4-R4, ONE today: today's task as Accueil names it (useTodayTask: the
   * same title, meta and start as Accueil's row and bar). When given, today's
   * line reads it instead of the plan item, so the two tabs never disagree.
   */
  todayTask?: TodayTask | null;
  /**
   * MB2 (5), one today: before the diagnostic, today's line is the shared
   * first step ("Mesurer mon niveau", Gauge, its meta), the same as the
   * bottom primary. Other days keep their plan lines.
   */
  todayFirst?: { label: string; meta?: string | null; Icon: any } | null;
  /** Today's item is done (the calendar's isDone / the daily's result; overrides the day state). */
  todayDone?: boolean;
  /** Today's start is opening (dims the row, blocks a second tap). */
  busy?: boolean;
  /** The examen blanc paper (useMonBac mock): its real duration on the mock day's line. */
  mockPaper?: { subject: string; minutes: number | null } | null;
  /**
   * Phase 2: the Bac blanc day's line from the session ("11 épreuves / 7
   * jours" before one, "4 / 11" + "En cours" during one), and where it goes
   * (the hub, from any day). Without it the line keeps the plan's minutes.
   */
  bacBlanc?: { meta: string; live?: boolean } | null;
  onBacBlanc?: () => void;
  /** Examens (design pack): its "Plan de révision" row is the plan link, so the header drops "Mon plan". */
  planLink?: boolean;
}) {
  const today = localDateKey();
  const [selected, setSelected] = React.useState(today);
  // A new day (app left open overnight) selects the new today.
  React.useEffect(() => { setSelected(today); }, [today]);
  const day = plan.week.find((d) => d.date === selected) ?? plan.week.find((d) => d.date === today) ?? plan.week[0];
  if (!day) return null;
  const line = dayLine(day, today, { firstStep: todayFirst ? 'diagnostic' : null });
  // MB4 (2): done = today's focus is done (the diagnostic taken today is not the day's set).
  let todayDone = line.today && (todayDoneIn ?? (day.state === 'todayDone' || (line.kind === 'practice' && !!plan.dailyDone)));

  const blanc = is9e ? t('Examen blanc du 9e', 'Egzamen blan 9yèm') : t('Bac blanc', 'Bak blan');
  let art: IllustrationName = 'quiz';
  let subject: string | null = null;
  let title = '';
  let sub = '';
  switch (line.kind) {
    case 'practice': {
      const n = line.today ? plan.dailyCount : line.questions ?? plan.dailyCount;
      const min = line.today ? plan.dailyMinutes : line.minutes ?? plan.dailyMinutes;
      // Mon plan's day-row title (the subject), the same line Accueil shows.
      title = planDayTitle({ kind: 'practice', subject: line.subject }, t, subjectDisplayName, is9e);
      subject = line.subject ?? null;
      sub = [line.subject ? (line.today ? t('Aujourd’hui', 'Jodi a') : t('Entraînement', 'Antrènman')) : '',
        n ? t(`${n} questions`, `${n} kesyon`) : '', min ? `${min} min` : ''].filter(Boolean).join(META_SEP);
      if (!line.subject && line.today) title = t('Entraînement du jour', 'Antrènman jodi a');
      break;
    }
    case 'mock': {
      // The Baccalauréat tile already shows `bac` on this screen (NAMES.md).
      art = 'quiz';
      title = t('Examen blanc', 'Egzamen blan');
      // The real paper's duration when it is this subject's paper; no planned guess.
      const paperMin = mockPaper && (!line.subject || mockPaper.subject === line.subject) ? mockPaper.minutes : null;
      sub = [line.subject ? subjectDisplayName(line.subject) : '', hoursLabel(paperMin, t)].filter(Boolean).join(META_SEP);
      break;
    }
    case 'bacBlanc':
      art = 'quiz';
      title = blanc;
      sub = bacBlanc ? bacBlanc.meta : hoursLabel(line.minutes, t);
      break;
    case 'diagnostic':
      art = 'gauge';
      title = todayFirst?.label ?? t('Mesurer mon niveau', 'Mezire nivo mwen');
      sub = todayFirst?.meta ?? '';
      break;
    case 'rest':
      art = 'plan';
      title = t('Repos', 'Repo');
      break;
    case 'done':
      art = 'done';
      title = t('Fait', 'Fèt');
      break;
    case 'missed':
      art = 'plan';
      title = t('Pas fait', 'Pa fèt');
      break;
    default:
      art = 'plan';
      title = t('Rien de prévu', 'Anyen pa prevwa');
  }
  // ONE today (R4): today's line is the shared task (title, meta, done), the
  // one Accueil's row and bar show; the Bac blanc hub line keeps its session.
  const shared = line.today && todayTask && !(line.kind === 'bacBlanc' && bacBlanc) ? todayTask : null;
  if (shared) {
    title = shared.title;
    sub = shared.meta ?? '';
    subject = shared.kind === 'practice' && line.kind === 'practice' ? line.subject ?? null : null;
    art = shared.kind === 'diagnostic' || shared.kind === 'diagnostic-resume' ? 'gauge' : shared.kind === 'done' ? 'done' : 'quiz';
  }
  const first = shared ? (shared.kind === 'diagnostic' || shared.kind === 'diagnostic-resume') : line.kind === 'diagnostic';
  if (shared) todayDone = shared.done;
  if (todayDone && !first && !shared && !(line.kind === 'bacBlanc' && bacBlanc)) {
    sub = plan.dailyDone && line.kind === 'practice'
      ? t(`Fait, ${plan.dailyDone.correct}/${plan.dailyDone.total}`, `Fèt, ${plan.dailyDone.correct}/${plan.dailyDone.total}`)
      : t('Fait', 'Fèt');
  }
  const startable = first || (shared ? !todayDone : line.today && !todayDone && (line.kind === 'practice' || line.kind === 'mock' || line.kind === 'bacBlanc'));
  const quiet = !first && (line.kind === 'missed' || line.kind === 'none' || line.kind === 'rest');
  // No floating primary on this page: today's line is the start (chevron).
  const hubLine = line.kind === 'bacBlanc' && !!bacBlanc && !!onBacBlanc;

  return (
    <View>
      <ExamSectionTitle title={t('Cette semaine', 'Semèn sa a')} action={planLink ? t('Mon plan', 'Plan mwen') : undefined} onAction={planLink ? onPlan : undefined} />
      {/* The ONE week strip (R4), shared with Accueil: letter above, a marker
          whose shape carries the state; each cell is a tab for its day's line. */}
      <WeekStrip days={plan.week} today={today} selected={day.date} onSelect={(d) => { tapLight(); setSelected(d); }} testID="exam-week-strip" />
      {/* P4-R5: the day's line is a card in Accueil's carousel style (today =
          azure wash + "Aujourd'hui" chip, the page's start). */}
      <DayCard
        subject={subject}
        art={art}
        quiet={quiet}
        today={line.today && !todayDone}
        todayWord={t('Aujourd’hui', 'Jodi a')}
        title={title}
        meta={busy && line.today ? t('Préparation…', 'N ap prepare…') : sub || undefined}
        status={hubLine && bacBlanc?.live ? (
          <StatusTag state="mastered" label={t('En cours', 'Ap fèt')} detail={sub} style={{ marginTop: 1 }} />
        ) : todayDone && !first ? (
          <StatusTag state="done" label={t('Fait', 'Fèt')} detail={plan.dailyDone && line.kind === 'practice' ? `${plan.dailyDone.correct}/${plan.dailyDone.total}` : shared?.meta ?? null} style={{ marginTop: 1 }} />
        ) : undefined}
        onPress={hubLine ? onBacBlanc : startable ? () => { if (!busy) onToday(); } : undefined}
        accessibilityLabel={[title, sub, line.today ? t('aujourd’hui', 'jodi a') : ''].filter(Boolean).join(', ')}
        testID="week-day-row"
      />
    </View>
  );
}
