/**
 * Mon école locked state (P4-R5): the sections the page opens, shown as three
 * quiet rows (faded art, muted title, a small lock) so the locked page has its
 * final shape. Titles only: no counts, no sample data, not pressable.
 */
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Lock } from 'lucide-react-native';
import { fonts, useTheme } from '../../theme/theme';
import { IllustrationTile, artFor, type IllustrationName } from '../illustrations';
import { PACK_ROW_ART } from '../pack/PackKit';
import Icon from '../ui/Icon';

export type LockedSection = { key: string; title: string; art: IllustrationName };

export function lockedSections(t: (fr: string, ht: string) => string): LockedSection[] {
  return [
    { key: 'goal', title: t('Objectif collectif', 'Objektif kolektif'), art: artFor('ecole.goal') },
    { key: 'honours', title: t('À l’honneur', 'Nan lonè'), art: artFor('ecole.champion') },
    { key: 'stats', title: t('Stats de l’école', 'Estatistik lekòl la'), art: artFor('ecole.progression') },
  ];
}

export default function SchoolLockedPreview({ sections, lockedLabel }: { sections: LockedSection[]; lockedLabel: string }) {
  const { colors } = useTheme();
  return (
    <View testID="school-locked-preview">
      {sections.map((s, i) => (
        <View key={s.key} testID={`school-locked-${s.key}`} accessible accessibilityLabel={`${s.title}, ${lockedLabel}`}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10, minHeight: 64,
            borderBottomWidth: i === sections.length - 1 ? 0 : StyleSheet.hairlineWidth, borderBottomColor: colors.border }}>
          <View style={{ opacity: 0.42 }}>
            <IllustrationTile name={s.art} size={PACK_ROW_ART} />
          </View>
          <Text numberOfLines={1} style={{ flex: 1, minWidth: 0, fontFamily: fonts.medium, fontSize: 17, lineHeight: 22, letterSpacing: -0.2, color: colors.muted }}>{s.title}</Text>
          <Icon as={Lock} color={colors.muted} size="sm" />
        </View>
      ))}
    </View>
  );
}
