/**
 * Examens, P4-R5 (owner: "do something similar [to Accueil] — a carousel and
 * other features that make the page more premium"). The pieces the Examens
 * root draws, in Accueil's lighter type: section titles 17 (the page's one
 * bold level), card titles 15 medium, meta 13 regular muted, icons where the
 * meaning is obvious, one 10pt corner, flat fills.
 *
 *   ExamSectionTitle  17 title + optional muted link
 *   ExamFocalCard     the Baccalauréat card (≤ 112pt): chips (série, session,
 *                     countdown), the title, "Mon niveau estimé" and a level
 *                     ring whose tick marks the objectif
 *   LevelRing         the ring itself (value arc + objectif tick)
 *   PrepCarousel      Prépare-toi as a horizontal carousel of 140×120 cards
 *                     (snap, the next card peeking)
 *   SubjectRingRail   Ta progression: one small card per measured subject
 *   DayCard           Cette semaine's day card (Accueil's first-card style)
 *   MiniTiles         Après le Bac: two or three small tiles in one row
 */
import React from 'react';
import { View, Text, ScrollView, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';
import { Hourglass, Gauge, type LucideIcon } from 'lucide-react-native';
import { Press, ProgressRing } from '../bd';
import { useTheme, fonts, CORNER } from '../../theme/theme';
import { IllustrationTile, SubjectTile, type IllustrationName } from '../illustrations';
import { Skeleton } from '../StateViews';
import AppIcon from '../ui/Icon';
import { tapLight } from '../../utils/haptics';

export const EXAM_GUTTER = 20;
const TITLE_17 = { fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, letterSpacing: -0.2 } as const;
const ROW_15 = { fontFamily: fonts.medium, fontSize: 15, lineHeight: 20 } as const;
const META_13 = { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 } as const;

/* ── Section title ─────────────────────────────────────────────────────── */

export function ExamSectionTitle({ title, action, onAction, actionLabel, first, style }: {
  title: string; action?: string; onAction?: () => void; actionLabel?: string; first?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: first ? 16 : 28, marginBottom: 10, minHeight: 28 }, style]}>
      <Text accessibilityRole="header" style={[TITLE_17, { flexShrink: 1, color: colors.ink }]}>{title}</Text>
      {action && onAction ? (
        <Press onPress={() => { tapLight(); onAction(); }} accessibilityRole="button" accessibilityLabel={actionLabel ?? action}
          hitSlop={{ top: 8, bottom: 8, left: 12, right: 8 }}
          style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', opacity: pressed ? 0.55 : 1 })}>
          <Text style={{ fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: colors.azure }}>{action}</Text>
        </Press>
      ) : null}
    </View>
  );
}

/* ── Level ring (value arc + objectif tick) ────────────────────────────── */

/**
 * `value` / `target` are 0–100 shares of the scale (n/20 × 5, or the %).
 * The objectif is a short ink tick across the track at its angle, so the
 * gap between the arc and the goal reads at a glance (shape, not colour).
 * `empty`: the track alone with the gauge glyph (level not measured yet).
 */
export function LevelRing({ value, target, size = 72, stroke = 6, big, unit, empty }: {
  value: number | null; target?: number | null; size?: number; stroke?: number;
  big?: string; unit?: string; empty?: boolean;
}) {
  const { colors, isDark } = useTheme();
  const r = (size - stroke) / 2 - 2;
  const c = 2 * Math.PI * r;
  const cx = size / 2;
  const p = value == null ? 0 : Math.max(0, Math.min(100, value)) / 100;
  const track = isDark ? '#24324A' : '#DCE4F0';
  let tick: React.ReactNode = null;
  if (target != null && Number.isFinite(target)) {
    const a = (Math.max(0, Math.min(100, target)) / 100) * 2 * Math.PI - Math.PI / 2;
    const r1 = r - stroke / 2 - 3;
    const r2 = r + stroke / 2 + 2;
    tick = <Line x1={cx + r1 * Math.cos(a)} y1={cx + r1 * Math.sin(a)} x2={cx + r2 * Math.cos(a)} y2={cx + r2 * Math.sin(a)}
      stroke={colors.ink} strokeWidth={2.5} strokeLinecap="round" />;
  }
  return (
    <View style={{ width: size, height: size }} testID="exam-level-ring">
      <Svg width={size} height={size}>
        <Circle cx={cx} cy={cx} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        {p > 0 ? (
          <Circle cx={cx} cy={cx} r={r} fill="none" stroke={colors.azure} strokeWidth={stroke} strokeLinecap="round"
            strokeDasharray={`${c * p} ${c}`} transform={`rotate(-90 ${cx} ${cx})`} />
        ) : null}
        {tick}
      </Svg>
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
        {empty ? <AppIcon as={Gauge} color={colors.muted} size="md" /> : (
          <>
            <Text maxFontSizeMultiplier={1.2} style={{ fontFamily: fonts.heading, fontSize: 20, lineHeight: 22, letterSpacing: -0.4, color: colors.ink, fontVariant: ['tabular-nums'] }}>{big}</Text>
            {unit ? <Text maxFontSizeMultiplier={1.2} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 15, color: colors.muted }}>{unit}</Text> : null}
          </>
        )}
      </View>
    </View>
  );
}

/* ── Focal card ────────────────────────────────────────────────────────── */

export type FocalChip = { key: string; label: string; icon?: LucideIcon; accent?: boolean };

function Chip({ c }: { c: FocalChip }) {
  const { colors } = useTheme();
  const ink = c.accent ? colors.azureInk : colors.ink;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, height: 24, paddingHorizontal: 8, borderRadius: CORNER,
      backgroundColor: c.accent ? colors.azureSoft : colors.bg }}>
      {c.icon ? <AppIcon as={c.icon} color={ink} size="xs" /> : null}
      <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: ink, fontVariant: ['tabular-nums'] }}>{c.label}</Text>
    </View>
  );
}

/** The countdown chip: an hourglass + "182 j" (the page's one countdown). */
export const countdownChip = (days: number): FocalChip => ({ key: 'days', label: `${days} j`, icon: Hourglass, accent: true });

/**
 * The Baccalauréat card: ≤ 112pt, the page's one focal element. Left: chips,
 * the exam (17), the level label line (13). Right: the level ring (or the
 * exam's drawing when there is no own exam yet). One tap target.
 */
export function ExamFocalCard({ title, chips, levelLabel, levelDetail, ring, art, loading, onPress, accessibilityLabel }: {
  title: string; chips: FocalChip[];
  /** "Mon niveau estimé" / "Niveau pas encore mesuré". */
  levelLabel?: string | null;
  /** "Objectif 14 / hors français" (13 muted, after the label). */
  levelDetail?: string | null;
  ring?: { value: number | null; target?: number | null; big?: string; unit?: string; empty?: boolean } | null;
  art?: IllustrationName; loading?: boolean;
  onPress: () => void; accessibilityLabel: string;
}) {
  const { colors } = useTheme();
  return (
    <Press testID="exam-goal-card" onPress={() => { tapLight(); onPress(); }} accessibilityRole="button" accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => ({ backgroundColor: colors.surface, borderRadius: CORNER, paddingVertical: 12, paddingLeft: 16, paddingRight: 14, opacity: pressed ? 0.8 : 1 })}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          {chips.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 6 }} testID="exam-goal-chips">
              {chips.map((c) => <Chip key={c.key} c={c} />)}
            </View>
          ) : null}
          <Text numberOfLines={1} style={[TITLE_17, { lineHeight: 20, color: colors.ink }]}>{title}</Text>
          {loading ? <Skeleton width="70%" height={14} radius={CORNER} style={{ marginTop: 4 }} />
            : levelLabel ? (
              <Text testID={ring && !ring.empty ? 'exam-goal-level' : 'exam-goal-unmeasured'} numberOfLines={2} style={[META_13, { marginTop: 2, color: colors.muted }]}>
                <Text style={{ fontFamily: fonts.medium, color: ring && !ring.empty ? colors.ink : colors.muted }}>{levelLabel}</Text>
                {levelDetail ? ` / ${levelDetail}` : ''}
              </Text>
            ) : null}
        </View>
        {loading ? <Skeleton width={72} height={72} radius={36} />
          : ring ? <LevelRing {...ring} />
            : art ? <IllustrationTile name={art} size={64} /> : null}
      </View>
    </Press>
  );
}

/* ── Prépare-toi carousel ──────────────────────────────────────────────── */

export const PREP_CARD_W = 140;
const PREP_GAP = 10;

export type PrepCard = {
  key: string; title: string; art: IllustrationName;
  /** One 13pt line with a real number ("324 sujets", "2 / 6 séances"). */
  meta?: string | null;
  /** A small icon before the meta when its meaning is obvious. */
  icon?: LucideIcon;
  /** A live state replaces the meta ("En cours" dot + "4 / 11"). */
  live?: string | null;
  /** A count badge (mistakes due), top-right. */
  badge?: number;
  onPress: () => void; accessibilityLabel?: string; testID?: string;
};

function PrepTile({ c }: { c: PrepCard }) {
  const { colors } = useTheme();
  return (
    <Press testID={c.testID} onPress={() => { tapLight(); c.onPress(); }} accessibilityRole="button"
      accessibilityLabel={c.accessibilityLabel ?? [c.title, c.live, c.meta].filter(Boolean).join(', ')}
      style={({ pressed }) => ({ width: PREP_CARD_W, height: 120, padding: 12, borderRadius: CORNER, backgroundColor: colors.surface, opacity: pressed ? 0.8 : 1 })}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
        <IllustrationTile name={c.art} size={44} />
        {c.badge != null && c.badge > 0 ? (
          <View style={{ minWidth: 24, height: 24, paddingHorizontal: 7, borderRadius: 12, backgroundColor: colors.azureFill, alignItems: 'center', justifyContent: 'center' }}>
            <Text maxFontSizeMultiplier={1.2} style={{ fontFamily: fonts.medium, fontSize: 13, color: '#FFFFFF', fontVariant: ['tabular-nums'] }}>{c.badge > 99 ? '99+' : String(c.badge)}</Text>
          </View>
        ) : null}
      </View>
      <View style={{ flex: 1 }} />
      <Text numberOfLines={1} style={[ROW_15, { color: colors.ink }]}>{c.title}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 18 }}>
        {c.live ? (
          <>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.success }} />
            <Text numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: colors.successInk }}>{c.live}</Text>
          </>
        ) : c.icon ? <AppIcon as={c.icon} color={colors.muted} size="xs" /> : null}
        {c.meta ? <Text numberOfLines={1} style={[META_13, { flexShrink: 1, color: colors.muted, fontVariant: ['tabular-nums'] }]}>{c.live ? ` ${c.meta}` : c.meta}</Text> : null}
      </View>
    </Press>
  );
}

export function PrepCarousel({ cards, gutter = EXAM_GUTTER }: { cards: PrepCard[]; gutter?: number }) {
  if (!cards.length) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} decelerationRate="fast"
      snapToInterval={PREP_CARD_W + PREP_GAP} snapToAlignment="start"
      style={{ marginHorizontal: -gutter }}
      contentContainerStyle={{ paddingHorizontal: gutter, gap: PREP_GAP }} testID="exam-prep-carousel">
      {cards.map((c) => <PrepTile key={c.key} c={c} />)}
    </ScrollView>
  );
}

/* ── Ta progression rail ───────────────────────────────────────────────── */

export const SUBJECT_CARD_W = 144;

export type SubjectRingCard = {
  key: string; name: string; subject: string;
  /** 0–100 share of the scale. */
  bar: number;
  /** The number in the ring ("12" or "62"). */
  value: string;
  /** "/20" or "%". */
  unit: string;
  /** "1 à travailler" (amber) / "À jour" (green), else the unit line. */
  status?: { tone: 'warn' | 'ok'; word: string } | null;
  spoken: string;
  onPress: () => void;
};

export function SubjectRingRail({ cards, gutter = EXAM_GUTTER }: { cards: SubjectRingCard[]; gutter?: number }) {
  const { colors } = useTheme();
  if (!cards.length) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} decelerationRate="fast"
      snapToInterval={SUBJECT_CARD_W + PREP_GAP} snapToAlignment="start"
      style={{ marginHorizontal: -gutter }}
      contentContainerStyle={{ paddingHorizontal: gutter, gap: PREP_GAP }} testID="exam-progress-rail">
      {cards.map((c) => (
        <Press key={c.key} onPress={() => { tapLight(); c.onPress(); }} accessibilityRole="button" accessibilityLabel={[c.name, c.spoken, c.status?.word].filter(Boolean).join(', ')}
          style={({ pressed }) => ({ width: SUBJECT_CARD_W, padding: 12, gap: 8, borderRadius: CORNER, backgroundColor: colors.surface, opacity: pressed ? 0.8 : 1 })}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <SubjectTile subject={c.subject} size={40} />
            <ProgressRing value={c.bar} size={40} stroke={4} label={c.value} />
          </View>
          <View style={{ flex: 1, justifyContent: 'space-between' }}>
            <Text numberOfLines={2} style={[ROW_15, { color: colors.ink }]}>{c.name}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 18 }}>
              {c.status ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c.status.tone === 'warn' ? colors.warn : colors.success }} /> : null}
              <Text testID="exam-progress-value" numberOfLines={1} style={[META_13, { flexShrink: 1, color: colors.muted, fontVariant: ['tabular-nums'] }]}>
                {c.status ? c.status.word : `≈ ${c.value}${c.unit === '%' ? ' %' : ' /20'}`}
              </Text>
            </View>
          </View>
        </Press>
      ))}
    </ScrollView>
  );
}

/* ── Day card (Cette semaine) ──────────────────────────────────────────── */

/**
 * Accueil's first-card language at full width: the subject's art (40), the
 * title (15 medium), one 13pt line; today = azure wash + "Aujourd'hui" chip.
 * A day that cannot be started is quiet (no chevron, no wash).
 */
export function DayCard({ title, meta, subject, art, today, todayWord, quiet, status, onPress, accessibilityLabel, testID }: {
  title: string; meta?: React.ReactNode; subject?: string | null; art: IllustrationName;
  today?: boolean; todayWord: string; quiet?: boolean; status?: React.ReactNode;
  onPress?: () => void; accessibilityLabel: string; testID?: string;
}) {
  const { colors } = useTheme();
  const body = (pressed: boolean) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: CORNER, marginTop: 10,
      backgroundColor: today ? colors.azureSoft : colors.surface, opacity: pressed ? 0.8 : 1 }}>
      <View style={{ opacity: quiet ? 0.6 : 1 }}>
        {subject ? <SubjectTile subject={subject} topic={title} size={40} /> : <IllustrationTile name={art} size={40} />}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={[ROW_15, { color: colors.ink }]}>{title}</Text>
        {status ?? (meta ? (typeof meta === 'string'
          ? <Text numberOfLines={1} style={[META_13, { color: colors.muted, fontVariant: ['tabular-nums'] }]}>{meta}</Text> : meta) : null)}
      </View>
      {today ? (
        <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: CORNER, backgroundColor: colors.azureFill }}>
          <Text style={{ fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: '#FFFFFF' }}>{todayWord}</Text>
        </View>
      ) : null}
    </View>
  );
  if (!onPress) return <View testID={testID} accessible accessibilityLabel={accessibilityLabel}>{body(false)}</View>;
  return (
    <Press testID={testID} onPress={() => { tapLight(); onPress(); }} accessibilityRole="button" accessibilityLabel={accessibilityLabel}>
      {({ pressed }: { pressed: boolean }) => body(pressed)}
    </Press>
  );
}

/* ── Après le Bac tiles ────────────────────────────────────────────────── */

export type MiniTile = { key: string; title: string; meta?: string | null; art: IllustrationName; onPress: () => void; accessibilityLabel?: string; testID?: string };

export function MiniTiles({ tiles }: { tiles: MiniTile[] }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      {tiles.map((x) => (
        <Press key={x.key} testID={x.testID} onPress={() => { tapLight(); x.onPress(); }} accessibilityRole="button"
          accessibilityLabel={x.accessibilityLabel ?? [x.title, x.meta].filter(Boolean).join(', ')}
          style={({ pressed }) => ({ flex: 1, minWidth: 0, padding: 12, gap: 8, borderRadius: CORNER, backgroundColor: colors.surface, opacity: pressed ? 0.8 : 1 })}>
          <IllustrationTile name={x.art} size={40} />
          <View>
            <Text numberOfLines={1} style={[ROW_15, { color: colors.ink }]}>{x.title}</Text>
            {x.meta ? <Text numberOfLines={1} style={[META_13, { color: colors.muted }]}>{x.meta}</Text> : null}
          </View>
        </Press>
      ))}
    </View>
  );
}
