/**
 * FriendCodeCard — "Ton code ami" on Mes amis, now with its QR (Ted,
 * 2026-12-29: yes to a QR code). The QR encodes the https invite link
 * (academy.edlight.org/amis/<code>), so any phone camera opens it: the app
 * if installed (universal link → Friends with the code prefilled), the
 * website otherwise. Tap the card's QR to show it full size for a friend
 * standing next to you.
 *
 * No in-app scanner: that needs a camera module (expo-camera), which is
 * native code and so a store build, not an OTA. The phone's own camera
 * already reads this QR.
 *
 * react-native-qrcode-svg is pure JS over react-native-svg (already in the
 * binary). The QR always sits on a white tile, dark theme included, because
 * scanners need dark-on-light.
 */
import React, { useState } from 'react';
import { View, Text, Pressable, Modal } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { X } from 'lucide-react-native';
import { useTheme, fonts, CORNER } from '../../theme/theme';
import Button from '../ui/Button';
import { useReduceMotion, modalAnimation } from '../../utils/motion';
import { friendLink } from '../../../../shared/friends';
import { tapLight } from '../../utils/haptics';

const QR_INK = '#0E1A33';

function QrTile({ code, size, pad }: { code: string; size: number; pad: number }) {
  return (
    <View style={{ padding: pad, borderRadius: CORNER, backgroundColor: '#FFFFFF' }}>
      <QRCode value={friendLink(code)} size={size} color={QR_INK} backgroundColor="#FFFFFF" ecl="M" quietZone={0} />
    </View>
  );
}

export default function FriendCodeCard({ code, onShare, t }: {
  code: string;
  onShare: () => void;
  t: (fr: string, ht: string) => string;
}) {
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  const [open, setOpen] = useState(false);
  const spaced = code.split('').join(' ');

  return (
    <>
      <View testID="friend-code-card" style={{ flexDirection: 'row', alignItems: 'center', marginTop: 16, padding: 12, borderRadius: CORNER, backgroundColor: colors.surface, gap: 14 }}>
        <Pressable
          testID="friend-code-qr"
          onPress={() => { tapLight(); setOpen(true); }}
          accessibilityRole="button"
          accessibilityLabel={t('Agrandir mon QR code ami', 'Agrandi QR kòd zanmi mwen')}
          hitSlop={4}
        >
          {({ pressed }) => <View style={{ opacity: pressed ? 0.6 : 1 }}><QrTile code={code} size={52} pad={6} /></View>}
        </Pressable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted }}>{t('Ton code ami', 'Kòd zanmi ou')}</Text>
          <Text selectable accessibilityLabel={spaced} style={{ fontFamily: fonts.semibold, fontSize: 22, lineHeight: 28, letterSpacing: 3, color: colors.ink }}>{code}</Text>
        </View>
        {/* R7 (lead: only « Accepter » is filled on Mes amis): a text action. */}
        <Button label={t('Partager', 'Pataje')} size="sm" variant="text" onPress={onShare} style={{ marginRight: -14 }} accessibilityLabel={t('Partager mon code ami', 'Pataje kòd zanmi mwen')} />
      </View>

      <Modal visible={open} transparent animationType={modalAnimation(reduce, 'fade')} onRequestClose={() => setOpen(false)}>
        <Pressable onPress={() => setOpen(false)} accessibilityRole="button" accessibilityLabel={t('Fermer', 'Fèmen')}
          style={{ flex: 1, backgroundColor: 'rgba(8,14,28,0.62)', justifyContent: 'center', alignItems: 'center', padding: 24 }}>
          {/* The sheet itself swallows taps so only the scrim closes. */}
          <Pressable onPress={() => undefined} accessible={false} accessibilityRole="none"
            style={{ width: '100%', maxWidth: 340, borderRadius: CORNER, backgroundColor: colors.bg, paddingTop: 12, paddingHorizontal: 24, paddingBottom: 24, alignItems: 'center' }}>
            <View style={{ alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <Text accessibilityRole="header" style={{ fontFamily: fonts.semibold, fontSize: 17, lineHeight: 22, color: colors.ink }}>{t('Mon code ami', 'Kòd zanmi mwen')}</Text>
              <Pressable onPress={() => setOpen(false)} accessibilityRole="button" accessibilityLabel={t('Fermer', 'Fèmen')} testID="friend-qr-close"
                style={{ width: 44, height: 44, marginRight: -10, alignItems: 'center', justifyContent: 'center' }}>
                {({ pressed }) => <X size={22} color={colors.muted} style={{ opacity: pressed ? 0.6 : 1 }} />}
              </Pressable>
            </View>
            <View accessible accessibilityLabel={t(`QR code ami, code ${spaced}`, `QR kòd zanmi, kòd ${spaced}`)}>
              <QrTile code={code} size={216} pad={16} />
            </View>
            <Text selectable style={{ marginTop: 18, fontFamily: fonts.semibold, fontSize: 28, lineHeight: 34, letterSpacing: 5, color: colors.ink }}>{code}</Text>
            <Text style={{ marginTop: 4, fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.muted, textAlign: 'center' }}>
              {t('Ton ami le scanne avec son appareil photo.', 'Zanmi ou eskane l ak kamera telefòn li.')}
            </Text>
            <View style={{ alignSelf: 'stretch', marginTop: 20 }}>
              <Button label={t('Partager le lien', 'Pataje lyen an')} fullWidth onPress={onShare} />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}
