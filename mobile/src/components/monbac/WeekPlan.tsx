/**
 * Mon Bac (b): this week of the plan as a tappable Monday → Sunday strip
 * (Ted, 2026-12-29). Markers under each letter that differ in SHAPE, not
 * only colour (R2): done = filled disc with a check, today = ring and an
 * underlined letter, planned = small dot, missed = hollow ring, rest = none;
 * each day's state is also in its accessibility label. The selected day (today by default)
 * gets a quiet fill, and ONE line under the strip says that day's item from
 * the study calendar: Entraînement / Examen blanc / Bac blanc / Repos, or
 * what happened on a past day. Today's line is the page's start (design
 * pack: no floating bar): titled the way Mon plan titles its day row
 * (components/home/accueil planDayTitle, the same item Accueil shows), with
 * the real set size, a chevron, tap = Mon plan's Commencer. Other days'
 * lines are information only. Before the diagnostic today's line is
 * "Mesurer mon niveau" (MB2). The day's line is a list row like every other
 * Examens row: a 44pt drawing, text at x=72 (R2: no bare glyph row).
 */
import React from 'react';
import { View, Text } from 'react-native';
import { Check } from 'lucide-react-native';
import { useTheme, fonts, CORNER } from '../../theme/theme';
import { Press, META_SEP } from '../bd';
import { PackRow, PACK_ROW_ART } from '../pack/PackKit';
import { IllustrationTile, SubjectTile, type IllustrationName } from '../illustrations';
import StatusTag from '../ui/StatusTag';
import { subjectDisplayName } from '../../utils/examUtils';
import { localDateKey } from '../../utils/dailyPractice';
import type { DayState } from '../../utils/studyCalendar';
import type { MonBac } from '../../hooks/useMonBac';
import { RailHeader } from './SubjectRail';
import { dayLine, hoursLabel } from './monBacView';
import { planDayTitle } from '../home/accueil';
import { tapLight } from '../../utils/haptics';

const LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const DAYS_FR = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const DAYS_HT = ['lendi', 'madi', 'mèkredi', 'jedi', 'vandredi', 'samdi', 'dimanch'];

/** The day's marker: shape carries the state (never colour alone). */
function Dot({ state }: { state: DayState }) {
  const { colors } = useTheme();
  if (state === 'rest') return <View style={{ width: 14, height: 14 }} />;
  if (state === 'done' || state === 'todayDone') {
    return (
      <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: colors.azure, alignItems: 'center', justifyContent: 'center' }}>
        <Check size={9} strokeWidth={3.5} color={colors.bg} />
      </View>
    );
  }
  const ring = state === 'today' || state === 'missed';
  const size = state === 'today' ? 10 : 6;
  return (
    <View style={{ width: 14, height: 14, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{
        width: size, height: size, borderRadius: size / 2,
        backgroundColor: ring ? 'transparent' : colors.border,
        borderWidth: ring ? 1.5 : 0, borderColor: state === 'today' ? colors.azure : colors.muted,
      }} />
    </View>
  );
}

function stateWord(state: DayState, t: (fr: string, ht: string) => string): string {
  switch (state) {
    case 'done': case 'todayDone': return t('fait', 'fèt');
    case 'planned': return t('séance prévue', 'sesyon prevwa');
    case 'missed': return t('pas fait', 'pa fèt');
    case 'rest': return t('repos', 'repo');
    case 'today': return t('séance à faire', 'sesyon pou fè');
    default: return '';
  }
}

export default function WeekPlan({ plan, ht, t, onToday, onPlan, is9e, todayFirst, todayDone: todayDoneIn, bacBlanc, onBacBlanc, planLink = true, busy, mockPaper }: {
  plan: NonNullable<MonBac['plan']>;
  ht: boolean;
  t: (fr: string, ht: string) => string;
  onToday: () => void;
  onPlan: () => void;
  is9e?: boolean;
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
  const { colors } = useTheme();
  const today = localDateKey();
  const [selected, setSelected] = React.useState(today);
  // A new day (app left open overnight) selects the new today.
  React.useEffect(() => { setSelected(today); }, [today]);
  const day = plan.week.find((d) => d.date === selected) ?? plan.week.find((d) => d.date === today) ?? plan.week[0];
  if (!day) return null;
  const line = dayLine(day, today, { firstStep: todayFirst ? 'diagnostic' : null });
  // MB4 (2): done = today's focus is done (the diagnostic taken today is not the day's set).
  const todayDone = line.today && (todayDoneIn ?? (day.state === 'todayDone' || (line.kind === 'practice' && !!plan.dailyDone)));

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
  const first = line.kind === 'diagnostic';
  if (todayDone && !first && !(line.kind === 'bacBlanc' && bacBlanc)) {
    sub = plan.dailyDone && line.kind === 'practice'
      ? t(`Fait, ${plan.dailyDone.correct}/${plan.dailyDone.total}`, `Fèt, ${plan.dailyDone.correct}/${plan.dailyDone.total}`)
      : t('Fait', 'Fèt');
  }
  const startable = first || (line.today && !todayDone && (line.kind === 'practice' || line.kind === 'mock' || line.kind === 'bacBlanc'));
  const quiet = !first && (line.kind === 'missed' || line.kind === 'none' || line.kind === 'rest');
  // No floating primary on this page: today's line is the start (chevron).
  const hubLine = line.kind === 'bacBlanc' && !!bacBlanc && !!onBacBlanc;

  return (
    <View>
      <RailHeader title={t('Cette semaine', 'Semèn sa a')} action={planLink ? t('Mon plan', 'Plan mwen') : undefined} onAction={planLink ? onPlan : undefined} />
      <View style={{ flexDirection: 'row' }} accessibilityRole="tablist">
        {plan.week.map((d, i) => {
          const isToday = d.date === today;
          const on = d.date === day.date;
          const name = (ht ? DAYS_HT : DAYS_FR)[i];
          return (
            <Press
              key={d.date}
              onPress={() => { if (!on) { tapLight(); setSelected(d.date); } }}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={[`${name} ${Number(d.date.slice(8))}`, isToday ? t('aujourd’hui', 'jodi a') : '', stateWord(d.state, t)].filter(Boolean).join(', ')}
              style={({ pressed }) => ({
                flex: 1, alignItems: 'center', gap: 6, paddingVertical: 8, borderRadius: CORNER,
                backgroundColor: on ? colors.surface : 'transparent', opacity: pressed ? 0.6 : 1,
              })}
            >
              <View style={{ alignItems: 'center' }}>
                <Text maxFontSizeMultiplier={1.4} style={{ fontFamily: isToday || on ? fonts.heading : fonts.medium, fontSize: 15, lineHeight: 20, color: isToday || on ? colors.ink : colors.muted }}>{LETTERS[i]}</Text>
                {/* Today: a 2pt underline under the letter (a second cue next to its ring). */}
                <View style={{ width: 12, height: 2, borderRadius: 1, marginTop: 1, backgroundColor: isToday ? colors.azure : 'transparent' }} />
              </View>
              <Dot state={d.state} />
            </Press>
          );
        })}
      </View>
      <PackRow
        tile={subject
          ? <SubjectTile subject={subject} size={PACK_ROW_ART} />
          : <View style={{ opacity: quiet ? 0.6 : 1 }}><IllustrationTile name={art} size={PACK_ROW_ART} /></View>}
        title={title}
        subtitle={hubLine && bacBlanc?.live ? (
          <StatusTag state="mastered" label={t('En cours', 'Ap fèt')} detail={sub} style={{ marginTop: 1 }} />
        ) : todayDone && !first ? (
          <StatusTag state="done" label={t('Fait', 'Fèt')} detail={plan.dailyDone && line.kind === 'practice' ? `${plan.dailyDone.correct}/${plan.dailyDone.total}` : null} style={{ marginTop: 1 }} />
        ) : sub || undefined}
        onPress={hubLine ? onBacBlanc : startable ? () => { if (!busy) onToday(); } : undefined}
        accessibilityLabel={[title, sub].filter(Boolean).join(', ')}
        last
        testID="week-day-row"
      />
    </View>
  );
}
