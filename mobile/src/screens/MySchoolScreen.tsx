/**
 * Mon école (design pack 06-mon-ecole, 2026-12-28): the school's week on one
 * page, a tab root (avatar = Profil) or pushed from Home (back link).
 *
 *   no school   "Ajoute ton école" over the school scene; the picker (signed in)
 *               or the sign-in (guest), inline (no floating bar, design pack).
 *               Never a school name in this state.
 *   locked      below SCHOOL_PAGE_MIN_ACTIVE active students this week
 *               (config/schoolPage): the school's identity, the count against
 *               the threshold, what unlocks, and the invite. No stats.
 *   open        scene (2:1), crest, name, city; three stats (Classement, Actifs / sem.,
 *               XP / sem.); Cette semaine (the Arène and the school race, no
 *               number repeated from the stats); Notre objectif collectif
 *               (`goal` art; the bar is ink blue and turns green only at
 *               100 %: green means done); À l'honneur (aliases, initials
 *               beside the name, never on the drawing, never faces); then the
 *               invite as a quiet fill, inline. Mood (handoff brief): sage on
 *               the stats strip and the goal card (one surface for both).
 * Header subtitle: the student's class line (else "Ton école dans l'Arène").
 * "Actualités" waits for a real news source; nothing is invented.
 * Data: hooks/useSchoolPage → utils/schoolPage.
 */
import React from 'react';
import { View, Text, ScrollView, Share, StyleSheet } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { tabBarSpace } from '../navigation/tabBarSpace';
import { UserPlus, School as SchoolIcon, LogIn } from 'lucide-react-native';
import useStore from '../contexts/store';
import { useTheme, fonts } from '../theme/theme';
import { classLabel } from './ExamLandingScreen';
import { BackLink, metaLine } from '../components/bd';
import { IllustrationCover, IllustrationTile, type IllustrationName } from '../components/illustrations';
import { SkeletonRows } from '../components/StateViews';
import SchoolPicker from '../components/SchoolPicker';
import { tapLight } from '../utils/haptics';
import { logInviteSent } from '../services/referralService';
import { useSchoolPage } from '../hooks/useSchoolPage';
import { useChangeSchool } from '../hooks/useChangeSchool';
import { SCHOOL_INVITE_URL } from '../config/schoolPage';
import { PackHeader, PackSectionTitle, PackRow, PackCard, PackBar, PackAction, Initials, PACK_GUTTER, PACK_HERO_RADIUS } from '../components/pack/PackKit';
import type { Honour } from '../utils/schoolPage';

const nf = (n: number) => Math.round(n).toLocaleString('fr-FR').replace(/ | /g, ' ');

export default function MySchoolScreen({ navigation, route }: { navigation: any; route: any }) {
  const language = useStore((s: any) => s.language);
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const uid = useStore((s: any) => s.user?.uid ?? null);
  const grade = useStore((s: any) => s.grade);
  const toggleAuthModal = useStore((s: any) => s.toggleAuthModal);
  const setActiveTab = useStore((s: any) => s.setActiveTab);
  const { page, isLoading } = useSchoolPage({ preview: route?.params?.preview, school: route?.params?.school });
  // A tab root has no back; pushed from Home it keeps one.
  const isTabRoot = navigation?.getState?.()?.type === 'tab';
  const [w, setW] = React.useState(0);
  // The pinned header gets a hairline once the page scrolls under it.
  const [scrolled, setScrolled] = React.useState(false);

  const schoolName = page.state === 'none' ? '' : page.name;
  // Same title block as the other four roots: the class when known (the town
  // is already under the school's name), else what the page is.
  const headerSub = classLabel(grade, t) || t('Ton école dans l’Arène', 'Lekòl ou nan Arèn nan');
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

  // ── Hero: the school scene, its monogram, name, city ───────────────────────
  const hero = page.state === 'none' ? null : (
    <View style={{ marginTop: 12 }}>
      {/* The pack's cover is close to 2:1: the 16:9 scene, centred in a 2:1 frame. */}
      <View style={{ height: w > 0 ? Math.round(w / 2) : undefined, aspectRatio: w > 0 ? undefined : 2, borderRadius: PACK_HERO_RADIUS, overflow: 'hidden', backgroundColor: colors.surface, justifyContent: 'center' }}>
        {w > 0 ? <IllustrationCover name="school" width={w} aspect="wide" testID="school-hero" /> : null}
        {/* Crest bottom-left, 8pt inset, on the page colour with a 2pt ring (pack .crest). */}
        <View style={{ position: 'absolute', left: 8, bottom: 8, width: 44, height: 44, borderRadius: 12, borderWidth: 2, borderColor: colors.bg, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
          <Text maxFontSizeMultiplier={1.2} style={{ fontFamily: fonts.heading, fontSize: 15, letterSpacing: -0.3, color: colors.ink }}>{page.monogram}</Text>
        </View>
      </View>
      <Text accessibilityRole="header" numberOfLines={2} style={{ marginTop: 14, fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, letterSpacing: -0.4, color: colors.ink }}>{page.name}</Text>
      {/* Pack: "Port-au-Prince, Haïti / 248 apprenants". The town when the school record has it; no total roll exists, so no count. */}
      {page.city ? <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, marginTop: 2 }}>{page.city}</Text> : null}
    </View>
  );

  const honourLabel = (h: Honour) => h.kind === 'champion' ? t('Champion', 'Chanpyon')
    : h.kind === 'progress' ? t('Progression', 'Pwogrè') : t('Régularité', 'Regilarite');
  const honourValue = (h: Honour) => h.kind === 'champion' ? `${nf(h.value)} XP`
    : h.kind === 'progress' ? `+${nf(h.value)} XP` : t(`${h.value} j sur 7`, `${h.value} j sou 7`);
  const honourArt = (h: Honour): IllustrationName => h.kind === 'champion' ? 'arena' : h.kind === 'progress' ? 'mountain' : 'streak';
  // Green = done (rule 6): a bar stays ink blue until it is full.
  const barColor = (pct: number) => (pct >= 100 ? colors.successFill : colors.azure);

  let body: React.ReactNode = null;
  if (page.state === 'none') {
    body = (
      <View style={{ marginTop: 12 }} testID="school-add">
        {/* 2:1 like the open page's scene (not a 16:9 block over two lines). */}
        <View style={{ height: w > 0 ? Math.round(w / 2) : undefined, aspectRatio: w > 0 ? undefined : 2, borderRadius: PACK_HERO_RADIUS, overflow: 'hidden', backgroundColor: colors.surface, justifyContent: 'center' }}>
          {w > 0 ? <IllustrationCover name="school" width={w} aspect="wide" /> : null}
        </View>
        {/* The headline says what the one button does (R2). */}
        <Text accessibilityRole="header" style={{ marginTop: 16, fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, letterSpacing: -0.4, color: colors.ink }}>
          {uid ? t('Ajoute ton école', 'Ajoute lekòl ou') : t('Connecte-toi pour retrouver ton école', 'Konekte pou jwenn lekòl ou')}
        </Text>
        <Text style={{ marginTop: 4, fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted }}>
          {t('Tes parties comptent pour elle dans l’Arène.', 'Pati ou yo konte pou li nan Arèn nan.')}
        </Text>
        <PackAction testID="school-add-action" style={{ marginTop: 20 }} onPress={addSchool} loading={!!uid && saving}
          icon={uid ? SchoolIcon : LogIn} label={uid ? t('Choisir mon école', 'Chwazi lekòl mwen') : t('Se connecter', 'Konekte')} />
      </View>
    );
  } else if (isLoading) {
    body = <SkeletonRows rows={4} style={{ marginTop: 24 }} />;
  } else if (page.state === 'locked') {
    const unlock = page.need === 1
      ? t('Encore 1 élève actif pour ouvrir le classement, les stats et l’objectif collectif.', 'Ankò 1 elèv aktif pou louvri klasman, estatistik ak objektif kolektif la.')
      : t(`Encore ${page.need} élèves actifs pour ouvrir le classement, les stats et l’objectif collectif.`, `Ankò ${page.need} elèv aktif pou louvri klasman, estatistik ak objektif kolektif la.`);
    body = (
      <PackCard testID="school-locked" style={{ marginTop: 20 }}>
        <View accessible accessibilityLabel={`${t(`${page.active} sur ${page.min} élèves actifs`, `${page.active} sou ${page.min} elèv aktif`)}. ${unlock}`}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <IllustrationTile name="school" size={48} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontFamily: fonts.heading, fontSize: 15, lineHeight: 20, color: colors.ink }}>{t('Invite tes camarades', 'Envite kamarad ou')}</Text>
              <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, fontVariant: ['tabular-nums'] }}>
                {t(`${page.active} / ${page.min} élèves actifs`, `${page.active} / ${page.min} elèv aktif`)}
              </Text>
            </View>
          </View>
          <PackBar value={(page.active / page.min) * 100} color={barColor((page.active / page.min) * 100)} style={{ marginTop: 12 }} />
          <Text style={{ marginTop: 10, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted }}>{unlock}</Text>
        </View>
      </PackCard>
    );
  } else {
    const rankText = page.rank ? t(page.rank === 1 ? '1er' : `${page.rank}e`, `${page.rank}${page.rank === 1 ? 'ye' : 'yèm'}`) : null;
    const stats = [
      rankText ? { key: 'rank', value: rankText, label: t('Classement', 'Klasman'), a11y: t(`${rankText} sur ${page.of} écoles`, `${rankText} sou ${page.of} lekòl`) } : null,
      { key: 'active', value: String(page.active), label: t('Actifs / sem.', 'Aktif / sem.'), a11y: t(`${page.active} élèves actifs cette semaine`, `${page.active} elèv aktif semèn sa a`) },
      { key: 'xp', value: nf(page.weekXp), label: t('XP / sem.', 'XP / sem.'), a11y: t(`${nf(page.weekXp)} XP gagnés cette semaine`, `${nf(page.weekXp)} XP genyen semèn sa a`) },
    ].filter(Boolean) as { key: string; value: string; label: string; a11y: string }[];
    // Cette semaine: what the student can do about the numbers, not the numbers again.
    const toPodium = page.rank && page.rank > 3 ? page.rank - 3 : 0;
    const arenaTitle = !page.rank ? t('En route vers le classement', 'Sou wout klasman an')
      : page.rank <= 3 ? t('Sur le podium !', 'Sou podyòm nan !')
        : toPodium === 1 ? t('À 1 place du podium', 'A 1 plas podyòm nan') : t(`À ${toPodium} places du podium`, `A ${toPodium} plas podyòm nan`);
    const goal = page.goal;
    const goalPct = goal ? Math.min(100, Math.round((goal.done / goal.target) * 100)) : 0;
    body = (
      <>
        <PackCard testID="school-stats" style={{ marginTop: 16, flexDirection: 'row', paddingVertical: 12, backgroundColor: colors.successSoft }}>
          {stats.map((s) => (
            <View key={s.key} accessible accessibilityLabel={s.a11y} style={{ flex: 1, alignItems: 'center' }}>
              <Text style={{ fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, letterSpacing: -0.5, color: colors.ink, fontVariant: ['tabular-nums'] }}>{s.value}</Text>
              <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted }}>{s.label}</Text>
            </View>
          ))}
        </PackCard>

        <PackSectionTitle title={t('Cette semaine', 'Semèn sa a')} />
        <PackRow art="interschool" title={arenaTitle} subtitle={metaLine(t('Dans l’Arène', 'Nan Arèn nan'), t('Jouer pour l’école', 'Jwe pou lekòl la'))} onPress={goArena} testID="school-row-arena" />
        <PackRow art="arena" title={t('Classement des écoles', 'Klasman lekòl yo')} subtitle={t(`${page.of} écoles classées`, `${page.of} lekòl klase`)} onPress={goBoard} last testID="school-row-board" />

        {goal ? (
          <>
        <PackSectionTitle title={t('Notre objectif collectif', 'Objektif kolektif nou')} />
        <PackCard testID="school-goal" style={{ flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: colors.successSoft }}>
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
          <IllustrationTile name="goal" size={44} />
        </PackCard>
          </>
        ) : null}

        {page.honours.length ? (
          <>
            <PackSectionTitle title={t('À l’honneur', 'Nan lonè')} />
            <View testID="school-honours" style={{ flexDirection: 'row', gap: 12 }}>
              {page.honours.map((h) => {
                const tileW = w > 0 ? Math.floor((w - 24) / 3) : 0;
                return (
                  <View key={h.kind} accessible accessibilityLabel={`${honourLabel(h)}, ${h.alias}, ${honourValue(h)}`} style={{ width: tileW || undefined, flex: tileW ? undefined : 1 }}>
                    {tileW > 0 ? <IllustrationCover name={honourArt(h)} width={tileW} aspect="square" /> : null}
                    {/* Initials beside the name, never over the drawing (R2). */}
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }}>
                      <Initials name={h.alias} size={24} />
                      <Text numberOfLines={1} style={{ flex: 1, minWidth: 0, fontFamily: fonts.heading, fontSize: 15, lineHeight: 20, color: colors.ink }}>{h.alias}</Text>
                    </View>
                    <Text numberOfLines={2} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, fontVariant: ['tabular-nums'] }}>{honourLabel(h)}</Text>
                    <Text numberOfLines={2} style={{ fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: colors.ink, fontVariant: ['tabular-nums'] }}>{honourValue(h)}</Text>
                  </View>
                );
              })}
            </View>
          </>
        ) : null}
        <PackAction testID="school-invite" quiet icon={UserPlus} style={{ marginTop: 28 }} onPress={invite} label={t('Inviter mes camarades', 'Envite kamarad mwen')} />
      </>
    );
  }
  if (page.state === 'locked') {
    body = (
      <>
        {body}
        <PackAction testID="school-invite" icon={UserPlus} style={{ marginTop: 16 }} onPress={invite} label={t('Inviter mes camarades', 'Envite kamarad mwen')} />
      </>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      {!isTabRoot ? (
        <View style={{ paddingHorizontal: PACK_GUTTER }}>
          <BackLink label={t('Accueil', 'Akèy')} onPress={() => { tapLight(); navigation.goBack(); }} />
        </View>
      ) : null}
      <PackHeader title={t('Mon école', 'Lekòl mwen')} subtitle={headerSub} style={[{
        paddingBottom: 8, backgroundColor: colors.bg, zIndex: 1,
        borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: scrolled ? colors.border : 'transparent',
      }, !isTabRoot ? { paddingTop: 0 } : null]} />
      <ScrollView scrollEventThrottle={32}
        onScroll={(e) => { const on = e.nativeEvent.contentOffset.y > 4; if (on !== scrolled) setScrolled(on); }}
        contentContainerStyle={{ paddingHorizontal: PACK_GUTTER, paddingBottom: (isTabRoot ? tabBarSpace(insets.bottom) : insets.bottom) + 24 }}>
        <View onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))}>
          {hero}
          {body}
        </View>
      </ScrollView>
      <SchoolPicker visible={pickerOpen} onSelect={(sc) => choose(sc.name)} onClose={() => setPickerOpen(false)} />
    </SafeAreaView>
  );
}
