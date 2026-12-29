/**
 * Mon Bac (e), compact: past papers of the student's own exam as a row of
 * year chips (newest first, swipe for older), each opening the paper list on
 * that year; "Toutes" opens it without a year. Then the quiet "Autres
 * examens" link to every other level. (Hors ligne moved to the shortcuts.)
 */
import React from 'react';
import { View, Text, ScrollView } from 'react-native';
import { useTheme, fonts, CORNER } from '../../theme/theme';
import { Press } from '../bd';
import { RailHeader } from './SubjectRail';
import type { MonBac } from '../../hooks/useMonBac';

export default function AnnalesList({ annales, t, onYear, onAll, onOther }: {
  annales: MonBac['annales'];
  t: (fr: string, ht: string) => string;
  onYear: (year: string) => void;
  onAll: () => void;
  onOther: () => void;
}) {
  const { colors } = useTheme();
  const count = (n: number) => t(`${n} sujet${n === 1 ? '' : 's'}`, `${n} sijè`);
  return (
    <View>
      {annales.years.length > 0 ? (
        <>
          <View style={{ paddingHorizontal: 20 }}>
            <RailHeader title={t('Annales', 'Ansyen egzamen')} action={t('Toutes', 'Tout')} onAction={onAll}
              actionLabel={t(`Toutes les annales, ${count(annales.total)}`, `Tout ansyen egzamen yo, ${count(annales.total)}`)} />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
            {annales.years.map((y) => (
              <Press
                key={y.year}
                onPress={() => onYear(y.year)}
                accessibilityRole="button"
                accessibilityLabel={`${y.year}, ${count(y.count)}`}
                style={({ pressed }) => ({
                  height: 44, paddingHorizontal: 14, borderRadius: CORNER, backgroundColor: colors.surface,
                  flexDirection: 'row', alignItems: 'center', gap: 6, opacity: pressed ? 0.6 : 1,
                })}
              >
                <Text style={{ fontFamily: fonts.heading, fontSize: 15, lineHeight: 20, color: colors.ink, fontVariant: ['tabular-nums'] }}>{y.year}</Text>
                <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, fontVariant: ['tabular-nums'] }}>{`/ ${count(y.count)}`}</Text>
              </Press>
            ))}
          </ScrollView>
        </>
      ) : null}
      <Press
        onPress={onOther}
        accessibilityRole="link"
        accessibilityLabel={t('Autres examens', 'Lòt egzamen')}
        style={({ pressed }) => ({ alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, marginTop: 24, opacity: pressed ? 0.55 : 1 })}
      >
        <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: colors.muted }}>{t('Autres examens', 'Lòt egzamen')}</Text>
      </Press>
    </View>
  );
}
