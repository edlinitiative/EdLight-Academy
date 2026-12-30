/**
 * Mon Bac (c): the examen blanc entry. One row naming the real paper it opens
 * (subject year / duration / points), never a guessed duration. Opens the
 * paper's overview, which starts the timed paper.
 */
import React from 'react';
import { View, Text } from 'react-native';
import { FileText } from 'lucide-react-native';
import { useTheme, fonts } from '../../theme/theme';
import { ValueRow, metaLine } from '../bd';
import { subjectDisplayName } from '../../utils/examUtils';
import type { MonBac } from '../../hooks/useMonBac';

export function durationLabel(min: number | null | undefined): string {
  if (!min) return '';
  if (min % 60 === 0) return `${min / 60} h`;
  if (min > 60) return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`;
  return `${min} min`;
}

export default function MockRow({ mock, t, onPress }: {
  mock: NonNullable<MonBac['mock']>;
  t: (fr: string, ht: string) => string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const meta = metaLine(
    [subjectDisplayName(mock.subject), mock.year ? String(mock.year) : ''].filter(Boolean).join(' '),
    durationLabel(mock.minutes),
    mock.points ? t(`${mock.points} pts`, `${mock.points} pwen`) : '',
  );
  const title = t('Examen blanc', 'Egzamen blan');
  return (
    <ValueRow
      icon={FileText}
      title={title}
      subtitle={mock.ready ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 1 }}>
          <Text numberOfLines={2} style={{ flexShrink: 1, fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted }}>{meta}</Text>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.azure, marginLeft: 4 }} />
          <Text style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: colors.azure }}>{t('Prêt', 'Pare')}</Text>
        </View>
      ) : meta}
      onPress={onPress}
      accessibilityLabel={[title, meta, mock.ready ? t('prêt', 'pare') : ''].filter(Boolean).join(', ')}
      last
      style={{ paddingVertical: 10, minHeight: 52 }}
    />
  );
}
