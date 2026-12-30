/**
 * "Pour aujourd'hui" (P4-R5, owner: "could be more premium"): one horizontal
 * carousel, snap, the next card peeking 12pt (R7: its edge, no text), no page dots.
 *
 *   Focal card (today's task, always first): a flat soft wash of the
 *   subject's accent (brand azure without a subject), the 56pt art, a 13pt
 *   subject line in the accent, the title 17 semibold, the facts with their
 *   icons ("10 questions", "15 min") and a round arrow at the bottom-right.
 *   It is as wide as the screen allows minus the peek; alone, full width.
 *
 *   Quiet cards (lesson to resume, mistakes due, chapters to work): 164pt,
 *   surface ground, 40pt art, title 15 medium (2 lines), one 13pt meta line
 *   (the status dot + evidence, or icon facts).
 *
 * Rhythm: 12pt gap, 16pt inner padding, one height (132), radius 10, no
 * borders; press scale 0.97 + a light haptic (PressableScale). On first mount
 * the cards slide in, staggered 40ms (none with Reduce Motion). Numbers come
 * from the shared today (questions / minutes as numbers, never parsed text).
 * Every card speaks its full text (accessibilityLabel).
 */
import React from 'react';
import { View, Text, ScrollView, useWindowDimensions, ActivityIndicator } from 'react-native';
import Animated, { FadeInRight } from 'react-native-reanimated';
import { Clock, ListChecks, RotateCcw, ArrowRight } from 'lucide-react-native';
import PressableScale from '../ui/PressableScale';
import { useTheme, fonts, CORNER } from '../../theme/theme';
import { useSubjectAccentFn, subjectAccentKey } from '../../theme/subjectAccent';
import { IllustrationTile, SubjectTile, type IllustrationName } from '../illustrations';
import { SkillDot } from '../ui/SkillStatus';
import type { SkillState } from '../../utils/skills';
import AppIcon from '../ui/Icon';
import SectionTitle from '../ui/SectionTitle';
import { useReduceMotion } from '../../utils/motion';
import { HOME_SECTION } from './HomeSections';

/** A quiet card's width (R5: 164, two 15pt lines of ~18 characters). */
export const CARD_W = 164;
export const CARD_H = 132;
const GAP = 12;
// R7 (no cut word at rest): the next card peeks by less than its 16pt padding,
// so only its tinted edge shows, never a sliced title.
const PEEK = 12;
const PAD = 16;

export type TodayCard = {
  key: string;
  title: string;
  /** The real subject key ("Mathématiques"), for the art and the focal wash. */
  subject?: string | null;
  /** The subject's display name, shown on the focal card (13, accent). */
  subjectLabel?: string | null;
  art?: IllustrationName;
  /** Icon facts, as numbers from the shared today. */
  questions?: number | null;
  minutes?: number | null;
  /** A skill row: its dot + evidence ("0/3"). */
  state?: SkillState | null;
  evidence?: string | null;
  /** Plain fallback line (13 muted) when there are no icon facts. */
  meta?: string | null;
  /** Mistakes due: a count with the review glyph. */
  count?: number | null;
  today?: boolean;
  busy?: boolean;
  /** The verb on the button when today's card stands alone. */
  cta?: string | null;
  /** What the task reveals, shown as an empty mark out of 20. */
  goal?: string | null;
  onPress?: () => void;
  accessibilityLabel: string;
};

const minutesLabel = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, '0')}` : ''}` : `${m} min`);

/** #RRGGBB + alpha → a flat wash over the page ground. */
const wash = (hex: string, a: number) => (/^#[0-9a-f]{6}$/i.test(hex) ? `${hex}${Math.round(a * 255).toString(16).padStart(2, '0')}` : hex);

function Fact({ icon, text, color }: { icon: any; text: string; color: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 }}>
      <AppIcon as={icon} color={color} size="xs" />
      <Text numberOfLines={2} style={{ flexShrink: 1, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color, fontVariant: ['tabular-nums'] }}>{text}</Text>
    </View>
  );
}

function Facts({ c, t, busyWord, color, words }: {
  c: TodayCard; t: (fr: string, ht: string) => string; busyWord: string; color: string; words: boolean;
}) {
  if (c.busy) return <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color }}>{busyWord}</Text>;
  const q = c.questions;
  const any = !!c.state || c.count != null || q != null || c.minutes != null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 18 }}>
      {c.state ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 }}>
          <SkillDot state={c.state} size={7} />
          {c.evidence ? <Text numberOfLines={2} style={{ flexShrink: 1, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color, fontVariant: ['tabular-nums'] }}>{c.evidence}</Text> : null}
        </View>
      ) : null}
      {c.count != null ? <Fact icon={RotateCcw} text={words ? t(`${c.count} à revoir`, `${c.count} pou revize`) : String(c.count)} color={color} /> : null}
      {q != null ? <Fact icon={ListChecks} text={words ? t(`${q} ${q > 1 ? 'questions' : 'question'}`, `${q} kesyon`) : t(`${q} q`, `${q} k`)} color={color} /> : null}
      {c.minutes != null ? <Fact icon={Clock} text={minutesLabel(c.minutes)} color={color} /> : null}
      {!any && c.meta ? <Text numberOfLines={2} style={{ flexShrink: 1, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color }}>{c.meta}</Text> : null}
    </View>
  );
}

function Art({ c, size }: { c: TodayCard; size: 40 | 56 }) {
  // Tiles come in 40/44/48/64/96: the focal 56 is the 64 drawing scaled (same art, no new size).
  const tile = c.subject
    ? <SubjectTile subject={c.subject} topic={c.title} size={size === 56 ? 64 : 40} />
    : <IllustrationTile name={c.art ?? 'quiz'} size={size === 56 ? 64 : 40} />;
  if (size === 40) return tile;
  return (
    <View style={{ width: 56, height: 56, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ transform: [{ scale: 56 / 64 }] }}>{tile}</View>
    </View>
  );
}

function FocalCard({ c, width, t, busyWord }: { c: TodayCard; width: number; t: (fr: string, ht: string) => string; busyWord: string }) {
  const { colors, isDark } = useTheme();
  const accentOf = useSubjectAccentFn();
  const accent = c.subject && subjectAccentKey(c.subject) ? accentOf(c.subject) : colors.azure;
  return (
    <PressableScale onPress={c.busy ? undefined : c.onPress} pressedScale={0.97} accessibilityRole="button"
      accessibilityLabel={c.accessibilityLabel} accessibilityState={c.busy ? { busy: true } : undefined} testID="today-card-today"
      style={{ width, height: CARD_H, padding: PAD, borderRadius: CORNER, backgroundColor: wash(accent, isDark ? 0.18 : 0.1), flexDirection: 'row', gap: 14 }}>
      <Art c={c} size={56} />
      <View style={{ flex: 1, minWidth: 0 }}>
        {c.subjectLabel ? (
          <Text numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: accent }}>{c.subjectLabel}</Text>
        ) : null}
        <Text numberOfLines={c.subjectLabel ? 1 : 2} style={{ fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, letterSpacing: -0.2, color: colors.ink, marginTop: c.subjectLabel ? 2 : 0 }}>{c.title}</Text>
        <View style={{ flex: 1 }} />
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Facts c={c} t={t} busyWord={busyWord} color={colors.muted} words />
          </View>
          <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: accent, alignItems: 'center', justifyContent: 'center' }}>
            {c.busy
              ? <ActivityIndicator size="small" color={isDark ? colors.bg : '#FFFFFF'} />
              : <AppIcon as={ArrowRight} color={isDark ? colors.bg : '#FFFFFF'} size="sm" />}
          </View>
        </View>
      </View>
    </PressableScale>
  );
}

/** Today's task with nothing beside it: what you get, then one full button. */
function SoloCard({ c, width, t, busyWord }: { c: TodayCard; width: number; t: (fr: string, ht: string) => string; busyWord: string }) {
  const { colors, isDark } = useTheme();
  const accentOf = useSubjectAccentFn();
  const accent = c.subject && subjectAccentKey(c.subject) ? accentOf(c.subject) : colors.azure;
  const onAccent = isDark ? colors.bg : '#FFFFFF';
  return (
    <PressableScale onPress={c.busy ? undefined : c.onPress} pressedScale={0.98} accessibilityRole="button"
      accessibilityLabel={c.accessibilityLabel} accessibilityState={c.busy ? { busy: true } : undefined} testID="today-card-today"
      style={{ width, padding: PAD, gap: 16, borderRadius: CORNER, backgroundColor: wash(accent, isDark ? 0.18 : 0.1) }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Art c={c} size={56} />
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          {c.subjectLabel ? (
            <Text numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: accent }}>{c.subjectLabel}</Text>
          ) : null}
          <Text numberOfLines={2} style={{ fontFamily: fonts.heading, fontSize: 19, lineHeight: 24, letterSpacing: -0.3, color: colors.ink }}>{c.title}</Text>
          <Facts c={c} t={t} busyWord={busyWord} color={colors.muted} words />
        </View>
      </View>
      {c.goal ? (
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
            <Text style={{ fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: colors.muted }}>{c.goal}</Text>
            <Text>
              <Text style={{ fontFamily: fonts.heading, fontSize: 22, color: accent }}>?</Text>
              <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: colors.muted }}> / 20</Text>
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 3 }}>
            {Array.from({ length: 20 }, (_, i) => (
              <View key={i} style={{ flex: 1, height: 6, borderRadius: 2, backgroundColor: wash(accent, 0.22) }} />
            ))}
          </View>
        </View>
      ) : null}
      <View style={{ height: 46, borderRadius: CORNER, backgroundColor: accent, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
        {c.busy ? <ActivityIndicator size="small" color={onAccent} /> : (
          <>
            <Text style={{ fontFamily: fonts.heading, fontSize: 16, color: onAccent }}>{c.cta}</Text>
            <AppIcon as={ArrowRight} color={onAccent} size="sm" />
          </>
        )}
      </View>
    </PressableScale>
  );
}

function QuietCard({ c, width, t, busyWord }: { c: TodayCard; width: number; t: (fr: string, ht: string) => string; busyWord: string }) {
  const { colors } = useTheme();
  // Alone, a quiet card takes the row form (art left), full width.
  const row = width > CARD_W;
  return (
    <PressableScale onPress={c.busy ? undefined : c.onPress} pressedScale={0.97} accessibilityRole="button"
      accessibilityLabel={c.accessibilityLabel} testID="today-card"
      style={{ width, height: row ? undefined : CARD_H, minHeight: row ? 72 : undefined, paddingHorizontal: PAD, paddingVertical: row ? 14 : 12, borderRadius: CORNER, backgroundColor: colors.surface, gap: row ? 12 : 8, flexDirection: row ? 'row' : 'column', alignItems: row ? 'center' : 'stretch' }}>
      <Art c={c} size={40} />
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Text numberOfLines={2} style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 19, color: colors.ink, flexShrink: 1 }}>{c.title}</Text>
        {!row ? <View style={{ flex: 1 }} /> : null}
        <Facts c={c} t={t} busyWord={busyWord} color={colors.muted} words={row} />
      </View>
    </PressableScale>
  );
}

export default function TodayCarousel({ title, cards, t, gutter = 20 }: {
  title: string; cards: TodayCard[]; t: (fr: string, ht: string) => string; gutter?: number;
}) {
  const { width: screenW } = useWindowDimensions();
  const reduce = useReduceMotion();
  // Animate in only on the first mount with cards (not on every data refresh).
  const entered = React.useRef(false);
  const animate = !reduce && !entered.current;
  React.useEffect(() => { if (cards.length) entered.current = true; }, [cards.length]);
  if (!cards.length) return null;

  const busyWord = t('Préparation…', 'N ap prepare…');
  const full = screenW - gutter * 2;
  const alone = cards.length === 1;
  const focalW = alone ? full : Math.max(CARD_W, full + gutter - GAP - PEEK);
  const widths = cards.map((c, i) => (alone ? full : i === 0 && c.today ? focalW : CARD_W));
  // Snap to each card's start (the focal is wider than the rest).
  const offsets: number[] = [];
  widths.reduce((x, w) => { offsets.push(x); return x + w + GAP; }, 0);

  return (
    <View>
      <View style={{ paddingHorizontal: gutter }}><SectionTitle style={HOME_SECTION} title={title} /></View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} decelerationRate="fast"
        snapToOffsets={offsets} snapToAlignment="start" scrollEnabled={!alone}
        contentContainerStyle={{ paddingHorizontal: gutter, gap: GAP }} testID="today-carousel">
        {cards.map((c, i) => (
          <Animated.View key={c.key} entering={animate ? FadeInRight.duration(320).delay(i * 40) : undefined}>
            {c.today && i === 0 && alone && c.cta
              ? <SoloCard c={c} width={widths[i]} t={t} busyWord={busyWord} />
              : c.today && i === 0
              ? <FocalCard c={c} width={widths[i]} t={t} busyWord={busyWord} />
              : <QuietCard c={c} width={widths[i]} t={t} busyWord={busyWord} />}
          </Animated.View>
        ))}
      </ScrollView>
    </View>
  );
}
