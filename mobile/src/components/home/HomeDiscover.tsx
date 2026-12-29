/**
 * Home redesign (Ted, 2026-12-28 "yes everything"): the sections between the
 * today block and "Mes cours", plus the Arène row. Each is compact (≤ ~100pt),
 * flat, one corner (10), real data only; a section with nothing true to show
 * is not rendered by the screen.
 *
 *   GoalsRow        Tes objectifs: Bac / Préfac / Progresser, the student's own lit
 *   SubjectsRail    Mes matières: 64pt subject tiles, name, a thin bar in the accent
 *   RecommendedPair Recommandé pour toi: two real lesson stills, 2-up
 *   ArenaRow        Dans l'Arène: one row, Partie rapide + Défier un ami
 */
import React from 'react';
import { View, Text, ScrollView, useWindowDimensions } from 'react-native';
import { Swords } from 'lucide-react-native';
import { Press } from '../bd';
import { useTheme, fonts, CORNER } from '../../theme/theme';
import { useSubjectAccentFn } from '../../theme/subjectAccent';
import { IllustrationTile, SubjectTile, ILLUSTRATIONS } from '../illustrations';
import LessonStill from '../ui/LessonStill';
import { QuietSectionTitle, HOME_SECTION, HOME_GUTTER } from './HomeSections';
import Icon from '../ui/Icon';

type T = (fr: string, ht: string) => string;

/** A plain 20pt section header (no link). */
function Header({ title }: { title: string }) {
  const { colors } = useTheme();
  return (
    <View style={HOME_SECTION}>
      <Text accessibilityRole="header" style={{ fontFamily: fonts.heading, fontSize: 20, lineHeight: 26, letterSpacing: -0.4, color: colors.ink }}>{title}</Text>
    </View>
  );
}

/* ── Tes objectifs ─────────────────────────────────────────────────────── */
export type GoalKey = 'bac' | 'prefac' | 'progress';
export function GoalsRow({ items, active, onOpen, t }: {
  items: { key: GoalKey; label: string }[];
  /** The student's own goal (from the class): lit in the brand wash. */
  active: GoalKey | null;
  onOpen: (key: GoalKey) => void;
  t: T;
}) {
  const { colors } = useTheme();
  return (
    <View>
      <Header title={t('Tes objectifs', 'Objektif ou yo')} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {items.map((it) => {
          const on = it.key === active;
          const Art = ILLUSTRATIONS[it.key];
          return (
            <Press key={it.key} onPress={() => onOpen(it.key)} accessibilityRole="button"
              accessibilityLabel={it.label} accessibilityState={{ selected: on }}
              style={({ pressed }) => ({
                flexGrow: 1, flexShrink: 1, height: 52, borderRadius: CORNER, backgroundColor: on ? colors.azureSoft : colors.surface,
                flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 10,
                opacity: pressed ? 0.7 : 1,
              })}>
              <Art size={28} halo={false} />
              <Text numberOfLines={1}
                style={{ flexShrink: 1, fontFamily: fonts.heading, fontSize: 15, lineHeight: 20, letterSpacing: -0.1, color: on ? colors.azureInk : colors.ink }}>
                {it.label}
              </Text>
            </Press>
          );
        })}
      </View>
    </View>
  );
}

/* ── Mes matières ──────────────────────────────────────────────────────── */
export type SubjectItem = {
  key: string;
  /** Anything SubjectTile resolves: a subject name, code or course object. */
  subject: unknown;
  name: string;
  /** 0–100 when measured; null hides the bar. */
  pct: number | null;
  /** What a screen reader says for the mark ("environ 62 pour cent"). */
  spoken?: string | null;
  onPress: () => void;
};
const SUBJECT_W = 80;
export function SubjectsRail({ items, onAll, t }: { items: SubjectItem[]; onAll?: () => void; t: T }) {
  const { colors, isDark } = useTheme();
  const accentOf = useSubjectAccentFn();
  if (!items.length) return null;
  return (
    <View>
      {onAll ? (
        <QuietSectionTitle title={t('Mes matières', 'Matyè mwen yo')} action={t('Tout voir', 'Wè tout')} onAction={onAll} />
      ) : <Header title={t('Mes matières', 'Matyè mwen yo')} />}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -HOME_GUTTER }}
        contentContainerStyle={{ paddingHorizontal: HOME_GUTTER, gap: 12 }} accessibilityLabel={t('Mes matières', 'Matyè mwen yo')}>
        {items.map((s) => (
          <Press key={s.key} onPress={s.onPress} accessibilityRole="button"
            accessibilityLabel={[s.name, s.spoken ?? (s.pct != null ? `${s.pct} %` : null)].filter(Boolean).join(', ')}
            style={({ pressed }) => ({ width: SUBJECT_W, alignItems: 'center', opacity: pressed ? 0.7 : 1 })}>
            <SubjectTile subject={s.subject} size={64} />
            <Text numberOfLines={1}
              style={{ width: SUBJECT_W, textAlign: 'center', marginTop: 8, fontFamily: fonts.heading, fontSize: 15, lineHeight: 20, letterSpacing: -0.1, color: colors.ink }}>
              {s.name}
            </Text>
            {/* A fixed 3pt line, so every name sits on the same baseline whether measured or not. */}
            <View style={{ width: 48, height: 3, borderRadius: 2, marginTop: 6, overflow: 'hidden', backgroundColor: s.pct != null ? (isDark ? colors.surfaceAlt : colors.surface) : 'transparent' }}>
              {s.pct != null ? <View style={{ height: 3, width: `${Math.max(4, Math.min(100, s.pct))}%`, backgroundColor: accentOf(s.subject) }} /> : null}
            </View>
          </Press>
        ))}
      </ScrollView>
    </View>
  );
}

/* ── Recommandé pour toi ──────────────────────────────────────────────── */
export type RecommendedItem = {
  key: string; title: string; meta: string | null; uris: string[]; crop?: number; onPress: () => void;
};
export function RecommendedPair({ items, t }: { items: RecommendedItem[]; t: T }) {
  const { colors } = useTheme();
  const win = useWindowDimensions();
  if (!items.length) return null;
  const column = Math.min(win.width, 680) - HOME_GUTTER * 2;
  const w = Math.floor((column - 12) / 2);
  return (
    <View>
      <Header title={t('Recommandé pour toi', 'Rekòmande pou ou')} />
      <View style={{ flexDirection: 'row', gap: 12 }}>
        {items.slice(0, 2).map((it) => (
          <Press key={it.key} onPress={it.onPress} accessibilityRole="button"
            accessibilityLabel={[it.title, it.meta].filter(Boolean).join('. ')}
            style={({ pressed }) => ({ width: w, opacity: pressed ? 0.75 : 1 })}>
            {/* 16:9 at half the column (~ 97pt): the real still of the lesson. */}
            {/* P4-R3: the one still frame (LessonStill: radius 10, light hairline, dark dim). */}
            <LessonStill uris={it.uris} crop={it.crop ?? 0} width={w} topic={it.title} />
            <Text numberOfLines={2} style={{ marginTop: 8, fontFamily: fonts.heading, fontSize: 15, lineHeight: 20, letterSpacing: -0.1, color: colors.ink }}>{it.title}</Text>
            {it.meta ? (
              <Text numberOfLines={1} style={{ marginTop: 2, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, fontVariant: ['tabular-nums'] }}>{it.meta}</Text>
            ) : null}
          </Press>
        ))}
      </View>
    </View>
  );
}

/* ── Dans l'Arène ──────────────────────────────────────────────────────── */
export function ArenaRow({ rank, onQuick, onChallenge, onAll, t }: {
  /** This week's rank on the board, when the board holds this week's entry. */
  rank: number | null;
  onQuick: () => void; onChallenge: () => void; onAll: () => void; t: T;
}) {
  const { colors } = useTheme();
  const rankText = rank ? t(`${rank}${rank === 1 ? 'er' : 'e'} cette semaine`, `${rank}${rank === 1 ? 'ye' : 'yèm'} semèn sa a`) : null;
  return (
    <View>
      <QuietSectionTitle title={t('Dans l’Arène', 'Nan Arèn nan')} action={t('Tout voir', 'Wè tout')} onAction={onAll} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Press onPress={onQuick} accessibilityRole="button"
          accessibilityLabel={[t('Partie rapide', 'Pati rapid'), rankText].filter(Boolean).join(', ')}
          style={({ pressed }) => ({ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12, opacity: pressed ? 0.7 : 1 })}>
          <IllustrationTile name="arena" size={48} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, letterSpacing: -0.2, color: colors.ink }}>{t('Partie rapide', 'Pati rapid')}</Text>
            {rankText ? <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted, fontVariant: ['tabular-nums'] }}>{rankText}</Text> : null}
          </View>
        </Press>
        <Press onPress={onChallenge} accessibilityRole="button" accessibilityLabel={t('Défier un ami', 'Defye yon zanmi')}
          style={({ pressed }) => ({ height: 40, borderRadius: CORNER, backgroundColor: colors.surface, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 6, opacity: pressed ? 0.7 : 1 })}>
          <Icon as={Swords} color={colors.azure} size="sm" />
          <Text numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: colors.ink }}>{t('Défier un ami', 'Defye yon zanmi')}</Text>
        </Press>
      </View>
    </View>
  );
}
