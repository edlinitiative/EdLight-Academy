/**
 * Game art — one illustrated cover per Academy game (Direction A, Ted
 * 2026-12-28: "can the games be more polished, visually appealing", pointing
 * at the EdLight Code app's games grid).
 *
 * The construction language is the Code app's game-art.tsx (itself the
 * website's ArtKit), ported, not copied: each game gets its own composition,
 * drawn on a 100×100 square so it frames as an app-icon tile.
 *
 *   - ground: the game's identity gradient (500 → 700, top-left to
 *     bottom-right)
 *   - secondary fills: cream, white, navy (the app's ink #0F1D33), DEEP (navy
 *     over the identity colour) and LIGHT (white over it)
 *   - a crisp 2-unit navy outline + a hard 3-unit navy offset shadow on 1 to 3
 *     hero shapes only; backing shapes stay flat
 *   - gold only as one small accent; whole-number coordinates
 *   - never stars (Ted's standing rule)
 *
 * This is the one place in the app where colourful art is allowed; the screen
 * around it stays quiet. Decorative: hidden from accessibility.
 */

import { memo, type ReactNode } from 'react';
import { CORNER } from '../../theme/theme';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

// ── Tokens ────────────────────────────────────────────────────────────────
const N = '#0F1D33';
const C = '#FFFDF8';
const W = '#FFFFFF';
const GOLD = '#FFD23F';
const DEEP = 'rgba(15,29,51,0.22)';
const DEEPER = 'rgba(15,29,51,0.38)';
const LIGHT = 'rgba(255,255,255,0.28)';
const LIGHTER = 'rgba(255,255,255,0.5)';
const SH = 3;

/** Identity gradients per game, from each game's registry colour (data/games). */
export const GAME_ART_GRADIENTS: Record<string, readonly [string, string]> = {
  trivia: ['#3B82F6', '#1D4ED8'], // blue
  'vrai-faux': ['#F26A45', '#C2410C'], // vermilion
  memoire: ['#8B5CF6', '#6D28D9'], // violet
  'mo-kache': ['#10B981', '#047857'], // emerald
  calcul: ['#FBBF24', '#D97706'], // amber
  suites: ['#06B6D4', '#0E7490'], // cyan
  daily: ['#F43F5E', '#BE123C'], // rose (Défi du jour)
  // Trivia themes (data/triviaData ids), from each theme's registry colour.
  maths_eclair: ['#3B6FE0', '#1E40AF'],
  chimie_symboles: ['#14A3C0', '#0E7490'],
  bio_corps: ['#2FAE5E', '#15803D'],
  anglais_vocab: ['#E8458E', '#BE185D'],
  capitals: ['#3D8BE8', '#0A55A8'],
  currencies: ['#22B35A', '#15803D'],
  flags: ['#EF4444', '#B91C1C'],
  histoire_haiti: ['#C0392B', '#8E1B1B'],
  geo_haiti: ['#12A0B8', '#0E6A80'],
  culture_haiti: ['#8B5CF6', '#6D28D9'],
  personnalites_haiti: ['#F59E0B', '#C2620A'],
  proverbes_haiti: ['#10B981', '#047857'],
  sciences: ['#3B82F6', '#1D4ED8'],
  symboles_haiti: ['#2B63E0', '#1E3A8A'],
  sport_haiti: ['#F97316', '#C2410C'],
  // Arène modes.
  'arena-quick': ['#2F6BFF', '#0B3FB8'],
  'arena-duel': ['#F2545B', '#B4232C'],
  'arena-room': ['#14B8A6', '#0F766E'],
  'arena-story': ['#F59E0B', '#B45309'],
  'arena-school': ['#10B981', '#047857'],
  'arena-activity': ['#0EA5E9', '#0369A1'],
  'arena-champ': ['#4F46E5', '#1E1B6B'],
  'arena-live': ['#EF4444', '#991B1B'],
};
const FALLBACK: readonly [string, string] = ['#64748B', '#334155'];

export function gameArtGradient(id: string): readonly [string, string] {
  return GAME_ART_GRADIENTS[id] ?? FALLBACK;
}

// ── Primitives ────────────────────────────────────────────────────────────
type Common = { fill?: string; hero?: boolean; line?: boolean; transform?: string };
const outline = (line?: boolean, hero?: boolean) =>
  line || hero ? { stroke: N, strokeWidth: 2, strokeLinejoin: 'round' as const } : {};

function Rr({ x, y, w, h, r = 6, fill = C, hero, line, transform }: Common & { x: number; y: number; w: number; h: number; r?: number }) {
  return (
    <G transform={transform}>
      {hero ? <Rect x={x + SH} y={y + SH} width={w} height={h} rx={r} fill={N} /> : null}
      <Rect x={x} y={y} width={w} height={h} rx={r} fill={fill} {...outline(line, hero)} />
    </G>
  );
}

function Pa({ d, fill = C, hero, line, transform }: Common & { d: string }) {
  return (
    <G transform={transform}>
      {hero ? <Path d={d} transform={`translate(${SH} ${SH})`} fill={N} /> : null}
      <Path d={d} fill={fill} {...outline(line, hero)} />
    </G>
  );
}

function Ln({ d, color = N, w = 2, cap = 'round', dash }: { d: string; color?: string; w?: number; cap?: 'round' | 'butt'; dash?: string }) {
  return <Path d={d} fill="none" stroke={color} strokeWidth={w} strokeLinecap={cap} strokeLinejoin="round" strokeDasharray={dash} />;
}

function Dots({ x, y, cols, rows, gap = 8, r = 1.5, fill = LIGHT }: { x: number; y: number; cols: number; rows: number; gap?: number; r?: number; fill?: string }) {
  const out: ReactNode[] = [];
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) out.push(<Circle key={`${i}-${j}`} cx={x + i * gap} cy={y + j * gap} r={r} fill={fill} />);
  return <G>{out}</G>;
}

/** A disc sitting on the bottom edge. */
const halfDisc = (cx: number, r: number) => `M${cx - r} 100 A${r} ${r} 0 0 1 ${cx + r} 100 Z`;

// ── Compositions (icon scale: one bold central glyph, quiet ground) ─────

/** Trivia: a lit bulb (gold core, navy filament) with rays. */
function Trivia() {
  const bulb = 'M50 14 C33 14 23 26 23 40 C23 50 29 56 33 61 C36 64 37 67 37 71 H63 C63 67 64 64 67 61 C71 56 77 50 77 40 C77 26 67 14 50 14 Z';
  return (
    <G>
      <Circle cx={50} cy={42} r={40} fill="none" stroke={LIGHT} strokeWidth={2} />
      <Ln d="M50 2 V6 M16 10 L19 13 M84 10 L81 13 M4 40 H8 M92 40 H96" color={LIGHTER} w={3} />
      <Pa d={bulb} hero />
      <Circle cx={50} cy={41} r={12} fill={GOLD} />
      <Ln d="M44 63 V52 C44 45 56 45 56 52 V63" w={3} />
      <Ln d="M31 37 C32 29 37 23 44 22" color={DEEP} w={3} />
      <Rr x={38} y={74} w={24} h={7} r={3} fill={N} />
      <Rr x={42} y={84} w={16} h={6} r={3} fill={N} />
    </G>
  );
}

/** Vrai ou Faux: one token split in two, a check on cream and a cross on navy. */
function VraiFaux() {
  return (
    <G>
      <Path d={halfDisc(50, 46)} fill={DEEP} />
      <G>
        <Rect x={21} y={21} width={64} height={64} rx={14} fill={N} />
        <Path d="M32 18 H50 V82 H32 A14 14 0 0 1 18 68 V32 A14 14 0 0 1 32 18 Z" fill={C} stroke={N} strokeWidth={2} strokeLinejoin="round" />
        <Path d="M50 18 H68 A14 14 0 0 1 82 32 V68 A14 14 0 0 1 68 82 H50 Z" fill={N} stroke={N} strokeWidth={2} strokeLinejoin="round" />
      </G>
      <Ln d="M25 50 L32 57 L43 43" w={5} />
      <Ln d="M59 43 L73 57 M73 43 L59 57" color={C} w={5} />
      <Rect x={58} y={68} width={16} height={4} rx={2} fill={GOLD} />
    </G>
  );
}

/** Mémoire: two cards, one turned up (gold mark), one face down. */
function Memoire() {
  return (
    <G>
      <Circle cx={50} cy={52} r={42} fill="none" stroke={LIGHT} strokeWidth={2} />
      <Rr x={14} y={24} w={36} h={50} r={7} hero transform="rotate(-9 32 49)" />
      <G transform="rotate(-9 32 49)">
        <Circle cx={32} cy={49} r={9} fill={GOLD} stroke={N} strokeWidth={2} />
      </G>
      <Rr x={50} y={24} w={36} h={50} r={7} fill={N} hero transform="rotate(9 68 49)" />
      <G transform="rotate(9 68 49)">
        <Path d="M68 37 L79 49 L68 61 L57 49 Z" fill={LIGHT} />
        <Circle cx={68} cy={49} r={3} fill={GOLD} />
      </G>
    </G>
  );
}

/** Mo Kaché: the hidden word lifted out of a letter grid (M, O, ?). */
function MoKache() {
  const empty: ReactNode[] = [];
  for (let i = 0; i < 4; i++) empty.push(<Rect key={i} x={12 + i * 20} y={14} width={16} height={16} rx={4} fill="none" stroke={LIGHTER} strokeWidth={2} />);
  return (
    <G>
      {empty}
      <Path d={halfDisc(50, 30)} fill={DEEP} />
      <Rr x={6} y={40} w={26} h={28} r={5} hero />
      <Ln d="M12 61 V47 L19 55 L26 47 V61" w={3.5} />
      <Rr x={37} y={40} w={26} h={28} r={5} hero />
      <Circle cx={50} cy={54} r={7} fill="none" stroke={N} strokeWidth={3.5} />
      <Rr x={68} y={40} w={26} h={28} r={5} fill={GOLD} hero />
      <Ln d="M76 50 a5 5 0 1 1 6 5 c-1 1 -1 2 -1 3" w={3.5} />
      <Circle cx={81} cy={63} r={2} fill={N} />
    </G>
  );
}

/** Calcul éclair: a calculator with a lightning bolt across its corner. */
function Calcul() {
  const keys: ReactNode[] = [];
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++)
      keys.push(<Rect key={`${i}-${j}`} x={23 + i * 12} y={45 + j * 12} width={9} height={9} rx={2} fill={i === 2 && j === 2 ? N : DEEP} />);
  return (
    <G>
      <Circle cx={80} cy={80} r={34} fill="none" stroke={LIGHT} strokeWidth={2} />
      <Rr x={16} y={14} w={46} h={72} r={8} hero />
      <Rect x={22} y={20} width={34} height={17} rx={4} fill={N} />
      <Rect x={42} y={27} width={10} height={4} rx={1} fill={GOLD} />
      {keys}
      <Pa d="M72 8 L52 46 H66 L59 82 L88 38 H73 L81 8 Z" fill={GOLD} hero />
    </G>
  );
}

/** Suites logiques: three rising bars, the fourth still to find. */
function Suites() {
  return (
    <G>
      <Path d={halfDisc(92, 20)} fill={DEEP} />
      <Ln d="M15 54 L35 41 L56 28 L80 14" color={LIGHTER} w={2.5} dash="3 5" />
      <Rr x={8} y={62} w={16} h={26} r={4} hero />
      <Rr x={29} y={48} w={16} h={40} r={4} hero />
      <Rr x={50} y={34} w={16} h={54} r={4} hero />
      <Rect x={72} y={28} width={16} height={60} rx={4} fill="none" stroke={LIGHTER} strokeWidth={2} strokeDasharray="4 4" />
      <Circle cx={80} cy={14} r={7} fill={GOLD} stroke={N} strokeWidth={2} />
    </G>
  );
}

/** Défi du jour: a target with a dart in the gold. */
function Daily() {
  return (
    <G>
      <Path d={halfDisc(18, 26)} fill={DEEP} />
      <Circle cx={51} cy={53} r={32} fill={N} />
      <Circle cx={48} cy={50} r={32} fill={C} stroke={N} strokeWidth={2} />
      <Circle cx={48} cy={50} r={21} fill={N} />
      <Circle cx={48} cy={50} r={13} fill={C} />
      <Circle cx={48} cy={50} r={6} fill={GOLD} stroke={N} strokeWidth={2} />
      <Ln d="M50 48 L84 14" w={4} />
      <Pa d="M78 10 L90 10 L90 22 L84 16 Z" fill={GOLD} line />
    </G>
  );
}

// ── Trivia themes (the Défier un ami / practice picker) ─────────────────

function ThMaths() {
  return (
    <G>
      <Path d={halfDisc(80, 26)} fill={DEEP} />
      <Rr x={14} y={22} w={44} h={56} r={8} hero />
      <Ln d="M26 38 H46 M36 28 V48" w={5} />
      <Ln d="M26 62 H46 M26 70 H46" w={4} />
      <Pa d="M70 12 L52 50 H65 L58 86 L86 42 H72 L80 12 Z" fill={GOLD} hero />
    </G>
  );
}
function ThChimie() {
  return (
    <G>
      <Circle cx={78} cy={22} r={7} fill={LIGHTER} />
      <Circle cx={84} cy={40} r={4} fill={LIGHT} />
      <Pa d="M38 12 H62 V36 L82 76 C85 83 81 88 74 88 H26 C19 88 15 83 18 76 L38 36 Z" hero />
      <Path d="M28 64 H72 L78 77 C80 81 77 84 73 84 H27 C23 84 20 81 22 77 Z" fill={GOLD} />
      <Ln d="M36 12 H64" w={4} />
      <Circle cx={44} cy={74} r={3} fill={N} />
      <Circle cx={56} cy={70} r={2} fill={N} />
    </G>
  );
}
function ThCorps() {
  const rungs = [24, 36, 50, 64, 76];
  return (
    <G>
      <Path d={halfDisc(14, 22)} fill={DEEP} />
      {rungs.map((y, i) => <Rect key={y} x={i % 2 ? 36 : 32} y={y - 2} width={i % 2 ? 28 : 36} height={4} rx={2} fill={i === 2 ? GOLD : LIGHTER} />)}
      <G transform="translate(3 3)">
        <Ln d="M30 10 C70 30 70 50 50 50 C30 50 30 70 70 90" color={N} w={9} />
        <Ln d="M70 10 C30 30 30 50 50 50 C70 50 70 70 30 90" color={N} w={9} />
      </G>
      <Ln d="M30 10 C70 30 70 50 50 50 C30 50 30 70 70 90" color={C} w={7} />
      <Ln d="M70 10 C30 30 30 50 50 50 C70 50 70 70 30 90" color={W} w={7} />
    </G>
  );
}
function ThAnglais() {
  return (
    <G>
      <Path d={halfDisc(84, 22)} fill={DEEP} />
      <Pa d="M18 16 H82 A8 8 0 0 1 90 24 V62 A8 8 0 0 1 82 70 H44 L28 84 V70 H18 A8 8 0 0 1 10 62 V24 A8 8 0 0 1 18 16 Z" hero />
      <Ln d="M26 52 L34 30 L42 52 M29 45 H39" w={4} />
      <Ln d="M52 30 V52 M52 30 H60 C66 30 66 40 60 41 H52 M60 41 C67 41 67 52 60 52 H52" w={4} />
      <Circle cx={78} cy={48} r={4} fill={GOLD} stroke={N} strokeWidth={2} />
    </G>
  );
}
function ThCapitals() {
  return (
    <G>
      <Circle cx={80} cy={20} r={10} fill={LIGHT} />
      <Pa d="M10 40 L50 14 L90 40 Z" hero />
      {[20, 36, 52, 68].map((x) => <Rr key={x} x={x} y={44} w={11} h={32} r={2} />)}
      <Rr x={10} y={78} w={80} h={10} r={3} fill={N} />
      <Circle cx={50} cy={31} r={4} fill={GOLD} />
    </G>
  );
}
function ThCurrencies() {
  return (
    <G>
      <Path d={halfDisc(16, 22)} fill={DEEP} />
      <Circle cx={66} cy={40} r={24} fill={N} />
      <Circle cx={63} cy={37} r={24} fill={C} stroke={N} strokeWidth={2} />
      <Circle cx={63} cy={37} r={16} fill="none" stroke={DEEP} strokeWidth={2} />
      <Circle cx={41} cy={63} r={26} fill={N} />
      <Circle cx={38} cy={60} r={26} fill={GOLD} stroke={N} strokeWidth={2} />
      <Circle cx={38} cy={60} r={18} fill="none" stroke={N} strokeWidth={2} />
      <Ln d="M46 53 A10 10 0 1 0 47 66 V60 H39" w={4} />
    </G>
  );
}
function ThFlags() {
  return (
    <G>
      <Path d={halfDisc(76, 26)} fill={DEEP} />
      <Rect x={20} y={10} width={6} height={80} rx={3} fill={N} />
      <Pa d="M26 16 C42 10 54 24 70 18 C76 16 82 14 86 14 V52 C76 56 70 58 60 56 C46 54 40 48 26 54 Z" hero />
      <Path d="M26 35 C40 29 50 42 66 37 C74 35 80 33 86 33 V52 C76 56 70 58 60 56 C46 54 40 48 26 54 Z" fill={N} />
      <Circle cx={56} cy={35} r={5} fill={GOLD} stroke={N} strokeWidth={2} />
      <Ellipse cx={23} cy={90} rx={12} ry={3} fill={DEEPER} />
    </G>
  );
}
function ThHistoire() {
  const wall = 'M12 88 V44 H22 V36 H32 V44 H42 V36 H58 V44 H68 V36 H78 V44 H88 V88 Z';
  return (
    <G>
      <Circle cx={74} cy={20} r={10} fill={GOLD} />
      <Pa d={wall} hero />
      <Path d="M42 88 V70 C42 62 58 62 58 70 V88 Z" fill={N} />
      <Rect x={22} y={56} width={8} height={10} rx={2} fill={N} />
      <Rect x={70} y={56} width={8} height={10} rx={2} fill={N} />
    </G>
  );
}
function ThGeo() {
  return (
    <G>
      <Path d="M0 100 L30 62 L48 80 L66 56 L100 100 Z" fill={DEEP} />
      <Path d="M58 66 L66 56 L74 66 Z" fill={LIGHTER} />
      <Pa d="M50 10 C34 10 24 22 24 36 C24 54 50 78 50 78 C50 78 76 54 76 36 C76 22 66 10 50 10 Z" hero />
      <Circle cx={50} cy={36} r={10} fill={GOLD} stroke={N} strokeWidth={2} />
    </G>
  );
}
function ThCulture() {
  return (
    <G>
      <Path d={halfDisc(84, 22)} fill={DEEP} />
      <Pa d="M24 30 H76 L68 86 H32 Z" hero />
      <Ln d="M28 44 L50 74 L72 44 M38 30 L50 50 L62 30" color={N} w={3} />
      <Ellipse cx={53} cy={33} rx={26} ry={9} fill={N} />
      <Ellipse cx={50} cy={30} rx={26} ry={9} fill={GOLD} stroke={N} strokeWidth={2} />
      <Ln d="M78 10 L64 26" w={4} />
      <Circle cx={80} cy={8} r={4} fill={N} />
    </G>
  );
}
function ThPersonnalites() {
  return (
    <G>
      <Circle cx={50} cy={46} r={40} fill="none" stroke={LIGHT} strokeWidth={2} />
      <Pa d="M16 92 C16 70 30 60 50 60 C70 60 84 70 84 92 Z" hero />
      <Circle cx={53} cy={37} r={18} fill={N} />
      <Circle cx={50} cy={34} r={18} fill={C} stroke={N} strokeWidth={2} />
      <Path d="M40 72 L50 84 L60 72 Z" fill={GOLD} stroke={N} strokeWidth={2} strokeLinejoin="round" />
    </G>
  );
}
function ThProverbes() {
  return (
    <G>
      <Path d={halfDisc(16, 22)} fill={DEEP} />
      <Pa d="M18 18 H82 A8 8 0 0 1 90 26 V64 A8 8 0 0 1 82 72 H62 L50 86 L38 72 H18 A8 8 0 0 1 10 64 V26 A8 8 0 0 1 18 18 Z" hero />
      <Path d="M28 50 C28 38 34 32 42 30 V36 C38 38 36 41 36 44 H42 V56 H28 Z" fill={N} />
      <Path d="M52 50 C52 38 58 32 66 30 V36 C62 38 60 41 60 44 H66 V56 H52 Z" fill={N} />
      <Circle cx={76} cy={54} r={4} fill={GOLD} />
    </G>
  );
}
function ThSciences() {
  return (
    <G>
      <G transform="translate(3 3)">
        <Ellipse cx={50} cy={50} rx={40} ry={15} fill="none" stroke={N} strokeWidth={6} />
        <Ellipse cx={50} cy={50} rx={40} ry={15} fill="none" stroke={N} strokeWidth={6} transform="rotate(60 50 50)" />
        <Ellipse cx={50} cy={50} rx={40} ry={15} fill="none" stroke={N} strokeWidth={6} transform="rotate(120 50 50)" />
      </G>
      <Ellipse cx={50} cy={50} rx={40} ry={15} fill="none" stroke={C} strokeWidth={5} />
      <Ellipse cx={50} cy={50} rx={40} ry={15} fill="none" stroke={C} strokeWidth={5} transform="rotate(60 50 50)" />
      <Ellipse cx={50} cy={50} rx={40} ry={15} fill="none" stroke={C} strokeWidth={5} transform="rotate(120 50 50)" />
      <Circle cx={53} cy={53} r={10} fill={N} />
      <Circle cx={50} cy={50} r={10} fill={GOLD} stroke={N} strokeWidth={2} />
    </G>
  );
}
function ThSymboles() {
  return (
    <G>
      <Path d={halfDisc(50, 40)} fill={DEEP} />
      <Pa d="M46 40 H54 L57 88 H43 Z" hero />
      <Ln d="M47 52 H53 M46 64 H54 M45 76 H55" w={2} />
      <Pa d="M50 40 C40 26 26 24 12 30 C26 30 36 34 50 40 Z" fill={W} line />
      <Pa d="M50 40 C60 26 74 24 88 30 C74 30 64 34 50 40 Z" fill={W} line />
      <Pa d="M50 40 C44 28 36 18 22 14 C34 22 42 30 50 40 Z" fill={C} line />
      <Pa d="M50 40 C56 28 64 18 78 14 C66 22 58 30 50 40 Z" fill={C} line />
      <Circle cx={50} cy={22} r={7} fill={GOLD} stroke={N} strokeWidth={2} />
    </G>
  );
}
function ThSport() {
  return (
    <G>
      <Path d={halfDisc(80, 26)} fill={DEEP} />
      <Circle cx={53} cy={53} r={34} fill={N} />
      <Circle cx={50} cy={50} r={34} fill={C} stroke={N} strokeWidth={2} />
      <Path d="M50 36 L63 45 L58 60 H42 L37 45 Z" fill={N} />
      <Ln d="M50 36 V18 M63 45 L80 39 M58 60 L68 76 M42 60 L32 76 M37 45 L20 39" w={2.5} />
      <Circle cx={50} cy={50} r={3} fill={GOLD} />
    </G>
  );
}

// ── Arène modes ─────────────────────────────────────────────────────────

/** Partie rapide: a bolt through a stopwatch. */
function ArQuick() {
  return (
    <G>
      <Ln d="M6 40 H22 M10 52 H24 M6 64 H20" color={LIGHTER} w={3} />
      <Rr x={46} y={8} w={12} h={8} r={2} fill={N} />
      <Circle cx={55} cy={57} r={32} fill={N} />
      <Circle cx={52} cy={54} r={32} fill={C} stroke={N} strokeWidth={2} />
      <Circle cx={52} cy={54} r={24} fill="none" stroke={DEEP} strokeWidth={2} strokeDasharray="2 5" />
      <Pa d="M58 26 L40 58 H52 L46 82 L66 48 H54 L60 26 Z" fill={GOLD} line />
    </G>
  );
}
/** Défier un ami: two crossed swords. */
function ArDuel() {
  const sword = (rot: string) => (
    <G transform={rot}>
      <G transform="translate(3 3)">
        <Path d="M46 10 H54 V62 H46 Z" fill={N} />
        <Rect x={34} y={62} width={32} height={8} rx={3} fill={N} />
        <Rect x={46} y={70} width={8} height={16} rx={2} fill={N} />
      </G>
      <Path d="M46 10 L50 4 L54 10 V62 H46 Z" fill={C} stroke={N} strokeWidth={2} strokeLinejoin="round" />
      <Rect x={34} y={62} width={32} height={8} rx={3} fill={GOLD} stroke={N} strokeWidth={2} />
      <Rect x={46} y={70} width={8} height={16} rx={2} fill={N} />
      <Circle cx={50} cy={90} r={4} fill={GOLD} stroke={N} strokeWidth={2} />
    </G>
  );
  return (
    <G>
      <Path d={halfDisc(50, 34)} fill={DEEP} />
      {sword('rotate(-38 50 50)')}
      {sword('rotate(38 50 50)')}
    </G>
  );
}
/** Tournoi privé: a key. */
function ArRoom() {
  return (
    <G>
      <Path d={halfDisc(86, 24)} fill={DEEP} />
      <G transform="rotate(-35 50 50)">
        <G transform="translate(3 3)">
          <Circle cx={50} cy={28} r={18} fill={N} />
          <Rect x={45} y={40} width={10} height={50} rx={3} fill={N} />
        </G>
        <Rect x={45} y={40} width={10} height={50} rx={3} fill={C} stroke={N} strokeWidth={2} />
        <Rect x={55} y={66} width={12} height={7} rx={2} fill={C} stroke={N} strokeWidth={2} />
        <Rect x={55} y={78} width={9} height={7} rx={2} fill={C} stroke={N} strokeWidth={2} />
        <Circle cx={50} cy={28} r={18} fill={GOLD} stroke={N} strokeWidth={2} />
        <Circle cx={50} cy={26} r={6} fill={N} />
      </G>
    </G>
  );
}
/** Mode Histoire: a folded map with a dashed route to a pin. */
function ArStory() {
  return (
    <G>
      <Pa d="M10 24 L36 16 L64 24 L90 16 V76 L64 84 L36 76 L10 84 Z" hero />
      <Path d="M36 16 V76 L64 84 V24 Z" fill="rgba(15,29,51,0.08)" />
      <Ln d="M36 16 V76 M64 24 V84" w={2} />
      <Ln d="M18 68 C30 60 30 46 44 48 C56 50 58 36 70 34" color={N} w={2.5} dash="3 4" />
      <Circle cx={18} cy={68} r={4} fill={N} />
      <Path d="M74 14 C67 14 63 19 63 25 C63 32 74 42 74 42 C74 42 85 32 85 25 C85 19 81 14 74 14 Z" fill={GOLD} stroke={N} strokeWidth={2} strokeLinejoin="round" />
      <Circle cx={74} cy={25} r={3.5} fill={N} />
    </G>
  );
}
/** Mon école: a heater-shield crest with a book. */
function ArSchool() {
  const shield = 'M20 14 H80 V48 C80 70 66 82 50 90 C34 82 20 70 20 48 Z';
  return (
    <G>
      <Circle cx={50} cy={50} r={44} fill="none" stroke={LIGHT} strokeWidth={2} />
      <Pa d={shield} hero />
      <Path d="M50 14 H80 V48 C80 70 66 82 50 90 Z" fill="rgba(15,29,51,0.1)" />
      <Path d="M30 40 C38 36 44 36 50 40 C56 36 62 36 70 40 V64 C62 60 56 60 50 64 C44 60 38 60 30 64 Z" fill={N} />
      <Ln d="M50 40 V64" color={GOLD} w={2.5} />
      <Rect x={30} y={22} width={40} height={6} rx={3} fill={GOLD} />
    </G>
  );
}
/** Mon activité: a pulse line across a card. */
function ArActivity() {
  return (
    <G>
      <Path d={halfDisc(16, 22)} fill={DEEP} />
      <Rr x={12} y={20} w={76} h={60} r={10} hero />
      <Ln d="M20 54 H34 L40 40 L50 68 L58 32 L64 54 H80" color={N} w={4} />
      <Circle cx={58} cy={32} r={5} fill={GOLD} stroke={N} strokeWidth={2} />
    </G>
  );
}
/** Championnat: a trophy cup. */
function ArChamp() {
  return (
    <G>
      <Circle cx={50} cy={40} r={40} fill="none" stroke={LIGHT} strokeWidth={2} />
      <Ln d="M28 26 C10 26 12 50 32 50 M72 26 C90 26 88 50 68 50" w={5} />
      <Ln d="M28 26 C10 26 12 50 32 50 M72 26 C90 26 88 50 68 50" color={C} w={2.5} />
      <Pa d="M26 12 H74 V30 C74 46 64 56 50 56 C36 56 26 46 26 30 Z" fill={C} hero />
      <Path d="M50 12 H74 V30 C74 46 64 56 50 56 Z" fill="rgba(15,29,51,0.08)" />
      <Rect x={44} y={56} width={12} height={14} fill={N} />
      <Rr x={30} y={70} w={40} h={16} r={4} fill={N} />
      <Rect x={40} y={76} width={20} height={4} rx={2} fill={GOLD} />
      <Circle cx={50} cy={32} r={8} fill={GOLD} stroke={N} strokeWidth={2} />
    </G>
  );
}
/** En direct: a broadcast tower with signal arcs. */
function ArLive() {
  return (
    <G>
      <Path d="M26 30 A34 34 0 0 0 26 70 M74 30 A34 34 0 0 1 74 70" fill="none" stroke={LIGHTER} strokeWidth={4} strokeLinecap="round" />
      <Path d="M36 38 A20 20 0 0 0 36 62 M64 38 A20 20 0 0 1 64 62" fill="none" stroke={W} strokeWidth={4} strokeLinecap="round" />
      <Pa d="M50 50 L66 92 H34 Z" hero />
      <Ln d="M42 74 H58 M38 84 H62" w={2.5} />
      <Circle cx={53} cy={50} r={10} fill={N} />
      <Circle cx={50} cy={47} r={10} fill={GOLD} stroke={N} strokeWidth={2} />
    </G>
  );
}

function Fallback() {
  return (
    <G>
      <Path d={halfDisc(70, 30)} fill={DEEP} />
      <Circle cx={53} cy={53} r={22} fill={N} />
      <Circle cx={50} cy={50} r={22} fill={C} stroke={N} strokeWidth={2} />
      <Circle cx={50} cy={50} r={8} fill={N} />
    </G>
  );
}

const COVERS: Record<string, () => ReactNode> = {
  trivia: Trivia,
  'vrai-faux': VraiFaux,
  memoire: Memoire,
  'mo-kache': MoKache,
  calcul: Calcul,
  suites: Suites,
  daily: Daily,
  maths_eclair: ThMaths,
  chimie_symboles: ThChimie,
  bio_corps: ThCorps,
  anglais_vocab: ThAnglais,
  capitals: ThCapitals,
  currencies: ThCurrencies,
  flags: ThFlags,
  histoire_haiti: ThHistoire,
  geo_haiti: ThGeo,
  culture_haiti: ThCulture,
  personnalites_haiti: ThPersonnalites,
  proverbes_haiti: ThProverbes,
  sciences: ThSciences,
  symboles_haiti: ThSymboles,
  sport_haiti: ThSport,
  'arena-quick': ArQuick,
  'arena-duel': ArDuel,
  'arena-room': ArRoom,
  'arena-story': ArStory,
  'arena-school': ArSchool,
  'arena-activity': ArActivity,
  'arena-champ': ArChamp,
  'arena-live': ArLive,
};

export interface GameArtProps {
  gameId: string;
  /** Side in points. Omit to fill the parent's width (square). */
  size?: number;
  /** Corner radius; defaults to the app's one corner (CORNER, 10pt). */
  radius?: number;
  style?: StyleProp<ViewStyle>;
}

/** The game's cover: its composition on its identity gradient, square. */
export const GameArt = memo(function GameArt({ gameId, size, radius, style }: GameArtProps) {
  const [from, to] = gameArtGradient(gameId);
  const Cover = COVERS[gameId] ?? Fallback;
  const gid = `ga-${gameId}`;
  // One corner app-wide (Ted, 2026-12-28): 10pt, not a 25% app-icon squircle.
  const r = radius ?? CORNER;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID={`game-art-${gameId}`}
      style={[{ borderRadius: r, borderCurve: 'continuous', overflow: 'hidden', aspectRatio: 1 }, size ? { width: size, height: size } : { width: '100%' }, style]}
    >
      <Svg width="100%" height="100%" viewBox="0 0 100 100">
        <Defs>
          <LinearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={from} />
            <Stop offset="1" stopColor={to} />
          </LinearGradient>
          <LinearGradient id={`${gid}-g`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.22} />
            <Stop offset="0.5" stopColor="#FFFFFF" stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={100} height={100} fill={`url(#${gid})`} />
        <Cover />
        <Rect x={0} y={0} width={100} height={100} fill={`url(#${gid}-g)`} />
      </Svg>
    </View>
  );
});



export default GameArt;
