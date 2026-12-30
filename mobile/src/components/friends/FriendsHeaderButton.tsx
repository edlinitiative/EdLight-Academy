/**
 * FriendsHeaderButton — the people icon in Accueil's header (signed in only),
 * with a small count badge for friend requests waiting on you. Opens Mes amis.
 */
import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Users } from 'lucide-react-native';
import useStore from '../../contexts/store';
import { useTheme, fonts } from '../../theme/theme';
import AppIcon, { ICON_BUTTON } from '../ui/Icon';
import { tapLight } from '../../utils/haptics';
import { useFriends } from '../../hooks/useFriends';

export default function FriendsHeaderButton() {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const isCreole = useStore((s: any) => s.language) === 'ht';
  const { signedIn, pendingCount } = useFriends();
  if (!signedIn) return null;
  const label = isCreole ? 'Zanmi mwen' : 'Mes amis';
  const badge = pendingCount > 9 ? '9+' : pendingCount ? String(pendingCount) : null;
  return (
    <Pressable
      onPress={() => { tapLight(); navigation.navigate('Friends'); }}
      accessibilityRole="button"
      accessibilityLabel={badge ? `${label}, ${isCreole ? `${badge} demann` : `${badge} demande${pendingCount > 1 ? 's' : ''}`}` : label}
      style={{ width: ICON_BUTTON.hit, height: ICON_BUTTON.hit }}
      testID="friends-header-button"
    >
      {({ pressed }) => (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', opacity: pressed ? ICON_BUTTON.pressedOpacity : 1 }}>
      <AppIcon as={Users} color={colors.ink} size="md" />
      {badge ? (
        <View style={{ position: 'absolute', top: 6, right: 4, minWidth: 16, height: 16, paddingHorizontal: 4, borderRadius: 8, backgroundColor: colors.azureFill, alignItems: 'center', justifyContent: 'center' }}>
          <Text maxFontSizeMultiplier={1} style={{ fontFamily: fonts.semibold, fontSize: 10, lineHeight: 12, color: '#FFFFFF' }}>{badge}</Text>
        </View>
      ) : null}
      </View>
      )}
    </Pressable>
  );
}
