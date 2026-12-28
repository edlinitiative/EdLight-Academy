/**
 * Mon Bac (b): this week of the plan as a tappable Monday → Sunday strip
 * (Ted, 2026-12-29). StudyPlan's markers under each letter (dot = done,
 * ring = today, faint dot = planned); the selected day (today by default)
 * gets a quiet fill, and ONE line under the strip says that day's item from
 * the study calendar: Entraînement / Examen blanc / Bac blanc / Repos, or
 * what happened on a past day. Today's line is the start (it does what the
 * bottom primary does, R10); other days' lines are information only.
 * Before the diagnostic today's line is "Mesurer mon niveau" (MB2), and the
 * header's "Mon plan" is the page's only plan link.
 */
import React from 'react';
import { View, Text } from 'react-native';
import { Target, FileText, GraduationCap, Coffee, Check, CircleDashed, Gauge } from 'lucide-react-native';
import { useTheme, fonts, CORNER } from '../../theme/theme';
import { ValueRow, Press, META_SEP } from '../bd';
import { subjectDisplayName } from '../../utils/examUtils';
import { localDateKey } from '../../utils/dailyPractice';
import type { DayState } from '../../utils/studyCalendar';
import type { MonBac } from '../../hooks/useMonBac';
import { RailHeader } from './SubjectRail';
import { dayLine, hoursLabel } from './monBacView';
import { tapLight } from '../../utils/haptics';

const LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const DAYS_FR = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const DAYS_HT = ['lendi', 'madi', 'mèkredi', 'jedi', 'vandredi', 'samdi', 'dimanch'];

function Dot({ state }: { state: DayState }) {
  const { colors } = useTheme();
  if (state === 'rest') return <View style={{ width: 6, height: 6 }} />;
  const filled = state === 'done' || state === 'todayDone';
  const ring = state === 'today';
  return (
    <View style={{
      width: 6, height: 6, borderRadius: 3,
      backgroundColor: filled ? colors.azure : state === 'planned' ? colors.border : 'transparent',
      borderWidth: ring || state === 'missed' ? 1.5 : 0, borderColor: ring ? colors.azure : colors.border,
    }} />
  );
}

export default function WeekPlan({ plan, ht, t, onToday, onPlan, is9e, todayFirst, todayLabel, todayDone: todayDoneIn, bacBlanc, onBacBlanc }: {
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
  /** MB4 (2): today's focus line ("Nombres complexes", "Économie + 2 matières"), useTodayFocus().label. */
  todayLabel?: string | null;
  /** MB4 (2): useTodayFocus().kind === 'done' (overrides the calendar's day state). */
  todayDone?: boolean;
  /**
   * Phase 2: the Bac blanc day's line from the session ("11 épreuves / 7
   * jours" before one, "4 / 11" + "En cours" during one), and where it goes
   * (the hub, from any day). Without it the line keeps the plan's minutes.
   */
  bacBlanc?: { meta: string; live?: boolean } | null;
  onBacBlanc?: () => void;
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
  let Icon = Target;
  let title = '';
  let sub = '';
  switch (line.kind) {
    case 'practice': {
      const n = line.today ? plan.dailyCount : line.questions ?? plan.dailyCount;
      const min = line.today ? plan.dailyMinutes : line.minutes ?? plan.dailyMinutes;
      title = line.today ? t('Entraînement du jour', 'Antrènman jodi a') : t('Entraînement', 'Antrènman');
      // MB4 (4): today's row is its details only (the primary carries the
      // name), so the mix, the size and the minutes fit on one line.
      // MB4 (2): the day's ONE focus (hooks/useTodayFocus), as Home says it.
      const mixed = line.today ? todayLabel ?? '' : '';
      const what = mixed || (line.subject ? subjectDisplayName(line.subject) : '');
      sub = [what, t(`${n} questions`, `${n} kesyon`), `${min} min`].filter(Boolean).join(META_SEP);
      break;
    }
    case 'mock':
      Icon = FileText;
      title = t('Examen blanc', 'Egzamen blan');
      sub = [line.subject ? subjectDisplayName(line.subject) : '', hoursLabel(line.minutes, t)].filter(Boolean).join(META_SEP);
      break;
    case 'bacBlanc':
      Icon = GraduationCap;
      title = blanc;
      sub = bacBlanc ? bacBlanc.meta : hoursLabel(line.minutes, t);
      break;
    case 'diagnostic':
      Icon = todayFirst?.Icon ?? Gauge;
      title = todayFirst?.label ?? t('Mesurer mon niveau', 'Mezire nivo mwen');
      sub = todayFirst?.meta ?? '';
      break;
    case 'rest':
      Icon = Coffee;
      title = t('Repos', 'Repo');
      break;
    case 'done':
      Icon = Check;
      title = t('Fait', 'Fèt');
      break;
    case 'missed':
      Icon = CircleDashed;
      title = t('Pas fait', 'Pa fèt');
      break;
    default:
      Icon = CircleDashed;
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
  // MB4 (4): today selected = the details line alone. The bottom primary is
  // named "Entraînement du jour" / "Mesurer mon niveau" and is the start, so
  // the row neither repeats the name nor offers a second start (no chevron).
  // Another day keeps its titled line.
  const hubLine = line.kind === 'bacBlanc' && !!bacBlanc && !!onBacBlanc;
  const detailsOnly = line.today && !!sub && !hubLine;

  return (
    <View>
      <RailHeader title={t('Cette semaine', 'Semèn sa a')} action={t('Mon plan', 'Plan mwen')} onAction={onPlan} />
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
              accessibilityLabel={`${name} ${Number(d.date.slice(8))}${isToday ? t(', aujourd’hui', ', jodi a') : ''}`}
              style={({ pressed }) => ({
                flex: 1, alignItems: 'center', gap: 6, paddingVertical: 8, borderRadius: CORNER,
                backgroundColor: on ? colors.surface : 'transparent', opacity: pressed ? 0.6 : 1,
              })}
            >
              <Text maxFontSizeMultiplier={1.4} style={{ fontFamily: isToday || on ? fonts.heading : fonts.medium, fontSize: 13, lineHeight: 18, color: isToday ? colors.azure : on ? colors.ink : colors.muted }}>{LETTERS[i]}</Text>
              <Dot state={d.state} />
            </Press>
          );
        })}
      </View>
      {detailsOnly ? (
        <View accessible accessibilityLabel={[title, sub].join(', ')} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 8, minHeight: 52 }}>
          <Icon color={colors.azure} size={20} strokeWidth={1.75} />
          {todayDone && !first ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.success, marginRight: -6 }} /> : null}
          <Text numberOfLines={1} style={{ flex: 1, minWidth: 0, fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: colors.ink, fontVariant: ['tabular-nums'] }}>{sub}</Text>
        </View>
      ) : (
      <ValueRow
        iconNode={<Icon color={quiet ? colors.muted : colors.azure} size={20} strokeWidth={1.75} />}
        title={title}
        subtitle={hubLine && bacBlanc?.live ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 1 }}>
            <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted, fontVariant: ['tabular-nums'] }}>{sub}</Text>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.azure, marginLeft: 4 }} />
            <Text style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: colors.azure }}>{t('En cours', 'Ap fèt')}</Text>
          </View>
        ) : todayDone && !first ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 1 }}>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.success }} />
            <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted, fontVariant: ['tabular-nums'] }}>{sub}</Text>
          </View>
        ) : sub || undefined}
        onPress={hubLine ? onBacBlanc : startable ? onToday : undefined}
        chevron={hubLine || startable}
        accessibilityLabel={[title, sub].filter(Boolean).join(', ')}
        last
        style={{ paddingVertical: 8, minHeight: 52 }}
      />
      )}
    </View>
  );
}
