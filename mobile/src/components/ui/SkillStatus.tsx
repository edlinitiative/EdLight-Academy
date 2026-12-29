/**
 * A skill's state as a small dot + label (Ted's status rule: never a filled
 * badge). One vocabulary everywhere a chapter's state shows: the Cours
 * chapter header, Ma préparation › subject, Home "À travailler".
 *
 * Colours are locked:
 *   Maîtrisé       ink (the brand blue)
 *   En progrès     soft ink
 *   À travailler   amber (needs action)
 *   À rafraîchir   soft amber-grey
 *   À découvrir    muted grey
 * Never red: a weak chapter is work, not a failure.
 */
import React from 'react';
import { View, Text, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme, fonts } from '../../theme/theme';
import { skillStateLabel, type SkillState } from '../../utils/skills';

export function useSkillDotColor(): (state: SkillState) => { color: string; opacity: number } {
  const { colors } = useTheme();
  return (state) => {
    switch (state) {
      case 'mastered': return { color: colors.azure, opacity: 1 };
      case 'learning': return { color: colors.azure, opacity: 0.4 };
      case 'weak': return { color: colors.warn, opacity: 1 };
      case 'refresh': return { color: colors.warn, opacity: 0.45 };
      default: return { color: colors.faint, opacity: 0.45 };
    }
  };
}

export function SkillDot({ state, size = 8 }: { state: SkillState; size?: number }) {
  const dot = useSkillDotColor()(state);
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: dot.color, opacity: dot.opacity }} />;
}

/** "● À travailler" (+ " / 42 %" when `pct` is given). */
export default function SkillStatus({ state, pct, isCreole, size = 13, style }: {
  state: SkillState;
  pct?: number | null;
  isCreole?: boolean;
  size?: 13 | 15;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const label = skillStateLabel(state, isCreole);
  const strong = state === 'weak' || state === 'mastered';
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 6 }, style]}>
      <SkillDot state={state} size={size === 15 ? 8 : 7} />
      <Text numberOfLines={1} style={{ fontFamily: strong ? fonts.medium : fonts.regular, fontSize: size, lineHeight: size + 5, color: strong ? colors.ink : colors.muted, fontVariant: ['tabular-nums'] }}>
        {label}
        {pct != null ? <Text style={{ fontFamily: fonts.regular, color: colors.muted }}>{`  ${pct} %`}</Text> : null}
      </Text>
    </View>
  );
}
