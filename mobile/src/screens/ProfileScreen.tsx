import React, { useState, useMemo } from 'react';
import { queryKeys } from '../lifecycle/queryKeys';
import { setMyLocation } from '../services/triviaService';
import { useQueryClient } from '@tanstack/react-query';
import { useScrollToTop, useNavigation } from '@react-navigation/native';
import { tabBarSpace } from '../navigation/tabBarSpace';
import { View, Text, ScrollView, Image, Pressable } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Flame, Trophy, Zap, Target, Sprout, Brain, User as UserIcon, Pencil, Settings as SettingsIcon,
  GraduationCap, School, MapPin, BookMarked, Library, Landmark, Share2, Calendar, Clock, Gauge, Layers, Bell,
  Download, CircleCheck,
} from 'lucide-react-native';
import { useIsAmbassador } from '../hooks/useAmbassadors';
import { AMBASSADOR_LABEL } from '../../../shared/ambassadors';
import { Avatar as Face, SchoolCrest } from '../components/arena/art';
import { schoolColors } from '../components/arena/art/crest/SchoolCrest';
import { useMyAvatar } from '../hooks/useMyAvatar';
import PressableScale from '../components/ui/PressableScale';
import Button from '../components/ui/Button';
import { SettingsCard, SettingsRow } from '../components/profile/SettingsCard';
import { TextLink, StatNumber, Label, ValueRow, META_SEP } from '../components/bd';
import SectionTitle from '../components/ui/SectionTitle';
import SubpageHeader, { HeaderIconButton } from '../components/ui/SubpageHeader';
import GuestPrompt from '../components/ui/GuestPrompt';
import IllustrationTile from '../components/illustrations/IllustrationTile';
import { artFor } from '../components/illustrations/slots';
import { gradeShortLabel, ordinal } from '../components/profile/gradeLabel';
import useStore from '../contexts/store';
import { updateUserGrade } from '../services/firebase';
import { useTrivia } from '../hooks/useTrivia';
import { useStreak } from '../hooks/useStreak';
import { useLeaderboard, useCollectives } from '../hooks/useLeaderboard';
import { useProfileDetails } from '../hooks/useProfileDetails';
import { normalizeName } from '../../../shared/leaderboardAgg';
import { getFirstName } from '../utils/shared';
import SchoolPicker from '../components/SchoolPicker';
import EditProfileSheet, { type ProfileField, type ProfileFieldRow } from '../components/profile/EditProfileSheet';
import ProfileOptionSheet from '../components/profile/ProfileOptionSheet';
import ArenaNameSheet from '../components/arena/ArenaNameSheet';
import { useChangeSchool } from '../hooks/useChangeSchool';
import { useSaveFullName } from '../hooks/useSaveFullName';
import { TRACKS as ALL_TRACKS, TRACK_LEVEL } from '../config/trackConfig';
import { HAITI_DEPARTMENTS, citiesOf } from '../data/haitiGeo';
import { SUBJECT_META } from '../utils/subjectMeta';
import { subjectLabel } from '../utils/subjectName';
import SubjectIcon from '../components/ui/SubjectIcon';
import { Skeleton } from '../components/StateViews';
import { knownSchools, schoolShortName } from '../utils/examSchools';
import { resetTabToRoot } from '../navigation/navHelpers';
import { useTheme, CORNER } from '../theme/theme';
import { countLessonEvidence } from '../settings/profileEvidence';
import { evidenceLabel } from '../utils/learningJourney';
import { useContentContainerStyle } from '../components/ui/ContentContainer';
import { TARGET_SCORES, DAILY_MINUTE_CHOICES } from '../hooks/useProfileDetails';
import { useStudyCalendar } from '../hooks/useStudyCalendar';
import { useMasteryScope } from '../hooks/useMasteryScope';
import { READINESS_ROUTE } from '../components/home/HomeSections';
import { DAILY_MINUTES } from '../utils/dailyPractice';
import { useDiagnosticSummary } from '../hooks/useDiagnosticSummary';
import { profileLevel } from '../components/profile/levelValue';
import { useMonBacCore } from '../hooks/useMonBac';
import { useExamPreparation } from '../hooks/useExamPreparation';
import { readinessExamForGrade } from '../utils/examReadiness';
import { reminderHourLabel } from '../services/notificationService';
import { useStudyReminderHour } from '../hooks/useStudyReminderHour';
import { masteryLabel } from '../utils/masteryScope';
import Icon from '../components/ui/Icon';
import FriendsProfileRow from '../components/friends/FriendsProfileRow';

/**
 * Profil = who the student is (Ted, 2026-12-28: "like in Tikra, profile is
 * different from settings"). Everything about how the app behaves moved to
 * Réglages (SettingsScreen), behind the gear at the top right.
 *
 *   signed in  a centred identity (104pt face with an edit badge, name in 22,
 *              the school as one grey line), one row of numbers led by
 *              Chapitres N/M and ≈ n/20, "À propos de moi" (each row opens its
 *              own editor), ton école, Mon objectif, leçons and succès.
 *   guest      one compact row (empty face + Invité, opens sign-in), Classe and
 *              Filière, Mon objectif (Examen, Temps par jour), and progress from
 *              the skills kept on the phone. The GuestBar's one "Se connecter".
 *   type       title 28, name 22, section 20, rows 17 in the body font (R10).
 */

const GUTTER = 20;
const GAP = 28;
const AVATAR = 72;

const CLASS_CHOICES = ['NS1', 'NS2', 'NS3', 'NS4', '7e', '8e', '9e', 'POSTBAC'];

// Bac séries only (PREFAC is a university track).
const BAC_TRACKS = ALL_TRACKS.filter((tr) => TRACK_LEVEL[tr.code] === 'baccalaureat');

export default function ProfileScreen() {
  const { colors, fonts } = useTheme();
  const insets = useSafeAreaInsets();
  const { user, isAuthenticated, language, quizAttempts, progress, grade, track, setGrade, setGradeChosen, toggleAuthModal, setActiveTab } = useStore();

  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const scrollRef = React.useRef<any>(null);
  useScrollToTop(scrollRef);
  const navigation = useNavigation<any>();
  const centerColumn = useContentContainerStyle('readable'); // iPad: center a capped column

  const { profile } = useTrivia();
  const queryClient = useQueryClient();
  const { avatar: myAvatar } = useMyAvatar();
  const { streak } = useStreak();
  const { myRank } = useLeaderboard(25);
  const details = useProfileDetails(isAuthenticated ? user?.uid : null);

  // The student's school and ville, as stored on the board profile. The
  // school's rank comes from the server-side collective ranking.
  const lb: any = (profile as any)?.leaderboard || {};
  const school: string | null = lb.school || null;
  const city: string | null = lb.city || null;
  const department: string | null = lb.department || null;
  const { groups: schoolGroups } = useCollectives('school', 'week', !!school && isAuthenticated);
  const schoolRank = useMemo(() => {
    if (!school || !schoolGroups.length) return null;
    const key = normalizeName(school);
    const g = schoolGroups.find((x: any) => x.key === key);
    return g ? { rank: g.rank as number, of: schoolGroups.length, label: g.label as string } : null;
  }, [school, schoolGroups]);

  const allAttempts = Object.values(quizAttempts).flat() as { score: number; total: number; date: number }[];
  const totalQuizzes = allAttempts.length;
  const firstName = getFirstName(user);
  const isAmbassador = useIsAmbassador(user?.uid);

  // Identity editors.
  const [editOpen, setEditOpen] = useState(false);
  const [goalOpen, setGoalOpen] = useState(false);
  const [schoolPickerOpen, setSchoolPickerOpen] = useState(false);
  const [nameSheetOpen, setNameSheetOpen] = useState(false);
  const [sheet, setSheet] = useState<null | 'grade' | 'place' | 'track' | 'subjects' | 'target' | 'score' | 'minutes' | 'reminder'>(null);
  const { choose: chooseSchool, saving: savingSchool } = useChangeSchool(school);
  const { save: saveFullName, saving: savingName } = useSaveFullName();
  const [scrolled, setScrolled] = useState(false);
  const onScroll = (e: { nativeEvent: { contentOffset: { y: number } } }) => {
    const next = e.nativeEvent.contentOffset.y > 4;
    if (next !== scrolled) setScrolled(next);
  };

  // Mon objectif: the plan's anchor (exam + date); Mes progrès: chapters
  // mastered by the skill model (guests' skills are kept on the phone).
  const cal = useStudyCalendar();
  // ≈ n/20 from the diagnostic, when the student has taken it.
  const diag = useDiagnosticSummary();
  const score20: number | null = diag.summary?.estimate20 ?? null;
  // R14: "≈ 11/20" only when weighted by coefficients, else "11/20 justes".
  const weighted = !!diag.summary?.weighted;
  // R18: one level. The estimate on the diagnostic's day, then the live
  // readiness % (Examens' number), else the estimate dated (levelValue).
  // The same source as Examens' "Prêt pour le Bac" strip (useExamPreparation).
  const prep = useExamPreparation(readinessExamForGrade(grade));
  // Mon Bac's hero decides the unit: "≈ 12/20" in estimate mode, else the %.
  const monBacStanding = useMonBacCore().standing;
  const level = profileLevel({ summary: diag.summary, readiness: { hasData: prep.overall != null && !prep.isLoading, overall: prep.overall }, standing: prep.isLoading ? null : monBacStanding, ht: isCreole });
  // R12: M = the filière's tagged Bac chapters (useMasteryScope), the same
  // scope as Examens readiness, for the row and the signed-in stat alike.
  const chapters = useMasteryScope();

  function openAuth(tab: 'signin' | 'signup') {
    setActiveTab(tab);
    toggleAuthModal();
  }

  // Sweep 12-29: the pushed-screen header (back arrow + compact title 22),
  // share and the gear to Réglages on the right; a hairline once content scrolls.
  const header = (
    <SubpageHeader
      title={t('Profil', 'Pwofil')}
      back={!!navigation.canGoBack?.()}
      rule={scrolled}
      right={(
        <>
          {isAuthenticated && user ? (
            <HeaderIconButton icon={Share2} accessibilityLabel={t('Partager ma progression', 'Pataje pwogrè mwen')} onPress={() => navigation.navigate('ProgressShare')} />
          ) : null}
          <HeaderIconButton icon={SettingsIcon} accessibilityLabel={t('Réglages', 'Paramèt')} onPress={() => navigation.navigate('Settings')} />
        </>
      )}
    />
  );

  const gradeLabel = gradeShortLabel(grade, isCreole);
  const classRow = (
    <SettingsRow
      icon={GraduationCap}
      label={t('Classe', 'Klas')}
      value={gradeLabel || t('Ajouter', 'Ajoute')}
      valueTone={gradeLabel ? 'ink' : undefined}
      onPress={() => setSheet('grade')}
    />
  );
  // TF 2026-12-31 « doesn't allow me to change class »: the first-run welcome
  // only opens over the tabs (coordinator), and Profil is a root screen above
  // them, so the class is picked here. Same writers as the welcome.
  const gradeSheet = (
    <ProfileOptionSheet
      visible={sheet === 'grade'}
      isCreole={isCreole}
      title={t('Classe', 'Klas')}
      options={CLASS_CHOICES.map((code) => ({ key: code, label: gradeShortLabel(code, isCreole) ?? code }))}
      value={grade ? [grade] : []}
      onSave={([code]) => {
        if (!code) return;
        setGrade(code);
        setGradeChosen(true);
        if (user?.uid) updateUserGrade(user.uid, code);
      }}
      onClose={() => setSheet(null)}
    />
  );

  // Mon objectif's exam (the plan's anchor), for guests and accounts alike.
  const MONTHS = isCreole
    ? ['jan.', 'fev.', 'mas', 'avr.', 'me', 'jen', 'jiy.', 'out', 'sept.', 'okt.', 'nov.', 'des.']
    : ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const examName = cal.anchor.kind === 'bac' ? 'Bac' : cal.anchor.kind === '9e' ? t('9e AF', '9yèm AF')
    : cal.anchor.kind === 'school' && cal.anchor.school ? schoolShortName(cal.anchor.school) : null;
  const examDate = cal.anchor.date ? (() => { const [, m, d] = cal.anchor.date!.split('-').map(Number); return `${d} ${MONTHS[m - 1]}`; })() : null;
  const examValue = examName ? [examName, examDate].filter(Boolean).join(', ') : null;
  // "Temps par jour": the saved value, else the plan's default shown muted.
  const minutesSet = details.dailyMinutes != null;
  const minutesShown = `${details.dailyMinutes ?? DAILY_MINUTES} min`;
  // Filière: the same value as Examens' "SMP ⌄" (the store's track).
  const trackLabel = track ? (BAC_TRACKS.find((x) => x.code === track)?.shortLabel ?? track) : null;
  const showTrack = grade === 'NS3' || grade === 'NS4' || !!track;
  const trackRow = showTrack ? (
    <SettingsRow
      icon={BookMarked}
      label={t('Filière', 'Filyè')}
      value={trackLabel || t('Ajouter', 'Ajoute')}
      valueTone={trackLabel ? 'ink' : undefined}
      onPress={() => setSheet('track')}
      accessibilityLabel={`${t('Filière', 'Filyè')}, ${trackLabel || t('Ajouter', 'Ajoute')}`}
    />
  ) : null;
  const trackSheet = (
    <ProfileOptionSheet
      visible={sheet === 'track'}
      isCreole={isCreole}
      title={t('Filière du Bac', 'Filyè Bak la')}
      // The long name only where it explains an acronym (SVT, SMP, SES):
      // never "Arts / Arts" or "Lettres / Lettres / Langues".
      options={BAC_TRACKS.map((tr) => ({ key: tr.code, label: tr.shortLabel, sub: tr.label.toLowerCase().startsWith(tr.shortLabel.toLowerCase()) ? undefined : tr.label }))}
      value={track ? [track] : []}
      onSave={([code]) => { if (code) details.saveTrack(code); }}
      onClose={() => setSheet(null)}
    />
  );
  // Chapitres maîtrisés (skill model), guests and accounts alike. R24: the
  // meaningful value first: "9 en cours" while none is mastered, with the
  // "0/21" as the caption; once one is mastered the value is "2/21" and the
  // caption the chapters still in progress.
  const inProgress = chapters.inProgress ?? 0;
  const ratio = `${chapters.mastered}/${chapters.total}`;
  const chaptersValue = masteryLabel({ mastered: chapters.mastered, total: chapters.total, inProgress }, isCreole);
  const valueIsProgress = chaptersValue !== ratio;
  // R26: the label says "Chapitres", the value the movement ("9 en cours"),
  // the caption what is mastered ("0/21 maîtrisés"); once one is mastered,
  // the value is "2/21" and the caption "maîtrisés / 9 en cours".
  const masteredWord = t('maîtrisés', 'metrize');
  const chaptersSub = valueIsProgress
    ? `${ratio} ${masteredWord}`
    : [masteredWord, inProgress > 0 ? t(`${inProgress} en cours`, `${inProgress} an kou`) : null].filter(Boolean).join(META_SEP);
  const chaptersSpoken = [
    t(`${chapters.mastered} sur ${chapters.total}`, `${chapters.mastered} sou ${chapters.total}`),
    inProgress > 0 ? t(`${inProgress} en cours`, `${inProgress} an kou`) : null,
  ].filter(Boolean).join(', ');
  const chaptersRow = chapters.total > 0 ? (
    <SettingsRow
      icon={Layers}
      label={t('Chapitres', 'Chapit')}
      sublabel={chaptersSub}
      value={chaptersValue}
      // R16: a bare 0/N with nothing started is a default (muted); real work is ink.
      valueTone={chapters.mastered > 0 || inProgress > 0 ? 'ink' : undefined}
      onPress={() => navigation.navigate('Exams', { screen: READINESS_ROUTE, initial: false })}
      accessibilityLabel={`${t('Chapitres maîtrisés', 'Chapit metrize')} : ${chaptersSpoken}. ${t('Ma préparation', 'Preparasyon mwen')}`}
    />
  ) : null;
  // Rappel (R14/R16): the study reminder, truthful about the permission.
  // Granted: the hour (the same setting as Réglages and Mon plan), a chosen
  // hour or the 18 h default in ink (it does ring). Never asked: "Activer" in the
  // accent, tap asks. Denied: "Bloqué" (R18), tap opens the system settings;
  // turned off by choice: "Désactivé", tap opens the hour picker.
  const reminder = useStudyReminderHour();
  const reminderValue = reminder.loaded ? reminder.rowLabel : null;
  const reminderTone = !reminder.loaded ? undefined
    : reminder.permission === 'undetermined' ? 'accent' as const
      : reminder.permission === 'granted' && reminder.hour != null ? 'ink' as const : undefined;
  const onReminder = () => {
    if (reminder.permission === 'undetermined') reminder.ask().catch(() => {});
    else if (reminder.permission === 'denied') Promise.resolve(reminder.openSettings()).catch(() => {});
    else setSheet('reminder');
  };
  const reminderRow = (
    <SettingsRow
      icon={Bell}
      label={t('Rappel d’étude', 'Rapèl etid')}
      value={reminderValue}
      valueTone={reminderTone}
      onPress={onReminder}
      accessibilityLabel={[t('Rappel d’étude', 'Rapèl etid'), reminderValue,
        reminder.loaded && reminder.permission === 'denied' ? t('Ouvre les réglages', 'Louvri paramèt yo') : null].filter(Boolean).join(', ')}
    />
  );
  const reminderSheet = (
    <ProfileOptionSheet
      visible={sheet === 'reminder'}
      isCreole={isCreole}
      title={t('Heure du rappel', 'Lè rapèl la')}
      options={[
        ...reminder.options.map((h) => ({ key: String(h), label: reminderHourLabel(h, isCreole) })),
        ...(reminder.hour != null ? [{ key: 'off', label: t('Pas de rappel', 'Pa gen rapèl') }] : []),
      ]}
      value={reminder.hour != null ? [String(reminder.hour)] : []}
      onSave={([k]) => {
        if (!k) return;
        // The permission explanation is its own dialog: let the sheet close first.
        setTimeout(() => { reminder.set(k === 'off' ? null : Number(k)).catch(() => {}); }, 400);
      }}
      onClose={() => setSheet(null)}
    />
  );
  const minutesSheet = (
    <ProfileOptionSheet
      visible={sheet === 'minutes'}
      isCreole={isCreole}
      title={t('Temps par jour', 'Tan pa jou')}
      options={DAILY_MINUTE_CHOICES.map((n) => ({ key: String(n), label: `${n} min` }))}
      value={details.dailyMinutes != null ? [String(details.dailyMinutes)] : []}
      onSave={([k]) => details.saveDailyMinutes(k ? Number(k) : null)}
      onClose={() => setSheet(null)}
    />
  );

  // ── Guest state ─────────────────────────────────────────────────────────────
  // Mes progrès from the skills kept on this phone; hidden until there are any.
  const guestProgress = chaptersRow || level ? (
    <View style={{ paddingHorizontal: GUTTER, marginTop: GAP }}>
      <SettingsCard title={t('Mes progrès', 'Pwogrè mwen')}>
        {chaptersRow}
        {level ? (
          // R18: opens Ma préparation, where the same readiness lives.
          <SettingsRow icon={Gauge} label={t('Mon niveau', 'Nivo mwen')} value={level.value} valueTone="ink"
            onPress={() => navigation.navigate('Exams', { screen: READINESS_ROUTE, initial: false })}
            accessibilityLabel={`${t('Mon niveau', 'Nivo mwen')} : ${level.spoken}. ${t('Ma préparation', 'Preparasyon mwen')}`} />
        ) : null}
      </SettingsCard>
    </View>
  ) : null;
  // Returning (a level, or chapters started): progress leads. A fresh guest
  // keeps the setup order (a bare 0/21 is not worth the top).
  const progressFirst = !!guestProgress && (!!level || chapters.mastered > 0 || inProgress > 0);
  if (!isAuthenticated || !user) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
        <View style={centerColumn}>{header}</View>
        <ScrollView alwaysBounceVertical={false}
          ref={scrollRef}
          contentContainerStyle={[{ paddingBottom: tabBarSpace(insets.bottom) + 24 }, centerColumn]}
          showsVerticalScrollIndicator={false}
          onScroll={onScroll}
          scrollEventThrottle={16}
        >

          {/* R6: the guest identity and the one sign-in, together (no bottom bar). */}
          <View style={{ paddingHorizontal: GUTTER, marginTop: 4 }}>
            <GuestPrompt testID="profile-guest-row" variant="button" onPress={() => openAuth('signin')} />
          </View>

          {/* R20: a returning student opens Profil for progress: Mes progrès
              first, above the settings (set once). */}
          {progressFirst ? guestProgress : null}

          {/* What a guest can set on the phone: the class and the filière
              (the same value as Examens' filière). Name, school and ville
              come with an account. */}
          <View style={{ paddingHorizontal: GUTTER, marginTop: GAP }}>
            <SettingsCard title={t('À propos de moi', 'Konsènan mwen')}>
              {classRow}
              {trackRow}
            </SettingsCard>
          </View>

          {/* Mon objectif: the plan runs on the phone for guests too. */}
          <View style={{ paddingHorizontal: GUTTER, marginTop: GAP }}>
            <SettingsCard title={t('Mon objectif', 'Objektif mwen')}>
              {examValue ? (
                // R16: the exam follows from the class (never picked here), so it reads as a default: muted.
                <SettingsRow icon={Calendar} label={t('Examen', 'Egzamen')} value={examValue}
                  onPress={() => navigation.navigate('StudyPlan')} accessibilityLabel={`${t('Examen', 'Egzamen')}, ${examValue}`} />
              ) : null}
              <SettingsRow icon={Clock} label={t('Temps par jour', 'Tan pa jou')}
                value={minutesShown}
                valueTone={minutesSet ? 'ink' : undefined}
                onPress={() => setSheet('minutes')}
                accessibilityLabel={`${t('Temps par jour', 'Tan pa jou')}, ${minutesShown}`} />
              {reminderRow}
            </SettingsCard>
          </View>

          {progressFirst ? null : guestProgress}
        </ScrollView>

        {gradeSheet}
        {minutesSheet}
        {reminderSheet}
        {trackSheet}
      </SafeAreaView>
    );
  }

  // ── Authenticated state ──────────────────────────────────────────────────────
  const displayName = user.name || user.displayName || firstName || t('Élève', 'Elèv');
  const photo: string | null = (user as any).picture || (user as any).photoURL || null;
  // R8: the class is the Classe row's; under the name only the school.
  // Sweep 12-29 (pack 26): identity = name, then class / school on one muted line.
  const identityMeta = [gradeShortLabel(grade, isCreole), school].filter(Boolean).join(META_SEP) || null;
  const fullName: string | null = user.name || user.displayName || null;

  // Lessons by EVIDENCE (learningJourney): a finished video is "Terminée",
  // never "Maîtrisée" — only a chapter test confirms mastery.
  const evidence = countLessonEvidence(progress);
  const hasEvidence = evidence.completed + evidence.practised + evidence.mastered > 0;
  const currentStreak = streak?.currentStreak ?? 0;

  // Badges the student has actually EARNED. Locked ones are not shown.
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

  // À propos de moi: real values only; a field that does not apply to the
  // class is not shown (filière from NS3, université visée from NS4).
  const showTarget = grade === 'NS4' || grade === 'POSTBAC' || !!details.targetSchool;
  const placeLabel = [city, department && department !== city ? department : null].filter(Boolean).join(', ') || null;
  const subjectsLabel = details.subjects.length
    ? details.subjects.map((c) => (SUBJECT_META[c] ? (isCreole ? SUBJECT_META[c].nameHt : subjectLabel(SUBJECT_META[c].name)) : c)).join(', ')
    : null;
  const targetLabel = details.targetSchool ? schoolShortName(details.targetSchool) : null;
  const aboutRows: ProfileFieldRow[] = [
    { field: 'name', icon: UserIcon, label: t('Nom', 'Non'), value: fullName },
    { field: 'grade', icon: GraduationCap, label: t('Classe', 'Klas'), value: gradeLabel },
    { field: 'school', icon: School, label: t('École', 'Lekòl'), value: school },
    { field: 'place', icon: MapPin, label: t('Ville', 'Vil'), value: placeLabel },
    { field: 'subjects', icon: Library, label: t('Matières', 'Matyè'), value: subjectsLabel },
  ];
  // Design pass 12-28: Matières reads as the subjects' own icons in their
  // quiet accents (up to 6, then "+n"), the names stay in the spoken label.
  const SUBJECT_ICONS_MAX = 6;
  const subjectsNode = details.subjects.length ? (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      {details.subjects.slice(0, SUBJECT_ICONS_MAX).map((c) => (
        <SubjectIcon key={c} subject={{ code: c, name: SUBJECT_META[c]?.name ?? c }} size={18} />
      ))}
      {details.subjects.length > SUBJECT_ICONS_MAX ? (
        <Text style={{ fontFamily: fonts.regular, fontSize: 15, color: colors.muted, fontVariant: ['tabular-nums'] }}>{`+${details.subjects.length - SUBJECT_ICONS_MAX}`}</Text>
      ) : null}
    </View>
  ) : null;
  // Mon objectif (R4): the plan's inputs in one place. Filière and Université
  // visée moved here from À propos (still editable from "Modifier mon profil").
  const goalRows: ProfileFieldRow[] = [
    ...(showTrack ? [{ field: 'track' as const, icon: BookMarked, label: t('Filière du Bac', 'Filyè Bak la'), value: trackLabel }] : []),
    ...(showTarget ? [{ field: 'target' as const, icon: Landmark, label: t('Université visée', 'Inivèsite ou vize'), value: targetLabel }] : []),
  ];
  const editRows: ProfileFieldRow[] = [...aboutRows, ...goalRows];
  const scoreValue = details.targetScore != null ? `${details.targetScore}/20` : null;
  const minutesValue = details.dailyMinutes != null ? t(`${details.dailyMinutes} min par jour`, `${details.dailyMinutes} min pa jou`) : null;
  const goalSummary = [examName ? [examName, examDate].filter(Boolean).join(' ') : null, scoreValue, minutesValue].filter(Boolean).join(', ');
  const goalSheetRows: ProfileFieldRow[] = [
    ...(examValue ? [{ field: 'exam' as const, icon: Calendar, label: t('Examen', 'Egzamen'), value: examValue }] : []),
    ...goalRows,
    { field: 'score', icon: Gauge, label: t('Note visée', 'Nòt ou vize'), value: scoreValue },
    { field: 'minutes', icon: Clock, label: t('Temps par jour', 'Tan pa jou'), value: minutesShown },
  ];
  const editField = (f: ProfileField) => {
    if (f === 'name') setNameSheetOpen(true);
    else if (f === 'grade') setSheet('grade');
    else if (f === 'school') openSchoolPicker();
    else if (f === 'avatar') goAvatar();
    else if (f === 'exam') navigation.navigate('StudyPlan');
    else setSheet(f);
  };

  // R10: the numbers lead with what the student knows (chapters mastered,
  // the estimated /20), then the streak and the rank. Niveau / XP live in Arène.
  const bodyRow = { fontFamily: fonts.medium, fontSize: 15, lineHeight: 21, color: colors.ink } as const;
  const goPrep = () => navigation.navigate('Exams', { screen: READINESS_ROUTE, initial: false });
  // While readiness loads, the level stat holds its slot with a pulsing
  // block instead of popping in later (never a premature number).
  const levelPending = !level && score20 == null && prep.isLoading;
  const stats: { key: string; value: string | number; unit?: string; label: string; a11y: string; onPress?: () => void; loading?: boolean }[] = [
    ...(chapters.total > 0 ? [{
      // R24: the meaningful value first, as the row: "9 en cours" while none is mastered.
      key: 'chapters', value: valueIsProgress ? inProgress : chapters.mastered,
      unit: valueIsProgress ? t(' en cours', ' an kou') : `/${chapters.total}`, label: t('Chapitres', 'Chapit'),
      a11y: `${t('Chapitres maîtrisés', 'Chapit metrize')} : ${chaptersSpoken}`, onPress: goPrep,
    }] : []),
    // R18: the same level as the guest row (levelValue): readiness once it
    // exists after the diagnostic's day, else the estimate.
    ...(level?.source === 'estimate' ? [{
      key: 'score', value: `≈ ${level.estimate20}`, unit: '/20', label: t('Mon niveau', 'Nivo mwen'),
      a11y: `${t('Mon niveau', 'Nivo mwen')} : ${level.spoken}`, onPress: goPrep,
    }] : level?.source === 'readiness' ? [{
      key: 'score', value: level.value.replace(/\s*%$/, ''), unit: '%', label: t('Mon niveau', 'Nivo mwen'),
      a11y: `${t('Mon niveau', 'Nivo mwen')} : ${level.spoken}`, onPress: goPrep,
    }] : score20 != null ? [{
      key: 'score', value: weighted ? `≈ ${score20}` : score20, unit: '/20', label: weighted ? t('Mon niveau', 'Nivo mwen') : t('Justes', 'Bon'),
      a11y: weighted ? t(`Mon niveau : environ ${score20} sur 20`, `Nivo mwen : anviwon ${score20} sou 20`) : t(`${score20} sur 20 justes`, `${score20} sou 20 bon`), onPress: goPrep,
    }] : levelPending ? [{
      key: 'score', value: '', label: t('Mon niveau', 'Nivo mwen'), a11y: t('Mon niveau : chargement', 'Nivo mwen : ap chaje'), loading: true,
    }] : []),
    { key: 'streak', value: currentStreak, label: t('Série', 'Seri'), a11y: t(`Série : ${currentStreak} jours`, `Seri : ${currentStreak} jou`) },
    ...(myRank ? [{
      key: 'rank', value: myRank, unit: isCreole ? (myRank === 1 ? 'ye' : 'yèm') : (myRank === 1 ? 'er' : 'e'),
      label: t('Rang', 'Ran'), a11y: `${t('Rang', 'Ran')} ${ordinal(myRank, isCreole)}`, onPress: goLeaderboard,
    }] : []),
    ...(chapters.total > 0 && (score20 != null || !!level) && myRank ? [] : [{ key: 'lessons', value: evidence.completed, label: t('Leçons', 'Leson'), a11y: `${evidenceLabel('completed', isCreole)} ${evidence.completed}` }]),
  ].slice(0, 4);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <View style={centerColumn}>{header}</View>
      <ScrollView alwaysBounceVertical={false}
        ref={scrollRef}
        style={{ flex: 1, backgroundColor: colors.bg }}
        // Clears the floating tab bar with one 16pt step, no more (R14: no dead band).
        contentContainerStyle={[{ paddingBottom: tabBarSpace(insets.bottom) + 16 }, centerColumn]}
        showsVerticalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
      >

        {/* Identity (sweep 12-29, pack 26): the face at the left (opens the
            avatar editor, the small badge opens "Modifier mon profil"), the name
            in 22 and class / school as one muted 13 line. */}
        <View style={{ paddingHorizontal: GUTTER, marginTop: 4, flexDirection: 'row', alignItems: 'center', gap: 16 }}>
          <View style={{ width: AVATAR, height: AVATAR }}>
            <PressableScale
              onPress={goAvatar}
              accessibilityRole="button"
              accessibilityLabel={t('Modifier mon avatar', 'Modifye avatar mwen')}
              pressedScale={0.96}
              style={{ width: AVATAR, height: AVATAR, borderRadius: AVATAR / 2, overflow: 'hidden', backgroundColor: colors.surface }}
            >
              {photo && !myAvatar ? (
                <Image source={{ uri: photo }} style={{ width: AVATAR, height: AVATAR }} />
              ) : (
                <Face seed={user.uid || displayName} config={myAvatar} colors={school ? schoolColors(school) : undefined} size={AVATAR} still />
              )}
            </PressableScale>
            <PressableScale
              onPress={() => setEditOpen(true)}
              accessibilityRole="button"
              accessibilityLabel={t('Modifier mon profil', 'Modifye pwofil mwen')}
              hitSlop={12}
              pressedScale={0.92}
              style={{
                position: 'absolute', right: -2, bottom: -2, width: 28, height: 28, borderRadius: 14,
                backgroundColor: colors.azureFill, borderWidth: 2, borderColor: colors.bg,
                alignItems: 'center', justifyContent: 'center',
              }}
            >
              <Icon as={Pencil} size="xs" color="#FFFFFF" />
            </PressableScale>
          </View>

          <View style={{ flex: 1, minWidth: 0 }}>
            <Pressable onPress={() => setEditOpen(true)} accessibilityRole="button" accessibilityHint={t('Modifier mon profil', 'Modifye pwofil mwen')}>
              <Text numberOfLines={2} style={{ fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, letterSpacing: -0.35, color: colors.ink }}>
                {displayName}
              </Text>
            </Pressable>
            <Text numberOfLines={2} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, marginTop: 2 }}>
              {identityMeta || user.email}
            </Text>
            {isAmbassador ? (
              <View style={{ minHeight: 32, justifyContent: 'center', alignItems: 'flex-start' }}>
                <TextLink small label={isCreole ? AMBASSADOR_LABEL.ht : AMBASSADOR_LABEL.fr} onPress={() => navigation.navigate('Ambassador')} />
              </View>
            ) : null}
          </View>
        </View>

        {/* Stats: one row of numbers, no card. Niveau and XP open practice,
            Rang opens the leaderboard (only when there is one). */}
        <View style={{ paddingHorizontal: GUTTER, marginTop: 20 }}>
          <View style={{ flexDirection: 'row', backgroundColor: colors.surface, borderRadius: CORNER, paddingVertical: 14 }}>
            {stats.map((s) => {
              const body = (
                <View style={{ alignItems: 'center' }}>
                  {s.loading
                    ? <Skeleton width={44} height={22} radius={4} style={{ marginVertical: 3 }} />
                    : <StatNumber value={s.value} unit={s.unit} size={22} />}
                  <Label style={{ marginTop: 2 }}>{s.label}</Label>
                </View>
              );
              return s.onPress ? (
                <PressableScale key={s.key} onPress={s.onPress} pressedScale={0.96} haptic={false} accessibilityRole="button" accessibilityLabel={s.a11y} style={{ flex: 1 }}>
                  {body}
                </PressableScale>
              ) : (
                <View key={s.key} accessible accessibilityLabel={s.a11y} style={{ flex: 1 }}>{body}</View>
              );
            })}
          </View>
        </View>

        {/* À propos de moi: the facts, each one its own editor. */}
        <View style={{ paddingHorizontal: GUTTER, marginTop: GAP }}>
          <SettingsCard title={t('À propos de moi', 'Konsènan mwen')}>
            {aboutRows.map((r) => (
              <SettingsRow
                key={r.field}
                icon={r.icon}
                label={r.label}
                value={r.value || t('Ajouter', 'Ajoute')}
                valueNode={r.field === 'subjects' ? subjectsNode : undefined}
                valueTone={r.value ? 'ink' : undefined}
                onPress={() => editField(r.field)}
                accessibilityLabel={`${r.label}, ${r.value || t('Ajouter', 'Ajoute')}`}
              />
            ))}
          </SettingsCard>
        </View>

        {/* Ton école: one row, numbers only. The row opens the leaderboard;
            with no school yet it opens the picker. No rank = no value. */}
        <View style={{ paddingHorizontal: GUTTER, marginTop: GAP - 12 }}>
          <ValueRow
            onPress={school ? goLeaderboard : openSchoolPicker}
            accessibilityLabel={school
              ? `${schoolRank?.label || school}${schoolRank ? `, ${t(`${ordinal(schoolRank.rank, false)} sur ${schoolRank.of}`, `${ordinal(schoolRank.rank, true)} sou ${schoolRank.of}`)}` : ''}`
              : changeSchoolLabel}
            iconNode={school ? <SchoolCrest name={schoolRank?.label || school} size={32} /> : undefined}
            icon={school ? undefined : School}
            title={<Text numberOfLines={2} style={bodyRow}>{school ? (schoolRank?.label || school) : (savingSchool ? t('Enregistrement…', 'Ap anrejistre…') : changeSchoolLabel)}</Text>}
            value={school && schoolRank ? ordinal(schoolRank.rank, isCreole) : undefined}
            valueSuffix={school && schoolRank ? `/${schoolRank.of}` : undefined}
            last
          />
        </View>

        {/* Mes progrès (R4; R20: above Mon objectif, progress changes and
            settings don't): lessons finished. Nothing started: the page's one solid action.
            TF 2026-12-31: every row here is label + value + chevron. */}
        <View style={{ paddingHorizontal: GUTTER, marginTop: GAP }}>
          <SettingsCard title={t('Mes progrès', 'Pwogrè mwen')}>
            {hasEvidence ? (
              <SettingsRow
                icon={CircleCheck}
                label={t('Leçons terminées', 'Leson fini')}
                value={String(evidence.completed)}
                valueTone="ink"
                onPress={() => resetTabToRoot(navigation, 'Courses', 'CourseList')}
                accessibilityLabel={`${evidenceLabel('completed', isCreole)} ${evidence.completed}`}
              />
            ) : (
              // The page's one solid action, only while nothing has started.
              <Button
                label={t('Commencer un cours', 'Kòmanse yon kou')}
                onPress={() => resetTabToRoot(navigation, 'Courses', 'CourseList')}
                style={{ alignSelf: 'flex-start', marginTop: 8 }}
              />
            )}
          </SettingsCard>
        </View>

        {/* Mon objectif (R6): one summary row ("Examen: Bac 28 juin, 14/20,
            15 min par jour"); the five inputs live in its sheet. */}
        <View style={{ paddingHorizontal: GUTTER, marginTop: GAP }}>
          <SettingsCard title={t('Mon objectif', 'Objektif mwen')}>
            <SettingsRow
              icon={Target}
              label={examName ? t('Examen', 'Egzamen') : t('Objectif', 'Objektif')}
              value={goalSummary || t('Ajouter', 'Ajoute')}
              valueTone={goalSummary ? 'ink' : undefined}
              onPress={() => setGoalOpen(true)}
              accessibilityLabel={`${t('Mon objectif', 'Objektif mwen')}, ${goalSummary || t('Ajouter', 'Ajoute')}`}
            />
            {reminderRow}
          </SettingsCard>
        </View>

        {/* Succès: earned only; hidden until the first one. Sweep 12-29: each
            one a 40pt picture (streak / quiz) with its label, two across. */}
        {earned.length > 0 ? (
          <View style={{ paddingHorizontal: GUTTER }}>
            <SectionTitle title={t('Succès', 'Siksè')} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 12 }}>
              {earned.map((a) => (
                <View key={a.key} style={{ width: '50%', flexDirection: 'row', alignItems: 'center', gap: 12, paddingRight: 8 }} accessible accessibilityLabel={a.label}>
                  <IllustrationTile name={artFor(a.isQuiz ? 'profil.succesQuiz' : 'profil.succesSerie')} size={40} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 21, color: colors.ink }}>{a.label}</Text>
                    <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted }}>{a.isQuiz ? 'Quiz' : t('Série', 'Seri')}</Text>
                  </View>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {/* Mon espace (pack 26): the downloads and Réglages, one row each. */}
        <View style={{ paddingHorizontal: GUTTER, marginTop: GAP }}>
          <SettingsCard title={t('Mon espace', 'Espas mwen')}>
            <FriendsProfileRow />
            <SettingsRow icon={Download} label={t('Téléchargements', 'Telechajman')} sublabel={t('Hors ligne', 'San entènèt')}
              onPress={() => navigation.navigate('Exams', { screen: 'OfflinePacks', params: { kind: 'exam' }, initial: false })} />
            <SettingsRow icon={SettingsIcon} label={t('Réglages', 'Paramèt')} sublabel={t('Langue, thème, compte, confidentialité', 'Lang, tèm, kont, konfidansyalite')}
              onPress={() => navigation.navigate('Settings')} />
          </SettingsCard>
        </View>
      </ScrollView>

      <EditProfileSheet
        visible={editOpen}
        isCreole={isCreole}
        rows={editRows}
        onChoose={editField}
        onClose={() => setEditOpen(false)}
      />
      <EditProfileSheet
        visible={goalOpen}
        isCreole={isCreole}
        title={t('Mon objectif', 'Objektif mwen')}
        avatarRow={false}
        rows={goalSheetRows}
        onChoose={editField}
        onClose={() => setGoalOpen(false)}
      />
      {/* The student's ville narrows the list, as in the leaderboard sheet. It
          ranks the search only — a school's location is never inferred from it. */}
      <SchoolPicker
        visible={schoolPickerOpen}
        commune={city}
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

      {/* Ville: département, then commune (the board profile's own fields,
          the same list as the leaderboard sheet). */}
      <ProfileOptionSheet
        visible={sheet === 'place'}
        isCreole={isCreole}
        title={t('Département', 'Depatman')}
        options={HAITI_DEPARTMENTS.map((d) => ({ key: d.name, label: d.name }))}
        value={department ? [department] : []}
        next={(dept) => {
          const cities = citiesOf(dept);
          return cities.length ? { title: t('Ville', 'Vil'), options: cities.map((c) => ({ key: c, label: c })), value: city ? [city] : [] } : null;
        }}
        onSave={([dept, commune]) => {
          if (!user?.uid) return;
          setMyLocation(user.uid, { department: dept || null, city: commune || null })
            .then((updated) => { if (updated) queryClient.setQueryData(queryKeys.triviaProfile(user.uid), updated); })
            .catch(() => {});
        }}
        onClose={() => setSheet(null)}
      />
      <ProfileOptionSheet
        visible={sheet === 'track'}
        isCreole={isCreole}
        title={t('Filière du Bac', 'Filyè Bak la')}
        // The long name only where it explains an acronym (SVT, SMP, SES):
        // never "Arts / Arts" or "Lettres / Lettres / Langues".
        options={BAC_TRACKS.map((tr) => ({ key: tr.code, label: tr.shortLabel, sub: tr.label.toLowerCase().startsWith(tr.shortLabel.toLowerCase()) ? undefined : tr.label }))}
        value={track ? [track] : []}
        onSave={([code]) => { if (code) details.saveTrack(code); }}
        onClose={() => setSheet(null)}
      />
      <ProfileOptionSheet
        visible={sheet === 'subjects'}
        isCreole={isCreole}
        title={t('Mes matières', 'Matyè mwen yo')}
        max={3}
        options={Object.entries(SUBJECT_META).map(([code, m]) => ({ key: code, label: isCreole ? m.nameHt : m.name }))}
        value={details.subjects}
        onSave={(codes) => details.saveSubjects(codes)}
        onClose={() => setSheet(null)}
      />
      <ProfileOptionSheet
        visible={sheet === 'score'}
        isCreole={isCreole}
        title={t('Note visée', 'Nòt ou vize')}
        options={TARGET_SCORES.map((n) => ({ key: String(n), label: `${n}/20` }))}
        value={details.targetScore != null ? [String(details.targetScore)] : []}
        onSave={([k]) => details.saveTargetScore(k ? Number(k) : null)}
        onClose={() => setSheet(null)}
      />
      {gradeSheet}
      {minutesSheet}
      {reminderSheet}
      <ProfileOptionSheet
        visible={sheet === 'target'}
        isCreole={isCreole}
        title={t('Université visée', 'Inivèsite ou vize')}
        options={knownSchools().filter((s) => s.key !== 'PREFAC').map((s) => ({ key: s.key, label: s.short }))}
        value={details.targetSchool ? [details.targetSchool] : []}
        onSave={([key]) => details.saveTargetSchool(key || null)}
        onClose={() => setSheet(null)}
      />
    </SafeAreaView>
  );
}
