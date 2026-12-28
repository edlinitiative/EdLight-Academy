/**
 * Mon Bac's small bottom sheet (Tout voir, Chapitres fréquents): backdrop,
 * grabber, one 22pt title, a scrolling body. Corner 10 on the top edge only,
 * no card inside. Slides unless Reduce Motion is on.
 */
import React from 'react';
import { Modal, View, Text, Pressable, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import useStore from '../../contexts/store';
import { useTheme, fonts, CORNER } from '../../theme/theme';
import { useReduceMotion } from '../../utils/motion';

export default function MonBacSheet({ visible, title, onClose, children }: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  const ht = useStore((s) => s.language) === 'ht';
  return (
    <Modal visible={visible} transparent animationType={reduce ? 'none' : 'slide'} onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.45)' }} onPress={onClose} accessibilityRole="button" accessibilityLabel={ht ? 'Fèmen' : 'Fermer'} />
      <View
        accessibilityViewIsModal
        style={{ backgroundColor: colors.bg, borderTopLeftRadius: CORNER, borderTopRightRadius: CORNER, paddingTop: 8, paddingBottom: Math.max(16, insets.bottom), maxHeight: '80%' }}
      >
        <View style={{ alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: colors.border }} />
        <Text accessibilityRole="header" style={{ marginTop: 16, paddingHorizontal: 20, fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, letterSpacing: -0.4, color: colors.ink }}>
          {title}
        </Text>
        <ScrollView bounces={false} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4 }}>
          {children}
        </ScrollView>
      </View>
    </Modal>
  );
}
