/**
 * "Partager pour l'école" (Ted, 2026-12-29: premade premium posts with the
 * student's name and premade text). A sheet with the story image as it will
 * be posted, the premade caption (a second wording one tap away), and two
 * actions: the image (1080×1920 PNG to the share sheet: WhatsApp status,
 * Instagram story) and the text alone (WhatsApp message).
 *
 * The PNG is captured off-screen at its true size (react-native-view-shot +
 * expo-sharing, both already in the app: ships OTA). Referral code best-effort.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, Modal, Pressable, Share, ScrollView, useWindowDimensions } from 'react-native';
import ViewShot, { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { X, Image as ImageIcon, MessageCircle } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, fonts, CORNER } from '../../theme/theme';
import { PackAction } from '../pack/PackKit';
import Icon from '../ui/Icon';
import { tapLight } from '../../utils/haptics';
import { getReferralCode } from '../../services/referralService';
import { logInviteSent } from '../../services/referralService';
import SchoolStoryCard, { STORY_UNIT_H, STORY_UNIT_W, type SchoolStoryData } from './SchoolStoryCard';

export default function SchoolShareSheet({ visible, onClose, story, captions, lang }: {
  visible: boolean;
  onClose: () => void;
  story: Omit<SchoolStoryData, 'code' | 'lang'>;
  captions: string[];
  lang: 'fr' | 'ht';
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: screenW } = useWindowDimensions();
  const t = (fr: string, ht: string) => (lang === 'ht' ? ht : fr);
  const [code, setCode] = useState<string | null>(null);
  const [idx, setIdx] = useState(0);
  const [capturing, setCapturing] = useState(false);
  const shotRef = useRef<ViewShot>(null);
  const doneRef = useRef(false);

  useEffect(() => {
    if (!visible) return;
    setIdx(0);
    let alive = true;
    getReferralCode().then((r) => { if (alive) setCode(r?.code ?? null); }).catch(() => {});
    return () => { alive = false; };
  }, [visible]);

  const data: SchoolStoryData = { ...story, code, lang };
  const caption = captions[idx] ?? captions[0] ?? '';
  const previewW = Math.min(240, Math.round(screenW * 0.6));

  const onReady = useCallback(async () => {
    if (doneRef.current || !shotRef.current) return;
    doneRef.current = true;
    try {
      const uri = await captureRef(shotRef, { format: 'png', quality: 1, width: 1080, height: 1920, result: 'tmpfile' });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: t('Partager pour l’école', 'Pataje pou lekòl la') });
        logInviteSent('other');
      }
    } catch { /* cancelled or failed: nothing to say */ } finally {
      setCapturing(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);

  const shareImage = () => { tapLight(); doneRef.current = false; setCapturing(true); };
  const shareText = async () => {
    tapLight();
    try { const r = await Share.share({ message: caption }); if (r.action === Share.sharedAction) logInviteSent('other'); } catch { /* dismissed */ }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View testID="school-share-sheet" style={{ flex: 1, backgroundColor: colors.bg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 16, paddingBottom: 8 }}>
          <Text accessibilityRole="header" style={{ fontFamily: fonts.heading, fontSize: 20, lineHeight: 26, letterSpacing: -0.4, color: colors.ink }}>{t('Partager pour l’école', 'Pataje pou lekòl la')}</Text>
          <Pressable testID="school-share-close" onPress={onClose} accessibilityRole="button" accessibilityLabel={t('Fermer', 'Fèmen')} hitSlop={8}
            style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}>
            <Icon as={X} color={colors.ink} size="md" />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 24 }}>
          <View style={{ alignItems: 'center', marginTop: 8 }} accessible accessibilityLabel={[story.school, story.headline, story.mine].filter(Boolean).join(', ')}>
            <View style={{ width: previewW, height: Math.round((previewW * STORY_UNIT_H) / STORY_UNIT_W), borderRadius: 16, overflow: 'hidden' }}>
              <SchoolStoryCard data={data} width={previewW} />
            </View>
          </View>
          <View testID="school-share-caption" style={{ marginTop: 20, padding: 16, borderRadius: CORNER, backgroundColor: colors.surface }}>
            <Text selectable style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: colors.ink }}>{caption}</Text>
            {captions.length > 1 ? (
              <Pressable testID="school-share-next" onPress={() => { tapLight(); setIdx((i) => (i + 1) % captions.length); }} accessibilityRole="button" hitSlop={8} style={{ marginTop: 10, minHeight: 32, justifyContent: 'center', alignSelf: 'flex-start' }}>
                <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: colors.azure }}>{t('Autre texte', 'Lòt tèks')}</Text>
              </Pressable>
            ) : null}
          </View>
          <PackAction testID="school-share-image" icon={ImageIcon} label={t('Partager l’image', 'Pataje imaj la')} loading={capturing} onPress={shareImage} style={{ marginTop: 20 }} />
          <PackAction testID="school-share-text" quiet icon={MessageCircle} label={t('Envoyer le texte', 'Voye tèks la')} onPress={shareText} style={{ marginTop: 10 }} />
        </ScrollView>
        {capturing ? (
          <View pointerEvents="none" collapsable={false} style={{ position: 'absolute', left: -4000, top: 0, width: 1080, height: 1920 }}>
            <ViewShot ref={shotRef} style={{ width: 1080, height: 1920 }}>
              <SchoolStoryCard data={data} onReady={onReady} />
            </ViewShot>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}
