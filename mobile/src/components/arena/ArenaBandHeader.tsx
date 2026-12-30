/**
 * ArenaBandHeader — the premium header of an Arène pushed screen (Ted, TF
 * build 66, 2026-12-29: "headers not premium", "Tournois entre amis: not sure
 * what it is"). The Arène's navy band (the same #142440 as Compétitions), run
 * up under the status bar:
 *
 *   R7: SubpageHeader's navy tone — the SAME 50pt bar, 44pt back arrow, 22pt
 *   title inline beside it (SUBPAGE_TITLE), one 13pt purpose line under the
 *   title, the 20pt gutter. Only the colour differs (the Arène identity).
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
import { SUBPAGE_GUTTER, SUBPAGE_TITLE } from '../ui/SubpageHeader';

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
  void art; // R7: the band is SubpageHeader's navy twin (same 50pt bar, 22pt title, 20 gutter); no art disc.
  return (
    <View testID={testID} style={[{ backgroundColor: ARENA_BAND.navy, paddingTop: insets.top + 6, marginTop: hostPadsTop ? -insets.top : 0, paddingBottom: children ? 16 : 12, overflow: 'hidden' }, style]}>
      <BandArcs />
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 50, gap: 4, marginLeft: SUBPAGE_GUTTER - (onBack ? 12 : 0), marginRight: SUBPAGE_GUTTER - (right ? 12 : 0) }}>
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
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text accessibilityRole="header" numberOfLines={2} maxFontSizeMultiplier={1.3} style={{ fontFamily: fonts.heading, fontSize: SUBPAGE_TITLE.size, lineHeight: SUBPAGE_TITLE.lineHeight, letterSpacing: SUBPAGE_TITLE.tracking, color: ARENA_BAND.text }}>
            {title}
          </Text>
          {line ? (
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} maxFontSizeMultiplier={1.3} style={{ marginTop: 1, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: ARENA_BAND.soft }}>
              {line}
            </Text>
          ) : null}
        </View>
        {right}
      </View>
      {children ? <View style={{ paddingHorizontal: SUBPAGE_GUTTER, marginTop: 14 }}>{children}</View> : null}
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
