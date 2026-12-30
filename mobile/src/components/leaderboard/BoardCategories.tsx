/**
 * Classements: the category boards under the main podium (Ted, 2026-12-29:
 * "best at this, best at that, per category; most people feel appreciated;
 * some prizes worth more; see how your school is doing").
 *
 *   Catégories
 *   [▣ Progression  Or ] [▣ Records  Or ] [▣ Ton école  Argent ] …   filled cards, scroll sideways
 *    Toi / 2e              3 jeux             Toi / 1re
 *
 *   ① (face) Ted J.                +420 XP     medal discs for 1–3 in the
 *   ② (face) Ana P.                +310 XP     category's tier colours
 *   ③ …
 *   12 (face) Toi                   +40 XP     your row when below the cut
 *
 * A category's medal says what it is worth: gold (progress, game records),
 * silver (your school, your city), bronze (départements). Categories without
 * data are not shown (utils/boardCategories). Filled surfaces only, no outline
 * containers (R6 item 3). Data: hooks/useBoardCategories.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet, useWindowDimensions } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import useStore from '../../contexts/store';
import { useTheme, fonts, CORNER } from '../../theme/theme';
import { useReduceMotion } from '../../utils/motion';
import { tapLight } from '../../utils/haptics';
import { IllustrationTile, artFor, type IllustrationName } from '../illustrations';
import { Avatar as FaceAvatar } from '../arena/art';
import { GameArt } from '../games/gameArt';
import { GAMES } from '../../data/games';
import { displaySchoolName } from '../arena/schoolName';
import { useBoardCategories } from '../../hooks/useBoardCategories';
import { placeWord, type BoardCategory, type CategoryKey, type CategoryRow, type CategoryTier } from '../../utils/boardCategories';

const nf = (n: unknown) => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

/** Medal colours: the podium's rings (gold / silver / bronze). */
export const MEDAL: Record<CategoryTier, string> = { gold: '#E8B931', silver: '#A7B0BE', bronze: '#C98A5B' };
const PLACE_TIER: Record<number, CategoryTier> = { 1: 'gold', 2: 'silver', 3: 'bronze' };

/** R7 (item 14): two whole cards per screen; the third shows only a 10pt sliver of fill, never a cut word. */
const CARD_GAP = 10;
const cardWidth = (screenW: number) => Math.floor((screenW - 40 - CARD_GAP) / 2);

type T = (fr: string, ht: string) => string;

function categoryTitle(c: BoardCategory, t: T): string {
  switch (c.key) {
    case 'progress': return t('Progression', 'Pwogrè');
    case 'records': return t('Records par jeu', 'Rekò pa jwèt');
    case 'school': return t('Ton école', 'Lekòl ou');
    case 'city': return c.label ? c.label : t('Ta ville', 'Vil ou');
    case 'cities': return t('Villes', 'Vil yo');
    case 'newcomers': return t('Nouveaux', 'Nouvo');
    case 'department': return t('Départements', 'Depatman');
  }
}
const ART: Record<CategoryKey, IllustrationName> = {
  progress: artFor('ecole.progression'),
  records: artFor('ecole.champion'),
  school: artFor('arene.ecole'),
  city: artFor('arene.interEcoles'),
  cities: artFor('arene.interEcoles'),
  newcomers: artFor('ecole.progression'),
  department: artFor('ecole.classement'),
};

/** A small ribbon medal in the tier's colour. */
export function MedalGlyph({ tier, size = 16 }: { tier: CategoryTier; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 16 16">
      <Path d="M4 1h3l1.5 5L6 7Z M12 1H9L7.5 6 10 7Z" fill={MEDAL[tier]} opacity={0.7} />
      <Circle cx={8} cy={10.5} r={4.5} fill={MEDAL[tier]} />
    </Svg>
  );
}

/** The place: a filled medal disc for 1–3, a plain numeral after. */
export function PlaceDisc({ place }: { place: number }) {
  const { colors } = useTheme();
  if (!place) return <View style={{ width: 28, alignItems: 'center' }}><Text style={{ fontFamily: fonts.heading, fontSize: 15, color: colors.faint }}>–</Text></View>;
  const tier = PLACE_TIER[place];
  if (tier) {
    return (
      <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: MEDAL[tier], alignItems: 'center', justifyContent: 'center' }}>
        <Text maxFontSizeMultiplier={1.2} style={{ fontFamily: fonts.heading, fontSize: 13, color: '#1A1A1A', fontVariant: ['tabular-nums'] }}>{place}</Text>
      </View>
    );
  }
  return (
    <View style={{ width: 28, alignItems: 'center' }}>
      <Text maxFontSizeMultiplier={1.2} style={{ fontFamily: fonts.heading, fontSize: 15, color: colors.faint, fontVariant: ['tabular-nums'] }}>{place}</Text>
    </View>
  );
}

function CategoryCard({ c, on, onPress, t, width }: { c: BoardCategory; on: boolean; onPress: () => void; t: T; width: number }) {
  const { colors } = useTheme();
  const title = categoryTitle(c, t);
  const sub = c.key === 'records'
    ? (c.myCount ? t(`Toi : ${c.myCount} record${c.myCount > 1 ? 's' : ''}`, `Ou : ${c.myCount} rekò`) : t(`${c.rows.length} jeux`, `${c.rows.length} jwèt`))
    : c.myPlace ? t(`Toi : ${placeWord(c.myPlace, t)}`, `Ou : ${placeWord(c.myPlace, t)}`)
      : c.rows[0]?.name ?? '';
  const mine = c.key === 'records' ? !!c.myCount : !!c.myPlace;
  return (
    <Pressable testID={`board-cat-${c.key}`} onPress={onPress} accessibilityRole="tab" accessibilityState={{ selected: on }}
      accessibilityLabel={`${title}${sub ? `, ${sub}` : ''}`}>
      {({ pressed }) => (
        <View style={{ width, minHeight: 112, padding: 12, borderRadius: CORNER, backgroundColor: on ? colors.azureSoft : colors.surface, opacity: pressed ? 0.75 : 1, justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
            {/* R7: no "Or / Argent" tag (it said nothing); medals live on the rows' 1–3 discs. */}
            <IllustrationTile name={ART[c.key]} size={40} />
          </View>
          <View style={{ marginTop: 8 }}>
            <Text numberOfLines={2} maxFontSizeMultiplier={1.25} style={{ fontFamily: fonts.heading, fontSize: 15, lineHeight: 19, letterSpacing: -0.15, color: colors.ink }}>
              {c.key === 'school' && c.label ? displaySchoolName(c.label) : title}
            </Text>
            {sub ? (
              <Text numberOfLines={1} maxFontSizeMultiplier={1.25} style={{ marginTop: 2, fontFamily: mine ? fonts.bold : fonts.regular, fontSize: 13, lineHeight: 17, color: mine ? colors.azure : colors.muted }}>{sub}</Text>
            ) : null}
          </View>
        </View>
      )}
    </Pressable>
  );
}

function CategoryRowView({ r, last, t }: { r: CategoryRow; last: boolean; t: T }) {
  const { colors } = useTheme();
  const lang = useStore((s: any) => s.language);
  const game = r.gameId ? GAMES.find((g) => g.id === r.gameId) : null;
  const gameName = game ? (lang === 'ht' ? game.nameHt : game.name) : null;
  const value = `${r.signed ? '+' : ''}${nf(r.value)}`;
  return (
    <View accessible accessibilityLabel={[gameName, r.gameId || !r.place ? null : placeWord(r.place, t), r.name, r.isMe ? t('toi', 'ou') : null, `${value} ${r.unit}`].filter(Boolean).join(', ')}
      testID={`board-cat-row-${r.key}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8, paddingHorizontal: r.isMe ? 10 : 0, marginHorizontal: r.isMe ? -10 : 0,
        borderRadius: r.isMe ? CORNER : 0, backgroundColor: r.isMe ? colors.azureSoft : 'transparent',
        borderBottomWidth: last || r.isMe ? 0 : StyleSheet.hairlineWidth, borderBottomColor: colors.border }}>
      {r.gameId ? <GameArt gameId={r.gameId} size={36} /> : <PlaceDisc place={r.place} />}
      {!r.gameId && r.uid ? (
        <View style={{ width: 32, height: 32, borderRadius: 16, overflow: 'hidden', backgroundColor: colors.surface }}>
          <FaceAvatar seed={r.uid} config={r.avatar ?? null} size={32} framed={false} />
        </View>
      ) : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        {gameName ? <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 17, color: colors.muted }}>{gameName}</Text> : null}
        <Text numberOfLines={1} style={{ fontFamily: fonts.heading, fontSize: 15, lineHeight: 20, color: r.isMe ? colors.azureInk : colors.ink }}>
          {r.isMe && !r.name ? t('Toi', 'Ou') : <>{r.name}{r.isMe ? t(' (toi)', ' (ou)') : ''}</>}
        </Text>
      </View>
      <Text maxFontSizeMultiplier={1.2} style={{ fontFamily: fonts.heading, fontSize: 15, color: r.signed && Number(r.value) > 0 ? colors.successInk : colors.ink, fontVariant: ['tabular-nums'] }}>
        {value}<Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.muted }}>{` ${r.unit}`}</Text>
      </Text>
    </View>
  );
}

export function BoardCategoriesView({ categories, t }: { categories: BoardCategory[]; t: T }) {
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  const { width: screenW } = useWindowDimensions();
  const cardW = cardWidth(screenW || 390);
  const [sel, setSel] = useState<CategoryKey | null>(null);
  const current = useMemo(() => categories.find((c) => c.key === sel) ?? categories[0] ?? null, [categories, sel]);
  useEffect(() => { if (sel && !categories.some((c) => c.key === sel)) setSel(null); }, [categories, sel]);
  if (!current) return null;
  return (
    <View testID="board-categories" style={{ marginTop: 28 }}>
      <Text accessibilityRole="header" style={{ fontFamily: fonts.heading, fontSize: 20, lineHeight: 26, letterSpacing: -0.4, color: colors.ink, marginBottom: 12 }}>
        {t('Catégories', 'Kategori')}
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist"
        style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: CARD_GAP }} decelerationRate="fast" snapToInterval={cardW + CARD_GAP} snapToAlignment="start">
        {categories.map((c) => (
          <CategoryCard key={c.key} c={c} width={cardW} on={c.key === current.key} t={t} onPress={() => { if (c.key !== current.key) { tapLight(); setSel(c.key); } }} />
        ))}
      </ScrollView>
      <Animated.View key={current.key} entering={reduce ? undefined : FadeIn.duration(220)} style={{ marginTop: 12 }} testID={`board-cat-panel-${current.key}`}>
        {current.rows.map((r, i) => (
          <CategoryRowView key={r.key} r={r} t={t} last={i === current.rows.length - 1 && !current.meRow} />
        ))}
        {current.meRow ? <View style={{ marginTop: 6 }}><CategoryRowView r={current.meRow} t={t} last /></View> : null}
        {current.nudge ? (
          <Text testID="board-cat-nudge" numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ marginTop: 8, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted }}>
            {t('Gagne des XP cette semaine pour y entrer.', 'Genyen XP semèn sa a pou w antre.')}
          </Text>
        ) : null}
      </Animated.View>
    </View>
  );
}

/** The categories, read from the board's public data; nothing while loading or empty. */
export default function BoardCategories() {
  const lang = useStore((s: any) => s.language);
  const t: T = (fr, ht) => (lang === 'ht' ? ht : fr);
  const { categories, isLoading } = useBoardCategories(true);
  if (isLoading || !categories.length) return null;
  return <BoardCategoriesView categories={categories} t={t} />;
}
