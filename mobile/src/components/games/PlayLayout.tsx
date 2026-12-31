/**
 * PlayLayout — the one layout of every one-question / timed game screen (quiz,
 * duels, story stages, vrai-faux, suites, calcul, tournament play).
 *
 *   header   fixed (clock, progress)
 *   question upper area, then `feedback` (verdict, explanation)
 *            ── free space ──
 *   answers  at the bottom, in the thumb zone
 *   footer   the primary action, pinned
 *
 * Long content or a small phone: the middle scrolls, nothing is clipped.
 * Feedback sits above the free space and `reserveFooter` holds the footer's
 * height, so the answers do not move under the thumb once one is picked.
 */
import React from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Height of the footer's one button. */
export const PLAY_FOOTER_HEIGHT = 52;

export default function PlayLayout({
  header, question, feedback, answers, after, footer, reserveFooter = false, gutter = 16, safeBottom = true,
}: {
  header?: React.ReactNode;
  question: React.ReactNode;
  feedback?: React.ReactNode;
  answers?: React.ReactNode;
  /** Secondary content below the answers (standings at the reveal). */
  after?: React.ReactNode;
  footer?: React.ReactNode;
  /** Keep the footer's space while there is no footer yet. */
  reserveFooter?: boolean;
  gutter?: number;
  /** False when the host already pads the bottom safe area. */
  safeBottom?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const bottom = safeBottom ? Math.max(insets.bottom, 16) : 16;
  const hasFooter = !!footer || reserveFooter;
  return (
    <View style={{ flex: 1 }}>
      {header}
      <ScrollView
        testID="play-scroll"
        style={{ flex: 1 }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ flexGrow: 1, paddingHorizontal: gutter, paddingTop: 16, paddingBottom: hasFooter ? 0 : bottom }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ gap: 16 }}>
          {question}
          {feedback}
        </View>
        <View testID="play-spacer" style={{ flexGrow: 1, minHeight: 16 }} />
        {answers ? <View testID="play-answers">{answers}</View> : null}
        {after ? <View style={{ marginTop: 16 }}>{after}</View> : null}
      </ScrollView>
      {hasFooter ? (
        <View testID="play-footer" style={{ paddingHorizontal: gutter, paddingTop: 12, paddingBottom: bottom, minHeight: PLAY_FOOTER_HEIGHT + 12 + bottom }}>
          {footer}
        </View>
      ) : null}
    </View>
  );
}
