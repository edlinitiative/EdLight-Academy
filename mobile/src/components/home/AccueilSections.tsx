/**
 * Accueil (P4): the blocks of Ted's design pack 01-accueil, one component each.
 * Pack metrics, px → pt 1:1, on our type ramp (13/15/17/20/22/28/34/44):
 *   page gutter 20; section 24 above, header 12 below; section title 20
 *   (pack 18, kept at the ramp's section size); row title 15 bold (pack 14 /
 *   650); meta 13 muted (pack 12); links 13 azure; one corner (10); flat.
 * Targets: 48pt minimum (handoff brief): the search field is 48 tall and
 * section links carry a hit slop to 48.
 * House rules over the pack: no capital kickers (the pack's "MATHÉMATIQUES"
 * is a sentence-case accent line), "/" between details, real data only.
 *
 *   AccSection     title + optional link
 *   SearchBar      the pack's search field (opens the Search screen)
 *   ResumeLesson   128pt cover (a curated course cover, else IllustrationCover)
 *                  + title + remaining time + bar
 *   RowArt         the 44pt row art (pack .mini): text starts at x = 72
 *   LineRow        44pt art row with chevron (Reprendre's today row, Arène,
 *                  the next action), hairline between rows
 *   GoalTiles      3 square covers: Baccalauréat / Préfac / Progresser, all
 *                  labels ink; the student's own goal gets a 6pt accent dot
 *   SchoolCard     Ton établissement: one 44pt row, "N apprenants / École 3e
 *                  cette semaine" (real parts only)
 *   SubjectGrid    4 square subject covers
 *   RecommendedGrid 2 wide covers, or nothing (the screen hides the section
 *                  below 2). A still only when BOTH lessons have their OWN
 *                  (lesson-specific) cover, else both IllustrationCover
 *   ProgressCard   "78 %" / "Précision cette semaine / +12 points" / bar
 *
 * Raw whiteboard frames never show here: the screen passes a curated still
 * in `uris` only when it is a frame of THAT lesson's video (lessonCoverUris),
 * never the course's cover on another lesson; dark mode dims it.
 */
import React from 'react';
import { View, Text, StyleSheet, useWindowDimensions } from 'react-native';
import { Search, ChevronRight } from 'lucide-react-native';
import { Press } from '../bd';
import { useTheme, fonts, CORNER } from '../../theme/theme';
import { useSubjectAccentFn } from '../../theme/subjectAccent';
import { IllustrationTile, SubjectTile, IllustrationCover, type IllustrationName, type TileSize } from '../illustrations';
import BoardCover from '../courses/BoardCover';
import Icon from '../ui/Icon';
import StatusTag, { type StatusState } from '../ui/StatusTag';

export const ACC_GUTTER = 20;
const COLUMN_MAX = 680;
const GAP = 12;
/** Pack .mini: 44pt row art; with the 20pt gutter and an 8pt gap, text starts at x = 72. */
export const ROW_ART = 44;
const ROW_GAP = 8;

/** The content column's width (iPad caps it at COLUMN_MAX). */
export function useColumnWidth(): number {
  const win = useWindowDimensions();
  return Math.min(win.width, COLUMN_MAX) - ACC_GUTTER * 2;
}

const TITLE = { fontFamily: fonts.heading, fontSize: 15, lineHeight: 20, letterSpacing: -0.1 } as const;
const META = { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 } as const;

/* ── Section ───────────────────────────────────────────────────────────── */
export function AccSection({ title, action, onAction, children }: {
  title: string; action?: string | null; onAction?: () => void; children: React.ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ marginTop: 24 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 12 }}>
        <Text accessibilityRole="header" style={{ fontFamily: fonts.heading, fontSize: 20, lineHeight: 26, letterSpacing: -0.4, color: colors.ink }}>{title}</Text>
        {action && onAction ? (
          <Press onPress={onAction} accessibilityRole="link" accessibilityLabel={action} hitSlop={{ top: 15, bottom: 15, left: 12, right: 12 }}
            style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
            <Text style={{ fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: colors.azure }}>{action}</Text>
          </Press>
        ) : null}
      </View>
      {children}
    </View>
  );
}

/* ── Search ────────────────────────────────────────────────────────────── */
export function SearchBar({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Press onPress={onPress} accessibilityRole="search" accessibilityLabel={label}
      style={({ pressed }) => ({
        marginTop: 16, height: 48, borderRadius: CORNER, backgroundColor: colors.surface,
        flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, opacity: pressed ? 0.7 : 1,
      })}>
      <Icon as={Search} size="md" color={colors.muted} />
      <Text numberOfLines={1} style={{ ...META, fontSize: 15, lineHeight: 20, color: colors.muted, flexShrink: 1 }}>{label}</Text>
    </Press>
  );
}

/* ── Progress bar (4pt, the pack's .bar; radius 2) ─────────────────────── */
export function Bar({ pct, color, style }: { pct: number; color?: string; style?: object }) {
  const { colors, isDark } = useTheme();
  return (
    <View testID="acc-bar" style={[{ height: 4, borderRadius: 2, overflow: 'hidden', backgroundColor: isDark ? colors.surfaceAlt : colors.border, marginTop: 8 }, style]}>
      <View style={{ height: 4, borderRadius: 2, width: `${Math.max(3, Math.min(100, pct))}%`, backgroundColor: color ?? colors.azure }} />
    </View>
  );
}

/* ── Row art (44) ──────────────────────────────────────────────────────── */
export function RowArt({ name, subject, topic }: { name?: IllustrationName; subject?: unknown; topic?: string | null }) {
  // 44 is the pack's row size; the tile scales its drawing to any size.
  const size = ROW_ART as TileSize;
  return subject != null && !name ? <SubjectTile subject={subject} topic={topic} size={size} /> : <IllustrationTile name={name ?? 'generic'} size={size} />;
}

/** Dark mode: a curated still is a white board; dim it so it sits in the page. */
function DarkDim() {
  const { isDark } = useTheme();
  return isDark ? <View pointerEvents="none" style={{ ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(14,26,51,0.28)' }} /> : null;
}

/* ── Reprendre: the lesson ─────────────────────────────────────────────── */
export type ResumeLessonProps = {
  /** A curated course cover only (never an auto frame); empty → IllustrationCover. */
  uris: string[];
  crop?: number;
  /** For the fallback cover and the accent line. */
  subject: unknown;
  /** Sentence-case accent line ("Mathématiques"), or null. */
  subjectName: string | null;
  title: string;
  meta: string | null;
  /** 0–100 watched, when stored; null hides the bar. */
  pct: number | null;
  /** "12 min" on the still. */
  duration: string | null;
  /** Lesson / chapter title: picks the maths variant of the cover (subjectArtFor). */
  topic?: string | null;
  onPress: () => void;
  accessibilityLabel: string;
};
export function ResumeLesson(p: ResumeLessonProps) {
  const { colors } = useTheme();
  const accentOf = useSubjectAccentFn();
  const W = 128;
  const badge = p.duration ? (
    <View style={{ position: 'absolute', right: 5, bottom: 5, paddingHorizontal: 5, paddingVertical: 2, borderRadius: 4, backgroundColor: 'rgba(14,26,51,0.78)' }}>
      <Text style={{ color: '#FFFFFF', fontFamily: fonts.medium, fontSize: 11, lineHeight: 14, fontVariant: ['tabular-nums'] }}>{p.duration}</Text>
    </View>
  ) : null;
  return (
    <Press onPress={p.onPress} accessibilityRole="button" accessibilityLabel={p.accessibilityLabel}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, opacity: pressed ? 0.75 : 1 })}>
      <View style={{ width: W }}>
        {p.uris.length ? (
          <BoardCover uris={p.uris} crop={p.crop ?? 0} play playSize={30} style={{ width: W, borderRadius: CORNER, overflow: 'hidden', backgroundColor: colors.surface }}><DarkDim />{badge}</BoardCover>
        ) : (
          <IllustrationCover subject={p.subject} topic={p.topic} width={W} aspect="wide" play duration={p.duration ?? undefined} />
        )}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        {p.subjectName ? (
          <Text numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: accentOf(p.subject) || colors.azure }}>{p.subjectName}</Text>
        ) : null}
        <Text numberOfLines={2} style={{ ...TITLE, color: colors.ink }}>{p.title}</Text>
        {p.meta ? <Text numberOfLines={1} style={{ ...META, color: colors.muted, marginTop: 2, fontVariant: ['tabular-nums'] }}>{p.meta}</Text> : null}
        {p.pct != null ? <Bar pct={p.pct} /> : null}
      </View>
    </Press>
  );
}

/* ── A plain row: tile, title, meta, chevron ───────────────────────────── */
export type RowStatus = { state: StatusState; detail?: string | null; isCreole?: boolean };
export function LineRow({ tile, title, meta, status, onPress, accessibilityLabel, last, right, busy, pct }: {
  tile: React.ReactNode; title: string; meta?: string | null;
  /** A state shows as the shared StatusTag (dot + word, then " / detail"), in place of the meta line. */
  status?: RowStatus | null;
  onPress?: () => void; accessibilityLabel?: string;
  last?: boolean; right?: React.ReactNode; busy?: boolean; pct?: number | null;
}) {
  const { colors } = useTheme();
  return (
    <Press onPress={onPress} disabled={!onPress || busy} accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={accessibilityLabel ?? [title, meta].filter(Boolean).join(', ')} accessibilityState={busy ? { busy: true } : undefined}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', gap: ROW_GAP, paddingVertical: 11,
        borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.hairline, opacity: pressed || busy ? 0.6 : 1,
      })}>
      {tile}
      <View style={{ flex: 1, minWidth: 0, marginRight: 4 }}>
        <Text numberOfLines={1} style={{ ...TITLE, color: colors.ink }}>{title}</Text>
        {status ? (
          <StatusTag state={status.state} detail={status.detail ?? undefined} isCreole={status.isCreole} style={{ marginTop: 1 }} />
        ) : meta ? <Text numberOfLines={1} style={{ ...META, color: colors.muted, marginTop: 1, fontVariant: ['tabular-nums'] }}>{meta}</Text> : null}
        {pct != null ? <Bar pct={pct} style={{ marginTop: 6 }} /> : null}
      </View>
      {right ?? (onPress ? <Icon as={ChevronRight} size="md" color={colors.muted} /> : null)}
    </Press>
  );
}

/* ── Tes objectifs ─────────────────────────────────────────────────────── */
export type GoalKey = 'bac' | 'prefac' | 'progress';
export function GoalTiles({ items, active, onOpen }: {
  items: { key: GoalKey; label: string }[]; active: GoalKey | null; onOpen: (k: GoalKey) => void;
}) {
  const { colors } = useTheme();
  const col = useColumnWidth();
  const w = Math.floor((col - GAP * 2) / 3);
  return (
    <View style={{ flexDirection: 'row', gap: GAP }}>
      {items.map((it) => {
        const on = it.key === active;
        return (
          <Press key={it.key} onPress={() => onOpen(it.key)} accessibilityRole="button" accessibilityLabel={it.label}
            accessibilityState={{ selected: on }} style={({ pressed }) => ({ width: w, opacity: pressed ? 0.75 : 1 })}>
            <IllustrationCover name={(it.key === 'progress' ? 'mountain' : it.key) as IllustrationName} width={w} aspect="square" />
            {/* Label flush with its tile (x = tile x); the goal's dot trails it. */}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }}>
              <Text numberOfLines={1} style={{ ...TITLE, color: colors.ink, flexShrink: 1 }}>{it.label}</Text>
              {on ? <View testID={`goal-active-${it.key}`} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.azure }} /> : null}
            </View>
          </Press>
        );
      })}
    </View>
  );
}

/* ── Ton établissement ─────────────────────────────────────────────────── */
/** One 44pt row like every other on Accueil: school, then "N apprenants / 3e cette semaine" (real parts only). */
export function schoolRowMeta(members: number | null, rank: number | null, t: (fr: string, ht: string) => string): string | null {
  const membersLine = members != null ? t(`${members} apprenants`, `${members} elèv`) : null;
  const rankText = rank != null ? (rank === 1 ? t('1re', '1ye') : t(`${rank}e`, `${rank}yèm`)) : null;
  const rankLine = rankText ? t(`École ${rankText} cette semaine`, `Lekòl ${rankText} semèn sa a`) : null;
  return [membersLine, rankLine].filter(Boolean).join(' / ') || null;
}
export function SchoolCard({ name, members, rank, onPress, t }: {
  name: string; members: number | null; rank: number | null; onPress: () => void; t: (fr: string, ht: string) => string;
}) {
  return <LineRow last tile={<RowArt name="school" />} title={name} meta={schoolRowMeta(members, rank, t)} onPress={onPress} />;
}

/* ── Mes matières ──────────────────────────────────────────────────────── */
export type SubjectCell = { key: string; subject: unknown; name: string; onPress: () => void; spoken?: string | null };
export function SubjectGrid({ items }: { items: SubjectCell[] }) {
  const { colors } = useTheme();
  const col = useColumnWidth();
  const w = Math.floor((col - GAP * 3) / 4);
  return (
    <View style={{ flexDirection: 'row', gap: GAP }}>
      {items.slice(0, 4).map((s) => (
        <Press key={s.key} onPress={s.onPress} accessibilityRole="button" accessibilityLabel={[s.name, s.spoken].filter(Boolean).join(', ')}
          style={({ pressed }) => ({ width: w, opacity: pressed ? 0.75 : 1 })}>
          <IllustrationCover subject={s.subject} width={w} aspect="square" />
          <Text numberOfLines={1} style={{ ...TITLE, marginTop: 8, color: colors.ink }}>{s.name}</Text>
        </Press>
      ))}
    </View>
  );
}

/* ── Recommandé pour toi ───────────────────────────────────────────────── */
export type RecommendedCell = {
  key: string; title: string; meta: string | null; uris: string[]; crop?: number; subject: unknown; onPress: () => void;
  /** "12 min", for the Reprendre fallback's badge. */
  duration?: string | null;
  /** Lesson / chapter title, for the cover's maths variant and composition. */
  topic?: string | null;
};
export function RecommendedGrid({ items }: { items: RecommendedCell[] }) {
  const { colors } = useTheme();
  const col = useColumnWidth();
  const w = Math.floor((col - GAP) / 2);
  const shown = items.slice(0, 2);
  // Two 16:9 cards or nothing (P4-R2): a lone row under a section title read as an empty state.
  if (shown.length < 2) return null;
  // One art language per row: curated covers only when every tile has one.
  const curated = shown.every((it) => it.uris.length > 0);
  return (
    <View style={{ flexDirection: 'row', gap: GAP }}>
      {shown.map((it) => (
        <Press key={it.key} onPress={it.onPress} accessibilityRole="button" accessibilityLabel={[it.title, it.meta].filter(Boolean).join('. ')}
          style={({ pressed }) => ({ width: w, opacity: pressed ? 0.75 : 1 })}>
          {curated ? (
            <BoardCover uris={it.uris} crop={it.crop ?? 0} style={{ width: w, borderRadius: CORNER, overflow: 'hidden', backgroundColor: colors.surface }}><DarkDim /></BoardCover>
          ) : (
            <IllustrationCover subject={it.subject} topic={it.topic} seed={it.key} width={w} aspect="wide" />
          )}
          <Text numberOfLines={2} style={{ ...TITLE, marginTop: 8, color: colors.ink }}>{it.title}</Text>
          {it.meta ? <Text numberOfLines={1} style={{ ...META, marginTop: 2, color: colors.muted, fontVariant: ['tabular-nums'] }}>{it.meta}</Text> : null}
        </Press>
      ))}
    </View>
  );
}

/* ── Ta progression ────────────────────────────────────────────────────── */
export function ProgressCard({ pct, delta, t }: { pct: number; delta: number | null; t: (fr: string, ht: string) => string }) {
  const { colors } = useTheme();
  const deltaText = delta != null && delta !== 0 ? (delta > 0 ? t(`+${delta} points`, `+${delta} pwen`) : t(`${delta} points`, `${delta} pwen`)) : null;
  const line = [t('Précision cette semaine', 'Presizyon semèn sa a'), deltaText].filter(Boolean).join(' / ');
  return (
    <View accessible accessibilityLabel={`${pct} %, ${line}`} style={{ backgroundColor: colors.surface, borderRadius: CORNER, padding: 12 }}>
      <Text style={{ fontFamily: fonts.numeral, fontSize: 28, lineHeight: 34, letterSpacing: -0.6, color: colors.ink, fontVariant: ['tabular-nums'] }}>{`${pct} %`}</Text>
      <Text numberOfLines={1} style={{ ...META, color: colors.muted }}>{line}</Text>
      <Bar pct={pct} />
    </View>
  );
}
