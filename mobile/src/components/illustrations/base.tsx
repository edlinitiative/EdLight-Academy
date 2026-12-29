/**
 * Shared frame + construction kit for every illustration.
 *
 * Two parents (P4 R1, 2026-12-28):
 *  - the design pack's FRAME: a pastel ground, a soft disc behind the motif
 *    (no "+" marks: removed at every size on Ted's request, 2026-12-28);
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
  /** Drop the frame (disc, cover backing): the motif alone. */
  bare?: boolean;
  /** Legacy, ignored. */
  halo?: boolean;
  /** Drawn as a cover composition (IllustrationCover). */
  cover?: boolean;
  /** Cover only: a key (chapter, topic) that picks the composition (motif
   *  left or right of centre, backing side), so neighbouring covers differ. */
  seed?: string;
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

export function defineIllustration(
  name: string,
  defaultTone: IllustrationTone,
  draw: (k: Kit) => React.ReactNode,
): IllustrationComponent {
  const C = ({ size = 64, width, height, tone, scheme, bare = false, cover = false, seed, testID }: IllustrationProps) => {
    const p = useIllustrationPalette(tone ?? defaultTone, scheme);
    const w = width ?? size;
    const h = height ?? size;
    const isCover = cover || Math.abs(w - h) > 0.5;
    let body: React.ReactNode;
    let viewBox: string;
    if (!isCover) {
      const o = r2(outlinePt(w) * (MOTIF / w));
      const k = makeKit(p, o, { x0: 0, x1: MOTIF, y1: MOTIF }, false);
      viewBox = `0 0 ${MOTIF} ${MOTIF}`;
      body = (
        <>
          {bare ? null : <Circle cx={65} cy={65} r={54} fill={p.halo} />}
          {draw(k)}
        </>
      );
    } else {
      // Cover: 130 units tall, as wide as the box. Wide boxes are RECOMPOSED:
      // the motif at ~72% of the height, offset to 58% (or 42%, by seed) of
      // the width, its soft disc behind it, a ground band across the whole
      // width and a half-disc + dot field on the open side. Near-square boxes
      // keep the motif centred.
      const CW = r2((MOTIF * w) / h);
      const ratio = w / h;
      const wide = ratio > 1.15;
      const sc = ratio > 1.5 ? 0.72 : wide ? 0.74 : 0.74;
      const hh = hashName(seed ?? name);
      const right = wide ? (hh & 1) === 0 : true; // motif right of centre
      const cx = wide ? CW * (right ? 0.58 : 0.42) : CW / 2;
      const tx = cx - (MOTIF * sc) / 2;
      const ty = (MOTIF - MOTIF * sc) / 2 + 4;
      const upp = MOTIF / (h * sc); // motif units per point
      const o = r2(outlinePt(h * sc) * upp);
      const k = makeKit(p, o, { x0: -tx / sc, x1: (CW - tx) / sc, y1: (MOTIF - ty) / sc }, true);
      const openX = right ? CW * 0.16 : CW * 0.84; // the side the motif leaves open
      const dots: React.ReactNode[] = [];
      if (wide) {
        const dx0 = right ? 16 : CW - 16 - 3 * 9;
        for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) dots.push(<Circle key={`${i}-${j}`} cx={r2(dx0 + i * 9)} cy={18 + j * 9} r={1.8} fill={p.half} />);
      }
      viewBox = `0 0 ${CW} ${MOTIF}`;
      body = (
        <>
          {bare ? null : (
            <G>
              {wide ? <Path d={`M0 ${116}Q${r2(CW / 2)} ${104} ${CW} 116V130H0Z`} fill={p.halo} /> : null}
              {wide ? <Path d={`M${r2(openX - 34)} 130A34 34 0 0 1 ${r2(openX + 34)} 130Z`} fill={p.soft} /> : null}
              <Circle cx={r2(cx)} cy={68} r={56} fill={p.halo} />
              {dots}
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
