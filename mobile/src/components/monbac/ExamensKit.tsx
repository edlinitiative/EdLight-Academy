/**
 * Examens root pieces, P4-R5b (owner: keep the carousels, but every card is
 * ≤ 100pt except the one Bac focal card; no filled pills; no Cette semaine —
 * today's task lives on Accueil). Accueil's lighter type: card titles 15
 * medium, meta 13 regular muted, one 10pt corner, flat fills. Section titles
 * are the shared components/ui/SectionTitle.
 *
 *   ExamFocalCard     the Baccalauréat card, the page's one larger element:
 *                     the exam (17), ONE plain meta line "SES / Session 2027 /
 *                     Bac dans 181 j", the shared level label, "Objectif 16",
 *                     and the level ring
 *   LevelRing         the ring itself (value arc, the number and its unit)
 *   PrepCarousel      Prépare-toi: a carousel of 96pt cards; R7: n whole cards
 *                     at rest, the next peeking 12pt (peekCardWidth), no cut word
 *   SubjectRingRail   Ta progression: a carousel of 132×96 cards, one number
 *                     per subject (the ring, in %)
 *   ExamLinkRows      Après le Bac: plain 64pt rows
 */
import React from 'react';
import { View, Text, ScrollView, StyleSheet, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Gauge, ChevronRight } from 'lucide-react-native';
import { Press, ProgressRing, quietGrey } from '../bd';
import { useTheme, fonts, CORNER } from '../../theme/theme';
import { IllustrationTile, SubjectTile, type IllustrationName } from '../illustrations';
import { Skeleton } from '../StateViews';
import AppIcon from '../ui/Icon';
import { tapLight } from '../../utils/haptics';

export const EXAM_GUTTER = 20;
const TITLE_17 = { fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, letterSpacing: -0.2 } as const;
const ROW_15 = { fontFamily: fonts.medium, fontSize: 15, lineHeight: 20 } as const;
const META_13 = { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 } as const;

/** Every small card on the page (owner: ≤ 100pt; only the focal card is larger). */
export const EXAM_CARD = { w: 132, h: 96, gap: 10 } as const;

/**
 * R7 (lead: zero mid-word cuts; the rail clipped "Plan de révis…"): a rail
 * card's width so that at rest `n` cards show whole and the next one peeks
 * by `peek` points only, less than its 12pt inner padding: the peek is the
 * card's edge, never a cut word. n is as many as fit at `min` width (≥ 2).
 */
export const RAIL_PEEK = 12;
export function peekCardWidth(containerW: number, opts: { gutter?: number; gap?: number; peek?: number; min?: number } = {}): number {
  const gutter = opts.gutter ?? EXAM_GUTTER;
  const gap = opts.gap ?? EXAM_CARD.gap;
  const peek = opts.peek ?? RAIL_PEEK;
  const min = opts.min ?? 150;
  const room = containerW - gutter - peek;
  if (!(room > 0)) return EXAM_CARD.w;
  const n = Math.max(2, Math.floor((room + gap) / (min + gap)) || 2);
  return (room - n * gap) / n;
}

/** The rail's own width (it bleeds over the gutter), measured; the window until then. */
function useRailWidth(gutter: number) {
  const { width: windowW } = useWindowDimensions();
  const [w, setW] = React.useState<number | null>(null);
  const onLayout = React.useCallback((e: LayoutChangeEvent) => {
    const next = Math.round(e.nativeEvent.layout.width);
    if (next > 0) setW((prev) => (prev === next ? prev : next));
  }, []);
  return { cardW: peekCardWidth(w ?? windowW, { gutter }), onLayout };
}

/* ── Level ring ────────────────────────────────────────────────────────── */

/**
 * `value` is a 0–100 share of the scale (n/20 × 5, or the %). No objectif
 * mark on the ring (R5 reviews: an unlabeled tick read as a glitch); the
 * card writes "Objectif 16" in words. `empty`: the track alone with the
 * gauge glyph (level not measured yet).
 */
export function LevelRing({ value, size = 72, stroke = 6, big, unit, empty }: {
  value: number | null; size?: number; stroke?: number;
  big?: string; unit?: string; empty?: boolean;
}) {
  const { colors, isDark } = useTheme();
  const r = (size - stroke) / 2 - 2;
  const c = 2 * Math.PI * r;
  const cx = size / 2;
  const p = value == null ? 0 : Math.max(0, Math.min(100, value)) / 100;
  const track = isDark ? '#24324A' : '#DCE4F0';
  return (
    <View style={{ width: size, height: size }} testID="exam-level-ring" importantForAccessibility="no-hide-descendants">
      <Svg width={size} height={size}>
        <Circle cx={cx} cy={cx} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        {p > 0 ? (
          <Circle cx={cx} cy={cx} r={r} fill="none" stroke={colors.azure} strokeWidth={stroke} strokeLinecap="round"
            strokeDasharray={`${c * p} ${c}`} transform={`rotate(-90 ${cx} ${cx})`} />
        ) : null}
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

/**
 * The Baccalauréat card, the page's one focal element. Left: the exam (17),
 * one plain 13 muted meta line (série / session / countdown — the page's
 * only countdown), then the level label and the objectif, each on its own
 * line. Right: the level ring (or the exam's drawing without an own exam).
 * One tap target.
 */
export function ExamFocalCard({ title, meta, levelLabel, levelDetail, ring, art, loading, onPress, accessibilityLabel }: {
  title: string;
  /** "SES / Session 2027 / Bac dans 181 j" — plain text, never chips. */
  meta?: string | null;
  /** The shared level label (myLevel.label, "Niveau") / "Niveau à mesurer". */
  levelLabel?: string | null;
  /** "Objectif 16" (its own 13 muted line under the label). */
  levelDetail?: string | null;
  ring?: { value: number | null; big?: string; unit?: string; empty?: boolean } | null;
  art?: IllustrationName; loading?: boolean;
  onPress: () => void; accessibilityLabel: string;
}) {
  const { colors } = useTheme();
  const measured = !!ring && !ring.empty;
  return (
    <Press testID="exam-goal-card" onPress={() => { tapLight(); onPress(); }} accessibilityRole="button" accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => ({ backgroundColor: colors.surface, borderRadius: CORNER, paddingVertical: 14, paddingLeft: 16, paddingRight: 14, opacity: pressed ? 0.8 : 1 })}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={[TITLE_17, { color: colors.ink }]}>{title}</Text>
          {meta ? <Text testID="exam-goal-meta" numberOfLines={2} style={[META_13, { color: colors.muted, fontVariant: ['tabular-nums'] }]}>{meta}</Text> : null}
          {loading ? <Skeleton width="60%" height={14} radius={CORNER} style={{ marginTop: 10 }} />
            : levelLabel ? (
              <View style={{ marginTop: 8 }}>
                <Text testID={measured ? 'exam-goal-level' : 'exam-goal-unmeasured'} numberOfLines={1}
                  style={[META_13, { fontFamily: fonts.medium, color: measured ? colors.ink : colors.muted }]}>{levelLabel}</Text>
                {levelDetail ? <Text testID="exam-goal-target" numberOfLines={1} style={[META_13, { color: colors.muted, fontVariant: ['tabular-nums'] }]}>{levelDetail}</Text> : null}
              </View>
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

export const PREP_CARD_W = EXAM_CARD.w;

export type PrepCard = {
  key: string; title: string; art: IllustrationName;
  /** One 13pt line with a real number ("324 sujets", "2/6 séances"). */
  meta?: string | null;
  /** A live state replaces the meta ("En cours" dot + "4 / 11"). */
  live?: string | null;
  /** A count badge (mistakes due), top-right. */
  badge?: number;
  onPress: () => void; accessibilityLabel?: string; testID?: string;
};

function PrepTile({ c, width = EXAM_CARD.w }: { c: PrepCard; width?: number }) {
  const { colors } = useTheme();
  return (
    <Press testID={c.testID} onPress={() => { tapLight(); c.onPress(); }} accessibilityRole="button"
      accessibilityLabel={c.accessibilityLabel ?? [c.title, c.live, c.meta].filter(Boolean).join(', ')}
      style={({ pressed }) => ({ width, height: EXAM_CARD.h, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 8,
        borderRadius: CORNER, backgroundColor: colors.surface, opacity: pressed ? 0.8 : 1 })}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
        <IllustrationTile name={c.art} size={40} />
        {c.badge != null && c.badge > 0 ? (
          <View style={{ minWidth: 22, height: 22, paddingHorizontal: 6, borderRadius: CORNER, backgroundColor: colors.azureFill, alignItems: 'center', justifyContent: 'center' }}>
            <Text maxFontSizeMultiplier={1.2} style={{ fontFamily: fonts.medium, fontSize: 13, color: '#FFFFFF', fontVariant: ['tabular-nums'] }}>{c.badge > 99 ? '99+' : String(c.badge)}</Text>
          </View>
        ) : null}
      </View>
      <View style={{ flex: 1 }} />
      <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={[ROW_15, { color: colors.ink }]}>{c.title}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 18 }}>
        {c.live ? (
          <>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.success }} />
            <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: colors.successInk }}>{c.live}</Text>
          </>
        ) : null}
        {c.meta ? <Text numberOfLines={2} maxFontSizeMultiplier={1.3} style={[META_13, { flexShrink: 1, color: colors.muted, fontVariant: ['tabular-nums'] }]}>{c.live ? ` ${c.meta}` : c.meta}</Text> : null}
      </View>
    </Press>
  );
}

export function PrepCarousel({ cards, gutter = EXAM_GUTTER }: { cards: PrepCard[]; gutter?: number }) {
  const { cardW, onLayout } = useRailWidth(gutter);
  if (!cards.length) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} decelerationRate="fast" onLayout={onLayout}
      snapToInterval={cardW + EXAM_CARD.gap} snapToAlignment="start"
      style={{ marginHorizontal: -gutter }}
      contentContainerStyle={{ paddingHorizontal: gutter, gap: EXAM_CARD.gap }} testID="exam-prep-carousel">
      {cards.map((c) => <PrepTile key={c.key} c={c} width={cardW} />)}
    </ScrollView>
  );
}

/* ── Ta progression rail ───────────────────────────────────────────────── */

export const SUBJECT_CARD_W = EXAM_CARD.w;

export type SubjectRingCard = {
  key: string; name: string; subject: string;
  /** 0–100 share of the scale; the ring's arc AND its one number ("62 %"). */
  bar: number;
  /** The spoken mark ("environ 12 sur 20") and status, for the label. */
  spoken: string;
  status?: { tone: 'warn' | 'ok'; word: string } | null;
  onPress: () => void;
};

/** The one number a subject card shows: the ring's share, in %. */
export const subjectPct = (bar: number) => `${Math.round(Math.max(0, Math.min(100, bar)))}%`;

export function SubjectRingRail({ cards, gutter = EXAM_GUTTER }: { cards: SubjectRingCard[]; gutter?: number }) {
  const { colors } = useTheme();
  const { cardW, onLayout } = useRailWidth(gutter);
  if (!cards.length) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} decelerationRate="fast" onLayout={onLayout}
      snapToInterval={cardW + EXAM_CARD.gap} snapToAlignment="start"
      style={{ marginHorizontal: -gutter }}
      contentContainerStyle={{ paddingHorizontal: gutter, gap: EXAM_CARD.gap }} testID="exam-progress-rail">
      {cards.map((c) => (
        <Press key={c.key} onPress={() => { tapLight(); c.onPress(); }} accessibilityRole="button" accessibilityLabel={[c.name, c.spoken, c.status?.word].filter(Boolean).join(', ')}
          style={({ pressed }) => ({ width: cardW, height: EXAM_CARD.h, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 8,
            borderRadius: CORNER, backgroundColor: colors.surface, opacity: pressed ? 0.8 : 1 })}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <SubjectTile subject={c.subject} size={40} />
            <View testID="exam-progress-value"><ProgressRing value={c.bar} size={40} stroke={4} label={subjectPct(c.bar)} /></View>
          </View>
          <View style={{ flex: 1, justifyContent: 'flex-end' }}>
            {/* Two lines: "Histoire-Géographie" never truncates in the peeking card. */}
            <Text numberOfLines={2} maxFontSizeMultiplier={1.3} style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 18, color: colors.ink }}>{c.name}</Text>
          </View>
        </Press>
      ))}
    </ScrollView>
  );
}

/* ── Après le Bac rows ─────────────────────────────────────────────────── */

export type ExamLink = { key: string; title: string; meta?: string | null; art: IllustrationName; onPress: () => void; accessibilityLabel?: string; testID?: string };

/** Plain 64pt rows (no tinted card): 40 art, 15 title, 13 meta, a quiet chevron. */
export function ExamLinkRows({ links }: { links: ExamLink[] }) {
  const { colors, isDark } = useTheme();
  return (
    <View>
      {links.map((x, i) => (
        <Press key={x.key} testID={x.testID} onPress={() => { tapLight(); x.onPress(); }} accessibilityRole="button"
          accessibilityLabel={x.accessibilityLabel ?? [x.title, x.meta].filter(Boolean).join(', ')}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 12,
            borderBottomWidth: i < links.length - 1 ? StyleSheet.hairlineWidth : 0, borderBottomColor: colors.border, opacity: pressed ? 0.6 : 1 })}>
          <IllustrationTile name={x.art} size={40} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={2} style={[ROW_15, { color: colors.ink }]}>{x.title}</Text>
            {x.meta ? <Text numberOfLines={2} style={[META_13, { color: colors.muted }]}>{x.meta}</Text> : null}
          </View>
          <AppIcon as={ChevronRight} color={quietGrey(isDark)} size="md" />
        </Press>
      ))}
    </View>
  );
}
