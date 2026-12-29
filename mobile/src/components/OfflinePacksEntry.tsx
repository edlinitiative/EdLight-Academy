/**
 * OfflinePacksEntry — the "Hors ligne / San entènèt" row on the Exams landing
 * and in Practice. Says what is on the phone (count and size) and how many
 * results still wait to be sent, then opens OfflinePacksScreen.
 *
 * OfflinePacksHeaderButton (r11) — the same entry as an ink-blue download
 * glyph for a screen header (Practice), with the counts in its a11y label.
 */
import React, { useCallback, useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { ChevronRight, Download } from 'lucide-react-native';
import useStore from '../contexts/store';
import { useColors, fonts } from '../theme/theme';
import PressableScale from './ui/PressableScale';
import { tapLight } from '../utils/haptics';
import { formatPackSize, type StoredPack } from '../../../shared/offlinePacks';
import { packLibrary } from '../services/offlinePacks';
import Icon from './ui/Icon';

export function usePackSummary(kind: 'exam' | 'practice') {
  const { language, user } = useStore();
  const t = (fr: string, ht: string) => (language === 'ht' ? ht : fr);
  const [packs, setPacks] = useState<StoredPack[]>([]);
  const [pending, setPending] = useState(0);

  useFocusEffect(useCallback(() => {
    let alive = true;
    packLibrary.list().then((p) => { if (alive) setPacks(p); }, () => {});
    // Lazy: the outbox pulls in Firebase, which screens importing this row
    // must not need just to render it.
    const { pendingExamSubmissionCount } = require('../services/writeOutbox') as typeof import('../services/writeOutbox');
    pendingExamSubmissionCount(user?.uid).then((n) => { if (alive) setPending(n); }, () => {});
    return () => { alive = false; };
  }, [user?.uid]));

  const mine = packs.filter((p) => p.kind === kind);
  const used = mine.reduce((s, p) => s + p.sizeBytes, 0);
  const subtitle = mine.length
    ? t(`${mine.length} paquet${mine.length > 1 ? 's' : ''} sur ce téléphone / ${formatPackSize(used)}`, `${mine.length} pake sou telefòn sa a / ${formatPackSize(used)}`)
    : null;
  const waiting = pending > 0
    ? t(`${pending} résultat${pending > 1 ? 's' : ''} en attente d’envoi`, `${pending} rezilta ap tann pou voye`)
    : null;
  return { t, subtitle, waiting };
}

export function OfflinePacksHeaderButton({ onPress, kind = 'practice' }: { onPress: () => void; kind?: 'exam' | 'practice' }) {
  const colors = useColors();
  const { t, subtitle, waiting } = usePackSummary(kind);
  return (
    <Pressable
      onPress={() => { tapLight(); onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={[t('Hors ligne', 'San entènèt'), subtitle, waiting].filter(Boolean).join('. ')}
      hitSlop={8}
      style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
    >
      {({ pressed }) => (
        <View style={{ opacity: pressed ? 0.5 : 1 }}>
          <Icon as={Download} color={colors.azure} size="lg" />
        </View>
      )}
    </Pressable>
  );
}

export default function OfflinePacksEntry({ onPress, kind = 'exam', topRule = true, leadWidth, leadGap = 14 }: {
  onPress: () => void; kind?: 'exam' | 'practice';
  /** False when the row continues a list that already rules its top (r6). */
  topRule?: boolean;
  /** Width of the icon column, to align the title with a numbered list's titles. */
  leadWidth?: number;
  /** Gap after the icon column — matches the list it continues (r10: 12). */
  leadGap?: number;
}) {
  const colors = useColors();
  const { t, subtitle, waiting } = usePackSummary(kind);

  return (
    <PressableScale
      onPress={() => { tapLight(); onPress(); }}
      haptic={false}
      pressedScale={0.98}
      accessibilityRole="button"
      accessibilityLabel={[t('Hors ligne', 'San entènèt'), subtitle, waiting].filter(Boolean).join('. ')}
      // A hairline row (Boards): no card, no tinted icon tile.
      style={{ flexDirection: 'row', alignItems: 'center', gap: leadGap, paddingVertical: 14, minHeight: 52, borderTopWidth: topRule ? 1 : 0, borderBottomWidth: 1, borderColor: colors.border }}
    >
      {/* r12: a small muted line glyph, like the rows it sits among. */}
      <View style={leadWidth ? { width: leadWidth } : undefined}>
        <Icon as={Download} color={colors.muted} size="md" />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontFamily: fonts.bold, fontSize: 17, lineHeight: 21, color: colors.ink }}>{t('Hors ligne', 'San entènèt')}</Text>
        {subtitle ? <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.faint }}>{subtitle}</Text> : null}
        {waiting ? <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.faint }}>{waiting}</Text> : null}
      </View>
      <Icon as={ChevronRight} color={colors.faint} size="md" />
    </PressableScale>
  );
}
