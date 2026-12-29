import React from 'react';
import { fonts } from '../../../../theme/theme';
import Svg, {
  Path, G, Rect, Circle, Defs, ClipPath, Text as SvgText,
} from 'react-native-svg';
import { crestSpec, type CrestSpec } from './crestSpec';
import { METALS } from './palette';
import { SHIELDS, DIVISIONS, CHARGES, BANNERS, BANNER_DIVISIONS, chargeCentre, type ShieldShape } from './geometry';

/**
 * School crests — a generative, FLAT crest system.
 *
 * Every school gets a crest derived from its name alone: a shield silhouette,
 * a field division, an original charge (book, torch, laurel, palm, lambi, mòn,
 * quill, rising sun, lamp, tanbou — never a star) and a curated colour pair.
 * Flat (premium pass, round 5): field, tone and charge only — no metal rim,
 * no bevel gradient, no highlight. The name is normalised first, so spellings
 * of one school share one crest. Nothing here reproduces a real school's
 * crest or the national arms.
 *
 * Two levels of detail, chosen by size:
 *   < 56px  silhouette, field, division, charge
 *   ≥ 56px  full — + ribbon with the school's initials, fine charge detail
 */
export interface SchoolColors { primary: string; secondary: string }

/** Two colours derived deterministically from a school's name (field, charge). */
export function schoolColors(name: string): SchoolColors {
  const { palette } = crestSpec(name);
  return { primary: palette.field, secondary: palette.charge };
}

export { crestSpec };

function useSvgId(prefix: string): string {
  const raw = React.useId();
  return `${prefix}${raw.replace(/[^a-zA-Z0-9_-]/g, '')}`;
}

function shade(hex: string, amount: number): string {
  // amount < 0 darkens toward ink, > 0 lightens toward white.
  const h = hex.replace('#', '');
  const ch = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  const target = amount < 0 ? [10, 18, 32] : [255, 255, 255];
  const a = Math.abs(amount);
  return `#${ch.map((c, i) => Math.round(c + (target[i] - c) * a).toString(16).padStart(2, '0')).join('')}`;
}

function ChargeMark({ spec, x, y, scale, detail }: {
  spec: CrestSpec; x: number; y: number; scale: number; detail: boolean;
}) {
  const art = CHARGES[spec.charge];
  const { charge, field } = spec.palette;
  return (
    <G transform={`translate(${x - 24 * scale} ${y - 24 * scale}) scale(${scale})`}>
      <Path d={art.body} fill={charge} />
      {art.strokes && <Path d={art.strokes} fill="none" stroke={charge} strokeWidth={2.4} strokeLinecap="round" />}
      {detail && art.cuts && (
        <Path d={art.cuts} fill="none" stroke={field} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
      )}
    </G>
  );
}

function CrestBody({ spec, size, ids }: { spec: CrestSpec; size: number; ids: Record<string, string> }) {
  const compact = size < 32;
  const full = size >= 56;
  const { field, tone, charge } = spec.palette;
  const shield = SHIELDS[spec.shape];
  const division = DIVISIONS[spec.division];
  const c = chargeCentre(spec.division, spec.shape);
  const ribbonShade = shade(charge, -0.28);
  const letters = spec.monogram.length;
  const fontSize = letters >= 4 ? 9.5 : letters === 3 ? 10.5 : 11.5;

  return (
    <>
      <G transform={full ? 'translate(8 1) scale(0.84)' : undefined}>
        <Path d={shield} fill={field} />
        <G clipPath={`url(#${ids.clip})`}>
          {spec.division === 'bordure' ? (
            <Path d={shield} fill="none" stroke={tone} strokeWidth={compact ? 0 : 18} />
          ) : division ? (
            <Path d={division} fill={tone} />
          ) : null}
          <ChargeMark
            spec={spec}
            x={compact ? 50 : c.x}
            y={compact ? (spec.shape === 'fronton' ? 54 : 48) : c.y}
            scale={compact ? 1.12 : 1}
            detail={full}
          />
        </G>
      </G>
      {full && (
        <G>
          <Path d="M15 79L3 81L8.5 87.5L3 94L15 92Z" fill={ribbonShade} />
          <Path d="M85 79L97 81L91.5 87.5L97 94L85 92Z" fill={ribbonShade} />
          <Path d="M12 77Q50 70 88 77V91Q50 84 12 91Z" fill={charge} />
          <SvgText
            x="50" y={84.3 + fontSize * 0.36} textAnchor="middle" fontSize={fontSize}
            fontFamily={fonts.headingBold} letterSpacing={0.4}
            fill={field}
          >
            {spec.monogram}
          </SvgText>
        </G>
      )}
    </>
  );
}

function BannerBody({ spec, size, ids }: { spec: CrestSpec; size: number; ids: Record<string, string> }) {
  const compact = size < 40;
  const { field, tone, charge } = spec.palette;
  const cloth = BANNERS[spec.bannerCut];
  const bannerDivision = BANNER_DIVISIONS[spec.division];
  const metal = METALS[spec.palette.metal][1];
  const letters = spec.monogram.length;
  const fontSize = letters >= 4 ? 13 : 15;
  return (
    <>
      <Path d={cloth} fill={field} />
      <G clipPath={`url(#${ids.clip})`}>
        {spec.division === 'bordure' ? (
          <Path d={cloth} fill="none" stroke={tone} strokeWidth={16} />
        ) : bannerDivision ? (
          <Path d={bannerDivision} fill={tone} />
        ) : null}
        <ChargeMark spec={spec} x={50} y={compact ? 64 : 54} scale={compact ? 1.4 : 1.12} detail={!compact} />
        {!compact && (
          <SvgText x="50" y="100" textAnchor="middle" fontSize={fontSize} fontFamily={fonts.headingBold} letterSpacing={0.4} fill={charge}>
            {spec.monogram}
          </SvgText>
        )}
      </G>
      {/* The rod and its finials — one flat metal colour. */}
      <Rect x="6" y="6" width="88" height="6" rx="3" fill={metal} />
      <Circle cx="6" cy="9" r="4.5" fill={metal} />
      <Circle cx="94" cy="9" r="4.5" fill={metal} />
    </>
  );
}

export default function SchoolCrest({ name, size = 48, variant = 'crest', title, shape }: {
  name: string; size?: number; variant?: 'crest' | 'banner'; title?: string;
  /** Force one silhouette (school lists use one shape so the column reads as one). */
  shape?: ShieldShape;
}) {
  const base0 = crestSpec(name);
  const spec = shape ? { ...base0, shape } : base0;
  const base = useSvgId('crest');
  const ids = { clip: `${base}c` };
  const banner = variant === 'banner';
  return (
    <Svg
      width={size}
      height={banner ? Math.round(size * 1.4) : size}
      viewBox={banner ? '0 0 100 140' : '0 0 100 100'}
      accessible={!!title}
      accessibilityRole={title ? 'image' : undefined}
      accessibilityLabel={title}
      importantForAccessibility={title ? 'yes' : 'no-hide-descendants'}
    >
      <Defs>
        <ClipPath id={ids.clip}><Path d={banner ? BANNERS[spec.bannerCut] : SHIELDS[spec.shape]} /></ClipPath>
      </Defs>
      {banner ? <BannerBody spec={spec} size={size} ids={ids} /> : <CrestBody spec={spec} size={size} ids={ids} />}
    </Svg>
  );
}
