/**
 * P4-R4 (owner: "the top still feels text heavy — icons, a carousel, cards"):
 * "Pour aujourd'hui" + "À travailler" as ONE horizontal carousel of small
 * cards (148pt wide, radius 10, snap, the next card peeking). Each card: a
 * 40pt illustration (the subject's art), the title (15 medium, ≤ 2 lines)
 * and one 13pt line with icons where the meaning is obvious (clock + "15
 * min", list + "10"), or the skill's dot + "0/3 justes". Today's task is
 * the first card, the page's focal: azure wash + an "Aujourd'hui" chip.
 * Every card speaks its full text (accessibilityLabel).
 */
import React from 'react';
import { View, Text, ScrollView } from 'react-native';
import { Clock, ListChecks, RotateCcw } from 'lucide-react-native';
import { Press } from '../bd';
import { useTheme, fonts, CORNER } from '../../theme/theme';
import { IllustrationTile, SubjectTile, type IllustrationName } from '../illustrations';
import { SkillDot } from '../ui/SkillStatus';
import type { SkillState } from '../../utils/skills';
import AppIcon from '../ui/Icon';
import { HomeTitle } from './HomeSections';

export const CARD_W = 148;
const GAP = 10;

export type TodayCard = {
  key: string;
  title: string;
  /** Art: the subject's drawing, else a named illustration. */
  subject?: string | null;
  art?: IllustrationName;
  /** Icon facts ("10" questions, "15 min"), shown with their glyphs. */
  questions?: number | null;
  minutes?: number | null;
  /** A skill row: its dot + evidence ("0/3 justes"). */
  state?: SkillState | null;
  evidence?: string | null;
  /** Plain fallback line (13 muted) when there are no icon facts. */
  meta?: string | null;
  /** Mistakes due: a count with the review glyph. */
  count?: number | null;
  today?: boolean;
  busy?: boolean;
  onPress?: () => void;
  accessibilityLabel: string;
};

const minutesLabel = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, '0')}` : ''}` : `${m} min`);

function Card({ c, todayWord, busyWord }: { c: TodayCard; todayWord: string; busyWord: string }) {
  const { colors } = useTheme();
  const facts = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 18 }}>
      {c.busy ? <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted }}>{busyWord}</Text> : (
        <>
          {c.state ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 1 }}>
            <SkillDot state={c.state} size={7} />
            {c.evidence ? <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, fontVariant: ['tabular-nums'] }}>{c.evidence}</Text> : null}
          </View> : null}
          {c.count != null ? <Fact icon={RotateCcw} text={String(c.count)} /> : null}
          {c.questions != null ? <Fact icon={ListChecks} text={String(c.questions)} /> : null}
          {c.minutes != null ? <Fact icon={Clock} text={minutesLabel(c.minutes)} /> : null}
          {!c.state && c.count == null && c.questions == null && c.minutes == null && c.meta
            ? <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted }}>{c.meta}</Text> : null}
        </>
      )}
    </View>
  );
  return (
    <Press onPress={c.busy ? undefined : c.onPress} accessibilityRole="button" accessibilityLabel={c.accessibilityLabel}
      testID={c.today ? 'today-card-today' : 'today-card'}
      style={({ pressed }) => ({
        width: CARD_W, minHeight: 120, padding: 12, gap: 6, borderRadius: CORNER,
        backgroundColor: c.today ? colors.azureSoft : colors.surface, opacity: pressed ? 0.8 : 1,
      })}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
        {c.subject ? <SubjectTile subject={c.subject} topic={c.title} size={40} /> : <IllustrationTile name={c.art ?? 'quiz'} size={40} />}
        {c.today ? (
          <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: CORNER, backgroundColor: colors.azureFill }}>
            <Text style={{ fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: '#FFFFFF' }}>{todayWord}</Text>
          </View>
        ) : null}
      </View>
      <Text numberOfLines={2} style={{ flex: 1, fontFamily: fonts.medium, fontSize: 15, lineHeight: 19, color: colors.ink }}>{c.title}</Text>
      {facts}
    </Press>
  );
}

function Fact({ icon, text }: { icon: any; text: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <AppIcon as={icon} color={colors.muted} size="xs" />
      <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, fontVariant: ['tabular-nums'] }}>{text}</Text>
    </View>
  );
}

export default function TodayCarousel({ title, cards, t, gutter = 20 }: {
  title: string; cards: TodayCard[]; t: (fr: string, ht: string) => string; gutter?: number;
}) {
  if (!cards.length) return null;
  return (
    <View>
      <View style={{ paddingHorizontal: gutter }}><HomeTitle title={title} /></View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} decelerationRate="fast"
        snapToInterval={CARD_W + GAP} snapToAlignment="start"
        contentContainerStyle={{ paddingHorizontal: gutter, gap: GAP }} testID="today-carousel">
        {cards.map((c) => <Card key={c.key} c={c} todayWord={t('Aujourd’hui', 'Jodi a')} busyWord={t('Préparation…', 'N ap prepare…')} />)}
      </ScrollView>
    </View>
  );
}
