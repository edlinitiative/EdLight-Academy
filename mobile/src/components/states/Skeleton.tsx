/**
 * Skeletons (design pass 2026-12-28): content-shaped placeholders that replace
 * spinners and blank screens on the main lists.
 *
 * Motion: a calm opacity pulse (1 → 0.5 → 1, 1.8 s), no shimmer sweep and no
 * gradient. Opacity only, on the native driver's UI thread, so it never costs a
 * layout. Under Reduce Motion the blocks hold still at full opacity.
 *
 * Shapes mirror the real rows so nothing jumps when content arrives:
 *  - SkeletonRows   ValueRow: 20pt icon, 17pt title, 15pt meta, optional value
 *  - SkeletonGrid   the Cours stills, two a row (16:9, corner 10)
 *  - SkeletonHeader a page title and its meta line
 *  - ListSkeleton   header + rows in a full-screen container (back-compat)
 * Each container announces "Chargement…" once; the blocks are decorative.
 */
import React, { createContext, useContext, useEffect } from 'react';
import { View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  useSharedValue, useAnimatedStyle, withRepeat, withTiming, cancelAnimation, Easing,
} from 'react-native-reanimated';
import useStore from '../../contexts/store';
import { useColors, CORNER } from '../../theme/theme';
import { useReduceMotion } from '../../utils/motion';

export const PULSE_MS = 900;
export const PULSE_LOW = 0.5;

/** The pulse a skeleton should run: null = hold still (Reduce Motion). */
export function pulsePlan(reduceMotion: boolean): { from: number; to: number; halfPeriodMs: number } | null {
  return reduceMotion ? null : { from: 1, to: PULSE_LOW, halfPeriodMs: PULSE_MS };
}

/**
 * One shared pulse per skeleton group, so every block breathes together
 * (independent per-block loops drift out of phase and read as flicker).
 */
const PulseContext = createContext<{ style: any } | null>(null);

function usePulseStyle() {
  const reduce = useReduceMotion();
  const o = useSharedValue(1);
  useEffect(() => {
    const plan = pulsePlan(reduce);
    if (!plan) { cancelAnimation(o); o.value = 1; return undefined; }
    o.value = plan.from;
    o.value = withRepeat(withTiming(plan.to, { duration: plan.halfPeriodMs, easing: Easing.inOut(Easing.quad) }), -1, true);
    return () => cancelAnimation(o);
  }, [reduce, o]);
  return useAnimatedStyle(() => ({ opacity: o.value }));
}

/** Wrap a set of blocks so they pulse as one. Also the a11y "loading" node. */
export function SkeletonGroup({ children, label, style }: { children: React.ReactNode; label?: string; style?: StyleProp<ViewStyle> }) {
  const style2 = usePulseStyle();
  const language = useStore((s) => s.language);
  const announce = label ?? (language === 'ht' ? 'Ap chaje…' : 'Chargement…');
  return (
    <PulseContext.Provider value={{ style: style2 }}>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={announce}
        accessibilityState={{ busy: true }}
        accessibilityLiveRegion="polite"
        style={style}
      >
        {children}
      </View>
    </PulseContext.Provider>
  );
}

/**
 * A single placeholder block. Inside a SkeletonGroup it follows the group's
 * pulse; alone it runs its own. Signature kept from StateViews
 * (`width` / `height` / `radius` / `style`).
 */
export function Skeleton({ width, height = 14, radius = 0, aspectRatio, style }: {
  width?: DimensionValue;
  height?: number;
  radius?: number;
  /** Size by ratio instead of height (video stills). */
  aspectRatio?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const group = useContext(PulseContext);
  const box = aspectRatio ? { aspectRatio } : { height };
  return group
    ? <Block width={width} box={box} radius={radius} style={style} pulse={group.style} />
    : <SoloBlock width={width} box={box} radius={radius} style={style} />;
}

type BoxProps = { width?: DimensionValue; box: ViewStyle; radius: number; style?: StyleProp<ViewStyle> };

function SoloBlock(p: BoxProps) {
  const pulse = usePulseStyle();
  return <Block {...p} pulse={pulse} />;
}

function Block({ width, box, radius, style, pulse }: BoxProps & { pulse: any }) {
  const colors = useColors();
  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID="skeleton-block"
      style={[{ width: width ?? '100%', borderRadius: radius, backgroundColor: colors.surfaceAlt }, box, style, pulse]}
    />
  );
}

/** ValueRow-shaped rows: icon, title, meta, optional right value. */
export function SkeletonRows({ rows = 5, value = false, icon = true, label, style }: {
  rows?: number; value?: boolean; icon?: boolean; label?: string; style?: StyleProp<ViewStyle>;
}) {
  return (
    <SkeletonGroup label={label} style={style}>
      {Array.from({ length: rows }).map((_, i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, paddingVertical: 14 }}>
          {icon ? <Skeleton width={20} height={20} radius={CORNER / 2} /> : null}
          <View style={{ flex: 1, gap: 7 }}>
            {/* Varied widths so the list reads as text, not a barcode. */}
            <Skeleton width={`${[62, 48, 70, 55, 66][i % 5]}%`} height={15} radius={4} />
            <Skeleton width={`${[34, 40, 28, 38, 30][i % 5]}%`} height={12} radius={4} />
          </View>
          {value ? <Skeleton width={36} height={15} radius={4} /> : null}
        </View>
      ))}
    </SkeletonGroup>
  );
}

/** The Cours grid: 16:9 stills two a row, a title line and a count line. */
export function SkeletonGrid({ tiles = 4, label, style }: { tiles?: number; label?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <SkeletonGroup label={label} style={[{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 22 }, style]}>
      {Array.from({ length: tiles }).map((_, i) => (
        <View key={i} style={{ width: '48%' }}>
          <Skeleton aspectRatio={16 / 9} radius={CORNER} />
          <Skeleton width={`${[72, 58, 66, 50][i % 4]}%`} height={15} radius={4} style={{ marginTop: 10 }} />
          <Skeleton width="36%" height={12} radius={4} style={{ marginTop: 6 }} />
        </View>
      ))}
    </SkeletonGroup>
  );
}

/** Title + one meta line, for detail screens. */
export function SkeletonHeader({ style }: { style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ gap: 8 }, style]}>
      <Skeleton width={200} height={26} radius={4} />
      <Skeleton width={140} height={13} radius={4} />
    </View>
  );
}

/**
 * Full-screen list placeholder (back-compat with StateViews.ListSkeleton):
 * optional header, then ValueRow-shaped rows. `thumb` keeps the older
 * 72×40 video-thumb rows for lesson lists.
 */
export function ListSkeleton({ rows = 5, showHeader = true, label, thumb = false }: {
  rows?: number; showHeader?: boolean; label?: string; thumb?: boolean;
}) {
  const colors = useColors();
  return (
    <SkeletonGroup label={label} style={{ flex: 1, paddingHorizontal: 16, paddingTop: 20, backgroundColor: colors.bg }}>
      {showHeader ? <SkeletonHeader style={{ marginBottom: 24 }} /> : null}
      {Array.from({ length: rows }).map((_, i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 }}>
          {thumb
            ? <Skeleton width={72} height={40} radius={CORNER} />
            : <Skeleton width={20} height={20} radius={CORNER / 2} />}
          <View style={{ flex: 1, gap: 8 }}>
            <Skeleton width={`${[70, 56, 64, 50, 60][i % 5]}%`} height={15} radius={4} />
            <Skeleton width="40%" height={12} radius={4} />
          </View>
        </View>
      ))}
    </SkeletonGroup>
  );
}
