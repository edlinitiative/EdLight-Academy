import React, { useState, useEffect, useMemo } from 'react';
import { useScrollToTop, useNavigation } from '@react-navigation/native';
import { View, Text, ScrollView, Alert, Image, AppState, Linking } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Flame, Trophy, Zap, Target, Sprout, Brain } from 'lucide-react-native';
import { useIsAmbassador } from '../hooks/useAmbassadors';
import { AMBASSADOR_LABEL } from '../../../shared/ambassadors';
import * as Notifications from 'expo-notifications';
import { Avatar as Face, SchoolCrest } from '../components/arena/art';
import { schoolColors } from '../components/arena/art/crest/SchoolCrest';
import { useMyAvatar } from '../hooks/useMyAvatar';
import PressableScale from '../components/ui/PressableScale';
import Button from '../components/ui/Button';
import { SettingsCard, SettingsRow, SettingsSwitch, SettingsChoice } from '../components/profile/SettingsCard';
import { Stats, Fill, TextLink, SectionHead, Title } from '../components/bd';
import ReleaseLine from '../components/profile/ReleaseLine';
import { gradeShortLabel, ordinal } from '../components/profile/gradeLabel';
import { useQueryClient } from '@tanstack/react-query';
import useStore from '../contexts/store';
import { logoutUser, deleteAccount } from '../services/authService';
import { saveNotificationPrefs, getNotificationPrefs } from '../services/firebase';
import { setLeaderboardOptIn } from '../services/triviaService';
import { setBoardVisibility } from '../services/leaderboardService';
import { useTrivia } from '../hooks/useTrivia';
import { useStreak } from '../hooks/useStreak';
import { useLeaderboard, useCollectives } from '../hooks/useLeaderboard';
import { normalizeName } from '../../../shared/leaderboardAgg';
import { getFirstName } from '../utils/shared';
import ReadinessCard from '../components/ReadinessCard';
import GradeProgress from '../components/GradeProgress';
import InviteSheet from '../components/InviteSheet';
import SchoolPicker from '../components/SchoolPicker';
import EditProfileSheet, { type ProfileField } from '../components/profile/EditProfileSheet';
import ArenaNameSheet from '../components/arena/ArenaNameSheet';
import { useChangeSchool } from '../hooks/useChangeSchool';
import { useSaveFullName } from '../hooks/useSaveFullName';
import { openInstagram } from '../components/FollowInstagram';
import { gradeProfile } from '../config/trackConfig';
import { resetTabToRoot, openPractice } from '../navigation/navHelpers';
import { useTheme, touch } from '../theme/theme';
import { usePreference } from '../settings/preferences';
import { countLessonEvidence } from '../settings/profileEvidence';
import { EVIDENCE, evidenceLabel } from '../utils/learningJourney';
import { select as hapticSelect } from '../utils/haptics';
import { useContentContainerStyle } from '../components/ui/ContentContainer';
import {
  areNotificationsEnabled,
  setNotificationsEnabled as persistNotificationsEnabled,
  askForNotifications,
  getNotificationPermissionAction,
  openNotificationSettings,
  scheduleEngagementReminders,
} from '../services/notificationService';

/**
 * Profil on the Boards system (the website's redesigned /profile):
 *
 *   guest      title, one fill block saying what an account keeps (one solid
 *              "Créer un compte", sign-in as a text link), then Réglages as a
 *              sheet of rows (night mode and language work without an account).
 *   signed in  avatar, name and class with Stats (Niveau / Points / Série),
 *              then sections split by space: classement (one fill), leçons,
 *              niveau, readiness, succès, Réglages and Compte as sheets of
 *              rows, then invite / sign-out text links. At most one primary.
 */

const GUTTER = 16;
const GAP = 32;

const ABOUT_URL = 'https://edlight.org';

// ── main screen ───────────────────────────────────────────────────────────────

export default function ProfileScreen() {
  const { colors, typeScale, fonts, isDark } = useTheme();
  // `danger` (#ef4444) is 3.8:1 on white: too light for a text label. Deeper red in light.
  const dangerInk = isDark ? colors.danger : "#B91C1C";
  const {
    user,
    isAuthenticated,
    language,
    setLanguage,
    theme,
    setTheme,
    logout,
    quizAttempts,
    progress,
    grade,
    setGradeChosen,
    toggleAuthModal,
    setActiveTab,
  } = useStore();

  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const scrollRef = React.useRef<any>(null);
  useScrollToTop(scrollRef);
  const navigation = useNavigation<any>();
  const centerColumn = useContentContainerStyle('readable'); // iPad: center a capped column

  const { level, profile } = useTrivia();
  const { avatar: myAvatar } = useMyAvatar();
  const { streak } = useStreak();
  const { myRank, showingLastWeek } = useLeaderboard(25);
  const queryClient = useQueryClient();

  // The student's school, as stored on the board profile. Its rank comes from
  // the server-side collective ranking — never estimated on the device.
  const school: string | null = (profile as any)?.leaderboard?.school || null;
  const { groups: schoolGroups } = useCollectives('school', 'week', !!school && isAuthenticated);
  const schoolRank = useMemo(() => {
    if (!school || !schoolGroups.length) return null;
    const key = normalizeName(school);
    const g = schoolGroups.find((x: any) => x.key === key);
    return g ? { rank: g.rank as number, of: schoolGroups.length, label: g.label as string } : null;
  }, [school, schoolGroups]);

  // Public-board visibility. Everyone appears by default (auto-alias); this
  // switch is the opt-out. Local override for instant feedback, profile as the
  // source of truth otherwise.
  const [boardVisibleOverride, setBoardVisibleOverride] = useState<boolean | null>(null);
  const boardVisible = boardVisibleOverride ?? (profile?.leaderboard?.optedIn !== false);
  const handleBoardVisibilityToggle = async (next: boolean) => {
    setBoardVisibleOverride(next);
    if (!user?.uid) return;
    // Profile flag (drives this switch + future awards) and the entry flags
    // (hide/show the current week + all-time rows immediately).
    await Promise.all([
      setLeaderboardOptIn(user.uid, { optedIn: next }),
      setBoardVisibility(user.uid, next),
    ]);
    queryClient.invalidateQueries({ queryKey: ['leaderboard-weekly'] });
  };

  const allAttempts = Object.values(quizAttempts).flat() as { score: number; total: number; date: number }[];
  const totalQuizzes = allAttempts.length;
  const firstName = getFirstName(user);
  const isAmbassador = useIsAmbassador(user?.uid);

  const avgPct: number | null = (() => {
    if (allAttempts.length === 0) return null;
    const avg = allAttempts.reduce((sum, a) => sum + (a.total > 0 ? a.score / a.total : 0), 0) / allAttempts.length;
    return Math.round(avg * 100);
  })();

  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  // Refused at the OS level: the switch can't fix it, only the system settings can.
  const [notificationsBlocked, setNotificationsBlocked] = useState(false);
  const [emailRemindersEnabled, setEmailRemindersEnabled] = useState(true);
  const [competitionUpdatesEnabled, setCompetitionUpdatesEnabled] = useState(true);
  const [arenaAnnouncementsEnabled, setArenaAnnouncementsEnabled] = useState(true);
  const [inviteOpen, setInviteOpen] = useState(false);
  // Identity editors (TestFlight build 63: "how do we change your school?").
  const [editOpen, setEditOpen] = useState(false);
  const [schoolPickerOpen, setSchoolPickerOpen] = useState(false);
  const [nameSheetOpen, setNameSheetOpen] = useState(false);
  const { choose: chooseSchool, saving: savingSchool } = useChangeSchool(school);
  const { save: saveFullName, saving: savingName } = useSaveFullName();
  const [hapticsEnabled, setHapticsEnabled] = usePreference('hapticsEnabled');

  // Read on mount and every time the app comes back to the foreground — the
  // student may have just changed the permission in the system settings.
  useEffect(() => {
    const refresh = () => {
      areNotificationsEnabled().then(setNotificationsEnabled).catch(() => {});
      getNotificationPermissionAction()
        .then((a) => setNotificationsBlocked(a === 'settings'))
        .catch(() => {});
    };
    refresh();
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') refresh(); });
    return () => sub.remove();
  }, []);

  // Server-side prefs are a separate store from the device toggle above: the
  // backend crons read only Firestore, so this is what governs emails.
  useEffect(() => {
    if (!user?.uid) return;
    getNotificationPrefs(user.uid)
      .then((p) => {
        setEmailRemindersEnabled(p.emailNotifications !== false);
        setCompetitionUpdatesEnabled(p.competitionUpdates !== false);
        setArenaAnnouncementsEnabled(p.arenaAnnouncements !== false);
      })
      .catch(() => {});
  }, [user?.uid]);

  async function handleEmailRemindersToggle(value: boolean) {
    setEmailRemindersEnabled(value);
    if (!user?.uid) return;
    try {
      await saveNotificationPrefs(user.uid, { emailNotifications: value });
    } catch {
      setEmailRemindersEnabled(!value); // put the switch back if the write failed
    }
  }

  async function handleCompetitionUpdatesToggle(value: boolean) {
    setCompetitionUpdatesEnabled(value);
    if (!user?.uid) return;
    try {
      await saveNotificationPrefs(user.uid, { competitionUpdates: value });
    } catch {
      setCompetitionUpdatesEnabled(!value);
    }
  }

  async function handleArenaAnnouncementsToggle(value: boolean) {
    setArenaAnnouncementsEnabled(value);
    if (!user?.uid) return;
    try {
      await saveNotificationPrefs(user.uid, { arenaAnnouncements: value });
    } catch {
      setArenaAnnouncementsEnabled(!value);
    }
  }

  async function handleNotificationToggle(value: boolean) {
    if (value) {
      // Explicit opt-in: explain → OS dialog (at most once) → or the settings
      // path after an earlier refusal. Never a silent re-prompt.
      setNotificationsEnabled(true);
      const result = await askForNotifications('profile');
      if (result !== 'granted') {
        setNotificationsEnabled(false);
        await persistNotificationsEnabled(false);
        setNotificationsBlocked(result === 'blocked' || result === 'denied');
        return;
      }
      setNotificationsBlocked(false);
      await persistNotificationsEnabled(true);
      // Also record it server-side. Without this, switching notifications off
      // silenced only the LOCAL schedule while the backend kept sending nudges.
      if (user?.uid) saveNotificationPrefs(user.uid, { studyReminders: true }).catch(() => {});
      await scheduleEngagementReminders();
    } else {
      setNotificationsEnabled(false);
      await persistNotificationsEnabled(false);
      if (user?.uid) saveNotificationPrefs(user.uid, { studyReminders: false }).catch(() => {});
      await Notifications.cancelAllScheduledNotificationsAsync();
    }
  }

  function handleHapticsToggle(value: boolean) {
    setHapticsEnabled(value);
    // Confirm "on" with the very feedback it enables (the setter is synchronous).
    if (value) hapticSelect();
  }

  function handleLanguageChange(next: string) {
    if (next === language) return;
    setLanguage(next);
    areNotificationsEnabled()
      .then((enabled) => { if (enabled) return scheduleEngagementReminders(); })
      .catch(() => {});
  }

  function openAuth(tab: 'signin' | 'signup') {
    setActiveTab(tab);
    toggleAuthModal();
  }

  async function handleLogout() {
    Alert.alert(
      t('Déconnexion', 'Dekoneksyon'),
      t('Tu veux vraiment te déconnecter ?', 'Ou vle dekonekte?'),
      [
        { text: t('Annuler', 'Anile'), style: 'cancel' },
        {
          text: t('Se déconnecter', 'Dekonekte'),
          style: 'destructive',
          onPress: async () => {
            try { await logoutUser(); } catch { /* ignore */ }
            logout();
          },
        },
      ],
    );
  }

  function handleDeleteAccount() {
    Alert.alert(
      t('Supprimer le compte', 'Efase kont lan'),
      t(
        'Cette action est définitive. Ton compte et tes données personnelles (progression, XP, scores) seront supprimés. Dans les compétitions déjà jouées, tes résultats restent dans les classements sous le nom « Compte supprimé », sans ton nom ni ta photo. Impossible de revenir en arrière.',
        'Aksyon sa a definitif. Kont ou ak done pèsonèl ou yo (pwogrè, XP, nòt) ap efase. Nan konpetisyon ki deja jwe yo, rezilta ou rete nan klasman an sou non « Kont efase », san non ou ni foto ou. Ou pa ka defè sa.',
      ),
      [
        { text: t('Annuler', 'Anile'), style: 'cancel' },
        {
          text: t('Supprimer', 'Efase'),
          style: 'destructive',
          onPress: () =>
            Alert.alert(
              t('Confirmer la suppression', 'Konfime efasman an'),
              t('Dernière étape : supprimer ton compte pour de bon ?', 'Dènye etap : efase kont ou nèt ?'),
              [
                { text: t('Annuler', 'Anile'), style: 'cancel' },
                {
                  text: t('Supprimer définitivement', 'Efase nèt'),
                  style: 'destructive',
                  onPress: async () => {
                    try {
                      await deleteAccount();
                      logout();
                    } catch (e: any) {
                      Alert.alert(
                        t('Erreur', 'Erè'),
                        e?.message || t('Suppression impossible. Réessaie.', 'Efasman echwe. Eseye ankò.'),
                      );
                    }
                  },
                },
              ],
            ),
        },
      ],
    );
  }

  // Shared settings controls (guest + signed in): underlined text choices.
  const languageControl = (
    <SettingsChoice
      accessibilityLabel={t('Langue', 'Lang')}
      options={[
        { key: 'ht', label: 'Kreyòl' },
        { key: 'fr', label: 'Français' },
      ]}
      value={isCreole ? 'ht' : 'fr'}
      onChange={handleLanguageChange}
    />
  );
  const themeControl = (
    <SettingsChoice
      accessibilityLabel={t('Thème', 'Tèm')}
      options={[
        { key: 'light', label: t('Jour', 'Jou') },
        { key: 'dark', label: t('Nuit', 'Nwit') },
      ]}
      value={theme === 'dark' ? 'dark' : 'light'}
      onChange={(k) => setTheme(k as 'light' | 'dark')}
    />
  );

  // ── Guest state ─────────────────────────────────────────────────────────────
  if (!isAuthenticated || !user) {
    const keeps = [
      t('Ta progression dans chaque cours', 'Pwogrè ou nan chak kou'),
      t('Ton score de préparation au bac', 'Nòt preparasyon ou pou bak la'),
      t('Ta série de jours et tes points', 'Seri jou ou ak pwen ou'),
      t('Ta place au classement, avec ton école', 'Plas ou nan klasman an, ak lekòl ou'),
    ];
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={[{ paddingBottom: 120 }, centerColumn]}
          showsVerticalScrollIndicator={false}
        >
          <Title style={{ paddingHorizontal: GUTTER, paddingTop: 20 }}>{t('Profil', 'Pwofil')}</Title>

          <View style={{ paddingHorizontal: GUTTER, marginTop: 20 }}>
            <Fill style={{ padding: 20 }}>
              <Text
                accessibilityRole="header"
                style={{ fontFamily: fonts.heading, fontSize: 19, lineHeight: 24, letterSpacing: -0.4, color: colors.ink }}
              >
                {t('Ce qu’un compte garde pour toi', 'Sa yon kont kenbe pou ou')}
              </Text>
              <View style={{ marginTop: 12, gap: 8 }}>
                {keeps.map((k) => (
                  <View key={k} style={{ flexDirection: 'row', gap: 10 }}>
                    <View style={{ width: 6, height: 6, backgroundColor: colors.azure, marginTop: 8 }} />
                    <Text style={[typeScale.body, { color: colors.ink, flex: 1 }]}>{k}</Text>
                  </View>
                ))}
              </View>
              <Text style={[typeScale.meta, { color: colors.muted, marginTop: 12 }]}>
                {t('Elle te suit d’un appareil à l’autre.', 'Li swiv ou sou tout aparèy.')}
              </Text>
              <Button
                label={t('Créer un compte', 'Kreye yon kont')}
                onPress={() => openAuth('signup')}
                fullWidth
                style={{ marginTop: 20 }}
              />
              <View style={{ alignItems: 'center', marginTop: 14, minHeight: 28, justifyContent: 'center' }}>
                <TextLink label={t('J’ai déjà un compte', 'Mwen gen yon kont deja')} onPress={() => openAuth('signin')} />
              </View>
            </Fill>
            <Text style={[typeScale.meta, { color: colors.muted, marginTop: 14 }]}>
              {t('Sans compte, les cours et les vidéos restent accessibles. ', 'San kont, kou ak videyo yo rete aksesib. ')}
              <Text
                accessibilityRole="link"
                onPress={() => resetTabToRoot(navigation, 'Courses', 'CourseList')}
                style={{ fontFamily: fonts.bold, color: colors.azure }}
              >
                {t('Voir les cours', 'Wè kou yo')}
              </Text>
            </Text>
          </View>

          <View style={{ paddingHorizontal: GUTTER, marginTop: GAP }}>
            <SettingsCard title={t('Réglages', 'Paramèt')}>
              <SettingsRow label={t('Thème', 'Tèm')} accessory={themeControl} />
              <SettingsRow label={t('Langue', 'Lang')} accessory={languageControl} />
              <SettingsRow
                label={t('Vibrations', 'Vibrasyon')}
                accessory={
                  <SettingsSwitch
                    value={hapticsEnabled}
                    onValueChange={handleHapticsToggle}
                    accessibilityLabel={t('Vibrations', 'Vibrasyon')}
                  />
                }
              />
              <SettingsRow
                label={t('À propos d’EdLight', 'Konsènan EdLight')}
                onPress={() => Linking.openURL(ABOUT_URL).catch(() => {})}
              />
            </SettingsCard>
            <ReleaseLine lang={isCreole ? 'ht' : 'fr'} />
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ── Authenticated state ──────────────────────────────────────────────────────
  const displayName = user.name || user.displayName || firstName || t('Élève', 'Elèv');
  const photo: string | null = (user as any).picture || (user as any).photoURL || null;
  const gradeLabel = gradeShortLabel(grade, isCreole);
  const identityMeta = [gradeLabel, school].filter(Boolean).join(' · ');

  // Lessons by EVIDENCE (learningJourney): a finished video is "Terminée",
  // never "Maîtrisée" — only a chapter test confirms mastery.
  const evidence = countLessonEvidence(progress);
  const hasEvidence = evidence.completed + evidence.practised + evidence.mastered > 0;
  const currentStreak = streak?.currentStreak ?? 0;

  // Badges the student has actually EARNED. Locked ones are not shown: a row of
  // grey pills reads as a wall of failures and explains nothing.
  const earned = [
    { key: 's1', label: t('1er jour', '1ye jou'), target: 1, Icon: Sprout },
    { key: 's7', label: t('7 jours', '7 jou'), target: 7, Icon: Flame },
    { key: 's30', label: t('30 jours', '30 jou'), target: 30, Icon: Zap },
    { key: 's100', label: t('100 jours', '100 jou'), target: 100, Icon: Trophy },
    { key: 'q10', label: '10 quiz', target: 10, isQuiz: true, Icon: Target },
    { key: 'q50', label: '50 quiz', target: 50, isQuiz: true, Icon: Brain },
  ].filter((a) => (a.isQuiz ? totalQuizzes : (streak?.longestStreak ?? 0)) >= a.target);

  const goLeaderboard = () => navigation.navigate('Leaderboard');
  const goAvatar = () => navigation.navigate('AvatarEditor');
  const openSchoolPicker = () => { if (!savingSchool) setSchoolPickerOpen(true); };
  const changeSchoolLabel = school ? t('Changer d’école', 'Chanje lekòl') : t('Choisir mon école', 'Chwazi lekòl mwen');
  const fullName: string | null = user.name || user.displayName || null;
  const editField = (f: ProfileField) => {
    if (f === 'name') setNameSheetOpen(true);
    else if (f === 'grade') setGradeChosen(false);
    else if (f === 'school') openSchoolPicker();
    else goAvatar();
  };

  const xp = Number((profile as any)?.xp) || 0;
  const rankLine = myRank
    ? showingLastWeek
      ? t(`${ordinal(myRank, false)} la semaine dernière`, `${ordinal(myRank, true)} semèn pase`)
      : t(`${ordinal(myRank, false)} cette semaine`, `${ordinal(myRank, true)} semèn sa a`)
    : t('Pas encore classé', 'Poko klase');
  const sectionTitle = { fontFamily: fonts.heading, fontSize: 19, lineHeight: 24, letterSpacing: -0.4, color: colors.ink } as const;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1, backgroundColor: colors.bg }}
        contentContainerStyle={[{ paddingBottom: 120 }, centerColumn]}
        showsVerticalScrollIndicator={false}
      >
        <Title style={{ paddingHorizontal: GUTTER, paddingTop: 20 }}>{t('Profil', 'Pwofil')}</Title>

        {/* Identity: avatar, name and class, then the three numbers. */}
        <View style={{ paddingHorizontal: GUTTER, marginTop: 20 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
            {/* The face is the way into the avatar editor. A chosen avatar wins over the photo. */}
            <PressableScale
              onPress={goAvatar}
              accessibilityRole="button"
              accessibilityLabel={t('Modifier mon avatar', 'Modifye avatar mwen')}
              pressedScale={0.95}
              style={{ width: 72, height: 72 }}
            >
              {photo && !myAvatar ? (
                <Image source={{ uri: photo }} style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: colors.surface }} />
              ) : (
                <Face seed={user.uid || displayName} config={myAvatar} colors={school ? schoolColors(school) : undefined} size={72} still />
              )}
            </PressableScale>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text
                numberOfLines={2}
                style={{ fontFamily: fonts.heading, fontSize: 24, lineHeight: 28, letterSpacing: -0.7, color: colors.ink }}
              >
                {displayName}
              </Text>
              <Text numberOfLines={2} style={[typeScale.meta, { color: colors.muted, marginTop: 3 }]}>
                {identityMeta || user.email}
              </Text>
              {isAmbassador && (
                <Text
                  accessibilityRole="link"
                  onPress={() => navigation.navigate('Ambassador')}
                  style={[typeScale.meta, { alignSelf: 'flex-start', marginTop: 2, color: colors.azure, fontFamily: fonts.bold }]}
                >
                  {isCreole ? AMBASSADOR_LABEL.ht : AMBASSADOR_LABEL.fr}
                </Text>
              )}
            </View>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 20, rowGap: 4, marginTop: 12 }}>
            <View style={{ minHeight: 32, justifyContent: 'center' }}>
              <TextLink
                small
                label={t('Modifier le profil', 'Modifye pwofil la')}
                accessibilityLabel={t('Modifier mon profil : nom, classe, école', 'Modifye pwofil mwen : non, klas, lekòl')}
                onPress={() => setEditOpen(true)}
              />
            </View>
            <View style={{ minHeight: 32, justifyContent: 'center' }}>
              <TextLink small label={t('Modifier mon avatar', 'Modifye avatar mwen')} onPress={goAvatar} />
            </View>
          </View>

          <Stats
            style={{ marginTop: 18 }}
            items={[
              { label: t('Niveau', 'Nivo'), value: level ? String(level.level) : '—' },
              { label: t('Points', 'Pwen'), value: profile ? xp.toLocaleString('fr-FR') : '—' },
              { label: t('Série', 'Seri'), value: t(`${currentStreak} ${currentStreak > 1 ? 'jours' : 'jour'}`, `${currentStreak} jou`) },
            ]}
          />
          {profile && level ? (
            <PressableScale
              onPress={() => openPractice(navigation, grade)}
              pressedScale={1}
              haptic={false}
              accessibilityRole="button"
              accessibilityLabel={[
                `${t('Niveau', 'Nivo')} ${level.level}`,
                `${level.xpIntoLevel} / ${level.xpForNext} XP`,
                totalQuizzes ? `${totalQuizzes} quiz` : null,
              ].filter(Boolean).join(', ')}
              accessibilityHint={t('Ouvre les quiz et examens', 'Louvri quiz ak egzamen yo')}
              style={{ marginTop: 16, paddingVertical: 4 }}
            >
              <View style={{ height: 4, backgroundColor: colors.border }}>
                <View style={{ height: 4, width: `${Math.max(0, Math.min(100, level.progressPct ?? 0))}%`, backgroundColor: colors.azure }} />
              </View>
              <Text maxFontSizeMultiplier={1.3} style={[typeScale.meta, { color: colors.muted, marginTop: 8, fontVariant: ['tabular-nums'] }]}>
                {t(
                  `${level.xpIntoLevel.toLocaleString('fr-FR')} / ${level.xpForNext.toLocaleString('fr-FR')} XP vers le niveau ${level.level + 1}`,
                  `${level.xpIntoLevel.toLocaleString('fr-FR')} / ${level.xpForNext.toLocaleString('fr-FR')} XP pou nivo ${level.level + 1}`,
                )}
                {totalQuizzes > 0
                  ? t(
                    ` · ${totalQuizzes} quiz${avgPct !== null ? `, ${avgPct} % de moyenne` : ''}`,
                    ` · ${totalQuizzes} quiz${avgPct !== null ? `, mwayèn ${avgPct} %` : ''}`,
                  )
                  : ''}
              </Text>
            </PressableScale>
          ) : null}
        </View>

        {/* Ton classement: real ranks only, in the page's one fill block. */}
        <View style={{ paddingHorizontal: GUTTER, marginTop: GAP }}>
          <SectionHead
            title={t('Ton classement', 'Klasman ou')}
            action={school ? t('Voir le classement', 'Wè klasman an') : undefined}
            onAction={goLeaderboard}
          />
          <Fill>
            <PressableScale
              onPress={openSchoolPicker}
              haptic={false}
              pressedScale={1}
              accessibilityRole="button"
              accessibilityLabel={`${t('Ton école', 'Lekòl ou')}, ${schoolRank?.label || school || t('Pas encore d’école', 'Poko gen lekòl')}`}
              accessibilityHint={changeSchoolLabel}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: touch.min }}
            >
              {school ? <SchoolCrest name={schoolRank?.label || school} size={40} /> : (
                <View style={{ width: 40, height: 40, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
                  <Trophy color={colors.muted} size={20} strokeWidth={1.9} />
                </View>
              )}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[typeScale.meta, { color: colors.muted }]}>{t('Ton école', 'Lekòl ou')}</Text>
                <Text numberOfLines={2} style={{ fontFamily: fonts.bold, fontSize: 16, lineHeight: 21, color: colors.ink }}>
                  {schoolRank?.label || school || t('Pas encore choisie', 'Poko chwazi')}
                </Text>
              </View>
            </PressableScale>

            <View style={{ marginTop: 14 }}>
              {school ? (
                schoolRank ? (
                  <Stats
                    items={[
                      { label: t('Ton école', 'Lekòl ou'), value: t(`${ordinal(schoolRank.rank, false)} sur ${schoolRank.of}`, `${ordinal(schoolRank.rank, true)} sou ${schoolRank.of}`) },
                      { label: t('Toi, au national', 'Ou menm, nasyonal'), value: rankLine },
                    ]}
                  />
                ) : (
                  <>
                    <Text style={[typeScale.body, { color: colors.ink }]}>
                      {t(
                        'Ton école n’a pas encore de points cette semaine. Joue pour la faire entrer au classement.',
                        'Lekòl ou poko gen pwen semèn sa a. Jwe pou fè l antre nan klasman an.',
                      )}
                    </Text>
                    <Text style={[typeScale.meta, { color: colors.muted, marginTop: 6 }]}>
                      {t('Toi, au national : ', 'Ou menm, nasyonal : ')}{rankLine}
                    </Text>
                  </>
                )
              ) : (
                <>
                  <Text style={[typeScale.body, { color: colors.ink }]}>
                    {t(
                      'Choisis ton école pour la faire gagner contre les autres écoles du pays.',
                      'Chwazi lekòl ou pou fè l genyen kont lòt lekòl nan peyi a.',
                    )}
                  </Text>
                  <Text style={[typeScale.meta, { color: colors.muted, marginTop: 6 }]}>
                    {t('Toi, au national : ', 'Ou menm, nasyonal : ')}{rankLine}
                  </Text>
                </>
              )}
            </View>
            {/* The school is chosen from the same picker as everywhere else
                (seed + added schools + "mon école n'est pas dans la liste"). */}
            <View style={{ marginTop: 12, minHeight: 32, justifyContent: 'center', alignSelf: 'flex-start' }}>
              <TextLink
                small
                label={savingSchool ? t('Enregistrement…', 'Ap anrejistre…') : changeSchoolLabel}
                onPress={openSchoolPicker}
              />
            </View>
          </Fill>
        </View>

        {/* Leçons: evidence, the same words as the lesson and course screens. */}
        <View style={{ paddingHorizontal: GUTTER, marginTop: GAP }}>
          <Text accessibilityRole="header" style={[sectionTitle, { marginBottom: 12 }]}>{t('Leçons', 'Leson')}</Text>
          {hasEvidence ? (
            <View
              accessible
              accessibilityLabel={[
                t('Leçons', 'Leson'),
                `${evidenceLabel('completed', isCreole)} ${evidence.completed}`,
                `${evidenceLabel('practised', isCreole)} ${evidence.practised}`,
                `${evidenceLabel('mastered', isCreole)} ${evidence.mastered}`,
              ].join(', ')}
            >
              <Stats
                items={(['completed', 'practised', 'mastered'] as const).map((e) => ({
                  label: evidenceLabel(e, isCreole),
                  value: String(evidence[e]),
                }))}
              />
              <Text style={[typeScale.caption, { color: colors.muted, marginTop: 10 }]}>
                {isCreole ? EVIDENCE.mastered.helpHt : EVIDENCE.mastered.helpFr}
              </Text>
            </View>
          ) : (
            <View style={{ gap: 14 }}>
              <Text style={[typeScale.body, { color: colors.muted }]}>
                {t('Ta première leçon remplira cette section.', 'Premye leson ou ap ranpli pati sa a.')}
              </Text>
              {/* The page's one solid action, only while nothing has started. */}
              <Button
                label={t('Commencer un cours', 'Kòmanse yon kou')}
                onPress={() => resetTabToRoot(navigation, 'Courses', 'CourseList')}
                style={{ alignSelf: 'flex-start' }}
              />
            </View>
          )}
        </View>

        {/* Readiness (Bac track) or grade progress for everyone else. */}
        <View style={{ paddingHorizontal: GUTTER, marginTop: GAP }}>
          {gradeProfile(grade).examLevel === 'baccalaureat' ? (
            <ReadinessCard
              onFocusPress={(subject) =>
                navigation.navigate('Exams', {
                  screen: 'ExamBrowser',
                  params: { level: 'terminale', subject },
                  // initial:false keeps ExamLanding mounted beneath ExamBrowser.
                  initial: false,
                })
              }
            />
          ) : (
            <GradeProgress />
          )}
        </View>

        {/* Succès: earned only; hidden until the first one. */}
        {earned.length > 0 ? (
          <View style={{ paddingHorizontal: GUTTER, marginTop: GAP }}>
            <Text accessibilityRole="header" style={[sectionTitle, { marginBottom: 12 }]}>{t('Succès', 'Siksè')}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 22, rowGap: 14 }}>
              {earned.map((a) => (
                <View key={a.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }} accessible accessibilityLabel={a.label}>
                  <a.Icon color={colors.azure} size={20} strokeWidth={2} />
                  <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: colors.ink }}>{a.label}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {/* Réglages */}
        <View style={{ paddingHorizontal: GUTTER, marginTop: GAP }}>
          <SettingsCard title={t('Réglages', 'Paramèt')}>
            <SettingsRow
              label={t('Vibrations', 'Vibrasyon')}
              accessory={
                <SettingsSwitch
                  value={hapticsEnabled}
                  onValueChange={handleHapticsToggle}
                  accessibilityLabel={t('Vibrations', 'Vibrasyon')}
                />
              }
            />
            {notificationsBlocked ? (
              // Refused at the OS level: a switch would only flip back. Offer the
              // one thing that works — the system settings — and never re-prompt.
              <SettingsRow
                label={t('Notifications', 'Notifikasyon')}
                sublabel={t('Désactivées dans les réglages du téléphone', 'Dezaktive nan paramèt telefòn nan')}
                sublabelTone="status"
                value={t('Réglages', 'Paramèt')}
                onPress={openNotificationSettings}
              />
            ) : (
              <SettingsRow
                label={t('Notifications', 'Notifikasyon')}
                sublabel={t("Rappels d'étude et défi du jour", 'Rapèl etid ak defi jodi a')}
                accessory={
                  <SettingsSwitch
                    value={notificationsEnabled}
                    onValueChange={handleNotificationToggle}
                    accessibilityLabel={t('Notifications', 'Notifikasyon')}
                  />
                }
              />
            )}
            {/* Server-side: api/_lib/competitionNotify.ts skips the push when this
                is false. The "Mon activité" inbox records the item either way. */}
            <SettingsRow
              label={t('Compétitions et équipes', 'Konpetisyon ak ekip')}
              sublabel={t(
                "Invitations, changements d'horaire, annulations et résultats. Tout reste dans Mon activité.",
                'Envitasyon, chanjman orè, anilasyon ak rezilta. Tout rete nan Aktivite mwen.',
              )}
              accessory={
                <SettingsSwitch
                  value={competitionUpdatesEnabled}
                  onValueChange={handleCompetitionUpdatesToggle}
                  accessibilityLabel={t('Compétitions et équipes', 'Konpetisyon ak ekip')}
                />
              }
            />
            {/* Server-side: api/arena/_announce.ts skips this student when false. */}
            <SettingsRow
              label={t('Championnats de l’Arène', 'Chanpyona Arèn nan')}
              sublabel={t(
                'Quand un championnat est annoncé, et quand les portes ouvrent si tu es inscrit·e.',
                'Lè yo anonse yon chanpyona, ak lè pòt yo louvri si ou enskri.',
              )}
              accessory={
                <SettingsSwitch
                  value={arenaAnnouncementsEnabled}
                  onValueChange={handleArenaAnnouncementsToggle}
                  accessibilityLabel={t('Championnats de l’Arène', 'Chanpyona Arèn nan')}
                />
              }
            />
            <SettingsRow label={t('Langue', 'Lang')} accessory={languageControl} />
            <SettingsRow label={t('Thème', 'Tèm')} accessory={themeControl} />
            <SettingsRow
              label={t('Classe', 'Klas')}
              value={gradeLabel || t('Non définie', 'Pa defini')}
              onPress={() => setGradeChosen(false)}
            />
            <SettingsRow
              label={t('École', 'Lekòl')}
              value={school || t('Non définie', 'Pa defini')}
              onPress={openSchoolPicker}
              accessibilityLabel={`${changeSchoolLabel}, ${school || t('Non définie', 'Pa defini')}`}
            />
          </SettingsCard>
        </View>

        {/* Compte */}
        <View style={{ paddingHorizontal: GUTTER, marginTop: GAP }}>
          <SettingsCard title={t('Compte', 'Kont')}>
            <SettingsRow
              label={t('Apparaître dans le classement', 'Parèt nan klasman an')}
              accessory={
                <SettingsSwitch
                  value={boardVisible}
                  onValueChange={handleBoardVisibilityToggle}
                  accessibilityLabel={t('Apparaître dans le classement', 'Parèt nan klasman an')}
                />
              }
            />
            <SettingsRow
              label={t('Emails de rappel', 'Imèl rapèl')}
              sublabel={t('Un rappel le matin par email', 'Yon rapèl maten pa imèl')}
              accessory={
                <SettingsSwitch
                  value={emailRemindersEnabled}
                  onValueChange={handleEmailRemindersToggle}
                  accessibilityLabel={t('Emails de rappel', 'Imèl rapèl')}
                />
              }
            />
            <SettingsRow label={t('Mes classes', 'Klas mwen yo')} onPress={() => navigation.navigate('Classes')} />
            <SettingsRow label={t('Partager mon suivi', 'Pataje swivi mwen')} onPress={() => navigation.navigate('ProgressShare')} />
            <SettingsRow label={t('Devenir enseignant bénévole', 'Vin yon pwofesè volontè')} onPress={() => navigation.navigate('Teach')} />
            <SettingsRow label={isAmbassador ? t('Tableau ambassadeur', 'Tablo anbasadè') : t('Devenir ambassadeur', 'Vin anbasadè')} onPress={() => navigation.navigate('Ambassador')} />
            <SettingsRow
              label={t('Suivre EdLight sur Instagram', 'Swiv EdLight sou Instagram')}
              value="@edlightacademy"
              onPress={openInstagram}
            />
            <SettingsRow
              label={t('À propos d’EdLight', 'Konsènan EdLight')}
              onPress={() => Linking.openURL(ABOUT_URL).catch(() => {})}
            />
            <SettingsRow
              tone="danger"
              chevron={false}
              label={t('Supprimer mon compte', 'Efase kont mwen')}
              onPress={handleDeleteAccount}
            />
          </SettingsCard>
        </View>

        {/* Text links under the sheets. */}
        <View style={{ paddingHorizontal: GUTTER, marginTop: 24, flexDirection: 'row', flexWrap: 'wrap', columnGap: 24, rowGap: 8 }}>
          <View style={{ minHeight: 44, justifyContent: 'center' }}>
            <TextLink label={t('Inviter des amis', 'Envite zanmi')} onPress={() => setInviteOpen(true)} />
          </View>
          <View style={{ minHeight: 44, justifyContent: 'center' }}>
            <TextLink label={t('Déconnexion', 'Dekoneksyon')} onPress={handleLogout} style={{ color: dangerInk }} />
          </View>
        </View>
        <View style={{ alignItems: 'flex-start' }}>
          <ReleaseLine lang={isCreole ? 'ht' : 'fr'} />
        </View>
      </ScrollView>

      <InviteSheet visible={inviteOpen} onClose={() => setInviteOpen(false)} lang={isCreole ? 'ht' : 'fr'} />
      <EditProfileSheet
        visible={editOpen}
        isCreole={isCreole}
        name={fullName}
        grade={gradeLabel || null}
        school={school}
        onChoose={editField}
        onClose={() => setEditOpen(false)}
      />
      {/* The student's ville narrows the list, as in the leaderboard sheet. It
          ranks the search only — a school's location is never inferred from it. */}
      <SchoolPicker
        visible={schoolPickerOpen}
        commune={(profile as any)?.leaderboard?.city || null}
        onSelect={(s) => chooseSchool(s.name)}
        onClose={() => setSchoolPickerOpen(false)}
      />
      <ArenaNameSheet
        visible={nameSheetOpen}
        fullName={fullName}
        isCreole={isCreole}
        saving={savingName}
        onSave={async (next) => { await saveFullName(next); setNameSheetOpen(false); }}
        onClose={() => setNameSheetOpen(false)}
      />
    </SafeAreaView>
  );
}
