/**
 * "À retravailler": the 3 chapters that cost the most points across the
 * Bac blanc. Row = the chapter's subject icon, title (2 lines max), "−12 pts"
 * muted (a cost, not an alarm), chevron → the chapter's 5-question set.
 */
import React from 'react';
import { View, Text, Pressable, ActivityIndicator } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { useTheme, fonts } from '../../theme/theme';
import { quietGrey } from '../bd';
import { subjectIcon } from '../../utils/subjectIcon';
import { useSubjectAccentFn } from '../../theme/subjectAccent';
import { chapterInfo } from '../../data/questionChapters';
import type { FocusView } from './types';
import AppIcon from '../ui/Icon';

type T = (fr: string, ht: string) => string;

export default function FocusChapters({ items, t, onOpen, busyId }: {
  items: FocusView[];
  t: T;
  onOpen: (c: FocusView) => void;
  busyId?: string | null;
}) {
  const { colors, isDark } = useTheme();
  const accentOf = useSubjectAccentFn();
  return (
    <View>
      {items.map((c) => {
        const Icon = subjectIcon(c.subject || chapterInfo(c.chapterId)?.subject || '');
        const lost = t(`−${Math.round(c.lost)} pts`, `−${Math.round(c.lost)} pwen`);
        return (
          <Pressable key={c.chapterId} onPress={() => onOpen(c)} accessibilityRole="button"
            accessibilityLabel={t(`${c.title}, ${Math.round(c.lost)} points perdus`, `${c.title}, ${Math.round(c.lost)} pwen pèdi`)}>
            {({ pressed }) => (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 8, minHeight: 52, opacity: pressed ? 0.6 : 1 }}>
                <AppIcon as={Icon} color={accentOf(c.subject || chapterInfo(c.chapterId)?.subject || '')} size="md" />
                <Text numberOfLines={2} style={{ flex: 1, minWidth: 0, fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, letterSpacing: -0.2, color: colors.ink }}>{c.title}</Text>
                {busyId === c.chapterId
                  ? <ActivityIndicator size="small" color={colors.azure} />
                  : <Text style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: colors.muted, fontVariant: ['tabular-nums'] }}>{lost}</Text>}
                <AppIcon as={ChevronRight} color={quietGrey(isDark)} size="md" />
              </View>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}
