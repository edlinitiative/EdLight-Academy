/**
 * The streak detail behind Home's flame (TF 2026-12-31). Only stored values:
 * the run, this week's days, the record, the total of study days and the
 * freezes when there are any. What counts = streakService's sources.
 */
import React from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, Flame, Snowflake, X } from 'lucide-react-native';
import PressableScale from '../ui/PressableScale';
import Icon from '../ui/Icon';
import { useTheme, touch, CORNER } from '../../theme/theme';
import { useReduceMotion } from '../../utils/motion';
import { streakWeek } from '../../utils/streakView';

export type StreakSheetData = {
  currentStreak: number;
  longestStreak?: number;
  totalActiveDays?: number;
  activeDays?: string[];
  frozenDays?: string[];
  streakFreezes?: number;
};

export default function StreakSheet({ visible, streak, isCreole, onClose, now }: {
  visible: boolean;
  streak: StreakSheetData;
  isCreole: boolean;
  onClose: () => void;
  /** Tests only. */
  now?: Date;
}) {
  const { colors, fonts, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  if (!visible) return null;

  const days = streakWeek(streak.activeDays, streak.frozenDays, now);
  const doneToday = days.some((d) => d.today && d.state === 'done');
  const count = streak.currentStreak;
  const freezes = streak.streakFreezes ?? 0;
  const letters = ['L', 'M', 'M', 'J', 'V', 'S', 'D']; // the same initials in French and Kreyòl (lendi…dimanch)
  const figures = [
    ...(streak.longestStreak ? [{ label: t('Record', 'Rekò'), value: streak.longestStreak }] : []),
    ...(streak.totalActiveDays ? [{ label: t('Jours d’étude', 'Jou etid'), value: streak.totalActiveDays }] : []),
    ...(freezes > 0 ? [{ label: t('Jours protégés', 'Jou pwoteje'), value: freezes }] : []),
  ];
  const muted = { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted } as const;
  const title = { fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, letterSpacing: -0.2, color: colors.ink } as const;

  return (
    <Modal visible transparent animationType={reduce ? 'none' : 'slide'} onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.55)' }} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('Fermer', 'Fèmen')} />
      <View accessibilityViewIsModal testID="streak-sheet"
        style={{ maxHeight: '85%', backgroundColor: isDark ? colors.surface : colors.bg, borderTopLeftRadius: CORNER, borderTopRightRadius: CORNER, paddingTop: 8, paddingBottom: Math.max(24, insets.bottom + 8) }}>
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 8 }}>
          <PressableScale onPress={onClose} haptic={false} accessibilityRole="button" accessibilityLabel={t('Fermer', 'Fèmen')}
            style={{ width: touch.min, height: touch.min, alignItems: 'center', justifyContent: 'center' }}>
            <Icon as={X} size="lg" color={colors.muted} />
          </PressableScale>
        </View>
        <ScrollView alwaysBounceVertical={false} contentContainerStyle={{ paddingHorizontal: 20 }}>
          <View style={{ alignItems: 'center' }} accessible accessibilityLabel={t(`Série : ${count} jours`, `Seri : ${count} jou`)}>
            <Icon as={Flame} size={40} color={colors.azure} />
            <Text style={{ fontFamily: fonts.heading, fontSize: 56, lineHeight: 64, color: colors.ink, fontVariant: ['tabular-nums'] }}>{count}</Text>
            <Text style={title}>{count === 1 ? t('jour de série', 'jou seri') : t('jours de série', 'jou seri')}</Text>
            <Text style={[muted, { marginTop: 4 }]}>
              {doneToday ? t('Aujourd’hui, c’est fait', 'Jodi a, se fèt') : t('Étudie aujourd’hui pour la garder', 'Etidye jodi a pou kenbe li')}
            </Text>
          </View>

          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 24 }}>
            {days.map((d, i) => (
              <View key={d.key} testID={`streak-day-${d.state}`} style={{ alignItems: 'center', gap: 6, paddingVertical: 8, width: 40, borderRadius: CORNER, backgroundColor: d.today ? colors.surfaceAlt : 'transparent' }}>
                <Text style={muted}>{letters[i]}</Text>
                <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: d.state === 'done' ? colors.azureFill : d.state === 'frozen' ? colors.azureSoft : colors.surfaceAlt }}>
                  {d.state === 'done' ? <Icon as={Check} size="sm" color="#FFFFFF" />
                    : d.state === 'frozen' ? <Icon as={Snowflake} size="sm" color={colors.azure} /> : null}
                </View>
              </View>
            ))}
          </View>

          {figures.length ? (
            <View style={{ flexDirection: 'row', marginTop: 16, paddingVertical: 14, borderRadius: CORNER, backgroundColor: isDark ? colors.surfaceAlt : colors.surface }}>
              {figures.map((f) => (
                <View key={f.label} accessible accessibilityLabel={`${f.label} : ${f.value}`} style={{ flex: 1, alignItems: 'center' }}>
                  <Text style={{ fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, color: colors.ink, fontVariant: ['tabular-nums'] }}>{f.value}</Text>
                  <Text style={muted}>{f.label}</Text>
                </View>
              ))}
            </View>
          ) : null}

          <Text accessibilityRole="header" style={[title, { marginTop: 24 }]}>{t('Ce qui compte', 'Sa ki konte')}</Text>
          <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: colors.ink, marginTop: 6 }}>
            {t('Entraînement du jour, exercices, révision, leçons et examens.', 'Antrènman jodi a, egzèsis, revizyon, leson ak egzamen.')}
          </Text>
          <Text style={[muted, { marginTop: 4 }]}>{t('Les jeux ne comptent pas.', 'Jwèt yo pa konte.')}</Text>
        </ScrollView>
      </View>
    </Modal>
  );
}
