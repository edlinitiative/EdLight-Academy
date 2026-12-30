/**
 * TournamentDateSheet — "Quand ?" for a new tournament: in ten minutes, or a
 * day on a calendar then a time. It shows five weeks from this one, so the end
 * of a month is not a page of greyed days. A day sheet of sixty lines made people
 * scroll to find a date (audit 2026-12-30).
 */
import React, { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, ChevronLeft, ChevronRight, X } from 'lucide-react-native';
import PressableScale from '../ui/PressableScale';
import Icon from '../ui/Icon';
import { CORNER, touch, useTheme } from '../../theme/theme';
import { useReduceMotion } from '../../utils/motion';
import { LIMITS } from '../../../../shared/tournois/config';

const MONTHS = [
  ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'],
  ['Janvye', 'Fevriye', 'Mas', 'Avril', 'Me', 'Jen', 'Jiyè', 'Out', 'Septanm', 'Oktòb', 'Novanm', 'Desanm'],
];
const SHORT = [
  ['Janv.', 'Févr.', 'Mars', 'Avr.', 'Mai', 'Juin', 'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.'],
  ['Janv.', 'Fev.', 'Mas', 'Avr.', 'Me', 'Jen', 'Jiyè', 'Out', 'Sept.', 'Okt.', 'Nov.', 'Des.'],
];
/** Days on one calendar page. */
const SPAN = 35;
/** Monday first. */
const WEEK = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

export const clock = (ms: number) => {
  const d = new Date(ms);
  return `${d.getHours()} h${d.getMinutes() ? ` ${String(d.getMinutes()).padStart(2, '0')}` : ''}`;
};

/** Half hours from 6 h to 23 h 30 that are still ahead and within the server's limit. */
export function timeSlots(day: number, now: number): number[] {
  const out: number[] = [];
  for (let m = 6 * 60; m < 24 * 60; m += 30) {
    const d = new Date(day);
    d.setHours(Math.floor(m / 60), m % 60, 0, 0);
    const ms = d.getTime();
    if (ms >= now + LIMITS.minLeadMs + 60_000 && ms <= now + LIMITS.maxLeadMs) out.push(ms);
  }
  return out;
}

const startOfDay = (ms: number) => new Date(ms).setHours(0, 0, 0, 0);
/** Calendar days, not 24 h blocks: daylight saving changes a day's length. */
const addDays = (ms: number, n: number) => {
  const d = new Date(ms);
  d.setDate(d.getDate() + n);
  return d.getTime();
};
const mondayOf = (ms: number) => addDays(startOfDay(ms), -((new Date(ms).getDay() + 6) % 7));
const pageOf = (from: number, day: number) => Math.floor(Math.round((startOfDay(day) - from) / 86_400_000) / SPAN);

/** "Décembre 2026", or "Déc. 2026 / Janv. 2027" across two months. */
function rangeTitle(from: number, to: number, ht: boolean): string {
  const a = new Date(from);
  const b = new Date(to);
  const l = ht ? 1 : 0;
  if (a.getMonth() === b.getMonth()) return `${MONTHS[l][a.getMonth()]} ${a.getFullYear()}`;
  return `${SHORT[l][a.getMonth()]}${a.getFullYear() === b.getFullYear() ? '' : ` ${a.getFullYear()}`} / ${SHORT[l][b.getMonth()]} ${b.getFullYear()}`;
}

export default function TournamentDateSheet({
  visible,
  value,
  ht,
  accent,
  onAccent,
  now,
  dayLabel,
  onSave,
  onClose,
}: {
  visible: boolean;
  /** null = in ten minutes. */
  value: number | null;
  ht: boolean;
  accent: string;
  onAccent: string;
  now: () => number;
  dayLabel: (ms: number, ht: boolean) => string;
  onSave: (startsAt: number | null) => void;
  onClose: () => void;
}) {
  const { colors, fonts, isDark } = useTheme();
  // On a dark page the sheet and its tiles each sit one step up.
  const tile = isDark ? colors.surfaceAlt : colors.surface;
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  const t = (fr: string, creole: string) => (ht ? creole : fr);
  const [day, setDay] = useState<number | null>(null);
  /** Five-week pages after this week's. */
  const [page, setPage] = useState(0);

  useEffect(() => {
    if (!visible) return;
    setDay(null);
    setPage(value === null ? 0 : Math.max(0, pageOf(mondayOf(now()), value)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const today = startOfDay(now());
  const origin = mondayOf(now());
  const cells = Array.from({ length: SPAN }, (_, i) => addDays(origin, page * SPAN + i));
  const lastPage = pageOf(origin, now() + LIMITS.maxLeadMs);
  const chosenDay = value === null ? null : startOfDay(value);

  const done = (startsAt: number | null) => {
    onSave(startsAt);
    onClose();
  };

  const arrow = (dir: -1 | 1) => {
    const off = dir < 0 ? page === 0 : page >= lastPage;
    return (
      <PressableScale
        testID={dir < 0 ? 'tournois-weeks-prev' : 'tournois-weeks-next'}
        onPress={() => setPage((p) => p + dir)}
        disabled={off}
        haptic={false}
        accessibilityRole="button"
        accessibilityState={{ disabled: off }}
        accessibilityLabel={dir < 0 ? t('Semaines précédentes', 'Semèn anvan yo') : t('Semaines suivantes', 'Semèn apre yo')}
        style={{ width: touch.min, height: touch.min, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.25 : 1 }}
      >
        <Icon as={dir < 0 ? ChevronLeft : ChevronRight} size="md" color={colors.ink} />
      </PressableScale>
    );
  };

  const slots = day === null ? [] : timeSlots(day, now());
  const periods: Array<[string, number, number]> = [
    [t('Matin', 'Maten'), 0, 12],
    [t('Après-midi', 'Apremidi'), 12, 18],
    [t('Soir', 'Aswè'), 18, 24],
  ];

  return (
    <Modal visible={visible} transparent animationType={reduce ? 'none' : 'slide'} onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.55)' }} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('Fermer', 'Fèmen')} />
      <View
        accessibilityViewIsModal
        style={{ maxHeight: '80%', backgroundColor: isDark ? colors.surface : colors.bg, borderTopLeftRadius: CORNER, borderTopRightRadius: CORNER, paddingHorizontal: 16, paddingTop: 12, paddingBottom: Math.max(24, insets.bottom + 8) }}
      >
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, marginBottom: 8 }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          {day !== null ? (
            <PressableScale testID="tournois-date-back" onPress={() => setDay(null)} haptic={false} accessibilityRole="button" accessibilityLabel={t('Retour', 'Retounen')} style={{ width: touch.min, height: touch.min, alignItems: 'center', justifyContent: 'center', marginLeft: -12 }}>
              <Icon as={ChevronLeft} size="lg" color={colors.ink} />
            </PressableScale>
          ) : null}
          <Text accessibilityRole="header" style={{ flex: 1, fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, color: colors.ink }}>
            {day === null
              ? t('Quand ?', 'Ki lè ?')
              : `${dayLabel(day, ht).replace(/^./, (c) => c.toUpperCase())}, ${t('à quelle heure ?', 'a ki lè ?')}`}
          </Text>
          <PressableScale onPress={onClose} haptic={false} accessibilityRole="button" accessibilityLabel={t('Fermer', 'Fèmen')} style={{ width: touch.min, height: touch.min, alignItems: 'center', justifyContent: 'center', marginRight: -10 }}>
            <Icon as={X} size="lg" color={colors.muted} />
          </PressableScale>
        </View>

        {day === null ? (
          <View style={{ marginTop: 8, gap: 8 }}>
            <Pressable testID="tournois-date-soon" onPress={() => done(null)} accessibilityRole="button" accessibilityState={{ selected: value === null }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: 14, borderRadius: CORNER, backgroundColor: tile }}>
                <Text style={{ flex: 1, fontFamily: value === null ? fonts.semibold : fonts.medium, fontSize: 15, color: colors.ink }}>{t('Dans 10 minutes', 'Nan 10 minit')}</Text>
                {value === null ? <Icon as={Check} size="md" color={colors.ink} /> : null}
              </View>
            </Pressable>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              {arrow(-1)}
              <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: colors.ink }}>{rangeTitle(cells[0], cells[SPAN - 1], ht)}</Text>
              {arrow(1)}
            </View>
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: 'row' }}>
              {WEEK.map((w, i) => (
                <Text key={i} style={{ flex: 1, textAlign: 'center', fontFamily: fonts.medium, fontSize: 13, color: colors.muted }}>{w}</Text>
              ))}
            </View>
            <View>
              {Array.from({ length: cells.length / 7 }, (_, row) => (
                <View key={row} style={{ flexDirection: 'row' }}>
                  {cells.slice(row * 7, row * 7 + 7).map((ms, i) => {
                    const off = ms < today || timeSlots(ms, now()).length === 0;
                    const on = ms === chosenDay;
                    return (
                      <Pressable
                        key={i}
                        testID={`tournois-day-${ms}`}
                        disabled={off}
                        onPress={() => setDay(ms)}
                        accessibilityRole="button"
                        accessibilityLabel={dayLabel(ms, ht)}
                        accessibilityState={{ disabled: off, selected: on }}
                        style={{ flex: 1, height: 44, alignItems: 'center', justifyContent: 'center' }}
                      >
                        <View style={{ width: 40, height: 40, borderRadius: CORNER, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? accent : ms === today ? tile : 'transparent' }}>
                          <Text style={{ fontFamily: on || ms === today ? fonts.semibold : fonts.medium, fontSize: 15, lineHeight: 18, color: on ? onAccent : off ? colors.muted : colors.ink, opacity: off ? 0.4 : 1 }}>
                            {new Date(ms).getDate()}
                          </Text>
                          {/* Where a month starts: five weeks can show two. */}
                          {new Date(ms).getDate() === 1 ? (
                            <Text style={{ fontFamily: fonts.medium, fontSize: 11, lineHeight: 12, color: on ? onAccent : colors.muted }}>
                              {SHORT[ht ? 1 : 0][new Date(ms).getMonth()].toLowerCase()}
                            </Text>
                          ) : null}
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </View>
          </View>
        ) : (
          <ScrollView key={day} style={{ marginTop: 8, flexGrow: 0 }} showsVerticalScrollIndicator={false}>
            {periods.map(([label, from, to]) => {
              const inPeriod = slots.filter((ms) => new Date(ms).getHours() >= from && new Date(ms).getHours() < to);
              if (!inPeriod.length) return null;
              return (
                <View key={label} style={{ marginBottom: 12 }}>
                  <Text style={{ fontFamily: fonts.semibold, fontSize: 13, color: colors.muted, marginBottom: 8 }}>{label}</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 }}>
                    {inPeriod.map((ms) => {
                      const on = ms === value;
                      return (
                        <View key={ms} style={{ width: '25%', padding: 4 }}>
                          <Pressable testID={`tournois-time-${ms}`} onPress={() => done(ms)} accessibilityRole="button" accessibilityState={{ selected: on }}>
                            <View style={{ height: 44, borderRadius: CORNER, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? accent : tile }}>
                              <Text style={{ fontFamily: on ? fonts.semibold : fonts.medium, fontSize: 15, color: on ? onAccent : colors.ink }}>{clock(ms)}</Text>
                            </View>
                          </Pressable>
                        </View>
                      );
                    })}
                  </View>
                </View>
              );
            })}
          </ScrollView>
        )}
      </View>
    </Modal>
  );
}
