/**
 * Mon Bac (e): past papers of the student's own exam by year (newest 4), the
 * Hors ligne row, then the quiet "Autres examens" link to every other level.
 */
import React from 'react';
import { View, Text } from 'react-native';
import { Archive, CloudDownload } from 'lucide-react-native';
import { useTheme, fonts } from '../../theme/theme';
import { SectionTitle, ValueRow, Press } from '../bd';
import type { MonBac } from '../../hooks/useMonBac';

export const ANNALES_SHOWN = 4;

export default function AnnalesList({ annales, t, onYear, onAll, packs, onOffline, onOther }: {
  annales: MonBac['annales'];
  t: (fr: string, ht: string) => string;
  onYear: (year: string) => void;
  onAll: () => void;
  packs: { subtitle?: string | null; waiting?: string | null };
  onOffline: () => void;
  onOther: () => void;
}) {
  const { colors } = useTheme();
  const years = annales.years.slice(0, ANNALES_SHOWN);
  const count = (n: number) => t(`${n} sujet${n === 1 ? '' : 's'}`, `${n} sijè`);
  return (
    <View>
      {years.length > 0 ? (
        <>
          <SectionTitle title={t('Annales', 'Ansyen egzamen')} action={t('Toutes', 'Tout')} onAction={onAll} />
          {years.map((y) => (
            <ValueRow
              key={y.year}
              icon={Archive}
              title={y.year}
              value={<Text style={{ fontFamily: fonts.regular, fontSize: 15, color: colors.muted, fontVariant: ['tabular-nums'] }}>{count(y.count)}</Text>}
              onPress={() => onYear(y.year)}
              accessibilityLabel={`${y.year}, ${count(y.count)}`}
              last
              style={{ paddingVertical: 10, minHeight: 52 }}
            />
          ))}
        </>
      ) : null}
      <ValueRow
        icon={CloudDownload}
        title={t('Hors ligne', 'San entènèt')}
        subtitle={packs.subtitle || undefined}
        onPress={onOffline}
        accessibilityLabel={[t('Hors ligne', 'San entènèt'), packs.subtitle, packs.waiting].filter(Boolean).join('. ')}
        last
        style={{ paddingVertical: 10, minHeight: 52 }}
      />
      <Press
        onPress={onOther}
        accessibilityRole="link"
        accessibilityLabel={t('Autres examens', 'Lòt egzamen')}
        style={({ pressed }) => ({ alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, marginTop: 20, opacity: pressed ? 0.55 : 1 })}
      >
        <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: colors.muted }}>{t('Autres examens', 'Lòt egzamen')}</Text>
      </Press>
    </View>
  );
}
