/**
 * Mon école hero (P4-R4, Ted: "the school is supposed to be very immersive and
 * premium"). The header IS the hero: a full-bleed forest ground that runs
 * under the status bar, flat tonal layers (far hills with a small town, the
 * school house drawn large in a lighter forest, a near hill), cream type and
 * one terracotta flag + gold rank as the only warm details. No gradient.
 *
 *   ┌──────────────────────────────────────────┐  ← status bar (light text)
 *   │ [crest 44]                      (avatar) │
 *   │ Collège Saint-Louis de Gonzague          │  28 cream (24 when long, 2 lines max)
 *   │ Port-au-Prince / NS IV   [3e sur 31]     │  15 cream-muted + rank chip
 *   └──────────────────────────────────────────┘  ≈ 200–225pt with the safe area
 *
 * Same forest in light and dark (the mood is the section's, not the theme's).
 * `monogram` null → the generic school glyph in the crest (no school yet).
 */
import React from 'react';
import { View, Text, Pressable } from 'react-native';
import Svg, { Path, Rect, Circle, G } from 'react-native-svg';
import { ChevronLeft } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts, CORNER } from '../../theme/theme';
import { AvatarButton } from '../ui/ScreenHeader';
import SchoolHouseGlyph from '../illustrations/SchoolHouseGlyph';
import Icon from '../ui/Icon';

/** The Mon école mood (handoff: forest / cream / terracotta / sage), flat. */
export const SCHOOL_FOREST = {
  ground: '#21453A',
  sun: '#264D41',
  far: '#28503F',
  town: '#2E5A4B',
  house: '#2F5C4C',
  houseLine: '#376754',
  near: '#2B5547',
  cut: '#21453A',
  cream: '#F4EAD5',
  creamMuted: 'rgba(244,234,213,0.76)',
  chip: 'rgba(244,234,213,0.13)',
  gold: '#E5B450',
  terracotta: '#D47756',
} as const;
const F = SCHOOL_FOREST;

/** A school name longer than this drops from 28 to 24 and may take two lines. */
const LONG_NAME = 22;

export type SchoolHeroChip = { strong?: string; rest: string };

export default function SchoolHero({ title, meta, chip, monogram, onBack, backLabel, testID }: {
  title: string;
  meta?: string | null;
  chip?: SchoolHeroChip | null;
  monogram: string | null;
  onBack?: () => void;
  backLabel?: string;
  testID?: string;
}) {
  const insets = useSafeAreaInsets();
  const [size, setSize] = React.useState({ w: 0, h: 0 });
  const long = title.length > LONG_NAME;
  const chipText = chip ? `${chip.strong ?? ''}${chip.rest}` : '';
  return (
    <View testID={testID ?? 'school-hero'} style={{ backgroundColor: F.ground, paddingTop: insets.top + 4, paddingHorizontal: 20, paddingBottom: 18, overflow: 'hidden' }}
      onLayout={(e) => { const { width, height } = e.nativeEvent.layout; if (width !== size.w || height !== size.h) setSize({ w: Math.round(width), h: Math.round(height) }); }}>
      {size.w > 0 ? <Scenery w={size.w} h={size.h} /> : null}

      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 10 }}>
        {onBack ? (
          <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={backLabel} hitSlop={8}
            style={({ pressed }) => ({ width: 32, height: 44, marginLeft: -8, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
            <Icon as={ChevronLeft} color={F.cream} size="lg" />
          </Pressable>
        ) : null}
        <View testID="school-crest" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
          style={{ width: 44, height: 44, borderRadius: CORNER, backgroundColor: F.cream, alignItems: 'center', justifyContent: 'center' }}>
          {monogram
            ? <Text maxFontSizeMultiplier={1.1} style={{ fontFamily: fonts.heading, fontSize: 16, letterSpacing: -0.3, color: F.ground }}>{monogram}</Text>
            : <SchoolHouseGlyph color={F.ground} size={24} strokeWidth={1.9} />}
        </View>
        <View style={{ flex: 1 }} />
        {/* The avatar (Profil) on a thin cream ring so it reads on the forest. */}
        <View style={{ padding: 2, borderRadius: 20, backgroundColor: 'rgba(244,234,213,0.22)' }}>
          <AvatarButton />
        </View>
      </View>

      <Text accessibilityRole="header" numberOfLines={2} maxFontSizeMultiplier={1.25}
        style={{ marginTop: 12, fontFamily: fonts.heading, fontSize: long ? 24 : 28, lineHeight: long ? 29 : 34, letterSpacing: long ? -0.6 : -0.8, color: F.cream }}>
        {title}
      </Text>
      {meta || chip ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 10, rowGap: 6, marginTop: 6 }}>
          {meta ? <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ flexShrink: 1, fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: F.creamMuted }}>{meta}</Text> : null}
          {chip ? (
            <View testID="school-rank-chip" accessible accessibilityLabel={chipText}
              style={{ height: 26, paddingHorizontal: 10, borderRadius: CORNER, backgroundColor: F.chip, flexDirection: 'row', alignItems: 'center' }}>
              <Text maxFontSizeMultiplier={1.2} style={{ fontFamily: fonts.medium, fontSize: 13, color: chip.strong ? F.cream : F.creamMuted, fontVariant: ['tabular-nums'] }}>
                {chip.strong ? <Text style={{ fontFamily: fonts.heading, color: F.gold }}>{chip.strong}</Text> : null}
                {chip.rest}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/**
 * The tonal layers, drawn to the hero's real size and anchored bottom-right:
 * a low sun disc, the far hills with a few roofs, the school house (roof,
 * windows, arched door, flag) and the near hill in front. Nothing here is
 * brighter than the type except the terracotta flag.
 */
function Scenery({ w, h }: { w: number; h: number }) {
  // The house: 132 wide, its base on the near hill, 28pt in from the right.
  const hw = 132;
  const hx = w - hw - 28;
  const base = h - 20;
  const wallH = 58;
  const wallTop = base - wallH;
  const peakY = wallTop - 38;
  const cx = hx + hw / 2;
  const poleTop = peakY - 24;
  // A short hero (no meta line) shrinks the house about its base so the flag
  // never touches the top edge.
  const s = Math.min(1, (base - 64) / (base - poleTop));
  const fit = `translate(${cx} ${base}) scale(${s}) translate(${-cx} ${-base})`;
  const town = (x: number, y: number, s: number) =>
    `M${x} ${y}h${12 * s}v${-9 * s}l${-6 * s} ${-6 * s}l${-6 * s} ${6 * s}Z`;
  return (
    <Svg pointerEvents="none" width={w} height={h} style={{ position: 'absolute', left: 0, top: 0 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Circle cx={cx + 6} cy={wallTop - 6} r={74} fill={F.sun} />
      {/* Far hills, with a small town on the ridge. */}
      <Path d={`M0 ${h - 46}Q${w * 0.22} ${h - 74} ${w * 0.45} ${h - 54}T${w} ${h - 66}V${h}H0Z`} fill={F.far} />
      <Path d={[town(w * 0.30, h - 60, 1), town(w * 0.30 + 15, h - 61, 0.8), town(w * 0.30 + 28, h - 59, 1.1), town(w * 0.08, h - 52, 0.8)].join('')} fill={F.town} />
      <G transform={fit}>
      {/* The school house, large and quiet. */}
      <Rect x={hx + 10} y={wallTop} width={hw - 20} height={wallH} fill={F.house} />
      <Path d={`M${hx} ${wallTop + 2}L${cx} ${peakY}L${hx + hw} ${wallTop + 2}Z`} fill={F.houseLine} />
      <Rect x={hx + 26} y={wallTop + 14} width={18} height={18} rx={2} fill={F.cut} />
      <Rect x={hx + hw - 44} y={wallTop + 14} width={18} height={18} rx={2} fill={F.cut} />
      <Path d={`M${cx - 10} ${base}V${base - 22}A10 10 0 0 1 ${cx + 10} ${base - 22}V${base}Z`} fill={F.cut} />
      <Path d={`M${cx} ${peakY}V${poleTop}`} stroke={F.houseLine} strokeWidth={2} strokeLinecap="round" />
      <Path d={`M${cx} ${poleTop}L${cx + 16} ${poleTop + 5}L${cx} ${poleTop + 10}Z`} fill={F.terracotta} />
      {/* A palm beside it. */}
      <Path d={`M${hx - 18} ${base}Q${hx - 12} ${base - 30} ${hx - 22} ${base - 54}`} stroke={F.house} strokeWidth={3} fill="none" strokeLinecap="round" />
      <Path d={`M${hx - 22} ${base - 54}q-16 -8 -16 8q6 -10 16 -8Zm0 0q-2 -18 14 -16q-10 6 -14 16Zm0 0q16 -6 20 10q-10 -8 -20 -10Z`} fill={F.house} />
      </G>
      {/* Near hill in front. */}
      <Path d={`M0 ${h - 14}Q${w * 0.35} ${h - 30} ${w * 0.6} ${h - 22}T${w} ${h - 24}V${h}H0Z`} fill={F.near} />
    </Svg>
  );
}
