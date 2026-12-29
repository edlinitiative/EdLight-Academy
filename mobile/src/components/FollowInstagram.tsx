/**
 * FollowInstagram — a tasteful, secondary "Suivez-nous sur Instagram" row.
 * ──────────────────────────────────────────────────────────────────────
 * Rendered on ProfileScreen near the invite / settings area (never the hero).
 * Deep-links into the Instagram app (instagram://user?username=…) when it's
 * installed, else opens the web profile — the same canOpenURL → openURL pattern
 * the WhatsApp share uses. Understated: one card row, not a banner. Bilingual.
 */

import React from 'react';
import { View, Text, Linking } from 'react-native';
import { Instagram, ChevronRight } from 'lucide-react-native';
import useStore from '../contexts/store';
import PressableScale from './ui/PressableScale';
import { useTheme, typeScale } from '../theme/theme';
import { tapLight } from '../utils/haptics';
import Icon from './ui/Icon';

const IG_USERNAME = 'edlightacademy';
const IG_APP = `instagram://user?username=${IG_USERNAME}`;
const IG_WEB = `https://instagram.com/${IG_USERNAME}`;
// Instagram's signature magenta — reads on both light and dark grounds, used
// only for the glyph so the row stays secondary, not loud. The tile behind it
// is the OPAQUE grey surface (a translucent magenta wash was a tint-on-tint).
const IG_MAGENTA = '#E1306C';

/**
 * Open our Instagram profile — app deep-link first, web fallback. The old
 * one-time Home prompt is gone: following lives in Réglages › EdLight as a
 * quiet row, and a tap there marks the prompt seen.
 */
export async function openInstagram() {
  tapLight();
  useStore.getState().setIgPromptSeen(true);
  try {
    const canApp = await Linking.canOpenURL(IG_APP);
    await Linking.openURL(canApp ? IG_APP : IG_WEB);
  } catch {
    try { await Linking.openURL(IG_WEB); } catch { /* give up silently */ }
  }
}

export default function FollowInstagram() {
  const { colors } = useTheme();
  const language = useStore((s) => s.language);
  const t = (fr: string, ht: string) => (language === 'ht' ? ht : fr);

  return (
    <PressableScale
      onPress={openInstagram}
      accessibilityRole="button"
      accessibilityLabel={t('Suis-nous sur Instagram, @edlightacademy', 'Swiv nou sou Instagram, @edlightacademy')}
      pressedScale={1}
      style={{ paddingVertical: 14, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: 14 }}
    >
      <Icon as={Instagram} color={IG_MAGENTA} size="lg" />
      <View style={{ flex: 1 }}>
        <Text style={[typeScale.titleSm, { color: colors.ink }]}>{t('Suis-nous sur Instagram', 'Swiv nou sou Instagram')}</Text>
        <Text style={[typeScale.caption, { color: colors.muted, marginTop: 1 }]} numberOfLines={1}>@edlightacademy</Text>
      </View>
      <Icon as={ChevronRight} color={colors.faint} size="md" />
    </PressableScale>
  );
}
