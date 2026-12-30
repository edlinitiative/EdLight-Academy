/**
 * ArenaBandHeader — the premium header of an Arène pushed screen (Ted, TF
 * build 66, 2026-12-29: "headers not premium", "Tournois entre amis: not sure
 * what it is"). The Arène's navy band (the same #142440 as Compétitions), run
 * up under the status bar:
 *
 *   row     44pt white back arrow, optional right slot
 *   title   26 white heading + ONE short purpose line (lavender, ≤ 1 line)
 *   art     the mode's own motif at 64 on a lighter-navy disc, right
 *
 * Filled, never outlined (item 3). Fixed in place: hosts render it OUTSIDE
 * their scroll view, so it never slides away (item 7). The host screen must
 * not pad the top safe area itself (ArenaScreen edges={[]}), or pass hostPadsTop.
 * Light status-bar content while focused.
 */
import React, { useCallback } from 'react';
import { Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { setStatusBarStyle } from 'expo-status-bar';
import { ArrowLeft } from 'lucide-react-native';
import Svg, { Circle } from 'react-native-svg';
import PressableScale from '../ui/PressableScale';
import AppIcon from '../ui/Icon';
import { fonts, useTheme } from '../../theme/theme';
import { gameMotif } from '../games/gameArt';

/** The Arène band palette (kept in sync with ArenaCompetitions' BAND). */
export const ARENA_BAND = {
  navy: '#142440',
  raised: '#1E3358', // a filled tile on the band (never a translucent fill under a line)
  well: '#0F1D36', // an inset well (input) on the band
  glow: '#22375E',
  text: '#FFFFFF',
  soft: '#C9D3F0',
  gold: '#E5B450',
  cobalt: '#3D7BF2',
} as const;

const SIDE = 20;

/** Light status bar while a band screen is focused (after the host's own effect). */
export function useBandStatusBar() {
  const { isDark } = useTheme();
  useFocusEffect(
    useCallback(() => {
      const id = setTimeout(() => setStatusBarStyle('light', true), 0);
      return () => { clearTimeout(id); setStatusBarStyle(isDark ? 'light' : 'dark', true); };
    }, [isDark]),
  );
}

export default function ArenaBandHeader({
  title, line, art, onBack, backLabel, right, children, style, testID, hostPadsTop = false,
}: {
  /** The host already pads the top safe area (a SafeAreaView edges top): the band pulls itself up under the status bar. */
  hostPadsTop?: boolean;
  title: string;
  /** One short purpose line (keep it to one line: ~40 characters). */
  line?: string | null;
  /** A GAME_ART key ('arena-duel', 'arena-room'…) drawn bare on the glow disc. */
  art?: string | null;
  onBack?: () => void;
  backLabel: string;
  right?: React.ReactNode;
  /** Optional content inside the band, under the title (a segmented control, a code field). */
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const insets = useSafeAreaInsets();
  useBandStatusBar();
  const Art = art ? gameMotif(art) : null;
  return (
    <View testID={testID} style={[{ backgroundColor: ARENA_BAND.navy, paddingTop: insets.top, marginTop: hostPadsTop ? -insets.top : 0, paddingBottom: 20, overflow: 'hidden' }, style]}>
      <BandArcs />
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingHorizontal: SIDE - 12 }}>
        {onBack ? (
          <PressableScale
            onPress={onBack}
            pressedScale={0.94}
            accessibilityRole="button"
            accessibilityLabel={backLabel}
            hitSlop={4}
            style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
          >
            <AppIcon as={ArrowLeft} color={ARENA_BAND.text} size="lg" />
          </PressableScale>
        ) : null}
        <View style={{ flex: 1 }} />
        {right}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: SIDE, marginTop: 4 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text accessibilityRole="header" numberOfLines={2} maxFontSizeMultiplier={1.3} style={{ fontFamily: fonts.heading, fontSize: 26, lineHeight: 31, letterSpacing: -0.6, color: ARENA_BAND.text }}>
            {title}
          </Text>
          {line ? (
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} maxFontSizeMultiplier={1.3} style={{ marginTop: 6, fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: ARENA_BAND.soft }}>
              {line}
            </Text>
          ) : null}
        </View>
        {Art ? (
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: 76, height: 76, borderRadius: 38, backgroundColor: ARENA_BAND.glow, alignItems: 'center', justifyContent: 'center' }}>
            <Art size={56} scheme="dark" bare />
          </View>
        ) : null}
      </View>
      {children ? <View style={{ paddingHorizontal: SIDE, marginTop: 18 }}>{children}</View> : null}
    </View>
  );
}

/** The band's quiet pattern: faint stadium arcs on the right (flat strokes). */
function BandArcs() {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', right: -150, top: -40, width: 300, height: 300 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={300} height={300}>
        {[44, 76, 108, 140].map((r, i) => (
          <Circle key={r} cx={150} cy={150} r={r} stroke="#FFFFFF" strokeOpacity={0.05 - i * 0.01} strokeWidth={12} fill="none" />
        ))}
      </Svg>
    </View>
  );
}
