/**
 * Mon école (P4-R4, Ted: "immersive and premium"): the one page that should
 * feel like belonging. The forest SchoolHero IS the header (full bleed, under
 * a light status bar): crest, name, town / class, the place this week as a
 * gold text ("3e sur 31" / "Pas encore classée"), the avatar (Profil). No separate
 * title or cover card.
 *
 *   no school   the hero says "Ajoute ton école" (guest: "Connecte-toi…") over
 *               a generic house glyph; below, the picker / sign-in and the page's sections, locked.
 *   locked      below SCHOOL_PAGE_MIN_ACTIVE active students this week (R5):
 *               the forest continues as a seats panel (SchoolSeatsPanel):
 *               "0 / 5 élèves actifs pour classer l'école dans l'Arène" (the
 *               Arène rule, same number as the Arène row) and, once classée,
 *               "7 / 10 … pour ouvrir la page de l'école"; person seats; a
 *               cream "Inviter". Below: real rows only (Jouer pour l'école,
 *               Classement des écoles when ≥ 1 school is ranked, Ta
 *               contribution when > 0), then the page's sections, locked.
 *   open        the week's numbers as equal columns (Actifs / XP cette
 *               semaine); Dans l'Arène (rank only in the header); Notre
 *               objectif collectif (ink blue until 100 %);
 *               À l'honneur (aliases only); the quiet invite.
 * "Actualités" waits for a real news source; nothing is invented.
 * Data: hooks/useSchoolPage → utils/schoolPage.
 */
import React from 'react';
import { View, Text, ScrollView, Share, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { setStatusBarStyle } from 'expo-status-bar';
import { tabBarSpace } from '../navigation/tabBarSpace';
import { UserPlus, School as SchoolIcon, LogIn } from 'lucide-react-native';
import useStore from '../contexts/store';
import { useTheme, fonts } from '../theme/theme';
import { metaLine } from '../components/bd';
import { IllustrationTile, artFor, type IllustrationName } from '../components/illustrations';
import SchoolHero, { SCHOOL_FOREST, type SchoolHeroPlace } from '../components/school/SchoolHero';
import { gradeShortLabel } from '../components/profile/gradeLabel';
import { SkeletonRows } from '../components/StateViews';
import SchoolPicker from '../components/SchoolPicker';
import { tapLight } from '../utils/haptics';
import { logInviteSent } from '../services/referralService';
import { useSchoolPage } from '../hooks/useSchoolPage';
import { useChangeSchool } from '../hooks/useChangeSchool';
import { SCHOOL_INVITE_URL } from '../config/schoolPage';
import { PackRow, PackCard, PackBar, PackAction, PACK_GUTTER } from '../components/pack/PackKit';
import { schoolPlaceShort, schoolSeats, schoolSeatsGoal, activeStudents, type Honour } from '../utils/schoolPage';
import SectionTitle from '../components/ui/SectionTitle';
import SchoolSeatsPanel from '../components/school/SchoolSeatsPanel';
import SchoolLockedPreview, { lockedSections } from '../components/school/SchoolLockedPreview';
import SchoolInsights from '../components/school/SchoolInsights';
import SchoolShareSheet from '../components/school/SchoolShareSheet';
import { useSchoolInsights } from '../hooks/useSchoolInsights';
import { useSchoolStats } from '../hooks/useSchoolStats';
import { schoolStory, type StoryState } from '../utils/schoolInsights';
import { schoolRankWord } from '../utils/schoolPage';

const nf = (n: number) => Math.round(n).toLocaleString('fr-FR').replace(/ | /g, ' ');

export default function MySchoolScreen({ navigation, route }: { navigation: any; route: any }) {
  const language = useStore((s: any) => s.language);
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const uid = useStore((s: any) => s.user?.uid ?? null);
  const toggleAuthModal = useStore((s: any) => s.toggleAuthModal);
  const setActiveTab = useStore((s: any) => s.setActiveTab);
  const { page, isLoading, myWeekXp, school: rawSchool } = useSchoolPage({ preview: route?.params?.preview, school: route?.params?.school });
  // A tab root has no back; pushed from Home it keeps one.
  const isTabRoot = navigation?.getState?.()?.type === 'tab';
  const grade = useStore((s: any) => s.grade);
  const classLabel = gradeShortLabel(grade, isCreole);
  // The forest hero runs under the status bar: light text while this page is focused.
  useFocusEffect(React.useCallback(() => {
    setStatusBarStyle('light', true);
    return () => setStatusBarStyle(isDark ? 'light' : 'dark', true);
  }, [isDark]));

  const schoolName = page.state === 'none' ? '' : page.name;
  // R4 (Ted: immersive, premium): the forest hero IS the header. It carries
  // the name, the town / class, and the place this week as plain text ("3e
  // sur 31" in gold, or "Pas encore classée"), by the ONE Arène rule
  // (schoolStatus: 5 active students), in the locked state too. Nothing below
  // repeats the rank.
  const heroMeta = page.state === 'none' ? null : metaLine(page.city ?? '', classLabel ?? '') || null;
  const heroPlace: SchoolHeroPlace | null = page.state === 'none' ? null
    : { text: schoolPlaceShort(page.status, t), ranked: page.status.ranked };
  // R6 item 13: the school's insights and the premade story post.
  const insights = useSchoolInsights(page.state === 'none' ? null : rawSchool);
  // The nightly public aggregate: subjects, games, classes, Bac, tournaments, best, region.
  const schoolStats = useSchoolStats(page.state === 'none' ? null : rawSchool, { preview: route?.params?.preview });
  const [shareOpen, setShareOpen] = React.useState(false);
  const storyState: StoryState | null = page.state === 'none' ? null
    : page.status.ranked && page.status.rank ? { kind: 'ranked', rank: page.status.rank, of: page.status.of }
      : { kind: 'forming', need: Math.max(1, page.status.playersNeeded) };
  const story = page.state !== 'none' && storyState
    ? schoolStory({ school: page.name, short: page.monogram.length > 2 ? page.monogram : null, name: insights.myName, weekXp: myWeekXp, state: storyState, url: SCHOOL_INVITE_URL }, t)
    : null;
  const openShare = () => { tapLight(); setShareOpen(true); };
  // Dev only (screenshots): edlight://ecole?share=1 style param opens the sheet.
  const devShare = typeof __DEV__ !== 'undefined' && __DEV__ && route?.params?.share === '1';
  React.useEffect(() => { if (devShare && story) setShareOpen(true); }, [devShare, !!story]); // eslint-disable-line react-hooks/exhaustive-deps
  const invite = async () => {
    if (story) { openShare(); return; }
    tapLight();
    const message = schoolName
      ? t(`Rejoins ${schoolName} sur EdLight Academy : ${SCHOOL_INVITE_URL}`, `Vin rejwenn ${schoolName} sou EdLight Academy : ${SCHOOL_INVITE_URL}`)
      : t(`Viens apprendre avec moi sur EdLight Academy : ${SCHOOL_INVITE_URL}`, `Vin aprann avè m sou EdLight Academy : ${SCHOOL_INVITE_URL}`);
    try { await Share.share({ message }); logInviteSent('other'); } catch { /* dismissed */ }
  };

  // "Ajoute ton école": the same picker + save as Home and Profil.
  const [pickerOpen, setPickerOpen] = React.useState(false);
  const { choose, saving } = useChangeSchool(null);
  const addSchool = () => {
    tapLight();
    if (!uid) { setActiveTab?.('signin'); toggleAuthModal?.(); return; }
    if (!saving) setPickerOpen(true);
  };

  const goArena = () => { tapLight(); navigation.navigate('Main', { screen: 'Trivia', params: { hub: 'jouer' } }); };
  const goBoard = () => { tapLight(); navigation.navigate('Leaderboard'); };

  const honourLabel = (h: Honour) => h.kind === 'champion' ? t('Champion', 'Chanpyon')
    : h.kind === 'progress' ? t('Progression', 'Pwogrè') : t('Régularité', 'Regilarite');
  const honourValue = (h: Honour) => h.kind === 'champion' ? `${nf(h.value)} XP`
    : h.kind === 'progress' ? `+${nf(h.value)} XP` : t(`${h.value} j sur 7`, `${h.value} j sou 7`);
  const honourArt = (h: Honour): IllustrationName => artFor(h.kind === 'champion' ? 'ecole.champion' : h.kind === 'progress' ? 'ecole.progression' : 'ecole.regularite');
  const schoolsRanked = (n: number) => t(n === 1 ? '1 école classée' : `${n} écoles classées`, `${n} lekòl klase`);
  // Green = done (rule 6): a bar stays ink blue until it is full.
  const barColor = (pct: number) => (pct >= 100 ? colors.successFill : colors.azure);
  const lockedWord = t('verrouillé', 'fèmen');

  let body: React.ReactNode = null;
  if (page.state === 'none') {
    // The hero says "Ajoute ton école"; here the one button, then what the
    // page holds (R5: no helper caption).
    body = (
      <View style={{ marginTop: 20 }} testID="school-add">
        <PackAction testID="school-add-action" onPress={addSchool} loading={!!uid && saving}
          icon={uid ? SchoolIcon : LogIn} label={uid ? t('Choisir mon école', 'Chwazi lekòl mwen') : t('Se connecter', 'Konekte')} />
        <SectionTitle title={t('La page de l’école', 'Paj lekòl la')} />
        <SchoolLockedPreview sections={lockedSections(t)} lockedLabel={lockedWord} />
      </View>
    );
  } else if (isLoading) {
    body = <SkeletonRows rows={4} style={{ marginTop: 24 }} />;
  } else if (page.state === 'locked') {
    // R5 (what every real student sees today): the forest panel above holds
    // the count, the seats and Inviter. Here only real rows, then the
    // sections the page opens, locked, so the page has its final shape.
    const showBoard = page.of > 0;
    const showMine = myWeekXp > 0;
    body = (
      <View testID="school-locked" style={{ marginTop: 8 }}>
        <PackRow art={artFor('ecole.jouerArene')} title={t('Jouer pour l’école', 'Jwe pou lekòl la')}
          onPress={goArena} last={!showBoard && !showMine} testID="school-row-arena" />
        {showBoard ? (
          <PackRow art={artFor('ecole.classement')} title={t('Classement des écoles', 'Klasman lekòl yo')}
            subtitle={schoolsRanked(page.of)} onPress={goBoard} last={!showMine} testID="school-row-board" />
        ) : null}
        {showMine ? (
          <PackRow art={artFor('ecole.progression')} title={t('Ta contribution', 'Kontribisyon ou')}
            subtitle={insights.myPlace
              ? t(`${schoolRankWord(insights.myPlace.place, t)} sur ${insights.myPlace.of} / ${nf(myWeekXp)} XP cette semaine`, `${schoolRankWord(insights.myPlace.place, t)} sou ${insights.myPlace.of} / ${nf(myWeekXp)} XP semèn sa a`)
              : t(`${nf(myWeekXp)} XP cette semaine`, `${nf(myWeekXp)} XP semèn sa a`)} last testID="school-row-mine"
            accessibilityLabel={t(`Ta contribution, ${nf(myWeekXp)} XP cette semaine`, `Kontribisyon ou, ${nf(myWeekXp)} XP semèn sa a`)} />
        ) : null}
        {/* The forest panel above carries the share action (Inviter): no second one here. */}
        <SchoolInsights records={insights.records} nearby={insights.nearby} onShare={openShare} t={t} lang={isCreole ? 'ht' : 'fr'} withAction={false} stats={schoolStats.view} onHideMe={() => { schoolStats.hideMe().catch(() => {}); }} />
        <SectionTitle title={t('La page de l’école', 'Paj lekòl la')} />
        <SchoolLockedPreview sections={lockedSections(t)} lockedLabel={lockedWord} />
      </View>
    );
  } else {
    const stats = [
      // The place is in the header and the Arène row (R3): not a third time here.
      { key: 'active', value: String(page.active), label: t('Actifs cette semaine', 'Aktif semèn sa a'), a11y: t(`${page.active} élèves actifs cette semaine`, `${page.active} elèv aktif semèn sa a`) },
      { key: 'xp', value: nf(page.weekXp), label: t('XP cette semaine', 'XP semèn sa a'), a11y: t(`${nf(page.weekXp)} XP gagnés cette semaine`, `${nf(page.weekXp)} XP genyen semèn sa a`) },
    ].filter(Boolean) as { key: string; value: string; label: string; a11y: string }[];
    // R4: the rank is in the header only; the rows say what they open.
    const goal = page.goal;
    const goalPct = goal ? Math.min(100, Math.round((goal.done / goal.target) * 100)) : 0;
    body = (
      <>
        {/* R4: the week's numbers as equal columns (28pt), hairline between. */}
        <View testID="school-stats" style={{ marginTop: 20, flexDirection: 'row' }}>
          {stats.map((s, i) => (
            <View key={s.key} testID={`school-stat-${s.key}`} accessible accessibilityLabel={s.a11y}
              style={{ flex: 1, minWidth: 0, paddingLeft: i === 0 ? 0 : 20, borderLeftWidth: i === 0 ? 0 : StyleSheet.hairlineWidth, borderLeftColor: colors.border }}>
              <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: fonts.heading, fontSize: 28, lineHeight: 34, letterSpacing: -0.6, color: colors.ink, fontVariant: ['tabular-nums'] }}>{s.value}</Text>
              <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted }}>{s.label}</Text>
            </View>
          ))}
        </View>

        <SectionTitle title={t('Dans l’Arène', 'Nan Arèn nan')} />
        <PackRow art={artFor('ecole.jouerArene')} title={t('Jouer pour l’école', 'Jwe pou lekòl la')} onPress={goArena} testID="school-row-arena" />
        <PackRow art={artFor('ecole.classement')} title={t('Classement des écoles', 'Klasman lekòl yo')} subtitle={schoolsRanked(page.of)} onPress={goBoard} last testID="school-row-board" />

        {goal ? (
          <>
        <SectionTitle title={t('Notre objectif collectif', 'Objektif kolektif nou')} />
        <PackCard testID="school-goal" style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={{ flex: 1, minWidth: 0 }}
            accessible accessibilityLabel={t(`${nf(goal.target)} XP ensemble : ${nf(goal.done)} sur ${nf(goal.target)}, ${goalPct} %`, `${nf(goal.target)} XP ansanm : ${nf(goal.done)} sou ${nf(goal.target)}, ${goalPct} %`)}>
            <Text numberOfLines={1} style={{ fontFamily: fonts.heading, fontSize: 15, lineHeight: 20, letterSpacing: -0.15, color: colors.ink }}>
              {t(`${nf(goal.target)} XP ensemble`, `${nf(goal.target)} XP ansanm`)}
            </Text>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 }}>
              {/* R5: the done XP is already the stat above; say what is left. */}
              <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.muted, fontVariant: ['tabular-nums'] }}>
                {goal.done >= goal.target ? t('Atteint', 'Rive') : t(`Encore ${nf(goal.target - goal.done)} XP`, `Ankò ${nf(goal.target - goal.done)} XP`)}
              </Text>
              <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.muted, fontVariant: ['tabular-nums'] }}>{`${goalPct} %`}</Text>
            </View>
            <PackBar value={goalPct} color={barColor(goalPct)} style={{ marginTop: 8 }} />
          </View>
          <IllustrationTile name={artFor('ecole.goal')} size={44} />
        </PackCard>
          </>
        ) : null}

        {page.honours.length ? (
          <>
            <SectionTitle title={t('À l’honneur', 'Nan lonè')} />
            {/* R3: 44pt rows, the alias as the title (never truncated to a tile's width). */}
            <View testID="school-honours">
              {page.honours.map((h, i) => (
                <PackRow key={h.kind} art={honourArt(h)} title={h.alias} subtitle={metaLine(honourLabel(h), honourValue(h))}
                  accessibilityLabel={`${honourLabel(h)}, ${h.alias}, ${honourValue(h)}`} last={i === page.honours.length - 1} testID={`school-honour-${h.kind}`} />
              ))}
            </View>
          </>
        ) : null}
        <SchoolInsights records={insights.records} nearby={insights.nearby} onShare={openShare} t={t} lang={isCreole ? 'ht' : 'fr'} stats={schoolStats.view} onHideMe={() => { schoolStats.hideMe().catch(() => {}); }} />
        <PackAction testID="school-invite" quiet icon={UserPlus} style={{ marginTop: 28 }} onPress={invite} label={t('Inviter mes camarades', 'Envite kamarad mwen')} />
      </>
    );
  }
  // R5: the locked state's forest panel (full bleed, under the hero).
  let panel: React.ReactNode = null;
  if (page.state === 'locked' && !isLoading) {
    const seats = schoolSeats(page.status, page.active, page.min);
    const headline = t(`${seats.count} / ${seats.target} élèves actifs`, `${seats.count} / ${seats.target} elèv aktif`);
    const goalLine = schoolSeatsGoal(seats.stage, t);
    const a11y = seats.stage === 'rank'
      ? t(`${seats.count} sur ${seats.target} élèves actifs. Encore ${activeStudents(seats.need, t)} pour être classée`, `${seats.count} sou ${seats.target} elèv aktif. Ankò ${activeStudents(seats.need, t)} pou l klase`)
      : t(`${seats.count} sur ${seats.target} élèves actifs. Encore ${activeStudents(seats.need, t)} pour ouvrir la page de l’école`, `${seats.count} sou ${seats.target} elèv aktif. Ankò ${activeStudents(seats.need, t)} pou louvri paj lekòl la`);
    panel = (
      <SchoolSeatsPanel headline={headline} count={seats.count} target={seats.target} goal={goalLine} accessibilityLabel={a11y}
        inviteLabel={t('Inviter mes camarades', 'Envite kamarad mwen')} inviteA11y={t('Inviter mes camarades', 'Envite kamarad mwen')} onInvite={invite} />
    );
  }
  const heroTitle = page.state === 'none'
    ? (uid ? t('Ajoute ton école', 'Ajoute lekòl ou') : t('Connecte-toi pour retrouver ton école', 'Konekte pou jwenn lekòl ou'))
    : page.name;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: (isTabRoot ? tabBarSpace(insets.bottom) : insets.bottom) + 24 }}>
        {/* The forest continues above the hero when the page is pulled down. */}
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: -600, height: 600, backgroundColor: SCHOOL_FOREST.ground }} />
        <SchoolHero title={heroTitle} meta={heroMeta} place={heroPlace} seamless={!!panel}
          monogram={page.state === 'none' ? null : page.monogram}
          onBack={isTabRoot ? undefined : () => { tapLight(); navigation.goBack(); }} backLabel={t('Retour à Accueil', 'Retounen nan Akèy')} />
        {panel}
        <View style={{ paddingHorizontal: PACK_GUTTER }}>
          {body}
        </View>
      </ScrollView>
      {/* The status bar always sits on the forest, even once the hero has scrolled away. */}
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: insets.top, backgroundColor: SCHOOL_FOREST.ground }} />
      {story && page.state !== 'none' ? (
        <SchoolShareSheet visible={shareOpen} onClose={() => setShareOpen(false)} lang={isCreole ? 'ht' : 'fr'} captions={story.captions}
          story={{ school: page.name, monogram: page.monogram, headline: story.headline, mine: story.mine,
            seats: storyState?.kind === 'ranked' ? null : { count: page.status.members, target: page.status.teamSize } }} />
      ) : null}
      <SchoolPicker visible={pickerOpen} onSelect={(sc) => choose(sc.name)} onClose={() => setPickerOpen(false)} />
    </View>
  );
}
