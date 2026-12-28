import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Image, Animated, Easing, StyleSheet, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path, Line, Circle } from 'react-native-svg';
import { fonts } from '../../theme/theme';
import { useReduceMotion } from '../../utils/motion';

const LOGO = require('../../../assets/logo.png');
const AnimatedPath = Animated.createAnimatedComponent(Path);

/** Visible height of the sign-in band below the status bar (the brief caps it at ~220). */
export const BAND_HEIGHT = 184;
const CURVE_LENGTH = 720; // generous upper bound of the parabola's length, for the draw-on

/**
 * EdLight's brand moment: an ink-blue chalkboard. Faint ruled grid, two chalk
 * axes and a parabola that draws itself once on open (the lessons are taught
 * on a chalkboard), with the EdLight bulb and the name at its foot. Drawn in
 * code: no network, crisp at any size, works offline on first launch.
 *
 * Full-bleed at the top of the sign-in screen (topInset = the status bar), or
 * a compact inset block (height ~100, a radius via style) for the guest Profil.
 */
export default function AuthBrandBand({
  topInset = 0,
  height = BAND_HEIGHT,
  isDark,
  style,
}: {
  topInset?: number;
  height?: number;
  isDark: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const window = useWindowDimensions();
  const [width, setWidth] = useState(window.width);
  const reduce = useReduceMotion();
  const h = height + topInset;
  const compact = height < 140;
  const draw = useRef(new Animated.Value(reduce ? 0 : CURVE_LENGTH)).current;
  const rise = useRef(new Animated.Value(reduce ? 1 : 0)).current;

  useEffect(() => {
    if (reduce) return;
    Animated.parallel([
      Animated.timing(draw, { toValue: 0, duration: 1100, delay: 150, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
      Animated.timing(rise, { toValue: 1, duration: 450, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start();
  }, [reduce, draw, rise]);

  // Chalk geometry, laid out against the band's own size.
  const ox = Math.round(width * 0.58); // y axis
  const oy = topInset + Math.round(height * 0.72); // x axis
  const top = topInset + (compact ? 8 : 14); // where the curve's arms end
  const grid = compact ? 20 : 24;
  const cols = Math.ceil(width / grid);
  const rows = Math.ceil(h / grid);
  const vx = ox + (compact ? 48 : 64);
  const vy = oy + Math.round(height * 0.12); // the vertex sits just under the x axis
  const left = ox - (compact ? 70 : 92);
  const right = Math.min(width - 12, vx + (compact ? 120 : 156));
  // Equal end heights put the quadratic's lowest point at t = 0.5, y = vy.
  const curve = `M ${left} ${top} Q ${vx} ${2 * vy - top} ${right} ${top}`;
  const tick = compact ? 28 : 36;

  const ground = isDark ? '#0B2D66' : '#004AAD';
  const mark = compact ? 44 : 56;

  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[{ height: h, backgroundColor: ground, overflow: 'hidden' }, style]}
      accessible
      accessibilityLabel="EdLight Academy"
    >
      <Svg width={width} height={h} style={StyleSheet.absoluteFill} pointerEvents="none">
        {Array.from({ length: cols }, (_, i) => (
          <Line key={`c${i}`} x1={i * grid} y1={0} x2={i * grid} y2={h} stroke="#FFFFFF" strokeOpacity={0.05} strokeWidth={1} />
        ))}
        {Array.from({ length: rows }, (_, i) => (
          <Line key={`r${i}`} x1={0} y1={i * grid} x2={width} y2={i * grid} stroke="#FFFFFF" strokeOpacity={0.05} strokeWidth={1} />
        ))}
        {/* Chalk axes with a few ticks. */}
        <Line x1={ox - (compact ? 90 : 116)} y1={oy} x2={width} y2={oy} stroke="#FFFFFF" strokeOpacity={0.22} strokeWidth={1.5} strokeLinecap="round" />
        <Line x1={ox} y1={topInset + 6} x2={ox} y2={h} stroke="#FFFFFF" strokeOpacity={0.22} strokeWidth={1.5} strokeLinecap="round" />
        {[-2, -1, 1, 2, 3, 4].map((k) => (
          <Line key={`t${k}`} x1={ox + k * tick} y1={oy - 4} x2={ox + k * tick} y2={oy + 4} stroke="#FFFFFF" strokeOpacity={0.22} strokeWidth={1.5} strokeLinecap="round" />
        ))}
        <AnimatedPath
          d={curve}
          stroke="#FFFFFF"
          strokeOpacity={0.55}
          strokeWidth={compact ? 2 : 2.5}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${CURVE_LENGTH} ${CURVE_LENGTH}`}
          strokeDashoffset={draw as unknown as number}
        />
        <Circle cx={(left + 2 * vx + right) / 4} cy={vy} r={compact ? 3 : 3.5} fill="#FFFFFF" fillOpacity={0.7} />
      </Svg>

      <Animated.View
        style={{
          position: 'absolute', left: compact ? 16 : 20, bottom: compact ? 14 : 20, flexDirection: 'row', alignItems: 'center', gap: compact ? 8 : 10,
          opacity: rise, transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
        }}
      >
        <Image source={LOGO} style={{ width: mark, height: mark, tintColor: '#FFFFFF' }} accessible={false} />
        <View>
          <Text style={{ fontFamily: fonts.heading, fontSize: compact ? 22 : 28, lineHeight: compact ? 26 : 32, letterSpacing: compact ? -0.4 : -0.6, color: '#FFFFFF' }}>EdLight</Text>
          <Text style={{ fontFamily: fonts.medium, fontSize: compact ? 13 : 15, lineHeight: compact ? 16 : 18, color: 'rgba(255,255,255,0.78)' }}>Academy</Text>
        </View>
      </Animated.View>
    </View>
  );
}
