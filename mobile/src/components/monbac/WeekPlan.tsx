/**
 * Mon Bac (b): this week of the plan. A compact Monday → Sunday strip with
 * StudyPlan's markers (dot = done, ring = today, faint dot = planned), the
 * today row (information: tapping it does what the bottom primary does, R10)
 * and the next Bac blanc / examen blanc with its date.
 */
import React from 'react';
import { View, Text } from 'react-native';
import { Target, FileText, GraduationCap } from 'lucide-react-native';
import { useTheme, fonts } from '../../theme/theme';
import { SectionTitle, ValueRow, META_SEP } from '../bd';
import { subjectDisplayName } from '../../utils/examUtils';
import type { DayState } from '../../utils/studyCalendar';
import type { MonBac } from '../../hooks/useMonBac';

const LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const MONTHS_FR = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const MONTHS_HT = ['jan.', 'fev.', 'mas', 'avr.', 'me', 'jen', 'jiy.', 'out', 'sept.', 'okt.', 'nov.', 'des.'];
const DAYS_FR = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const DAYS_HT = ['dim.', 'len.', 'mad.', 'mèk.', 'jed.', 'van.', 'sam.'];

const parse = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };

export function shortDay(iso: string, ht: boolean): string {
  const d = parse(iso);
  return `${(ht ? DAYS_HT : DAYS_FR)[d.getDay()]} ${d.getDate()} ${(ht ? MONTHS_HT : MONTHS_FR)[d.getMonth()]}`;
}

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

export default function WeekPlan({ plan, ht, t, onToday, onPlan, is9e }: {
  plan: NonNullable<MonBac['plan']>;
  ht: boolean;
  t: (fr: string, ht: string) => string;
  onToday: () => void;
  onPlan: () => void;
  is9e?: boolean;
}) {
  const { colors } = useTheme();
  const it = plan.todayItem;
  const todayState = plan.week.find((d) => d.state === 'today' || d.state === 'todayDone')?.state;
  const paperDay = it?.kind === 'mock' || it?.kind === 'bacBlanc';
  const done = paperDay ? todayState === 'todayDone' : !!plan.dailyDone;
  const rest = it?.kind === 'rest';

  const title = it?.kind === 'mock' && it.subject
    ? t(`Examen blanc${META_SEP}${subjectDisplayName(it.subject)}`, `Egzamen blan${META_SEP}${subjectDisplayName(it.subject)}`)
    : it?.kind === 'bacBlanc' ? (is9e ? t('Examen blanc du 9e', 'Egzamen blan 9yèm') : t('Bac blanc', 'Bak blan'))
      : t('Entraînement du jour', 'Antrènman jodi a');
  const sub = done
    ? (plan.dailyDone && !paperDay
      ? t(`Fait, ${plan.dailyDone.correct}/${plan.dailyDone.total}`, `Fèt, ${plan.dailyDone.correct}/${plan.dailyDone.total}`)
      : t('Fait', 'Fèt'))
    : paperDay
      ? t(`${Math.round((it!.minutes || 120) / 60)} h`, `${Math.round((it!.minutes || 120) / 60)} è`)
      : [it?.kind === 'practice' && it.subject ? subjectDisplayName(it.subject) : '',
        t(`${plan.dailyCount} questions`, `${plan.dailyCount} kesyon`), `${plan.dailyMinutes} min`].filter(Boolean).join(META_SEP);

  const next = plan.next;
  const nextTitle = next?.kind === 'bacBlanc'
    ? (is9e ? t('Examen blanc du 9e', 'Egzamen blan 9yèm') : t('Bac blanc', 'Bak blan'))
    : next ? [t('Examen blanc', 'Egzamen blan'), next.subject ? subjectDisplayName(next.subject) : ''].filter(Boolean).join(META_SEP) : '';

  return (
    <View>
      <SectionTitle title={t('Cette semaine', 'Semèn sa a')} action={t('Mon plan', 'Plan mwen')} onAction={onPlan} />
      <View
        accessible
        accessibilityLabel={t(
          `Cette semaine : ${plan.week.filter((d) => d.state === 'done' || d.state === 'todayDone').length} jours faits`,
          `Semèn sa a : ${plan.week.filter((d) => d.state === 'done' || d.state === 'todayDone').length} jou fèt`,
        )}
        style={{ flexDirection: 'row', marginTop: 4 }}
      >
        {plan.week.map((d, i) => {
          const isToday = d.state === 'today' || d.state === 'todayDone';
          return (
            <View key={d.date} style={{ flex: 1, alignItems: 'center', gap: 6, paddingVertical: 4 }}>
              <Text maxFontSizeMultiplier={1.4} style={{ fontFamily: isToday ? fonts.heading : fonts.medium, fontSize: 13, color: isToday ? colors.azure : colors.muted }}>{LETTERS[i]}</Text>
              <Dot state={d.state} />
            </View>
          );
        })}
      </View>
      {!rest && it ? (
        <ValueRow
          icon={paperDay ? (it.kind === 'bacBlanc' ? GraduationCap : FileText) : Target}
          title={title}
          subtitle={done ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 1 }}>
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.success }} />
              <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted, fontVariant: ['tabular-nums'] }}>{sub}</Text>
            </View>
          ) : sub}
          onPress={done ? undefined : onToday}
          accessibilityLabel={`${title}, ${sub}`}
          last
          style={{ paddingVertical: 10, minHeight: 52 }}
        />
      ) : null}
      {next ? (
        <ValueRow
          icon={next.kind === 'bacBlanc' ? GraduationCap : FileText}
          title={nextTitle}
          value={<Text style={{ fontFamily: fonts.regular, fontSize: 15, color: colors.muted }}>{shortDay(next.date, ht)}</Text>}
          chevron={false}
          accessibilityLabel={`${nextTitle}, ${shortDay(next.date, ht)}`}
          last
          style={{ paddingVertical: 10, minHeight: 52 }}
        />
      ) : null}
    </View>
  );
}
