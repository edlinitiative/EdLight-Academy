/**
 * Mon école (P4-R4, Ted: "immersive and premium"): the one page that should
 * feel like belonging. The forest SchoolHero IS the header (full bleed, under
 * a light status bar): crest, name, town / class, the place this week as a
 * chip ("3e sur 31" / "Pas encore classée"), the avatar (Profil). No separate
 * title or cover card.
 *
 *   no school   the hero says "Ajoute ton école" (guest: "Connecte-toi…") over
 *               a generic house glyph; below, one line and the picker / sign-in.
 *   locked      below SCHOOL_PAGE_MIN_ACTIVE active students this week: one
 *               compact invite block (the line, the bar + count, an inline
 *               "Inviter"), then "Jouer pour l'école". No stats.
 *   open        the week's numbers inline (Actifs / sem., XP / sem.); Cette
 *               semaine; Notre objectif collectif (ink blue until 100 %);
 *               À l'honneur (aliases only); the quiet invite.
 * "Actualités" waits for a real news source; nothing is invented.
 * Data: hooks/useSchoolPage → utils/schoolPage.
 */
import React from 'react';
import { View, Text, ScrollView, Share, Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { setStatusBarStyle } from 'expo-status-bar';
import { tabBarSpace } from '../navigation/tabBarSpace';
import { UserPlus, School as SchoolIcon, LogIn } from 'lucide-react-native';
import useStore from '../contexts/store';
import { useTheme, fonts, CORNER } from '../theme/theme';
import { metaLine } from '../components/bd';
import { IllustrationTile, artFor, type IllustrationName } from '../components/illustrations';
import SchoolHero, { SCHOOL_FOREST, type SchoolHeroChip } from '../components/school/SchoolHero';
import { gradeShortLabel } from '../components/profile/gradeLabel';
import { SkeletonRows } from '../components/StateViews';
import SchoolPicker from '../components/SchoolPicker';
import { tapLight } from '../utils/haptics';
import { logInviteSent } from '../services/referralService';
import { useSchoolPage } from '../hooks/useSchoolPage';
import { useChangeSchool } from '../hooks/useChangeSchool';
import { SCHOOL_INVITE_URL } from '../config/schoolPage';
import { PackSectionTitle, PackRow, PackCard, PackBar, PackAction, PACK_GUTTER } from '../components/pack/PackKit';
import type { Honour } from '../utils/schoolPage';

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
  const { page, isLoading } = useSchoolPage({ preview: route?.params?.preview, school: route?.params?.school });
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
  // the name, the town / class, and the place this week as a chip ("3e sur
  // 31", or "Pas encore classée"); nothing below repeats them.
  const rankWord = (r: number) => t(r === 1 ? '1er' : `${r}e`, `${r}${r === 1 ? 'ye' : 'yèm'}`);
  const heroMeta = page.state === 'none' ? null : metaLine(page.city ?? '', classLabel ?? '') || null;
  const heroChip: SchoolHeroChip | null = page.state === 'none' ? null
    : page.state === 'open' && page.rank ? { strong: rankWord(page.rank), rest: t(` sur ${page.of}`, ` sou ${page.of}`) }
      : { rest: t('Pas encore classée', 'Poko klase') };
  const invite = async () => {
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
  // Green = done (rule 6): a bar stays ink blue until it is full.
  const barColor = (pct: number) => (pct >= 100 ? colors.successFill : colors.azure);

  let body: React.ReactNode = null;
  if (page.state === 'none') {
    // The hero says "Ajoute ton école"; here only the why and the one button.
    body = (
      <View style={{ marginTop: 20 }} testID="school-add">
        <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted }}>
          {t('Tes parties comptent pour elle dans l’Arène.', 'Pati ou yo konte pou li nan Arèn nan.')}
        </Text>
        <PackAction testID="school-add-action" style={{ marginTop: 16 }} onPress={addSchool} loading={!!uid && saving}
          icon={uid ? SchoolIcon : LogIn} label={uid ? t('Choisir mon école', 'Chwazi lekòl mwen') : t('Se connecter', 'Konekte')} />
      </View>
    );
  } else if (isLoading) {
    body = <SkeletonRows rows={4} style={{ marginTop: 24 }} />;
  } else if (page.state === 'locked') {
    // R4: one compact invite block on the page (no grey card, no paragraph):
    // the one line, the bar with its count, the inline button.
    const unlock = page.need === 1
      ? t('Encore 1 élève actif pour ouvrir le classement', 'Ankò 1 elèv aktif pou louvri klasman an')
      : t(`Encore ${page.need} élèves actifs pour ouvrir le classement`, `Ankò ${page.need} elèv aktif pou louvri klasman an`);
    const pct = (page.active / page.min) * 100;
    body = (
      <View testID="school-locked" style={{ marginTop: 20 }}>
        <View accessible accessibilityLabel={`${unlock}. ${t(`${page.active} sur ${page.min} élèves actifs`, `${page.active} sou ${page.min} elèv aktif`)}`}>
          <Text style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: colors.ink }}>{unlock}</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 12 }}>
          <View style={{ flex: 1, minWidth: 0 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <PackBar value={pct} color={barColor(pct)} onPage={false} />
            <Text style={{ marginTop: 6, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, fontVariant: ['tabular-nums'] }}>
              {t(`${page.active} / ${page.min} élèves actifs`, `${page.active} / ${page.min} elèv aktif`)}
            </Text>
          </View>
          <Pressable testID="school-invite" onPress={invite} accessibilityRole="button" accessibilityLabel={t('Inviter mes camarades', 'Envite kamarad mwen')} hitSlop={4}>
            {({ pressed }) => (
              <View style={{ height: 44, paddingHorizontal: 16, borderRadius: CORNER, backgroundColor: colors.azureFill, flexDirection: 'row', alignItems: 'center', gap: 8, opacity: pressed ? 0.75 : 1 }}>
                <UserPlus color="#FFFFFF" size={18} strokeWidth={2} />
                <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: '#FFFFFF' }}>{t('Inviter', 'Envite')}</Text>
              </View>
            )}
          </Pressable>
        </View>
        {/* The one thing that already counts before the page opens: playing for the school. */}
        <PackSectionTitle title={t('Cette semaine', 'Semèn sa a')} />
        <PackRow art={artFor('ecole.jouerArene')} title={t('Jouer pour l’école', 'Jwe pou lekòl la')}
          subtitle={t('Tes parties comptent dans l’Arène', 'Pati ou yo konte nan Arèn nan')} onPress={goArena} last testID="school-row-arena" />
      </View>
    );
  } else {
    const rankText = page.rank ? rankWord(page.rank) : null;
    const stats = [
      // The place is in the header and the Arène row (R3): not a third time here.
      { key: 'active', value: String(page.active), label: t('Actifs / sem.', 'Aktif / sem.'), a11y: t(`${page.active} élèves actifs cette semaine`, `${page.active} elèv aktif semèn sa a`) },
      { key: 'xp', value: nf(page.weekXp), label: t('XP / sem.', 'XP / sem.'), a11y: t(`${nf(page.weekXp)} XP gagnés cette semaine`, `${nf(page.weekXp)} XP genyen semèn sa a`) },
    ].filter(Boolean) as { key: string; value: string; label: string; a11y: string }[];
    // Cette semaine (R3): the action as the title, the real place as the meta
    // ("Arène / 3e cette semaine"); no podium hype.
    const arenaMeta = metaLine(t('Arène', 'Arèn'), rankText ? t(`${rankText} cette semaine`, `${rankText} semèn sa a`) : t('pas encore classée', 'poko klase'));
    const goal = page.goal;
    const goalPct = goal ? Math.min(100, Math.round((goal.done / goal.target) * 100)) : 0;
    body = (
      <>
        {/* R4: the week's numbers inline on the page (no grey card), hairline between. */}
        <View testID="school-stats" style={{ marginTop: 20, flexDirection: 'row' }}>
          {stats.map((s, i) => (
            <View key={s.key} accessible accessibilityLabel={s.a11y}
              style={{ paddingRight: 24, paddingLeft: i === 0 ? 0 : 24, borderLeftWidth: i === 0 ? 0 : StyleSheet.hairlineWidth, borderLeftColor: colors.border }}>
              <Text style={{ fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, letterSpacing: -0.5, color: colors.ink, fontVariant: ['tabular-nums'] }}>{s.value}</Text>
              <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted }}>{s.label}</Text>
            </View>
          ))}
        </View>

        <PackSectionTitle title={t('Cette semaine', 'Semèn sa a')} />
        <PackRow art={artFor('ecole.jouerArene')} title={t('Jouer pour l’école', 'Jwe pou lekòl la')} subtitle={arenaMeta} onPress={goArena} testID="school-row-arena" />
        <PackRow art={artFor('ecole.classement')} title={t('Classement des écoles', 'Klasman lekòl yo')} subtitle={t(`${page.of} écoles classées`, `${page.of} lekòl klase`)} onPress={goBoard} last testID="school-row-board" />

        {goal ? (
          <>
        <PackSectionTitle title={t('Notre objectif collectif', 'Objektif kolektif nou')} />
        <PackCard testID="school-goal" style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={{ flex: 1, minWidth: 0 }}
            accessible accessibilityLabel={t(`${nf(goal.target)} XP ensemble : ${nf(goal.done)} sur ${nf(goal.target)}, ${goalPct} %`, `${nf(goal.target)} XP ansanm : ${nf(goal.done)} sou ${nf(goal.target)}, ${goalPct} %`)}>
            <Text numberOfLines={1} style={{ fontFamily: fonts.heading, fontSize: 15, lineHeight: 20, letterSpacing: -0.15, color: colors.ink }}>
              {t(`${nf(goal.target)} XP ensemble`, `${nf(goal.target)} XP ansanm`)}
            </Text>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 }}>
              <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.muted, fontVariant: ['tabular-nums'] }}>{`${nf(goal.done)} / ${nf(goal.target)}`}</Text>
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
            <PackSectionTitle title={t('À l’honneur', 'Nan lonè')} />
            {/* R3: 44pt rows, the alias as the title (never truncated to a tile's width). */}
            <View testID="school-honours">
              {page.honours.map((h, i) => (
                <PackRow key={h.kind} art={honourArt(h)} title={h.alias} subtitle={metaLine(honourLabel(h), honourValue(h))}
                  accessibilityLabel={`${honourLabel(h)}, ${h.alias}, ${honourValue(h)}`} last={i === page.honours.length - 1} testID={`school-honour-${h.kind}`} />
              ))}
            </View>
          </>
        ) : null}
        <PackAction testID="school-invite" quiet icon={UserPlus} style={{ marginTop: 28 }} onPress={invite} label={t('Inviter mes camarades', 'Envite kamarad mwen')} />
      </>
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
        <SchoolHero title={heroTitle} meta={heroMeta} chip={heroChip}
          monogram={page.state === 'none' ? null : page.monogram}
          onBack={isTabRoot ? undefined : () => { tapLight(); navigation.goBack(); }} backLabel={t('Retour à Accueil', 'Retounen nan Akèy')} />
        <View style={{ paddingHorizontal: PACK_GUTTER }}>
          {body}
        </View>
      </ScrollView>
      {/* The status bar always sits on the forest, even once the hero has scrolled away. */}
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: insets.top, backgroundColor: SCHOOL_FOREST.ground }} />
      <SchoolPicker visible={pickerOpen} onSelect={(sc) => choose(sc.name)} onClose={() => setPickerOpen(false)} />
    </View>
  );
}
