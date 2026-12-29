import React from 'react';
import { View, Text, type StyleProp, type ViewStyle } from 'react-native';
import { CalendarCheck, Check, ChevronRight } from 'lucide-react-native';
import { ArenaButton } from '../arena/ArenaKit';
import { arenaBoard as C, arenaType } from '../../theme/arenaTheme';
import { fonts } from '../../theme/theme';
import PressableScale from '../ui/PressableScale';
import { nightType } from './night';
import Icon from '../ui/Icon';

/**
 * "Défi du jour" — a shared once-a-day round (the same 10 questions for
 * everyone, drawn across every subject) worth a +50 XP bonus.
 *
 * Boards (2026-12-27): the one fill block (square), the segment's one
 * primary. Before: the night feature card (DIRECTION §8): raised surface, radius 24, a quiet
 * sentence-case label, a 24 title, the deadline, and the screen's one coral
 * button. The reward preview is NOT gold — nothing has been earned yet.
 * Done → a settled card with the real score and no coral at all.
 */
export default function DailyChallengeBanner({
  daily,
  isCreole,
  onStart,
  style,
  compact = false,
  variant = 'card',
}: {
  daily: { completedToday?: boolean; score?: number | null; total?: number | null } | null;
  isCreole: boolean;
  onStart: () => void;
  style?: StyleProp<ViewStyle>;
  /** A row-sized version (above the trivia category grid). */
  compact?: boolean;
  /**
   * 'row' (premium pass, Jeux tab): the first row of "Tous les jeux" — title,
   * "10 questions · +50 XP" and a chevron. Not a card.
   */
  variant?: 'card' | 'row';
}) {
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const done = !!daily?.completedToday;

  if (variant === 'row') {
    // Round 7: XP lives in the subline ("10 questions · +50 XP"), never as a trailing value.
    const value = done
      ? `${daily?.score ?? 0}/${daily?.total ?? 10}`
      : t('10 questions / +50 XP', '10 kesyon / +50 XP');
    const body = (
      <>
        {/* Round 12: the game rows' 22pt line icon in the action ink blue. */}
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Icon as={CalendarCheck} color={C.signal} size="lg" />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text numberOfLines={1} style={{ fontFamily: fonts.bold, fontSize: 17, lineHeight: 22, color: C.ink }}>
            {done ? t('Défi du jour terminé', 'Defi jodi a fini') : t('Défi du jour', 'Defi jodi a')}
          </Text>
          <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 19, color: C.faint, fontVariant: ['tabular-nums'] }}>{value}</Text>
        </View>
        {done
          ? <Icon as={Check} color={C.success} size="md" />
          : <Icon as={ChevronRight} color={C.faint} size="md" />}
      </>
    );
    const rowStyle = [{ flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, minHeight: 64, paddingVertical: 10, borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.hairline }, style];
    if (done) return <View accessible accessibilityLabel={`${t('Défi du jour terminé', 'Defi jodi a fini')}. ${value}`} style={rowStyle}>{body}</View>;
    return (
      <PressableScale
        onPress={onStart}
        pressedScale={1}
        accessibilityRole="button"
        accessibilityLabel={`${t('Défi du jour', 'Defi jodi a')}. ${value}`}
        accessibilityHint={t('Lance les 10 questions du jour, 15 secondes chacune', 'Lanse 10 kesyon jodi a, 15 segonn chak')}
        style={rowStyle}
      >
        {body}
      </PressableScale>
    );
  }

  // Card (above the trivia grid): on white — no panel around the CTA — the
  // one descriptor ("10 questions · +50 XP"), then the full-width button.
  if (done) {
    return (
      <View
        accessible
        accessibilityLabel={t(
          `Défi du jour terminé : ${daily?.score ?? 0} sur ${daily?.total ?? 10}. Reviens demain.`,
          `Defi jodi a fini : ${daily?.score ?? 0} sou ${daily?.total ?? 10}. Tounen demen.`,
        )}
        style={[{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.hairline }, style]}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[nightType.cardTitle, { color: C.ink }]}>{t('Défi du jour terminé', 'Defi jodi a fini')}</Text>
          <Text style={[nightType.meta, { color: C.faint }]}>{t('Reviens demain', 'Tounen demen')}</Text>
        </View>
        <Text style={[arenaType.num, { fontSize: 17, color: C.ink }]}>{daily?.score ?? 0}/{daily?.total ?? 10}</Text>
        <Icon as={Check} color={C.success} size="md" />
      </View>
    );
  }

  return (
    <View style={[{ gap: compact ? 10 : 12 }, style]}>
      <View style={{ gap: 2 }}>
        <Text style={{ fontFamily: fonts.bold, fontSize: 17, lineHeight: 22, color: C.ink }}>{t('Défi du jour', 'Defi jodi a')}</Text>
        <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 19, color: C.faint, fontVariant: ['tabular-nums'] }}>
          {t('10 questions / +50 XP', '10 kesyon / +50 XP')}
        </Text>
      </View>
      <ArenaButton
        label={t('Jouer le défi', 'Jwe defi a')}
        onPress={onStart}
        accessibilityHint={t('Lance les 10 questions du jour, 15 secondes chacune', 'Lanse 10 kesyon jodi a, 15 segonn chak')}
      />
    </View>
  );
}
