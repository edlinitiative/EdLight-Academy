/**
 * Readiness charts for Ma préparation (Ted, 2026-12-28), drawn with
 * react-native-svg (no chart library):
 *
 *   ReadinessChart  ~160pt line chart: ink line over a soft gradient, a
 *                   dashed "Objectif" line, 3–4 grey date ticks, and the last
 *                   point marked with its value. Y is always 0–100.
 *   Sparkline       60×20 trend line for a subject row.
 *
 * X follows time, so a gap between attempts reads as a gap.
 */
import React from 'react';
import { View, Text } from 'react-native';
import Svg, { Path, Line, Circle, Defs, LinearGradient, Stop } from 'react-native-svg';
import { useTheme, fonts } from '../../theme/theme';
import type { HistoryPoint } from '../../utils/examReadinessHistory';

const MONTHS_FR = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const MONTHS_HT = ['jan', 'fev', 'mas', 'avr', 'me', 'jen', 'jiy', 'out', 'sep', 'okt', 'nov', 'des'];
export function shortDate(t: number, ht = false): string {
  const d = new Date(t);
  return `${d.getDate()} ${(ht ? MONTHS_HT : MONTHS_FR)[d.getMonth()]}`;
}

/** Screen coordinates of the series inside a w×h box (y 0–100, top padding pt). */
export function chartCoords(points: HistoryPoint[], w: number, h: number, pad = { l: 0, r: 0, t: 0, b: 0 }) {
  if (points.length === 0) return [] as { x: number; y: number }[];
  const t0 = points[0].t;
  const span = points[points.length - 1].t - t0;
  const iw = Math.max(1, w - pad.l - pad.r);
  const ih = Math.max(1, h - pad.t - pad.b);
  return points.map((p, i) => ({
    x: pad.l + (span > 0 ? ((p.t - t0) / span) * iw : points.length > 1 ? (i / (points.length - 1)) * iw : iw),
    y: pad.t + (1 - Math.max(0, Math.min(100, p.value)) / 100) * ih,
  }));
}

const pathOf = (pts: { x: number; y: number }[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

export function ReadinessChart({ points, target = 80, height = 160, ht = false, accessibilityLabel }: {
  points: HistoryPoint[]; target?: number; height?: number; ht?: boolean; accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  const [w, setW] = React.useState(0);
  const TICKS_H = 20;
  const h = height - TICKS_H;
  const pad = { l: 2, r: 34, t: 12, b: 6 };
  const pts = w ? chartCoords(points, w, h, pad) : [];
  const last = pts[pts.length - 1];
  const targetY = pad.t + (1 - target / 100) * (h - pad.t - pad.b);
  const line = pathOf(pts);
  const area = pts.length ? `${line} L${last.x.toFixed(1)} ${h - pad.b} L${pts[0].x.toFixed(1)} ${h - pad.b} Z` : '';

  // 3–4 date ticks spread over the span (first, last and evenly between).
  const tickCount = Math.min(4, Math.max(2, points.length));
  const ticks = points.length >= 2 && w
    ? Array.from({ length: tickCount }, (_, i) => {
      const t = points[0].t + ((points[points.length - 1].t - points[0].t) * i) / (tickCount - 1);
      const x = pad.l + ((w - pad.l - pad.r) * i) / (tickCount - 1);
      return { t, x };
    })
    : [];

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel} style={{ height }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {w ? (
        <Svg width={w} height={h}>
          <Defs>
            <LinearGradient id="rfill" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={colors.azure} stopOpacity={0.18} />
              <Stop offset="1" stopColor={colors.azure} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          {/* Baseline and the dashed goal */}
          <Line x1={pad.l} x2={w - pad.r} y1={h - pad.b} y2={h - pad.b} stroke={colors.border} strokeWidth={1} />
          <Line x1={pad.l} x2={w - pad.r} y1={targetY} y2={targetY} stroke={colors.muted} strokeWidth={1} strokeDasharray="4 4" />
          {area ? <Path d={area} fill="url(#rfill)" /> : null}
          {line ? <Path d={line} stroke={colors.azure} strokeWidth={2.5} fill="none" strokeLinejoin="round" strokeLinecap="round" /> : null}
          {last ? <Circle cx={last.x} cy={last.y} r={5} fill={colors.bg} stroke={colors.azure} strokeWidth={2.5} /> : null}
        </Svg>
      ) : null}
      {/* Labels as native Text (crisp, themed fonts) over the svg. */}
      {w ? (
        <>
          <Text style={{ position: 'absolute', right: 0, top: targetY - 9, width: 30, textAlign: 'right', fontFamily: fonts.regular, fontSize: 13, color: colors.muted }}>{target}</Text>
          {last ? (
            <Text style={{ position: 'absolute', left: Math.min(last.x + 8, w - 34), top: Math.max(0, last.y - 24), fontFamily: fonts.numeral, fontSize: 15, color: colors.ink, fontVariant: ['tabular-nums'] }}>
              {points[points.length - 1].value}
            </Text>
          ) : null}
          {ticks.map((tk, i) => (
            <Text key={i} style={{ position: 'absolute', top: h + 4, left: i === 0 ? tk.x : undefined, right: i === ticks.length - 1 ? pad.r : undefined, ...(i > 0 && i < ticks.length - 1 ? { left: tk.x - 24, width: 48, textAlign: 'center' as const } : {}), fontFamily: fonts.regular, fontSize: 13, color: colors.muted }}>
              {shortDate(tk.t, ht)}
            </Text>
          ))}
        </>
      ) : null}
    </View>
  );
}

export function Sparkline({ points, width = 60, height = 20 }: { points: HistoryPoint[]; width?: number; height?: number }) {
  const { colors } = useTheme();
  if (points.length < 2) return <View style={{ width, height }} />;
  const pts = chartCoords(points, width, height, { l: 1, r: 3, t: 3, b: 3 });
  const last = pts[pts.length - 1];
  return (
    <Svg width={width} height={height} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Path d={pathOf(pts)} stroke={colors.azure} strokeWidth={1.5} fill="none" strokeLinejoin="round" strokeLinecap="round" />
      <Circle cx={last.x} cy={last.y} r={2} fill={colors.azure} />
    </Svg>
  );
}
