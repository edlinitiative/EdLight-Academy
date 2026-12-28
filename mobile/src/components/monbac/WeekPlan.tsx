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
import { useDailyMix } from '../../hooks/useDailyMix';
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

export default function WeekPlan({ plan, ht, t, onToday, onPlan, is9e, todayFirst }: {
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
}) {
  const { colors } = useTheme();
  const today = localDateKey();
  const [selected, setSelected] = React.useState(today);
  // A new day (app left open overnight) selects the new today.
  React.useEffect(() => { setSelected(today); }, [today]);
  // MB2 (5): today's practice says its real mix ("Économie + 2 matières").
  const todayLead = plan.week.find((d) => d.date === today)?.item?.subject ?? null;
  const mix = useDailyMix(todayLead);
  const day = plan.week.find((d) => d.date === selected) ?? plan.week.find((d) => d.date === today) ?? plan.week[0];
  if (!day) return null;
  const line = dayLine(day, today, { firstStep: todayFirst ? 'diagnostic' : null });
  const todayDone = line.today && (day.state === 'todayDone' || (line.kind === 'practice' && !!plan.dailyDone));

  const blanc = is9e ? t('Examen blanc du 9e', 'Egzamen blan 9yèm') : t('Bac blanc', 'Bak blan');
  let Icon = Target;
  let title = '';
  let sub = '';
  switch (line.kind) {
    case 'practice': {
      const n = line.today ? plan.dailyCount : line.questions ?? plan.dailyCount;
      const min = line.today ? plan.dailyMinutes : line.minutes ?? plan.dailyMinutes;
      title = line.today ? t('Entraînement du jour', 'Antrènman jodi a') : t('Entraînement', 'Antrènman');
      // A mixed daily names its mix and its size; the minutes stay on Mon plan (one line, no ellipsis).
      const mixed = line.today && line.subject ? mix.label(t, subjectDisplayName) : '';
      const what = mixed || (line.subject ? subjectDisplayName(line.subject) : '');
      sub = [what, t(`${n} questions`, `${n} kesyon`), mixed && mixed !== subjectDisplayName(line.subject ?? '') ? '' : `${min} min`].filter(Boolean).join(META_SEP);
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
      sub = hoursLabel(line.minutes, t);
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
  if (todayDone && !first) {
    sub = plan.dailyDone && line.kind === 'practice'
      ? t(`Fait, ${plan.dailyDone.correct}/${plan.dailyDone.total}`, `Fèt, ${plan.dailyDone.correct}/${plan.dailyDone.total}`)
      : t('Fait', 'Fèt');
  }
  const startable = first || (line.today && !todayDone && (line.kind === 'practice' || line.kind === 'mock' || line.kind === 'bacBlanc'));
  const quiet = !first && (line.kind === 'missed' || line.kind === 'none' || line.kind === 'rest');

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
      <ValueRow
        iconNode={<Icon color={quiet ? colors.muted : colors.azure} size={20} strokeWidth={1.75} />}
        title={title}
        subtitle={todayDone && !first ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 1 }}>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.success }} />
            <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted, fontVariant: ['tabular-nums'] }}>{sub}</Text>
          </View>
        ) : sub || undefined}
        onPress={startable ? onToday : undefined}
        chevron={startable}
        accessibilityLabel={[title, sub].filter(Boolean).join(', ')}
        last
        style={{ paddingVertical: 8, minHeight: 52 }}
      />
    </View>
  );
}
