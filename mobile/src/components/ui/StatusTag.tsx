/**
 * THE status tag (P4-R2, lead decision "one shared StatusTag"): a 6–7pt dot
 * and a word, never a filled badge, never colour alone. Every place a state
 * shows (chapter header, chapter rows, lesson rows, Au Bac rows, Examens
 * subjects, Accueil) uses this, so "À travailler" reads the same everywhere.
 *
 *   <StatusTag state="weak" />                       ● À travailler
 *   <StatusTag state="learning" detail="2/6 leçons" /> ● En progrès / 2/6 leçons
 *   <StatusTag state="done" />                       ● Terminé
 *   <StatusTag state="weak" detail="21 %" size={15} />
 *
 * Colours are locked (SkillStatus R-rules; never red, a weak chapter is work):
 *   weak      À travailler   amber, word in ink medium
 *   refresh   À rafraîchir   soft amber
 *   verify    À vérifier     amber
 *   learning  En progrès     soft ink blue
 *   mastered  Maîtrisé       ink blue, word in ink medium
 *   done      Terminé        green
 *   upToDate  À jour         green
 *   new       Nouveau        muted grey
 */
import React from 'react';
import { View, Text, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme, fonts } from '../../theme/theme';
import { META_SEP } from '../bd';

export type StatusState = 'weak' | 'refresh' | 'verify' | 'learning' | 'mastered' | 'done' | 'upToDate' | 'new';

const LABELS: Record<StatusState, { fr: string; ht: string }> = {
  weak: { fr: 'À travailler', ht: 'Pou travay' },
  refresh: { fr: 'À rafraîchir', ht: 'Pou rafrechi' },
  verify: { fr: 'À vérifier', ht: 'Pou verifye' },
  learning: { fr: 'En progrès', ht: 'Ap pwogrese' },
  mastered: { fr: 'Maîtrisé', ht: 'Metrize' },
  done: { fr: 'Terminé', ht: 'Fini' },
  upToDate: { fr: 'À jour', ht: 'Ajou' },
  new: { fr: 'Nouveau', ht: 'Nouvo' },
};

/** The word for a state ("À travailler"), for accessibility labels and plain meta. */
export function statusLabel(state: StatusState, isCreole?: boolean): string {
  return isCreole ? LABELS[state].ht : LABELS[state].fr;
}

/** The dot colour of a state. */
export function useStatusDot(): (state: StatusState) => { color: string; opacity: number } {
  const { colors } = useTheme();
  return (state) => {
    switch (state) {
      case 'weak':
      case 'verify': return { color: colors.warn, opacity: 1 };
      case 'refresh': return { color: colors.warn, opacity: 0.45 };
      case 'learning': return { color: colors.azure, opacity: 0.45 };
      case 'mastered': return { color: colors.azure, opacity: 1 };
      case 'done':
      case 'upToDate': return { color: colors.success, opacity: 1 };
      default: return { color: colors.faint, opacity: 0.45 };
    }
  };
}

export default function StatusTag({ state, label, detail, isCreole, size = 13, style }: {
  state: StatusState;
  /** Overrides the state's word (keep it a state word). */
  label?: string;
  /** Plain muted text after " / " ("2/6 leçons", "21 %", "12 questions"). */
  detail?: string | null;
  isCreole?: boolean;
  size?: 13 | 15;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const dot = useStatusDot()(state);
  const word = label ?? statusLabel(state, isCreole);
  const strong = state === 'weak' || state === 'mastered';
  const d = size === 15 ? 7 : 6;
  return (
    <View
      style={[{ flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 }, style]}
      accessible
      accessibilityLabel={detail ? `${word}, ${detail}` : word}
    >
      <View style={{ width: d, height: d, borderRadius: d / 2, backgroundColor: dot.color, opacity: dot.opacity }} />
      <Text
        numberOfLines={1}
        style={{ flexShrink: 1, fontFamily: fonts.regular, fontSize: size, lineHeight: size + 5, color: colors.muted, fontVariant: ['tabular-nums'] }}
      >
        <Text style={{ fontFamily: strong ? fonts.medium : fonts.regular, color: strong ? colors.ink : colors.muted }}>{word}</Text>
        {detail ? `${META_SEP}${detail}` : ''}
      </Text>
    </View>
  );
}
