/**
 * Accueil's bottom ActionBar (Mon plan / Entraînement du jour) steps aside on
 * a scroll down and comes back on a scroll up (P4-R3): the bar and the
 * floating tab capsule together covered ~1/6 of the screen at every stop.
 *
 *   const bar = useHideOnScroll();
 *   <ScrollView onScroll={bar.onScroll} scrollEventThrottle={16} … />
 *   <Animated.View style={bar.style} pointerEvents={bar.hidden ? 'none' : 'box-none'}>…</Animated.View>
 *
 * The bar is absolutely positioned, so nothing reflows: it slides 80pt down
 * and fades (200ms, native driver). Reduce Motion: a plain fade.
 * The decision is pure (barHiddenAfter) so it is unit-tested.
 */
import React from 'react';
import { Animated, AccessibilityInfo, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

/** Ignore jitter: a direction counts once the finger has moved this far. */
export const HIDE_THRESHOLD = 12;
/** Near the top the bar always shows (pull-to-refresh, first screen). */
export const HIDE_TOP_ZONE = 48;
export const HIDE_DISTANCE = 80;
export const HIDE_MS = 200;

/**
 * The bar's next state from the scroll offset. `anchor` is the offset where the
 * current direction started; returns the new state and the new anchor.
 */
export function barHiddenAfter(state: { hidden: boolean; anchor: number }, y: number, contentEnd?: number): { hidden: boolean; anchor: number } {
  if (y <= HIDE_TOP_ZONE) return { hidden: false, anchor: Math.max(0, y) };
  // iOS bounce past the end reports a falling offset: never treat that as "up".
  if (contentEnd != null && y >= contentEnd) return { hidden: state.hidden, anchor: y };
  const d = y - state.anchor;
  if (!state.hidden && d >= HIDE_THRESHOLD) return { hidden: true, anchor: y };
  if (state.hidden && d <= -HIDE_THRESHOLD) return { hidden: false, anchor: y };
  // Same direction as the state: keep the anchor at the extreme so the reverse threshold counts from there.
  if (state.hidden && y > state.anchor) return { hidden: true, anchor: y };
  if (!state.hidden && y < state.anchor) return { hidden: false, anchor: y };
  return state;
}

/**
 * `suppressed` (R7): hide regardless of the scroll direction (Accueil: while
 * today's card is on screen the floating primary would repeat it and cover
 * the rows under it). The returned `hidden` is true while suppressed too.
 */
export function useHideOnScroll(opts: { suppressed?: boolean } = {}) {
  const suppressed = !!opts.suppressed;
  const suppressedRef = React.useRef(suppressed);
  suppressedRef.current = suppressed;
  const progress = React.useRef(new Animated.Value(suppressed ? 1 : 0)).current;
  const ref = React.useRef({ hidden: false, anchor: 0 });
  const [hidden, setHidden] = React.useState(false);
  const [reduce, setReduce] = React.useState(false);
  React.useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => { if (live) setReduce(!!v); }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (v: boolean) => setReduce(!!v));
    return () => { live = false; sub?.remove?.(); };
  }, []);

  const apply = React.useCallback((next: boolean) => {
    setHidden(next);
    Animated.timing(progress, { toValue: next || suppressedRef.current ? 1 : 0, duration: HIDE_MS, useNativeDriver: true }).start();
  }, [progress]);
  React.useEffect(() => {
    Animated.timing(progress, { toValue: suppressed || ref.current.hidden ? 1 : 0, duration: HIDE_MS, useNativeDriver: true }).start();
  }, [suppressed, progress]);

  const onScroll = React.useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    const end = Math.max(0, contentSize.height - layoutMeasurement.height);
    const next = barHiddenAfter(ref.current, contentOffset.y, end);
    if (next.hidden !== ref.current.hidden) apply(next.hidden);
    ref.current = next;
  }, [apply]);

  /** Show it again (e.g. the tab regains focus or scrolls to top). */
  const show = React.useCallback(() => {
    ref.current = { hidden: false, anchor: ref.current.anchor };
    apply(false);
  }, [apply]);

  const style = {
    opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
    transform: [{ translateY: reduce ? 0 : progress.interpolate({ inputRange: [0, 1], outputRange: [0, HIDE_DISTANCE] }) }],
  };
  return { onScroll, style, hidden: hidden || suppressed, show };
}
