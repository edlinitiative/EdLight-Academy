/**
 * Shared frame + construction kit for every illustration.
 *
 * Two parents (P4 R1, 2026-12-28):
 *  - the design pack's FRAME: a pastel ground, a soft disc behind the motif,
 *    two small "+" marks (64pt and up only);
 *  - EdLight Code's CONSTRUCTION (~/code/src/components/art/ArtKit.tsx,
 *    CoverPattern.tsx): flat shapes, one crisp outline on every drawn object,
 *    a hard offset (no blur) under the 1-3 hero shapes only, backing shapes
 *    flat with no outline, white/paper highlights, gold only as the small
 *    goal / done accent, whole-number coordinates.
 * Colour direction from Ted's handoff (design-system.html): subject accents
 * from theme/subjectAccent, gold and terracotta as the two warm notes.
 *
 * STYLE SPEC. Every motif follows all of it:
 *  1. Motif canvas 130x130, centre (65,65). Keep the motif inside 14..116
 *     (an 11% inset) except ground planes, which may run to the visible edge
 *     (`k.x0`..`k.x1`, down to `k.y1`), so covers extend them full width.
 *  2. Outline: `k.o` units = one weight per rendered size (1.5pt at 44,
 *     2pt at 64, 2.75pt at 96), in `ink`. Hero offset `k.sh` = 1.5 x outline,
 *     down-right, in `shadow`.
 *  3. Hero shapes (`hero: true`) are paper / deep / gold with outline + offset;
 *     backing shapes are soft / mid / half / strong washes, flat, no outline.
 *  4. Flat: no gradients, glows or sparkles (the Arène trophy's star is the
 *     one star); no letters or text glyphs; no faces.
 *  5. One idea per name, readable at 40pt, no two motifs share a silhouette.
 *
 * Covers are RECOMPOSED, not cropped: the motif is scaled into the box and the
 * width is filled with Code's backing vocabulary (a half-disc on the bottom
 * edge, a dot field, the soft disc), varied per name.
 */
import React from 'react';
import { View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import type { ColorScheme } from '../../theme/theme';
import { useIllustrationPalette, type IllustrationPalette, type IllustrationTone } from './palette';

export type IllustrationProps = {
  /** Rendered width and height in points (a square). Default 64. */
  size?: number;
  /** Cover box: a width x height composition instead of a square tile. */
  width?: number;
  height?: number;
  /** Accent to draw in; each motif has its own default. */
  tone?: IllustrationTone;
  /** Force a scheme instead of following the app theme. */
  scheme?: ColorScheme;
  /** Drop the frame (disc, marks, cover backing): the motif alone. */
  bare?: boolean;
  /** Legacy, ignored. */
  halo?: boolean;
  /** Drawn as a cover composition (IllustrationCover). */
  cover?: boolean;
  testID?: string;
};

type ShapeOpt = { fill?: string; hero?: boolean; line?: boolean; t?: string; r?: number };
type LineOpt = { c?: string; w?: number; cap?: 'round' | 'butt' | 'square'; dash?: boolean };

/** The drawing kit handed to every motif. */
export type Kit = {
  p: IllustrationPalette;
  /** Outline width in motif units. */
  o: number;
  /** Hero offset in motif units. */
  sh: number;
  /** Visible extent of the box in motif units (ground planes run to these). */
  x0: number;
  x1: number;
  y1: number;
  cover: boolean;
  rr(x: number, y: number, w: number, h: number, opt?: ShapeOpt): React.ReactElement;
  ci(cx: number, cy: number, r: number, opt?: ShapeOpt): React.ReactElement;
  el(cx: number, cy: number, rx: number, ry: number, opt?: ShapeOpt): React.ReactElement;
  pa(d: string, opt?: ShapeOpt): React.ReactElement;
  /** A stroked line; `w` is a multiple of the outline weight (default 1). */
  ln(d: string, opt?: LineOpt): React.ReactElement;
};

export type IllustrationComponent = React.FC<IllustrationProps> & {
  illustrationName: string;
  defaultTone: IllustrationTone;
};

export const MOTIF = 130;

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Outline weight in points for a motif drawn `pt` points tall. */
export function outlinePt(pt: number): number {
  return Math.max(1.5, Math.min(2.75, pt / 32));
}

function hashName(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function ellipseD(cx: number, cy: number, rx: number, ry: number) {
  return `M${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}Z`;
}

export function makeKit(p: IllustrationPalette, o: number, ext: { x0: number; x1: number; y1: number }, cover: boolean): Kit {
  const sh = r2(o * 1.5);
  const line = (on?: boolean) => (on ? { stroke: p.ink, strokeWidth: o, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const } : {});
  const wrap = (shadow: React.ReactNode, body: React.ReactNode, t?: string) => (
    <G>
      {shadow ? <G transform={`translate(${sh} ${sh})`}><G transform={t}>{shadow}</G></G> : null}
      <G transform={t}>{body}</G>
    </G>
  );
  return {
    p, o, sh, cover, ...ext,
    rr: (x, y, w, h, { fill = p.paper, hero, line: l, t, r = 6 } = {}) =>
      wrap(
        hero ? <Rect x={x} y={y} width={w} height={h} rx={r} fill={p.shadow} /> : null,
        <Rect x={x} y={y} width={w} height={h} rx={r} fill={fill} {...line(l || hero)} />,
        t,
      ),
    ci: (cx, cy, r, { fill = p.paper, hero, line: l } = {}) =>
      wrap(hero ? <Circle cx={cx} cy={cy} r={r} fill={p.shadow} /> : null, <Circle cx={cx} cy={cy} r={r} fill={fill} {...line(l || hero)} />),
    el: (cx, cy, rx, ry, { fill = p.paper, hero, line: l, t } = {}) =>
      wrap(
        hero ? <Path d={ellipseD(cx, cy, rx, ry)} fill={p.shadow} /> : null,
        <Path d={ellipseD(cx, cy, rx, ry)} fill={fill} {...line(l || hero)} />,
        t,
      ),
    pa: (d, { fill = p.paper, hero, line: l, t } = {}) =>
      wrap(hero ? <Path d={d} fill={p.shadow} /> : null, <Path d={d} fill={fill} {...line(l || hero)} />, t),
    ln: (d, { c = p.ink, w = 1, cap = 'round', dash } = {}) => (
      <Path
        d={d}
        fill="none"
        stroke={c}
        strokeWidth={r2(o * w)}
        strokeLinecap={cap}
        strokeLinejoin="round"
        strokeDasharray={dash ? `${r2(o * w * 1.2)} ${r2(o * w * 2.2)}` : undefined}
      />
    ),
  };
}

/** A small "+" mark. */
function plus(x: number, y: number, arm: number, w: number, c: string, key: number) {
  return <Path key={key} d={`M${r2(x - arm)} ${r2(y)}h${r2(arm * 2)}M${r2(x)} ${r2(y - arm)}v${r2(arm * 2)}`} fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" />;
}

export function defineIllustration(
  name: string,
  defaultTone: IllustrationTone,
  draw: (k: Kit) => React.ReactNode,
): IllustrationComponent {
  const C = ({ size = 64, width, height, tone, scheme, bare = false, cover = false, testID }: IllustrationProps) => {
    const p = useIllustrationPalette(tone ?? defaultTone, scheme);
    const w = width ?? size;
    const h = height ?? size;
    const isCover = cover || Math.abs(w - h) > 0.5;
    let body: React.ReactNode;
    let viewBox: string;
    if (!isCover) {
      const o = r2(outlinePt(w) * (MOTIF / w));
      const k = makeKit(p, o, { x0: 0, x1: MOTIF, y1: MOTIF }, false);
      const marks = !bare && w >= 64;
      viewBox = `0 0 ${MOTIF} ${MOTIF}`;
      body = (
        <>
          {bare ? null : <Circle cx={65} cy={65} r={54} fill={p.halo} />}
          {draw(k)}
          {marks ? <G>{[plus(13, 15, 4, r2(o * 0.7), p.strong, 0), plus(118, 112, 4, r2(o * 0.7), p.strong, 1)]}</G> : null}
        </>
      );
    } else {
      // Cover: 130 units tall, as wide as the box; the motif scaled in.
      const CW = r2((MOTIF * w) / h);
      const ratio = w / h;
      const sc = ratio > 1.5 ? 0.84 : ratio > 1.15 ? 0.8 : 0.74;
      const tx = (CW - MOTIF * sc) / 2;
      const ty = (MOTIF - MOTIF * sc) / 2 + 3;
      const upp = MOTIF / (h * sc); // motif units per point
      const o = r2(outlinePt(h * sc) * upp);
      const k = makeKit(p, o, { x0: -tx / sc, x1: (CW - tx) / sc, y1: (MOTIF - ty) / sc }, true);
      const hh = hashName(name);
      const left = (hh & 1) === 0; // which side gets the half-disc
      const discX = left ? CW * 0.12 : CW * 0.88;
      const dotsX = left ? CW - 14 - 3 * 9 : 14;
      const dots: React.ReactNode[] = [];
      if (ratio > 1.15) {
        for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) dots.push(<Circle key={`${i}-${j}`} cx={r2(dotsX + i * 9)} cy={16 + j * 9} r={1.8} fill={p.half} />);
      }
      const mw = r2(((outlinePt(h) * MOTIF) / h) * 0.7);
      viewBox = `0 0 ${CW} ${MOTIF}`;
      body = (
        <>
          {bare ? null : (
            <G>
              <Path d={`M${r2(discX - 40)} 130A40 40 0 0 1 ${r2(discX + 40)} 130Z`} fill={p.soft} />
              <Circle cx={r2(CW / 2)} cy={68} r={58} fill={p.halo} />
              {dots}
              {[plus(left ? CW * 0.1 : CW * 0.9, 20, 4, mw, p.strong, 0), plus(left ? CW * 0.92 : CW * 0.08, 110, 3.5, mw, p.strong, 1)]}
            </G>
          )}
          <G transform={`translate(${r2(tx)} ${r2(ty)}) scale(${sc})`}>{draw(k)}</G>
        </>
      );
    }
    return (
      <View
        testID={testID ?? `illustration-${name}`}
        style={{ width: w, height: h }}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        pointerEvents="none"
      >
        <Svg width={w} height={h} viewBox={viewBox}>
          {body}
        </Svg>
      </View>
    );
  };
  C.displayName = `Illustration(${name})`;
  const out = C as IllustrationComponent;
  out.illustrationName = name;
  out.defaultTone = defaultTone;
  return out;
}
