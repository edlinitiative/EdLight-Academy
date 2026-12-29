import { Press } from './bd';
import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import useStore from '../contexts/store';
import { useTheme, fonts } from '../theme/theme';
import { dueQuestionIds } from '../utils/review';
import { tapLight } from '../utils/haptics';
import Icon from './ui/Icon';

/**
 * The quiet "Revizyon" entry point — a compact row that appears as soon as the
 * student has even one missed question waiting. (When the pile is big enough,
 * the NextStepCard takes over as the headline; this row is for the rest of the
 * time, so a mistake never silently disappears from view.)
 */
export default function ReviewCard({ onOpen }: { onOpen: () => void }) {
  const { colors } = useTheme();
  const review = useStore((s) => s.review);
  const language = useStore((s) => s.language);
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);

  const dueCount = dueQuestionIds(review).length;
  // Self-hides — and takes its margin with it — when there's nothing to revise.
  if (dueCount === 0) return null;

  // Boards: one row between hairlines, the count in the warn colour, a chevron.
  return (
    <View style={{ paddingHorizontal: 16, marginTop: 16 }}>
      <Press
        onPress={() => { tapLight(); onOpen(); }}
        accessibilityRole="button"
        accessibilityLabel={`${t('Révision', 'Revizyon')}. ${dueCount} ${t('questions à revoir', 'kesyon pou revize')}`}
        style={({ pressed }) => ({
          flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 12,
          borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.border, backgroundColor: pressed ? colors.surface : 'transparent',
        })}
      >
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: colors.ink }}>{t('Révision', 'Revizyon')}</Text>
          <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.faint, marginTop: 2 }}>
            <Text style={{ fontFamily: fonts.medium, color: colors.warnInk }}>
              {dueCount === 1 ? t('1 question', '1 kesyon') : `${dueCount} ${t('questions', 'kesyon')}`}
            </Text>
            {dueCount === 1 ? t(' que tu as ratée', ' ou te rate') : t(' que tu as ratées', ' ou te rate')}
          </Text>
        </View>
        <Icon as={ChevronRight} color={colors.faint} size="md" />
      </Press>
    </View>
  );
}
