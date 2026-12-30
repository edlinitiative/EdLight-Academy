/**
 * Mon école hero (P4-R4, Ted: "the school is supposed to be very immersive and
 * premium"). The header IS the hero: a full-bleed forest ground that runs
 * under the status bar, flat tonal layers (far hills, the school house drawn
 * large in a lighter forest with warm cream windows, a palm, a near hill),
 * cream type and one terracotta flag + gold rank as the only warm details.
 * No gradient.
 *
 *   ┌──────────────────────────────────────────┐  ← status bar (light text)
 *   │ [crest 44]                      (avatar) │
 *   │ Collège Saint-Louis de                   │  28 cream (22 when long, 2 lines max,
 *   │ Gonzague                         ⌂ house │     never over the house)
 *   │ Port-au-Prince / NS IV / 3e sur 31       │  15 cream-muted, the rank in gold text
 *   └──────────────────────────────────────────┘  (status = text, never a filled chip)
 *
 * Same forest in light and dark (the mood is the section's, not the theme's);
 * in dark mode a cream hairline softens the seam into the navy page.
 * `monogram` null → the generic school glyph in the crest (no school yet).
 */
import React from 'react';
import { View, Text, Pressable } from 'react-native';
import Svg, { Path, Rect, Circle, G } from 'react-native-svg';
import { ChevronLeft } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts, CORNER, useTheme } from '../../theme/theme';
import { AvatarButton } from '../ui/ScreenHeader';
import SchoolHouseGlyph from '../illustrations/SchoolHouseGlyph';
import Icon from '../ui/Icon';

/** The Mon école mood (handoff: forest / cream / terracotta / sage), flat. */
export const SCHOOL_FOREST = {
  ground: '#21453A',
  sun: '#264D41',
  far: '#28503F',
  // R5: the house reads as a place, not a shadow: the wall ≥ 2:1 against
  // every layer behind it (ground 2.4, sun 2.1, far hills 2.1), the roof a
  // muted sage, cream windows.
  house: '#4A8370',
  roof: '#6A8274',
  window: 'rgba(244,234,213,0.92)',
  near: '#2B5547',
  cut: '#21453A',
  cream: '#F4EAD5',
  creamMuted: 'rgba(244,234,213,0.76)',
  seam: 'rgba(244,234,213,0.18)',
  gold: '#E5B450',
  terracotta: '#D47756',
} as const;
const F = SCHOOL_FOREST;

/** A school name longer than this drops from 28 to 22 and may take two lines. */
const LONG_NAME = 22;
/** Room kept on the right for the house + palm (eave at w − 164, 8pt air): the title never runs over them. */
const ART_ROOM = 172;

/** The crest's type size: 17 for initials, smaller as a short name grows (one line, max 8 chars). */
export function crestFontSize(monogram: string): number {
  const n = monogram.length;
  return n <= 3 ? 17 : n <= 5 ? 15 : 14;
}

/** The school's place (utils/schoolPage schoolStatusText): gold when ranked. */
export type SchoolHeroPlace = { text: string; ranked: boolean };

/**
 * Where the flag's tip lands for a hero of width w (right edge, unscaled: a
 * short hero only shrinks the house towards its centre), and the avatar
 * ring's left edge. The flag stays ≥ 12pt clear of the avatar.
 */
export function heroArtGeometry(w: number) {
  const hw = 120;
  const cx = w - hw - 44 + hw / 2;
  return { flagRight: cx + 15, avatarLeft: w - 20 - (34 + 4) };
}

export default function SchoolHero({ title, meta, place, monogram, onBack, backLabel, seamless, testID }: {
  title: string;
  meta?: string | null;
  place?: SchoolHeroPlace | null;
  monogram: string | null;
  onBack?: () => void;
  backLabel?: string;
  /** A forest panel continues below (locked state): no dark-mode seam here. */
  seamless?: boolean;
  testID?: string;
}) {
  const insets = useSafeAreaInsets();
  const { isDark } = useTheme();
  const [size, setSize] = React.useState({ w: 0, h: 0 });
  const long = title.length > LONG_NAME;
  return (
    <View testID={testID ?? 'school-hero'} style={{ backgroundColor: F.ground, paddingTop: insets.top + 4, paddingHorizontal: 20, paddingBottom: 26, overflow: 'hidden',
      borderBottomWidth: isDark && !seamless ? 1 : 0, borderBottomColor: F.seam }}
      onLayout={(e) => { const { width, height } = e.nativeEvent.layout; if (width !== size.w || height !== size.h) setSize({ w: Math.round(width), h: Math.round(height) }); }}>
      {/* R7: the art stays below the avatar row (the avatar never sits on the roof). */}
      {size.w > 0 ? <Scenery w={size.w} h={size.h} clearTop={insets.top + 4 + 44 + 10} /> : null}

      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 10 }}>
        {onBack ? (
          <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={backLabel} hitSlop={8}
            style={({ pressed }) => ({ width: 32, height: 44, marginLeft: -8, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
            <Icon as={ChevronLeft} color={F.cream} size="lg" />
          </Pressable>
        ) : null}
        <View testID="school-crest" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
          style={{ minWidth: 44, height: 44, paddingHorizontal: monogram && monogram.length > 3 ? 10 : 0, borderRadius: CORNER, backgroundColor: F.cream, alignItems: 'center', justifyContent: 'center' }}>
          {/* R6 (Ted: "COD/OSA" broke over two lines): one line always; a
              short name (CODOSA) widens the crest instead of wrapping. */}
          {monogram
            ? <Text testID="school-crest-text" numberOfLines={1} maxFontSizeMultiplier={1.1} style={{ fontFamily: fonts.heading, fontSize: crestFontSize(monogram), letterSpacing: monogram.length > 3 ? 0.2 : -0.3, color: F.ground }}>{monogram}</Text>
            : <SchoolHouseGlyph color={F.ground} size={24} strokeWidth={1.9} />}
        </View>
        <View style={{ flex: 1 }} />
        {/* The avatar (Profil) on a thin cream ring so it reads on the forest. */}
        <View style={{ padding: 2, borderRadius: 20, backgroundColor: 'rgba(244,234,213,0.22)' }}>
          <AvatarButton />
        </View>
      </View>

      <Text accessibilityRole="header" numberOfLines={2} maxFontSizeMultiplier={1.25}
        style={{ marginTop: 12, maxWidth: size.w > 0 ? size.w - 20 - ART_ROOM : undefined, fontFamily: fonts.heading, fontSize: long ? 22 : 28, lineHeight: long ? 28 : 34, letterSpacing: long ? -0.5 : -0.8, color: F.cream }}>
        {title}
      </Text>
      {meta || place ? (
        <Text testID="school-hero-meta" numberOfLines={2} maxFontSizeMultiplier={1.3}
          accessibilityLabel={[meta, place?.text].filter(Boolean).join(', ')}
          style={{ marginTop: 6, maxWidth: size.w > 0 ? size.w - 20 - ART_ROOM : undefined, fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: F.creamMuted, fontVariant: ['tabular-nums'] }}>
          {meta ?? ''}
          {meta && place ? ' / ' : ''}
          {place ? (
            <Text testID="school-place" style={place.ranked ? { fontFamily: fonts.heading, color: F.gold } : undefined}>{place.text}</Text>
          ) : null}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * The tonal layers, drawn to the hero's real size and anchored bottom-right:
 * a low sun disc, the far hills, the school house (cream-washed roof, warm
 * cream windows, arched door, terracotta flag) with a palm on its right, and
 * the near hill in front. Nothing sits behind the title zone (R4: the small
 * town roofs are gone), and the flag stays left of the avatar.
 */
export function Scenery({ w, h, clearTop }: { w: number; h: number; /** Nothing of the house or flag above this y (the hero's avatar row). */ clearTop?: number }) {
  // The house: 120 wide, its base on the near hill, the palm in the 44pt
  // to its right. Its left eave is the title's limit (ART_ROOM).
  const hw = 120;
  const hx = w - hw - 44;
  const base = h - 20;
  const wallH = 54;
  const wallTop = base - wallH;
  const peakY = wallTop - 34;
  const cx = hx + hw / 2;
  const poleTop = peakY - 22;
  // A short hero shrinks the house about its base so the flag never reaches
  // the status bar.
  // R7: and never into the avatar row above it (clearTop).
  const s = Math.max(0.5, Math.min(1, (base - 66) / (base - poleTop), clearTop ? (base - clearTop) / (base - poleTop) : 1));
  const fit = `translate(${cx} ${base}) scale(${s}) translate(${-cx} ${-base})`;
  const px = hx + hw + 16; // palm trunk foot
  return (
    <Svg pointerEvents="none" width={w} height={h} style={{ position: 'absolute', left: 0, top: 0 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Circle cx={cx + 6} cy={wallTop - 4} r={70} fill={F.sun} />
      {/* Far hills. */}
      <Path d={`M0 ${h - 46}Q${w * 0.22} ${h - 74} ${w * 0.45} ${h - 54}T${w} ${h - 66}V${h}H0Z`} fill={F.far} />
      <G transform={fit}>
      {/* A palm beside it. */}
      <Path d={`M${px} ${base}Q${px + 6} ${base - 28} ${px - 2} ${base - 50}`} stroke={F.house} strokeWidth={3} fill="none" strokeLinecap="round" />
      <Path d={`M${px - 2} ${base - 50}q-16 -8 -16 8q6 -10 16 -8Zm0 0q-2 -18 14 -16q-10 6 -14 16Zm0 0q16 -6 20 10q-10 -8 -20 -10Z`} fill={F.house} />
      {/* The school house. */}
      <Rect x={hx + 10} y={wallTop} width={hw - 20} height={wallH} fill={F.house} />
      <Path d={`M${hx} ${wallTop + 2}L${cx} ${peakY}L${hx + hw} ${wallTop + 2}Z`} fill={F.roof} />
      <Rect x={hx + 24} y={wallTop + 12} width={16} height={16} rx={2} fill={F.window} />
      <Rect x={hx + hw - 40} y={wallTop + 12} width={16} height={16} rx={2} fill={F.window} />
      <Path d={`M${cx - 9} ${base}V${base - 20}A9 9 0 0 1 ${cx + 9} ${base - 20}V${base}Z`} fill={F.cut} />
      <Path d={`M${cx} ${peakY}V${poleTop}`} stroke={F.roof} strokeWidth={2} strokeLinecap="round" />
      <Path d={`M${cx} ${poleTop}L${cx + 15} ${poleTop + 5}L${cx} ${poleTop + 10}Z`} fill={F.terracotta} />
      </G>
      {/* Near hill in front. */}
      <Path d={`M0 ${h - 14}Q${w * 0.35} ${h - 30} ${w * 0.6} ${h - 22}T${w} ${h - 24}V${h}H0Z`} fill={F.near} />
    </Svg>
  );
}
