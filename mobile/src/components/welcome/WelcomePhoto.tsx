/**
 * The Bienvenue backdrop: a photograph of EdLight's own students at the top of
 * the screen, fading into the page just above the words (Ted, 2026-12-30: "real
 * pictures like tikra and tikem in their login sheet"). It drifts slowly and
 * cross-fades as the questions change; Reduce Motion holds it still.
 * Both are bundled, so the first launch works offline.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Image, StyleSheet, View, useWindowDimensions, type ImageSourcePropType } from 'react-native';
import Animated, {
  Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '../../theme/theme';
import { useReduceMotion } from '../../utils/motion';

type Scene = 'bienvenue' | 'langue' | 'classe' | 'serie' | 'resume';

const ANSANM: ImageSourcePropType = require('../../../assets/welcome/ansanm.jpg');
const SOURI: ImageSourcePropType = require('../../../assets/welcome/souri.jpg');
const EXPOZE: ImageSourcePropType = require('../../../assets/welcome/expoze.jpg');

const SCENES: Record<Scene, ImageSourcePropType> = {
  bienvenue: ANSANM, langue: EXPOZE, classe: EXPOZE, serie: SOURI, resume: ANSANM,
};

/** The tallest the photo gets, as a share of the screen. */
export const PHOTO_MAX = 0.7;
const FADE_MS = 420;

/**
 * One photograph. It keeps a fixed size and is clipped by the band, so a band
 * that grows or shrinks never re-crops the faces.
 */
function Frame({ source, height, first }: { source: ImageSourcePropType; height: number; first: boolean }) {
  const reduce = useReduceMotion();
  const o = useSharedValue(reduce || first ? 1 : 0);
  const s = useSharedValue(1);
  useEffect(() => {
    if (reduce) { o.value = 1; s.value = 1; return; }
    o.value = withTiming(1, { duration: FADE_MS });
    s.value = withTiming(1.06, { duration: 14000, easing: Easing.out(Easing.quad) });
  }, [reduce, o, s]);
  const anim = useAnimatedStyle(() => ({ opacity: o.value, transform: [{ scale: s.value }] }));
  return (
    <Animated.View style={[{ position: 'absolute', top: 0, left: 0, right: 0, height }, anim]}>
      <Image source={source} resizeMode="cover" style={{ width: '100%', height: '100%' }} accessibilityIgnoresInvertColors />
    </Animated.View>
  );
}

/**
 * @param end where the photo has fully become the page: just above the title.
 * @param head the bottom of the header, which stays readable on a dark scrim.
 * @param measured `end` comes from a real layout, not the first-frame guess.
 */
/** Bienvenue sits on a dark navy canvas, like the Tikèm and Tikra sign-in (Ted, 2026-12-30). */
export const WELCOME_NAVY = '#0C142B';

export default function WelcomePhoto({ scene, end, head, measured }: { scene: Scene; end: number; head: number; measured: boolean }) {
  const { colors, isDark } = useTheme();
  const reduce = useReduceMotion();
  const { height } = useWindowDimensions();
  const source = SCENES[scene];

  // The old photo stays underneath until the new one has faded in over it.
  const [layers, setLayers] = useState([{ id: 0, source }]);
  const top = layers[layers.length - 1];
  if (top.source !== source) setLayers([top, { id: top.id + 1, source }]);
  useEffect(() => {
    if (layers.length < 2) return undefined;
    const done = setTimeout(() => setLayers((l) => l.slice(-1)), FADE_MS + 60);
    return () => clearTimeout(done);
  }, [layers]);

  const band = useSharedValue(end);
  // The first measured height is set outright; only later changes glide.
  const settled = useRef(false);
  useEffect(() => {
    band.value = reduce || !settled.current ? end : withTiming(end, { duration: 320, easing: Easing.out(Easing.cubic) });
    if (measured) settled.current = true;
  }, [end, measured, reduce, band]);
  const bandStyle = useAnimatedStyle(() => ({ height: band.value }));

  const scrim = head + 72;
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[{ position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' }, bandStyle]}
    >
      {layers.map((l) => (
        <Frame key={l.id} source={l.source} height={Math.round(height * PHOTO_MAX)} first={l.id === 0} />
      ))}
      {/* Dark at the top for the clock and controls, whatever the band's height. */}
      <LinearGradient
        colors={['rgba(8,12,24,0.72)', 'rgba(8,12,24,0.5)', 'rgba(8,12,24,0)']}
        locations={[0, head / scrim, 1]}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, height: scrim }}
      />
      {/* Into the page, over a fixed distance. Drawn last so it wins on short bands. */}
      <LinearGradient
        colors={scene === 'bienvenue' ? [`${WELCOME_NAVY}00`, `${WELCOME_NAVY}B3`, WELCOME_NAVY] : [`${colors.bg}00`, colors.bg]}
        locations={scene === 'bienvenue' ? [0, 0.55, 1] : [0, 1]}
        style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: scene === 'bienvenue' ? end * 0.45 : Math.min(isDark ? 170 : 116, end * 0.5) }}
      />
    </Animated.View>
  );
}

/** Answers arrive one after another. */
export function Rise({ index, children, style }: { index: number; children: React.ReactNode; style?: object }) {
  const reduce = useReduceMotion();
  const v = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    v.value = reduce ? 1 : withDelay(80 + index * 55, withTiming(1, { duration: 260, easing: Easing.out(Easing.cubic) }));
  }, [index, reduce, v]);
  const anim = useAnimatedStyle(() => ({ opacity: v.value, transform: [{ translateY: (1 - v.value) * 14 }] }));
  return <Animated.View style={[style, anim]}>{children}</Animated.View>;
}
