/**
 * WeekStrip (P4-R4): THE week row, Monday → Sunday, shared by Accueil and
 * Examens › Cette semaine (one design, one tab apart, never two).
 *
 * Each cell: the day letter above (13pt; today and the selected day in ink,
 * semibold), then a 14pt marker whose SHAPE carries the state (never colour
 * alone, WCAG 1.4.1), and every cell speaks its state ("lundi 22, fait"):
 *
 *   done / todayDone   filled azure disc with a white check
 *   today              8pt filled azure dot, the cell tinted (surface, radius 10)
 *   planned            8pt filled muted dot (R7: no hollow rings)
 *   missed             small solid dot (border colour), no ring
 *   rest / off         no marker
 *
 * Selectable (Examens): pass `selected` (a date) + `onSelect`; the selected
 * cell is tinted. Read-only (Accueil): pass `onPress` to make the whole
 * strip one button (opens Mon plan) or nothing.
 *
 * Pure helpers: `weekStripDays` merges the plan's week (useStudyCalendar
 * week) with real activity days (streak / done marks) and blanks the days
 * before the plan began; `weekHasPlan` says whether any day is planned.
 */
import React from 'react';
import { View, Text, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTheme, fonts, CORNER } from '../../theme/theme';
import { Press } from '../bd';
import useStore from '../../contexts/store';

export type WeekStripState = 'done' | 'todayDone' | 'today' | 'planned' | 'missed' | 'rest' | 'off';
export type WeekStripDay = { date: string; state: WeekStripState };

const LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const NAMES_FR = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const NAMES_HT = ['lendi', 'madi', 'mèkredi', 'jedi', 'vandredi', 'samdi', 'dimanch'];

const pad = (n: number) => String(n).padStart(2, '0');
const keyOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Monday → Sunday date keys of the week holding `now` (local). */
export function weekDates(now: Date): string[] {
  const dow = (now.getDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, i) => keyOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() - dow + i)));
}

/**
 * The strip's days. `plan`: the calendar's week (states done / missed / rest /
 * today / todayDone / planned), or null without a plan. `active`: days with
 * real activity (streak / done marks): such a day is done whatever the plan
 * says. Days before `planStart` were never planned: no "missed" for them.
 */
export function weekStripDays(input: {
  now: Date;
  plan?: readonly { date: string; state: WeekStripState }[] | null;
  active?: readonly string[] | null;
  planStart?: string | null;
}): WeekStripDay[] {
  const { now, plan, active, planStart } = input;
  const on = new Set(active ?? []);
  const today = keyOf(now);
  const byDate = new Map((plan ?? []).map((d) => [d.date, d.state] as const));
  return weekDates(now).map((date) => {
    const isToday = date === today;
    if (on.has(date)) return { date, state: isToday ? 'todayDone' : 'done' };
    const p = byDate.get(date);
    if (p) {
      if (p === 'missed' && planStart && date < planStart) return { date, state: 'off' };
      return { date, state: p };
    }
    if (isToday) return { date, state: 'today' };
    return { date, state: 'off' };
  });
}

/** True when the week holds at least one planned (or done / today) study day. */
export function weekHasPlan(days: readonly { date?: string; state: WeekStripState }[]): boolean {
  return days.some((d) => d.state === 'planned' || d.state === 'today' || d.state === 'done' || d.state === 'todayDone' || d.state === 'missed');
}

/** The spoken state word ("fait", "séance prévue", ...), '' for none. */
export function weekStateWord(state: WeekStripState, ht: boolean): string {
  const t = (fr: string, h: string) => (ht ? h : fr);
  switch (state) {
    case 'done': case 'todayDone': return t('fait', 'fèt');
    case 'today': return t('séance à faire', 'sesyon pou fè');
    case 'planned': return t('séance prévue', 'sesyon prevwa');
    case 'missed': return t('pas fait', 'pa fèt');
    case 'rest': return t('repos', 'repo');
    default: return '';
  }
}

function Marker({ state }: { state: WeekStripState }) {
  const { colors } = useTheme();
  if (state === 'done' || state === 'todayDone') {
    return (
      <View testID="week-strip-done" style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: colors.azure, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={9} height={9} viewBox="0 0 12 12">
          <Path d="M2.5 6.3l2.3 2.2 4.7-5" stroke={colors.bg} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </Svg>
      </View>
    );
  }
  if (state === 'today' || state === 'planned') {
    return (
      <View style={{ width: 14, height: 14, alignItems: 'center', justifyContent: 'center' }}>
        {/* R7 (no outline-only marks): a filled 8pt dot, azure today, muted planned. */}
        <View testID={state === 'today' ? 'week-strip-today' : 'week-strip-planned'} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: state === 'today' ? colors.azure : colors.muted, opacity: state === 'today' ? 1 : 0.55 }} />
      </View>
    );
  }
  if (state === 'missed') {
    return (
      <View style={{ width: 14, height: 14, alignItems: 'center', justifyContent: 'center' }}>
        <View testID="week-strip-missed" style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.border }} />
      </View>
    );
  }
  return <View style={{ width: 14, height: 14 }} />;
}

export default function WeekStrip({ days, today, selected, onSelect, onPress, accessibilityLabel, style, testID, compact = false }: {
  /** Inside a card (Accueil's level card): 36pt cells, 3pt gap. */
  compact?: boolean;
  days: readonly WeekStripDay[];
  /** Today's date key (defaults to the local day). */
  today?: string;
  /** Examens: the selected day (tinted) and its setter (each cell is a tab). */
  selected?: string | null;
  onSelect?: (date: string) => void;
  /** Accueil: the whole strip is one button (e.g. Mon plan). */
  onPress?: () => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const { colors } = useTheme();
  const ht = useStore((s) => s.language) === 'ht';
  const todayKey = today ?? keyOf(new Date());
  const tint = selected ?? todayKey;
  const names = ht ? NAMES_HT : NAMES_FR;
  const doneCount = days.filter((d) => d.state === 'done' || d.state === 'todayDone').length;

  const cells = days.slice(0, 7).map((d, i) => {
    const isToday = d.date === todayKey;
    const on = d.date === tint;
    const label = [`${names[i]} ${Number(d.date.slice(8))}`, isToday ? (ht ? 'jodi a' : 'aujourd’hui') : '', weekStateWord(d.state, ht)].filter(Boolean).join(', ');
    const body = (
      <>
        <Text maxFontSizeMultiplier={1.4} style={{ fontFamily: isToday || on ? fonts.heading : fonts.medium, fontSize: 13, lineHeight: 18, color: isToday || on ? colors.ink : colors.muted }}>{LETTERS[i]}</Text>
        <Marker state={d.state} />
      </>
    );
    const cellStyle = { flex: 1, minHeight: compact ? 38 : 52, alignItems: 'center' as const, justifyContent: 'center' as const, gap: compact ? 3 : 6, borderRadius: CORNER, backgroundColor: on ? colors.surface : 'transparent' };
    if (onSelect) {
      return (
        <Press key={d.date} testID={`week-strip-cell-${i}`}
          onPress={() => { if (!on) onSelect(d.date); }}
          accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={label}
          style={({ pressed }: { pressed: boolean }) => [cellStyle, { opacity: pressed ? 0.6 : 1 }]}
        >{body}</Press>
      );
    }
    return <View key={d.date} testID={`week-strip-cell-${i}`} style={cellStyle} accessible={!onPress} accessibilityLabel={label}>{body}</View>;
  });

  const summary = accessibilityLabel ?? (ht ? `Semèn sa a : ${doneCount} jou fèt` : `Cette semaine : ${doneCount} jour${doneCount > 1 ? 's' : ''} fait${doneCount > 1 ? 's' : ''}`);
  if (onPress) {
    return (
      <Press testID={testID ?? 'week-strip'} onPress={onPress} accessibilityRole="button" accessibilityLabel={summary}
        style={({ pressed }: { pressed: boolean }) => [{ flexDirection: 'row' }, style, { opacity: pressed ? 0.7 : 1 }]}>
        {cells}
      </Press>
    );
  }
  return (
    <View testID={testID ?? 'week-strip'} style={[{ flexDirection: 'row' }, style]} accessibilityRole={onSelect ? 'tablist' : undefined}>
      {cells}
    </View>
  );
}
