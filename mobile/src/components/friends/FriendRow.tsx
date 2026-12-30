/**
 * FriendRow — one student in Mes amis: avatar 40, alias (15 medium), one muted
 * meta line (13), and a right-side action. Shows only the public card fields
 * (alias + avatar + school): never a full name or class.
 */
import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { useTheme, fonts, CORNER } from '../../theme/theme';
import Avatar from '../ui/Avatar';
import type { PublicFriendCard } from '../../../../shared/friends';

export function displayAlias(card: PublicFriendCard, t: (fr: string, ht: string) => string): string {
  return card.alias || t('Élève', 'Elèv');
}

export default function FriendRow({ card, meta, right, onPress, onLongPress, t, testID }: {
  card: PublicFriendCard;
  meta?: string | null;
  right?: React.ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  t: (fr: string, ht: string) => string;
  testID?: string;
}) {
  const { colors } = useTheme();
  const name = displayAlias(card, t);
  const body = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 10 }}>
      <Avatar seed={card.uid} name={name} config={card.avatar} size={40} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 21, color: colors.ink }}>{name}</Text>
        {meta ? (
          <Text numberOfLines={2} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted }}>{meta}</Text>
        ) : null}
      </View>
      {right}
    </View>
  );
  if (!onPress && !onLongPress) return <View testID={testID}>{body}</View>;
  return (
    <Pressable testID={testID} onPress={onPress} onLongPress={onLongPress} accessibilityRole="button" accessibilityLabel={[name, meta].filter(Boolean).join(', ')}>
      {({ pressed }) => <View style={{ opacity: pressed ? 0.6 : 1 }}>{body}</View>}
    </Pressable>
  );
}

/** A compact text action at the row's right edge (48pt target). */
export function RowAction({ label, onPress, tone = 'accent', disabled, accessibilityLabel }: {
  label: string; onPress: () => void; tone?: 'accent' | 'muted' | 'filled'; disabled?: boolean; accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  const filled = tone === 'filled';
  return (
    // Static Pressable style (NativeWind drops function styles); feedback on the inner view.
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} hitSlop={6}
      // R7: a text action's label (not its padding) ends on the 20pt gutter,
      // in one column with the filled « Accepter » and the "…" glyph.
      style={{ minHeight: 44, justifyContent: 'center', marginRight: filled ? 0 : -8 }}>
      {({ pressed }) => (
        <View style={{
          minHeight: 36, minWidth: 44, paddingHorizontal: filled ? 14 : 8, justifyContent: 'center', alignItems: 'center',
          borderRadius: CORNER, backgroundColor: filled ? colors.azureFill : 'transparent',
          opacity: disabled ? 0.4 : pressed ? 0.6 : 1,
        }}>
          <Text maxFontSizeMultiplier={1.3} style={{ fontFamily: fonts.medium, fontSize: 15, color: filled ? '#FFFFFF' : tone === 'muted' ? colors.muted : colors.azure }}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}
