import React, { useEffect } from 'react';
import { View, Text, ScrollView, TouchableOpacity, RefreshControl, Animated } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { tabBarSpace } from '../navigation/tabBarSpace';
import { useNavigation, useScrollToTop, useIsFocused } from '@react-navigation/native';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { Search as SearchIcon, MessageCircle, Flame, Trophy, Play, RotateCcw, Dumbbell } from 'lucide-react-native';
import { Fill, TextLink, IconStat } from '../components/bd';
import FloatingPrimary, { FLOATING_PRIMARY_HEIGHT } from '../components/ui/FloatingPrimary';
import GuestPrompt from '../components/ui/GuestPrompt';
import { weekStripDays } from '../components/ui/WeekStrip';
import { useMyLevel } from '../components/home/myLevel';
import { useTodayTask } from '../components/home/useTodayTask';
import { useHideOnScroll } from '../components/home/useHideOnScroll';
import { boardCropFor } from '../components/courses/BoardCover';
import { lessonStills, courseStills } from '../components/courses/coursData';
import useStore from '../contexts/store';
import { useCourses } from '../hooks/useData';
import { useStreak } from '../hooks/useStreak';
import { useAllProgress } from '../hooks/useProgress';
import { useLeaderboard } from '../hooks/useLeaderboard';
import PressableScale from '../components/ui/PressableScale';
import { type ProgressMap } from '../utils/mastery';
import HomeReadiness, { useMockExamStart } from '../components/home/HomeReadiness';
import { gradeProfile, TRACK_COEFFICIENTS } from '../config/trackConfig';
import Leaderboard from '../components/Leaderboard';
import ResumeBanner from '../components/ResumeBanner';
import { useFirstRunDialogVisible } from '../components/NavTour';
import NextStepCard, { nextStepHasImagery, useNextStepModel } from '../components/NextStepCard';
import { practicePackLabel } from '../services/dataService';
import TournamentCard from '../components/TournamentCard';
import ReviewSession from '../components/ReviewSession';
import { computeNextStep } from '../utils/nextStep';
import { dueQuestionIds, dueExamQuestionIds, dueReviewCount as countDueReviews } from '../utils/review';
import { prepareExamReview, prepareSkillPractice, usePracticeRunner, currentLevelId } from '../hooks/usePracticeSessions';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSkills } from '../services/skillStore';
import { weakestSkillsOf } from '../utils/skills';
import { chapterIndexOf, skillTitle, chapterIdOfUnit } from '../utils/skillProgress';
import { courseSubjectKey } from '../utils/studentSubjects';
import type { SkillState } from '../utils/skills';
import { TabParamList } from '../navigation/TabNavigator';
import { resetTabToRoot, resetTabToStack } from '../navigation/navHelpers';
import { useTheme } from '../theme/theme';
import { useContentContainerStyle } from '../components/ui/ContentContainer';
import { tapLight } from '../utils/haptics';
import {
  completedByCourse as toCompletedByCourse, locateLesson,
} from '../components/journey/home/homeJourney';
import TodayPair from '../components/home/TodayPair';
import TodayCarousel, { type TodayCard } from '../components/home/TodayCarousel';
import { artFor } from '../components/illustrations';
import CourseRail, { CourseRailSkeleton } from '../components/home/CourseRail';
import ClassPickerCard, { HowItWorksCard } from '../components/home/ClassPickerCard';
import { railCourses, reviewPlaces, tomorrowLine } from '../components/home/homeLayout';
import { readinessExamForGrade, daysUntilExam } from '../utils/examReadiness';
import { useExamPreparation } from '../hooks/useExamPreparation';
import { useMonBac } from '../hooks/useMonBac';
import { useBacBlanc } from '../hooks/useBacBlanc';
import { compositionMeta } from '../utils/bacBlanc';
import { ExamHero, PlanHero, StillHero, LevelCard, ExploreRow, GamesRail, MySchoolRow, AddSchoolRow, HOME_SECTION, READINESS_ROUTE, type PlanHeroKind, type WeakRow } from '../components/home/HomeSections';
import SectionTitle from '../components/ui/SectionTitle';
import FinalWeek from '../components/home/FinalWeek';
import SchoolPicker from '../components/SchoolPicker';
import { useChangeSchool } from '../hooks/useChangeSchool';
import { useStudyCalendar } from '../hooks/useStudyCalendar';
import { DAILY_MINUTES, isDailyExamId, todayDailySize } from '../utils/dailyPractice';
import { practiceKindOf } from '../utils/similarQuestions';
import { maybeAskAfterFirstSession, maybeAskOnDiagnosticDay } from '../services/notificationService';
import { subjectDisplayName } from '../utils/examUtils';
import { useTrivia } from '../hooks/useTrivia';
import { useCollectives } from '../hooks/useLeaderboard';
import { rankTeams, teamStandingFor, normalizeName } from '../../../shared/leaderboardAgg';
import { displaySchoolName } from '../components/arena/schoolName';
import { displayCourseName } from '../utils/courseName';
import SpotlightCard, { type SpotlightTarget } from '../components/home/SpotlightCard';
import { useHomeSpotlight } from '../components/home/useHomeSpotlight';
import { recapVisible, lastWeekRecap, type RecapSeen } from '../components/home/weekRecap';
import { localDateKey } from '../utils/dailyPractice';
import { workList, isDiagnosticDay } from '../utils/diagnosticSummary';
import { useDayStart } from '../hooks/useDayStart';
import { schoolStatus } from '../utils/schoolPage';
import { doneDayChange, progressedToday, doneBarChoice, homeMoment, schoolRowFacts, shownLevelChange, doneDayFacts, moreLabel } from '../utils/homeDay';
import { levelLabel } from '../utils/monBac';
import { useExamScope } from '../hooks/useAskedChapters';
import { useTodayFocus, isTodayChapter } from '../hooks/useTodayFocus';
import { planDayTitle, durationLabel as planDuration, mySubjectsRail } from '../components/home/accueil';
import { AvatarButton } from '../components/ui/ScreenHeader';
import { useStudentSubjects } from '../hooks/useStudentSubjects';
import FriendsHeaderButton from '../components/friends/FriendsHeaderButton';

type Nav = BottomTabNavigationProp<TabParamList>;

/** Page gutter (Direction A: 20). Sections carry their own 28pt top (SectionTitle). */
const GUTTER = 20;

const DAYS_FR = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
const DAYS_HT = ['Dimanch', 'Lendi', 'Madi', 'Mèkredi', 'Jedi', 'Vandredi', 'Samdi'];
const MONTHS_FR = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const MONTHS_HT = ['jan.', 'fev.', 'mas', 'avr.', 'me', 'jen', 'jiy.', 'out', 'sept.', 'okt.', 'nov.', 'des.'];
/** "Dimanche 28 déc." — the date line over the greeting. */
export function homeDateLine(d: Date, isCreole: boolean): string {
  const days = isCreole ? DAYS_HT : DAYS_FR;
  const months = isCreole ? MONTHS_HT : MONTHS_FR;
  return `${days[d.getDay()]} ${d.getDate()} ${months[d.getMonth()]}`;
}
/**
 * A course section that could not load (audit #5): said locally, with its own
 * retry — the rest of Home (daily activity, Arena, review, shortcuts) stays.
 */
function CourseFeedError({ onRetry, isCreole }: { onRetry: () => void; isCreole: boolean }) {
  const { colors, fonts } = useTheme();
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  return (
    <Fill style={{ marginHorizontal: GUTTER }}>
      <View accessibilityLiveRegion="polite">
        <Text style={{ fontFamily: fonts.bold, fontSize: 15, lineHeight: 20, color: colors.ink }}>
          {t('Les cours n’ont pas pu se charger', 'Kou yo pa t ka chaje')}
        </Text>
        <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted, marginTop: 4 }}>
          {t(
            'Vérifie ta connexion. Le reste de ton accueil fonctionne toujours.',
            'Verifye koneksyon ou. Rès paj lakay ou a toujou mache.',
          )}
        </Text>
        <View style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', marginTop: 4 }}>
          <TextLink
            label={t('Réessayer', 'Eseye ankò')}
            accessibilityLabel={t('Réessayer de charger les cours', 'Eseye chaje kou yo ankò')}
            onPress={onRetry}
          />
        </View>
      </View>
    </Fill>
  );
}

// ---------------------------------------------------------------------------
// Main screen
// ---------------------------------------------------------------------------



export default function DashboardScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const { colors, fonts } = useTheme();
  const { user, language, enrolledCourses, lastActivity, grade, gradeChosen, progress: lessonProgress, review, isAuthenticated, track } = useStore();
  const firstRunDialog = useFirstRunDialogVisible();
  const centerColumn = useContentContainerStyle('readable'); // iPad: center a capped column
  const scrollRef = React.useRef<any>(null);
  useScrollToTop(scrollRef);
  // P4-R3: the bottom bar steps aside on a scroll down, back on a scroll up.
  // R7 (lead): the floating primary repeats today's card, so it stays away
  // while that card is on screen (at rest it covered the Jeux / Explorer
  // rows). It shows once the card has scrolled off the top; the list's end
  // is padded so the last row always clears it.
  const todayEnd = React.useRef<{ carousel: number | null; pairTop: number; pair: number | null }>({ carousel: null, pairTop: 0, pair: null });
  const [pastToday, setPastToday] = React.useState(false);
  const bottomBar = useHideOnScroll({ suppressed: !pastToday });
  const [reviewOpen, setReviewOpen] = React.useState(false);
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);

  const { data: courses, isLoading, isError, refetch, isFetching } = useCourses();
  const { streak } = useStreak();
  const { progress: allProgress } = useAllProgress();
  const { myEntry, showingLastWeek, myRank } = useLeaderboard(25);
  // Something time-sensitive the student can act on now (the Arène event, a
  // tournament they are in) — when present it is the FIRST content card.
  const spotlight = useHomeSpotlight();

  // The Instagram follow prompt no longer sits in the study feed (R1 reviews):
  // it belongs to Réglages / À propos.
  const completedMap = React.useMemo(() => toCompletedByCourse(allProgress), [allProgress]);

  // The one dominant "what now?" answer — resume, review, or the next rung of
  // the mastery ladder (utils/nextStep). Recomputed as the inputs change; the
  // card below the hero renders it.
  // "Erreurs à revoir · N" counts every due mistake, quiz bank AND past exams.
  const dueIds = React.useMemo(() => dueQuestionIds(review), [review]);
  const dueExamIds = React.useMemo(() => dueExamQuestionIds(review), [review]);
  const dueReviewCount = React.useMemo(() => countDueReviews(review), [review]);
  // Where the due mistakes are (chapters; an exam mistake gives its subject),
  // for the review row's value line.
  const duePlaces = React.useMemo(() => {
    // All of them: the row says "3 chapitres" when there are several.
    const out = reviewPlaces(dueIds, review as any, courses, (c) => displayCourseName(c?.name ?? ''), (code) => practicePackLabel(code).title);
    for (const id of dueExamIds) {
      const subj = (review as any)?.[id]?.subject;
      const name = subj ? subjectDisplayName(subj) : '';
      if (name && !out.includes(name)) out.push(name);
    }
    return out;
  }, [dueIds, dueExamIds, review, courses]);
  // The quiz-bank mistakes open the Révision sheet; when only past-exam
  // mistakes are due they open in the take flow (immediate feedback).
  const examReview = usePracticeRunner();
  const openReview = () => {
    if (dueIds.length > 0 || dueExamIds.length === 0) { setReviewOpen(true); return; }
    void examReview.run(prepareExamReview, (examId) => (navigation as any).navigate('Exams', {
      screen: 'ExamTake', initial: false,
      params: { level: currentLevelId(), examId, autostart: true, feedbackMode: 'immediate', paperName: t('Mes erreurs', 'Erè mwen yo') },
    }));
  };
  // `courses` is undefined while loading / after a failure: the engine then
  // still resolves exam, review and the saved lesson activity (audit #5).
  const nextStep = React.useMemo(
    () => computeNextStep({
      courses,
      enrolledCourses,
      progress: lessonProgress as ProgressMap,
      lastActivity,
      dueReviewCount,
      now: Date.now(),
      grade,
      gradeChosen,
      completedByCourse: completedMap,
    }),
    [courses, enrolledCourses, lessonProgress, lastActivity, dueReviewCount, grade, gradeChosen, completedMap],
  );

  // The next-step card leads with the LESSON's own still (DIRECTION §0.4:
  // the real thumbnail of what the tap opens), then the course's chosen cover.
  const nextStepThumb = React.useMemo(() => {
    if (!nextStep || !courses) return [];
    const ls = nextStep.kind === 'lesson'
      ? nextStep
      : nextStep.kind === 'welcome-back'
        ? (nextStep.target ?? null)
        : nextStep.kind === 'choose-class' || nextStep.kind === 'uncovered'
          ? (nextStep.suggestion ?? null)
          : null;
    const c = ls?.courseId ? courses.find((x) => x.id === ls.courseId) : null;
    if (!c) return [];
    const at = locateLesson(c, ls?.lessonId);
    // P4-R4: the same stills rule as Cours (coursData lessonStills /
    // courseStills: cover first, blank boards skipped), so one lesson never
    // shows a still here and the illustration there.
    return at?.lesson ? lessonStills(at.lesson, c) : courseStills(c);
  }, [nextStep, courses]);

  // "Mes cours": enrolled, worked-in, then the rest of the class, listed by
  // the filière's coefficient (R16).
  const railAll = React.useMemo(
    () => railCourses({
      courses,
      enrolledIds: enrolledCourses.map((c: any) => c.id),
      mastery: lessonProgress as ProgressMap,
      completedByCourse: completedMap,
      grade,
      coefficients: track ? ((TRACK_COEFFICIENTS as Record<string, Record<string, number>>)[track] ?? null) : null,
    }),
    [courses, enrolledCourses, lessonProgress, completedMap, grade, track],
  );
  // "Mes cours" draws WHICH subjects and their ORDER from the one subject
  // source (utils/studentSubjects, as Cours "Mes matières"); a course already
  // started still leads, so the rail stays a "continue" list.
  const { subjects: mySubjects } = useStudentSubjects();
  const rail = React.useMemo(
    () => mySubjectsRail(railAll, mySubjects.filter((x) => x.course).map((x) => String(x.course.id))),
    [railAll, mySubjects],
  );
  // ---------------------------------------------------------------------------
  // Guards
  // ---------------------------------------------------------------------------

  // No full-screen guards: the shell, daily activity, Arena and shortcuts
  // never depend on the course feed. Course sections load/fail locally.
  const coursesPending = !courses && isLoading;
  const coursesFailed = !courses && isError;
  // No class yet (skipped the question): Stitch 02's first-visit layout.
  const isNew = !grade;

  // initial:false keeps CourseList mounted beneath CourseDetail, so back pops
  // to the course list (not the Home tab) and the Cours tab's pop-to-top works.
  // autoplay opens the first unfinished lesson so the tap lands on a playable page.
  const goCourse = (course: any) =>
    (navigation as any).navigate('Courses', {
      screen: 'CourseDetail',
      initial: false,
      params: { courseId: course.id, courseName: course.name, autoplay: true },
    });
  // "Voir tout" must always land on the course LIST ROOT. React Navigation 7's
  // `navigate` no longer pops back to a screen already in the stack — it pushes
  // a SECOND CourseList on top of the retained CourseDetail — so we reset the
  // tab's stack instead (see navHelpers). The nonce clears CourseList's own
  // level/subject drill-down too.
  const goCourseList = () =>
    resetTabToRoot(navigation, 'Courses', 'CourseList', { resetAt: Date.now() });
  // PressableScale already gives the tap its haptic.
  const openSpotlight = (target: SpotlightTarget) =>
    (navigation as any).navigate(target.screen, target.params);
  // Owner feedback (build 61): an open/live event is "the main thing on the
  // page" — a content card, first in the flow (memory: no-hero-bands).
  const spotlightBlock = spotlight ? (
    <SpotlightCard item={spotlight} isCreole={isCreole} onOpen={openSpotlight} />
  ) : null;

  // Require a KNOWN grade: gradeProfile(null) falls through to the NS4/Bac
  // default, so a student who tapped "Passer" was shown Bac readiness.
  const isBacTrack = !!grade && gradeProfile(grade).examLevel === 'baccalaureat';
  // No mock exam scored yet: "Commencer un examen blanc" is a row of "Pour
  // aujourd’hui" (no section of its own); once scored, the readiness section.
  const mockStart = useMockExamStart(isBacTrack);
  // "Examen blanc" never lands on an empty list (Ted, 2026-12-28): the exam
  // worker's resolver picks a subject with papers, a specific paper, or the
  // landing (utils/examReadiness mockExamTarget).
  const mockExam = readinessExamForGrade(grade);
  // R20: Home's readiness is Examens' and Profil's (one number, one unit):
  // the same useExamPreparation, which counts the skills kept on the phone,
  // so a guest's diagnostic and dailies move it too.
  const homePrep = useExamPreparation(mockExam);
  const { mockTarget } = homePrep;
  const readinessLoading = homePrep.isLoading;
  const readinessScored = homePrep.overall != null;
  const readinessOverall = homePrep.overall;
  // One language across tabs: Mon Bac's switch (≈ n/20 when the evidence is
  // good enough, % otherwise), computed by the same hook. The result hero,
  // the done hero's change and the strip all follow it.
  // Mon Bac's own view model: the standing, and the examen blanc entry the
  // Bac blanc day opens (one paper, the same as Examens' MockRow).
  const monBac = useMonBac();
  const homeStanding = monBac.standing;
  const home20 = homeStanding.mode === 'estimate' && typeof homeStanding.estimate20 === 'number' ? homeStanding.estimate20 : null;
  // P4-R3: one level label for guest and signed-in, Examens' words.
  // P4-R4, ONE level: the selector Examens reads too (components/home/myLevel):
  // Mon Bac's standing, else a completed diagnostic. "Mon niveau estimé 11/20".
  const level = useMyLevel(homeStanding, t, subjectDisplayName);
  // "Mesurer mon niveau" is for a learner without a level yet. A learner
  // with a level never gets the fresh diagnostic as the hero / bar (a
  // started one, 'diagnostic-resume', still resumes).
  const hasLevel = !!level;
  const openMockExam = () => {
    const level = mockExam === '9e' ? '9e' : 'terminale';
    const nav = navigation as any;
    if (mockTarget.kind === 'browser') nav.navigate('Exams', { screen: 'ExamBrowser', params: { level, subject: mockTarget.subject, explicit: true }, initial: false });
    else if (mockTarget.kind === 'overview') nav.navigate('Exams', { screen: 'ExamOverview', params: { level, examId: mockTarget.examId }, initial: false });
    else nav.navigate('Exams', { screen: 'ExamLanding' });
  };
  const openExamBrowser = (subject: string) =>
    // initial:false keeps ExamLanding mounted beneath ExamBrowser.
    (navigation as any).navigate('Exams', {
      screen: 'ExamBrowser',
      initial: false,
      params: { level: 'terminale', subject },
    });

  // ---------------------------------------------------------------------------
  // Blocks
  // ---------------------------------------------------------------------------

  // THE next action (LJ-01) — resume the exact lesson / exam / review / a real
  // first lesson. It survives a course-feed failure when saved state can
  // answer (audit #5); when it can't, the region says so locally.
  // Missed questions are a row of "Pour aujourd'hui" below, so the block
  // carries no review link of its own (except for a new student, who has no list).
  // Without imagery the answer is a plain row: for a returning student it is
  // the FIRST row of "Pour aujourd’hui" (r7) — no orphan block above the
  // first header. With the lesson board it stays the hero above.
  const nextStepInline = !isNew && (nextStep ? !nextStepHasImagery(nextStep, nextStepThumb) : (!coursesPending && !coursesFailed && !!lastActivity));
  const todayLead = !nextStepInline ? null : nextStep ? (
    <NextStepCard inline step={nextStep} thumbs={nextStepThumb} reviewDue={0} onOpenReview={openReview} />
  ) : (
    <ResumeBanner inline />
  );
  const nextStepBlock = nextStep ? (
    <NextStepCard step={nextStep} thumbs={nextStepThumb} reviewDue={isNew ? dueReviewCount : 0} onOpenReview={openReview} />
  ) : coursesPending ? (
    <View>
      <View style={{ aspectRatio: 16 / 9, backgroundColor: colors.surface }} />
      <View style={{ paddingHorizontal: GUTTER, paddingTop: 16, gap: 10 }}>
        <View style={{ height: 22, width: '70%', backgroundColor: colors.surface }} />
        <View style={{ height: 52, backgroundColor: colors.surface }} />
      </View>
    </View>
  ) : coursesFailed ? (
    <CourseFeedError onRetry={() => refetch()} isCreole={isCreole} />
  ) : lastActivity ? (
    <ResumeBanner />
  ) : null;

  // The continue hero falls back to the course in progress (else the first of the class).
  const heroCourse = rail.find((r) => r.summary.completed > 0) ?? rail[0] ?? null;
  const showCourseSection = coursesPending || (coursesFailed && !!nextStep) || rail.length > 0;
  const courseSection = (
    <View>
      <SectionTitle
        style={HOME_SECTION}
        title={t('Mes cours', 'Kou mwen yo')}
        actionLabel={t('Tout voir', 'Wè tout')}
        onAction={() => { tapLight(); goCourseList(); }}
      />
      {coursesPending ? (
        <CourseRailSkeleton />
      ) : coursesFailed ? (
        nextStep ? <View style={{ marginHorizontal: -GUTTER }}><CourseFeedError onRetry={() => refetch()} isCreole={isCreole} /></View> : null
      ) : (
        <CourseRail rows={rail.slice(0, 3)} isCreole={isCreole} onOpenCourse={goCourse} />
      )}
    </View>
  );

  // Greeting: "Bonjour, <prénom>" on the same large-title spec as the other
  // tabs (bd Title), then the real stats.
  const firstName = String(user?.name || user?.displayName || '').trim().split(/\s+/)[0] || '';
  const streakDays = streak?.currentStreak ?? 0;
  // Streak row (A): this week's dots, the flame count, and the weekly rank
  // when the board holds this week's entry — real data only, never a guess.
  const rank = myEntry && !showingLastWeek && myRank ? Number(myRank) : null;
  const dateLine = homeDateLine(new Date(), isCreole);
  // The next step's action, in thumb reach (A): "Reprendre" / "Commencer".
  const nextModel = useNextStepModel(nextStep, { onOpenReview: () => setReviewOpen(true), reviewDue: 0 });
  const goLeaderboard = () => { tapLight(); (navigation as any).navigate('Leaderboard'); };
  const { profile: triviaProfile, isLoading: triviaLoading } = useTrivia();
  const { groups: schoolWeek } = useCollectives('school', 'week', !!user?.uid);

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  const iconButton = (onPress: () => void, label: string, child: React.ReactNode) => (
    <TouchableOpacity
      onPress={() => { tapLight(); onPress(); }}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={label}
      // 22pt glyphs on full 44×44 targets (WCAG 2.5.5).
      style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
    >
      {child}
    </TouchableOpacity>
  );

  // ── Home's headline is curriculum work (Ted, 2026-12-28) ─────────────
  // exam in progress → today's plan item (Entraînement du jour / Examen
  // blanc; a guest gets "Mesurer mon niveau") → lesson in progress → course.
  // The trivia Défi du jour lives in Arène / Jeux only.
  const cal = useStudyCalendar();
  // Ask for notifications after the first finished session, but only once the
  // student is back on Home: asking while a results screen is on top opens a
  // modal that swallows its taps.
  const homeFocused = useIsFocused();
  // Back on Home: the bar is there again (never a hidden primary after a return).
  const showBar = bottomBar.show;
  useEffect(() => { if (homeFocused) showBar(); }, [homeFocused, showBar]);
  useEffect(() => {
    if (!homeFocused || !cal.daily.done) return undefined;
    const id = setTimeout(() => { maybeAskAfterFirstSession().catch(() => {}); }, 600);
    return () => clearTimeout(id);
  }, [homeFocused, cal.daily.done]);
  // A paper left mid-run. Practice sets (daily, mistakes, "3 de plus") are
  // titled by what they are, never "Examen en cours" or a joined list of
  // subjects. The diagnostic is never this hero (R14): useToday owns it
  // ("Reprendre / Mesurer mon niveau" in the plan hero and the bar). A guest
  // keeps no draft of other practice sets, so those would only restart.
  const resumeStep = nextStep?.kind === 'resume-exam' ? nextStep : null;
  const resumePath = resumeStep ? String(resumeStep.resume.path ?? '') : '';
  const resumeKind = resumeStep ? (practiceKindOf(resumePath) ?? (isDailyExamId(resumePath) ? 'daily' : null)) : null;
  const examStep = resumeStep && resumeKind !== 'diagnostic' && (isAuthenticated || !resumeKind) ? resumeStep : null;
  const resumeTitle = (() => {
    if (!examStep) return '';
    const raw = String(examStep.resume.title ?? '');
    const single = raw && !raw.includes(',') ? subjectDisplayName(raw) : '';
    switch (resumeKind) {
      case 'daily': return t('Entraînement du jour', 'Antrènman jodi a');
      case 'mistakes': return t('Mes erreurs', 'Erè mwen yo');
      case 'review': return t('Révision', 'Revizyon');
      case 'similar': return single || moreLabel(t);
      default: return raw.includes(',') ? t('Mon examen', 'Egzamen mwen') : nextModel.title;
    }
  })();
  // R12: ONE "today" (hooks/useToday) for the hero and the bar, the same
  // resolver the Examens tab reads: Mesurer mon niveau → Reprendre (Q 7/20)
  // → the weakest chapter on the diagnostic's day → the daily → Mon plan.
  // P4-R4, ONE today: useToday + the task's name and verb (accueil todayTaskOf),
  // the same hook Examens' Cette semaine reads.
  const today = useTodayTask(cal, { is9e: monBac.exam.kind === '9e' });
  // P4-R3: a fresh diagnostic is not today's thing once a level exists
  // (hasLevel): the hero and the bar fall through to the lesson / sign-in.
  // useToday offers a signed-in student the diagnostic only to reopen a paper
  // they opened (an unanswered draft), so the gate is the guest's fresh one.
  const freshDiagnosticGated = !isAuthenticated && today.today?.kind === 'diagnostic' && hasLevel;
  const todayShown = freshDiagnosticGated ? null : today.today;
  const task = freshDiagnosticGated ? null : today.task;
  const tk = todayShown?.kind ?? null;
  // Adaptive Home (Ted, 2026-12-29): the same sections, ordered by the
  // student's moment (utils/homeDay homeMoment).
  const momentDays = homeStanding.daysLeft ?? cal.daysLeft;
  const moment = homeMoment({
    todayKind: cal.todayItem?.kind ?? null,
    todayDone: !!((cal as any).doneDates ?? {})[localDateKey()],
    dailyDone: !!cal.daily.done,
    daysLeft: momentDays,
  });
  const finalWeek = moment === 'final-week' && momentDays != null && monBac.exam.own;
  // The week's dots. Signed in: the streak's days. R18: a guest who has
  // started (the diagnostic is behind them) gets them too, from the plan's
  // done days kept on the phone, without the flame / rank (account stats).
  // A fresh guest still sees none: an empty week looked bare.
  const guestDays = React.useMemo(() => {
    if (user?.uid) return null;
    const keys = Object.keys(((cal as any).doneDates ?? {}) as Record<string, unknown>);
    return cal.daily.done ? [...keys, localDateKey()] : keys;
  }, [user?.uid, cal]);
  // P4-R4: the shared WeekStrip (Examens' too): the plan's week (planned /
  // missed / rest) merged with the real activity days (done).
  const week = React.useMemo(
    () => weekStripDays({
      now: new Date(),
      plan: cal.items.length ? cal.week : null,
      active: guestDays ?? [...(streak?.activeDays ?? []), ...(streak?.frozenDays ?? [])],
      planStart: (cal as any).planStart ?? null,
    }),
    [guestDays, streak?.activeDays, streak?.frozenDays, cal],
  );
  const guestDots = !user?.uid && !!tk && tk !== 'diagnostic' && tk !== 'diagnostic-resume';
  const showStreakRow = !!user?.uid || guestDots;
  // Monday recap (R8): the first open of a week shows last week's line for that day.
  const [recapOn, setRecapOn] = React.useState(false);
  useEffect(() => {
    if (!homeFocused) return;
    const key = `edlight:weekRecapSeen:${user?.uid || 'guest'}`;
    AsyncStorage.getItem(key)
      .then((raw) => {
        const seen: RecapSeen | null = raw ? JSON.parse(raw) : null;
        const r = recapVisible(seen && typeof seen.week === 'string' ? seen : null, localDateKey());
        if (r.next) AsyncStorage.setItem(key, JSON.stringify(r.next)).catch(() => {});
        setRecapOn(r.show);
      })
      .catch(() => setRecapOn(false));
  }, [homeFocused, user?.uid]);
  const todayItem = cal.todayItem;
  const dailyRun = cal.daily.done;
  const itemKind: PlanHeroKind | null = !todayItem ? null
    : todayItem.kind === 'mock' && todayItem.subject ? 'mock'
      : todayItem.kind === 'bacBlanc' ? 'bacBlanc' : 'practice';
  // A guest starts with the diagnostic; once it is done, today's plan item
  // (the daily and the plan run on the phone for guests too).
  const diagnosticToday = tk === 'diagnostic' || tk === 'diagnostic-resume';
  const guestPlan = !isAuthenticated && !!tk && !diagnosticToday;
  const planKind: PlanHeroKind | null = diagnosticToday ? 'diagnostic'
    : !isAuthenticated && !tk ? null
      : itemKind;
  const planShort = planKind === 'practice' || planKind === 'diagnostic';
  const planRun = planKind === 'diagnostic' ? null : dailyRun;
  const planDone = tk === 'done';
  // R4: the hero is titled by what is worked (the subject when known); the
  // kind, size and minutes are one meta line.
  // MB2 (5): a mixed daily says so ("Économie + 2 matières").
  // MB4 (2): ONE today (hooks/useTodayFocus): the hero meta, Mon Bac's today
  // line and the "Aujourd'hui" tags below all read this focus.
  const focus = useTodayFocus(todayShown, planKind === 'practice' ? todayItem?.subject ?? null : null);
  // Titled exactly as Mon plan's day row (accueil planDayTitle): the subject,
  // never the focus chapter (bug 2026-12-28: Home "Nombres complexes" vs Mon
  // plan "Aujourd'hui: Économie"). The focus shows on the rows below.
  const planSubject = planKind === 'practice' && todayItem?.subject ? planDayTitle(todayItem, t, subjectDisplayName)
    : planKind === 'mock' && todayItem?.subject ? subjectDisplayName(todayItem.subject) : null;
  const planKindLabel = planKind === 'diagnostic' ? t('Mesurer mon niveau', 'Mezire nivo mwen')
    : planKind === 'mock' ? t('Examen blanc', 'Egzamen blan')
      : planKind === 'bacBlanc' ? t('Bac blanc', 'Bak blan')
        : t('Entraînement du jour', 'Antrènman jodi a');
  // R20: the diagnostic's hero is status, not the bar's words: "Mon niveau"
  // over its data; "Mesurer mon niveau" is the bar's alone.
  const planTitle = planKind === 'diagnostic' ? levelLabel(t) : (planSubject ?? planKindLabel);
  const planMinutes = planKind === 'practice' ? todayDailySize(cal.daily).minutes : (todayItem?.minutes || null);
  // Real minutes only ("1 h 30", never a rounded "2 h").
  const duration = planMinutes == null ? null : planDuration(planMinutes);
  // The diagnostic's meta is data (useToday): "20 questions / 25 min", or
  // "Q 7/20 / 18 min" once started; the verb lives on the button.
  // R20: + the days to the plan's exam ("Bac dans 182 j"), the one date a
  // fresh guest has.
  const examIn = cal.daysLeft != null && cal.daysLeft >= 0 ? (() => {
    const name = cal.anchor.kind === 'bac' ? 'Bac' : cal.anchor.kind === '9e' ? t('9e AF', '9yèm AF') : t('Examen', 'Egzamen');
    return t(`${name} dans ${cal.daysLeft} j`, `${name} nan ${cal.daysLeft} j`);
  })() : null;
  const planMeta = diagnosticToday ? [todayShown?.meta ?? null, examIn].filter(Boolean).join(' / ') || null : [
    planSubject ? planKindLabel : planKind === 'bacBlanc' ? t('Toutes les matières', 'Tout matyè yo') : null,
    planKind === 'practice' ? t(`${todayDailySize(cal.daily).count} questions`, `${todayDailySize(cal.daily).count} kesyon`) : null,
    duration,
  ].filter(Boolean).join(' / ') || null;
  const openPlan = () => { tapLight(); (navigation as any).navigate('StudyPlan'); };
  // Bac blanc day: the timed paper Mon Bac picked (its examen blanc entry),
  // when it is today's subject (any subject on a Bac blanc). Hero and bar
  // open its overview, which starts the timed paper.
  // Phase 2: a Bac with a filière sits the Bac blanc as a série (the hub);
  // the meta is the session's ("11 épreuves / 7 jours", then "4 / 11").
  const dayHub = planKind === 'bacBlanc' && monBac.exam.kind === 'bac' && !!monBac.exam.track;
  const bacBlanc = useBacBlanc();
  const dayHubMeta = !dayHub ? null
    : bacBlanc.view.mode === 'open' && bacBlanc.view.hero.kind === 'count' ? `${bacBlanc.view.hero.done} / ${bacBlanc.view.hero.total}`
      : bacBlanc.composition ? compositionMeta(bacBlanc.composition.papers.length, t) : null;
  // P4-R4, ONE today: a mock / Bac blanc day opens what Examens' today line
  // opens (useToday.start → cal.targetFor), never a different paper.
  // Hero and bar start the same thing (useToday, shared with Examens).
  const startToday = () => {
    tapLight();
    void today.start(navigation, { inExamsStack: false });
  };
  const lessonHero = !!nextStep && nextStepHasImagery(nextStep, nextStepThumb);
  // R10: the diagnostic's payoff. For the rest of the day it was taken the
  // hero is its result ("≈ 11/20 / 3 chapitres à travailler", the weakest
  // chapter as the action); tomorrow it is the daily again.
  const skillRun = usePracticeRunner();
  const [skillBusy, setSkillBusy] = React.useState<string | null>(null);
  const diagResult = tk === 'weak-set' ? today.summary : null;
  const weakStart = today.today?.start.action === 'weak-set' ? today.today.start : null;
  // R14: the reminder ask on the diagnostic's result day, with the concrete
  // reminder ("Demain 18 h : <chapitre>"). The same modal safety as the
  // daily-done ask: only while Home is focused (never over the results
  // screen), once per mount; the helper itself asks once in the app's life.
  const diagAskedRef = React.useRef(false);
  useEffect(() => {
    if (!homeFocused || tk !== 'weak-set' || diagAskedRef.current) return undefined;
    const id = setTimeout(() => {
      diagAskedRef.current = true;
      maybeAskOnDiagnosticDay().catch(() => {});
    }, 600);
    return () => clearTimeout(id);
  }, [homeFocused, tk]);
  const skillMap = useSkills(user?.uid ?? null);
  // ONE "à travailler" list (workList): the diagnostic's chapters as they
  // stand now unioned with the skill model's weak ones. The hero counts it,
  // the À travailler list shows it, Examens / Cours count it per subject.
  const work = React.useMemo(() => workList(today.summary, skillMap), [today.summary, skillMap]);
  // À travailler: workList (diagnostic + skill-model weak chapters), so the
  // rows match the hero's count. Without any, the 1–2 skills most worth
  // practising (a skill needs 3 answers before it has a state).
  const chapterIdx = React.useMemo(() => chapterIndexOf(courses), [courses]);
  // MB2 (6): only chapters of the student's own exam (no SMP physics for SES).
  const inExamScope = useExamScope();
  const weakRows: WeakRow[] = React.useMemo(() => {
    const scoped = work.work.filter((w) => inExamScope({ chapterId: w.chapterId, subject: w.subject }));
    if (scoped.length) {
      return scoped.map((w) => {
        // skillTitle falls back to the subject; the diagnostic's label is better.
        const named = skillTitle({ skillId: w.skillId, chapterId: w.chapterId, subject: w.subject }, chapterIdx, isCreole);
        return {
        key: w.skillId,
        title: (w.kind === 'chapter' && w.label && (!named || named === w.subject) ? w.label : named) || w.label || w.skillId,
        subject: w.subject,
        state: w.state === 'new' ? 'weak' : w.state,
        pct: w.total ? Math.round((w.correct / w.total) * 100) : null,
        chapterId: w.chapterId,
        correct: w.correct,
        n: w.total,
        };
      });
    }
    return weakestSkillsOf(skillMap, 6).filter((w) => inExamScope({ chapterId: w.chapterId, subject: w.subject })).slice(0, 2).map((w) => ({
      key: w.skillId,
      title: skillTitle(w, chapterIdx, isCreole),
      subject: w.subject,
      state: w.state,
      pct: w.pct,
      chapterId: w.chapterId,
      correct: (skillMap as any)?.[w.skillId]?.correct ?? 0,
      n: w.answered,
    }));
  }, [work, skillMap, chapterIdx, isCreole, inExamScope]);
  // R22: where the student stood before today's work (the first % and the
  // day's "à travailler" chapters), for the done hero's "51 → 54 %" and the
  // "En progrès" rows below.
  const listedNow = React.useMemo(() => {
    const out = new Set<string>();
    for (const w of work.work) { out.add(w.skillId); if (w.chapterId) out.add(w.chapterId); }
    return out;
  }, [work]);
  const dayStart = useDayStart({
    owner: user?.uid ?? null,
    readiness: readinessScored && !readinessLoading ? Number(readinessOverall) : null,
    estimate20: readinessLoading ? null : home20,
    dailyDone: !!cal.daily.done,
    work: weakRows.filter((r) => work.work.some((w) => w.skillId === r.key)).map((r) => ({ key: r.key, title: r.title, subject: r.subject, chapterId: r.chapterId })),
    ready: !readinessLoading,
  });
  const heroKind: 'exam' | 'diagResult' | 'plan' | 'lesson' | 'course' | 'pending' | 'failed' | null =
    examStep ? 'exam'
      : diagResult ? 'diagResult'
      : !isAuthenticated && !tk ? null
      : planKind && !planDone ? 'plan'
        // After the daily (homeMoment 'after-daily', also in the final week):
        // the day's gain + "Demain" lead; the lesson becomes a row.
        : planKind && !!cal.daily.done ? 'plan'
        : lessonHero ? 'lesson'
          : heroCourse && heroCourse.summary.completed > 0 ? 'course'
            : planKind ? 'plan'
              : heroCourse ? 'course'
                : coursesPending ? 'pending'
                  : coursesFailed ? 'failed' : null;
  // R16: when the hero and the bar's primary start the same thing (today's
  // diagnostic / its resume / the weak set / the daily), the hero is a status
  // block: same size, no chevron, not pressable. The bar is the one start.
  const barStartsToday = !(firstRunDialog && !isAuthenticated)
    && (tk === 'diagnostic' || tk === 'diagnostic-resume' || tk === 'weak-set' || tk === 'daily');
  const heroIsStatus = barStartsToday && ((heroKind === 'plan' && !planDone) || heroKind === 'diagResult');
  // MB2 (4): the done hero leads with what the student did ("8/10 justes");
  // the level change shows beside it only when it rose past the noise
  // (≥ 1 point /20, ≥ 3 points %), never a drop (homeDay shownLevelChange).
  const doneLevel = (() => {
    if (!planDone || !planRun || !(planRun.total > 0)) return null;
    // R26: the day's gain stays through extra sets (doneDayChange).
    const unit: 'pct' | '20' = home20 != null ? '20' : 'pct';
    const raw = unit === '20'
      ? doneDayChange(dayStart, readinessLoading ? null : home20, '20')
      : doneDayChange(dayStart, readinessScored && !readinessLoading ? Number(readinessOverall) : null);
    const facts = doneDayFacts({ done: { correct: planRun.correct, total: planRun.total }, change: shownLevelChange(raw, unit), unit, t });
    return {
      text: facts.did ?? t(`${planRun.correct}/${planRun.total} justes`, `${planRun.correct}/${planRun.total} bon`),
      // The hero already says "Fait, 8 sur 10": only the change is added.
      spoken: facts.change?.spoken ?? '',
      gain: facts.change?.text ?? null,
      change: !!facts.change,
    };
  })();
  const planHero = planKind ? (
    <View style={{ paddingHorizontal: GUTTER }}>
      <PlanHero
        kind={planKind}
        // Done: titled by the step ("Entraînement du jour", the ring says
        // 6/10); the meta names tomorrow, which may be another subject.
        // P4-R4: before it is done, the hero names today's task exactly as the
        // bar and Examens do (todayTaskOf); the diagnostic stays status.
        title={planDone && planShort && planRun && planRun.total > 0 ? planKindLabel : (task && !task.done && planKind !== 'diagnostic' ? task.title : planTitle)}
        meta={dayHubMeta ?? (task && !task.done && planKind !== 'diagnostic' ? task.meta : planMeta)}
        result={planDone && planShort && planRun && planRun.total > 0 ? { correct: planRun.correct, total: planRun.total } : null}
        tomorrow={planDone ? tomorrowLine(today.tomorrow, isCreole) : null}
        level={planDone && planShort && planRun && planRun.total > 0 ? doneLevel : null}
        busy={today.busy}
        onPress={planDone ? openPlan : heroIsStatus ? undefined : startToday}
        t={t}
      />
    </View>
  ) : null;
  const hero = heroKind === 'exam' && examStep ? (
    <View style={{ paddingHorizontal: GUTTER }}>
      <ExamHero
        subject={examStep.resume.title}
        title={resumeTitle}
        practice={!!resumeKind}
        icon={resumeKind === 'mistakes' ? RotateCcw : undefined}
        done={nextModel.examProgress?.done ?? null}
        total={nextModel.examProgress?.total ?? null}
        onPress={nextModel.press}
        t={t}
      />
    </View>
  ) : heroKind === 'diagResult' && diagResult ? (
    // P4-R4: the diagnostic's day leads with the level card (≤ 72pt): "Mon
    // niveau estimé 11/20", the week line inside; today's set is the first
    // row of Pour aujourd'hui and the bar's button.
    null
  ) : heroKind === 'plan' ? planHero
    // Owner (P4-R3): the lesson / course hero is the compact still block (≤ 96pt).
    : heroKind === 'lesson' ? (
      <View style={{ paddingHorizontal: GUTTER }}>
        <StillHero
          uris={nextStepThumb}
          crop={nextModel.lessonTarget ? boardCropFor({ id: nextModel.lessonTarget.courseId }) : 0}
          title={nextModel.title}
          meta={[nextModel.course ? displayCourseName(nextModel.course) : null,
            nextModel.remainingMin != null ? t(`${nextModel.remainingMin} min restantes`, `${nextModel.remainingMin} min ki rete`)
              : nextModel.lessonDuration ? `${nextModel.lessonDuration} min` : nextModel.place].filter(Boolean).join(' / ') || null}
          pct={nextModel.watchPct ?? null}
          onPress={nextModel.press}
          accessibilityLabel={[nextModel.cta, nextModel.title].filter(Boolean).join('. ')}
        />
      </View>
    )
      : heroKind === 'course' && heroCourse ? (() => {
        const { course, summary } = heroCourse;
        const started = summary.completed > 0;
        const unit = summary.total > 1 ? t('leçons', 'leson') : t('leçon', 'leson');
        const sub = summary.total > 0 ? (started ? `${summary.completed}/${summary.total} ${unit}` : `${summary.total} ${unit}`) : null;
        const name = displayCourseName(course.name);
        return (
          <View style={{ paddingHorizontal: GUTTER }}>
            <StillHero
              uris={courseStills(course)}
              crop={boardCropFor(course)} subject={course.subject} title={name} meta={sub}
              pct={started && summary.total > 0 ? Math.round((summary.completed / summary.total) * 100) : null}
              onPress={() => { tapLight(); goCourse(course); }}
              accessibilityLabel={`${started ? t('Continuer', 'Kontinye') : t('Commencer', 'Kòmanse')}. ${name}${sub ? `. ${sub}` : ''}`}
            />
          </View>
        );
      })()
        : heroKind === 'pending' || heroKind === 'failed' ? nextStepBlock : null;
  // The resume / next-lesson row leads "Pour aujourd’hui" unless the hero is
  // it. Under the plan hero, a lesson with a still becomes a plain row too.
  // R10, one "today": under "Mesurer mon niveau" (or its result) no
  // competing first-lesson row; the courses sit lower in "Mes cours".
  const diagnosticHero = heroKind === 'diagResult' || (heroKind === 'plan' && planKind === 'diagnostic');
  const lead = heroKind === 'exam' || heroKind === 'lesson' || diagnosticHero || (resumeStep && !examStep) ? null
    : heroKind === 'plan' && nextStep && nextStep.kind !== 'resume-exam' ? (
      <NextStepCard inline step={nextStep} thumbs={[]} reviewDue={0} onOpenReview={openReview} />
    ) : todayLead;
  // P4-R4, ONE today: when the hero is not today's task (the diagnostic's
  // day level card, a lesson / course / exam hero), the task is the first
  // row of Pour aujourd'hui, named and started exactly as the bar's button.
  const taskPending = !!task && !task.done;
  // The carousel's first card IS today's plan task / the diagnostic result's
  // set, so the plan hero (pending) and the result hero step aside.
  const heroShown = !!hero && !(heroKind === 'plan' && taskPending) && heroKind !== 'diagResult';
  // Today's task is the carousel's first card (it opens the bar's start).
  const taskRow = taskPending;
  // The plan's week in one quiet line (signed in, with a plan).
  // "Semaine N" counts from the day the plan started (useStudyCalendar).
  const planWeekNo: number | null = cal.weekNo;

  const weekRecap = React.useMemo(() => (recapOn ? lastWeekRecap({
    today: localDateKey(),
    done: (cal as any).doneDates ?? {},
    planStart: (cal as any).planStart ?? null,
    skills: skillMap,
    title: (id) => {
      const rec: any = (skillMap as any)?.[id];
      return skillTitle({ skillId: id, chapterId: rec?.chapterId, subject: rec?.subject }, chapterIdx, isCreole);
    },
  }) : null), [recapOn, cal, skillMap, chapterIdx, isCreole]);
  const openWeak = (row: WeakRow) => {
    tapLight();
    if (skillRun.busy) return;
    setSkillBusy(row.key);
    void skillRun.run(
      () => prepareSkillPractice({ chapterId: row.chapterId, subject: row.subject, title: row.title }),
      (examId) => (navigation as any).navigate('Exams', {
        screen: 'ExamTake', initial: false,
        params: { level: currentLevelId(), examId, autostart: true, feedbackMode: 'immediate', paperName: row.title },
      }),
    ).finally(() => setSkillBusy(null));
  };
  // R18: the list matches the hero's count. On the result day every "à
  // travailler" chapter is listed; the one today's set works on comes first,
  // marked "Aujourd'hui", and opens that set (the bar's start), not a side set.
  const isTodayRow = (r: WeakRow) => !!weakStart && ((!!r.chapterId && r.chapterId === weakStart.chapterId) || r.title === weakStart.title);
  // R22: on the diagnostic's day each "à vérifier" chapter is a row of its
  // own (amber dot + "À vérifier"; a tap opens its 5-question check), so the
  // hero's "/ 1 à vérifier" has something to open.
  const verifyRows: WeakRow[] = React.useMemo(() => {
    if (!today.summary || !isDiagnosticDay(today.summary)) return [];
    return work.verify.map((v) => {
      const named = skillTitle({ skillId: v.skillId, chapterId: v.chapterId, subject: v.subject }, chapterIdx, isCreole);
      return {
        key: `verify:${v.skillId}`,
        title: (v.kind === 'chapter' && v.label && (!named || named === v.subject) ? v.label : named) || v.label || v.skillId,
        subject: v.subject, chapterId: v.chapterId, state: 'weak' as const, pct: null, mark: 'verify' as const,
      };
    });
  }, [today.summary, work, chapterIdx, isCreole]);
  // R22: a chapter practised today that has left "à travailler" stays listed
  // for the rest of the day as "En progrès" (green dot), then drops off.
  const progressRows: WeakRow[] = React.useMemo(
    () => progressedToday(dayStart, listedNow, skillMap as any).map((p) => ({
      key: `progress:${p.key}`, title: p.title, subject: p.subject, chapterId: p.chapterId, state: 'learning' as const, pct: null, mark: 'progress' as const,
    })),
    [dayStart, listedNow, skillMap],
  );
  // MB4 (2): before today's daily, the chapters in today's set lead and are
  // tagged "Aujourd'hui" (one chapter, several for a mix, none if no listed
  // chapter is in the set); after it, no tag.
  const inTodaysDaily = (r: WeakRow) => planKind === 'practice' && !planDone && isTodayChapter(focus, r);
  // P4-R4: on the diagnostic's day today's set is Pour aujourd'hui's first
  // row (TodayTaskRow): À travailler lists the other chapters, no duplicate.
  const workRowsShown: WeakRow[] = heroKind === 'diagResult' && weakStart
    ? weakRows.filter((r) => !(taskRow && isTodayRow(r)))
    : [...weakRows.filter(inTodaysDaily).map((r) => ({ ...r, today: true })), ...weakRows.filter((r) => !inTodaysDaily(r))].slice(0, 3);
  // When only "à vérifier" chapters exist, the first check IS today's set.
  const verifyShown = verifyRows.filter((r) => !(taskRow && heroKind === 'diagResult' && weakStart?.check && isTodayRow(r)));
  const weakList: WeakRow[] = [...workRowsShown, ...verifyShown, ...progressRows];
  // A tagged row of a one-chapter day IS today's set (the bar's start); a
  // chapter of a mixed daily opens its own 5 questions.
  const openWeakRow = (row: WeakRow) => (row.today && (heroKind === 'diagResult' || focus.kind === 'chapter') ? startToday() : openWeak(row));


  // Grade-aware (utils/examReadiness, shared with the Examens tab): NS4 → Bac,
  // 9e → 9e AF, everyone else sees no readiness at all.
  const readinessExam = readinessExamForGrade(grade);
  // homeStanding (above): Mon Bac's switch, ≈ n/20 or %.
  const examDays = daysUntilExam(readinessExam);
  // The plan's week line ("Semaine 1 / Bac dans 182 j"), with a plan.
  const planLineShown = (isAuthenticated || guestPlan) && cal.items.length > 0;

  // P4-R4: ONE level block (≤ 72pt), the week line inside, right-aligned.
  // The top block on the diagnostic's day (filled), else a plain block right
  // under the hero (no second filled card). Same selector as Examens.
  const openLevel = () => { tapLight(); (navigation as any).navigate('Exams', { screen: READINESS_ROUTE, initial: false }); };
  // A done diagnostic's level shows while Mon Bac's readiness still loads
  // (it is already a measure); Mon Bac's own number waits for its load.
  // R7 (lead): a guest sees a level only from a diagnostic taken on this
  // phone; Mon Bac's estimate needs an account's history behind it.
  const levelShown = !!level && (isAuthenticated || level.source === 'diagnostic')
    && (!readinessLoading || level.source === 'diagnostic') && (!!readinessExam || heroKind === 'diagResult');
  // P4-R4 (owner: top too text heavy): ONE quiet visual card at the top:
  // the level ring, this week's dots, the days-left chip. Today's first
  // carousel card below is the page's focal.
  const topCard = levelShown || showStreakRow ? (
    <View style={{ paddingHorizontal: GUTTER }}>
      <LevelCard level={levelShown ? level : null} days={showStreakRow ? week : null}
        daysLeft={finalWeek ? null : (cal.daysLeft ?? examDays)}
        examName={(cal.daysLeft != null ? cal.anchor.kind : readinessExam) === 'bac' ? 'Bac' : (cal.daysLeft != null ? cal.anchor.kind : readinessExam) === '9e' ? t('9e AF', '9yèm AF') : null}
        onPress={levelShown ? openLevel : undefined}
        onWeek={user?.uid || planLineShown ? openPlan : undefined} t={t} />
    </View>
  ) : null;
  // "Pour aujourd'hui" + "À travailler" as ONE carousel of small cards:
  // today's task first (focal), the lesson to resume, the mistakes due, the
  // chapters to work. Mock / Arène / a saved activity stay rows under it.
  const leadIsStep = !!lead && !!nextStep && nextStep.kind !== 'review' && !!nextModel.title;
  const cards: TodayCard[] = [];
  // R5 true data: the lesson's REAL subject key (its course's subject, never
  // the course name) and its chapter id, to merge it with a weak chapter.
  const lessonStep: any = leadIsStep && (nextStep as any)?.kind === 'lesson' ? nextStep : null;
  const lessonCourse: any = lessonStep ? ((courses as any[]) ?? []).find((c) => c?.id === lessonStep.courseId) ?? null : null;
  const lessonSubject = lessonCourse ? (courseSubjectKey(lessonCourse) || null) : null;
  const lessonChapterId = lessonCourse && lessonStep.unitIndex != null
    ? (chapterIdOfUnit(lessonCourse, lessonCourse.modules?.[lessonStep.unitIndex], lessonStep.unitIndex) || null) : null;
  const evidenceOf = (r: WeakRow) => (r.mark === 'verify' ? t('À vérifier', 'Pou verifye') : r.mark === 'progress' ? t('En progrès', 'Ap pwogrese')
    : r.n ? `${r.correct ?? 0}/${r.n}` : t('À travailler', 'Pou travay'));
  const spokenEvidenceOf = (r: WeakRow) => (r.n && !r.mark ? t(`${r.correct ?? 0} sur ${r.n} justes`, `${r.correct ?? 0} sou ${r.n} bon`) : evidenceOf(r));
  const stateOf = (r: WeakRow): SkillState => (r.mark === 'verify' ? 'weak' : r.mark === 'progress' ? 'learning' : r.state);
  // A weak chapter that IS the lesson's chapter rides on the lesson card.
  const mergedWeak = lessonChapterId ? weakList.find((r) => r.chapterId === lessonChapterId) ?? null : null;
  if (taskPending && task) {
    const subj = task.subject ?? null;
    // A practice day is titled by its subject in Mon plan; on the card the
    // title is the task and the subject is the line above it.
    const subjectTitle = task.kind === 'practice' && subj && task.title === planDayTitle({ kind: 'practice', subject: subj } as any, t, subjectDisplayName);
    cards.push({
      key: 'today', title: subjectTitle ? t('Entraînement du jour', 'Antrènman jodi a') : task.title, today: true, busy: today.busy,
      subject: subj, subjectLabel: subj ? subjectDisplayName(subj) : null,
      art: task.kind === 'diagnostic' || task.kind === 'diagnostic-resume' ? 'gauge' : task.kind === 'mock' ? artFor('accueil.examenBlanc') : task.kind === 'bacBlanc' ? artFor('examens.bacBlanc') : 'quiz',
      questions: task.questions, minutes: task.minutes, meta: task.meta,
      onPress: startToday, accessibilityLabel: [t('Aujourd’hui', 'Jodi a'), task.accessibilityLabel].join(', '),
    });
  }
  if (leadIsStep) {
    const mins = nextModel.remainingMin ?? nextModel.lessonDuration ?? null;
    cards.push({
      key: 'lesson', title: nextModel.title, subject: lessonSubject, art: 'series',
      minutes: mins, meta: nextModel.course ? displayCourseName(nextModel.course) : null,
      state: mergedWeak ? stateOf(mergedWeak) : null, evidence: mergedWeak ? evidenceOf(mergedWeak) : null,
      onPress: nextModel.press, accessibilityLabel: [nextModel.cta, nextModel.title, nextModel.course ? displayCourseName(nextModel.course) : null,
        mergedWeak ? `${t('À travailler', 'Pou travay')}, ${spokenEvidenceOf(mergedWeak)}` : null, mins ? `${mins} min` : null].filter(Boolean).join(', '),
    });
  }
  const reviewCount = nextStep?.kind === 'review' ? 0 : dueReviewCount;
  if (reviewCount > 0) {
    cards.push({
      key: 'review', title: t('Mes erreurs', 'Erè mwen yo'), art: artFor('cours.revision'), count: reviewCount,
      onPress: openReview, accessibilityLabel: [t(`${reviewCount} erreurs à revoir`, `${reviewCount} erè pou revize`), duePlaces.slice(0, 3).join(', ')].filter(Boolean).join(', '),
    });
  }
  const todayChapter = weakStart?.chapterId ?? null;
  for (const r of weakList) {
    if (mergedWeak && r.key === mergedWeak.key) continue;
    // Today's weak set already is the focal card: no second card for its chapter.
    if (taskPending && task?.kind === 'weak-set' && todayChapter && r.chapterId === todayChapter) continue;
    cards.push({
      key: `w:${r.key}`, title: r.title, subject: r.subject ?? null,
      state: stateOf(r), evidence: evidenceOf(r),
      busy: skillBusy === r.key, onPress: () => openWeakRow(r),
      accessibilityLabel: [r.title, t('À travailler', 'Pou travay'), spokenEvidenceOf(r)].join(', '),
    });
  }
  const openTrivia = (params?: Record<string, unknown>) => (navigation as any).navigate('Trivia', params);
  const openJeux = () => openTrivia({ hub: 'jouer', nonce: Date.now() });
  // P4-R3: only places no tab (and not the Jeux rail) already opens.
  const explore = [
    // The question bank for every class.
    { key: 'questions' as const, label: t('Questions', 'Kesyon'), onPress: () => { tapLight(); resetTabToStack(navigation, 'Exams', [{ name: 'ExamLanding' }, { name: 'Quizzes' }]); } },
    { key: 'revision' as const, label: t('Révision', 'Revizyon'), onPress: () => { tapLight(); (navigation as any).navigate('Exams', { screen: 'Revision', params: { backLabel: t('Accueil', 'Akèy') }, initial: false }); } },
    // R6: Mon plan is a door here for everyone (the bottom bar that carried it is gone).
    { key: 'plan' as const, label: t('Mon plan', 'Plan mwen'), onPress: openPlan },
    { key: 'horsLigne' as const, label: t('Hors ligne', 'San entènèt'), onPress: () => { tapLight(); (navigation as any).navigate('Exams', { screen: 'OfflinePacks', params: { kind: 'exam', level: monBac.exam.catalogLevel }, initial: false }); } },
  ];

  // Mon école (signed in, Ted 2026-12-29): one row, only with a school set
  // and ≥ 3 active students on this week's board (the same collectives the
  // Arène reads). The rank shows only when the school is ranked this week.
  const mySchool: string | null = user?.uid
    ? (((triviaProfile as any)?.leaderboard?.school || (myEntry as any)?.school || null) as string | null)
    : null;
  const schoolRow = React.useMemo(() => {
    if (!mySchool) return null;
    const mine = teamStandingFor(rankTeams(schoolWeek ?? []), mySchool);
    const group = (schoolWeek ?? []).find((g: any) => g.key === normalizeName(mySchool));
    const facts = schoolRowFacts({ school: mySchool, members: group ? Number(group.members) : null, rank: mine?.qualified ? mine.rank : null });
    return facts ? { name: displaySchoolName(mySchool), ...facts, status: schoolStatus(schoolWeek, mySchool) } : null;
  }, [mySchool, schoolWeek]);
  // No school set (Ted, 2026-12-28): one row that opens the school picker.
  // The school lives on the account, so a guest's tap goes to sign-in.
  // Signed in, it waits for the profile so a set school never flashes the prompt.
  // R6: signed in only; a guest has the one GuestPrompt (no second sign-in door).
  const askSchool = !!user?.uid && !mySchool && !triviaLoading;
  const [schoolPickerOpen, setSchoolPickerOpen] = React.useState(false);
  const { choose: chooseSchool, saving: savingSchool } = useChangeSchool(mySchool);

  const toggleAuthModal = useStore((s) => s.toggleAuthModal);
  const setActiveTab = useStore((s) => s.setActiveTab);
  const openSignIn = () => { setActiveTab('signin'); toggleAuthModal(); };
  // The bar's primary is useToday's action (the same words, icon and start
  // as Examens), except under a paper left mid-run or once today is done,
  // where the next step (Reprendre / the lesson) leads.
  const todayAction = todayShown;
  // R22: once today is done the bar says what it resumes ("Reprendre la
  // leçon"), or, with nothing in progress, offers "3 de plus" on the chapter
  // practised today (else the first "à travailler").
  const moreRow = progressRows[0] ?? weakRows[0] ?? null;
  const openMore = () => {
    if (!moreRow || skillRun.busy) return;
    tapLight();
    void skillRun.run(
      () => prepareSkillPractice({ chapterId: moreRow.chapterId, subject: moreRow.subject, title: moreRow.title }, 3),
      (examId) => (navigation as any).navigate('Exams', {
        screen: 'ExamTake', initial: false,
        params: { level: currentLevelId(), examId, autostart: true, feedbackMode: 'immediate', paperName: moreLabel(t) },
      }),
    );
  };
  const doneBar = heroKind !== 'exam' && todayAction?.kind === 'done' ? (() => {
    const c = doneBarChoice(nextStep, !!moreRow);
    switch (c.kind) {
      case 'lesson': return {
        label: t('Reprendre la leçon', 'Kontinye leson an'), icon: Play, onPress: nextModel.press,
        accessibilityLabel: c.title ? t(`Reprendre la leçon : ${c.title}`, `Kontinye leson an : ${c.title}`) : undefined,
      };
      case 'exam': return {
        label: t('Reprendre l’examen', 'Kontinye egzamen an'), icon: Play, onPress: nextModel.press,
        accessibilityLabel: c.title ? t(`Reprendre l’examen : ${subjectDisplayName(c.title)}`, `Kontinye egzamen an : ${subjectDisplayName(c.title)}`) : undefined,
      };
      case 'more': return {
        label: moreLabel(t), icon: Dumbbell, onPress: openMore, loading: skillRun.busy,
        accessibilityLabel: moreRow ? t(`3 questions de plus : ${moreRow.title}`, `3 lòt kesyon : ${moreRow.title}`) : undefined,
      };
      default: return undefined;
    }
  })() : undefined;
  const barPrimary = heroKind !== 'exam' && todayAction && todayAction.kind !== 'done' && task && !task.done
    ? {
        // P4-R4, ONE today: the task’s own verb ("Passer l’examen blanc"),
        // the start the row / hero / Examens' today line open.
        label: task.verb,
        icon: todayAction.Icon, onPress: startToday, loading: today.busy, accessibilityLabel: task.accessibilityLabel,
      }
    : doneBar ?? (!nextModel.none && nextModel.actionLabel ? { label: nextModel.actionLabel, icon: Play, onPress: nextModel.press } : undefined);

  return (
    <SafeAreaView className="flex-1" style={{ backgroundColor: colors.bg }} edges={['top']}>
      <ScrollView
        ref={scrollRef}
        style={{ backgroundColor: colors.bg }}
        className="flex-1"
        // P4-R3: the end of the list clears the bar by 16 (bar height + 16):
        // a scroll down hides the bar, so the last row never sits under it.
        // P4-R4: exactly the bar's top + 16 (ActionBar sits 4pt above the tab space).
        contentContainerStyle={[{ paddingBottom: tabBarSpace(insets.bottom) + FLOATING_PRIMARY_HEIGHT + 16 + 24 }, centerColumn]}
        showsVerticalScrollIndicator={false}
        onScroll={(e) => {
          bottomBar.onScroll(e);
          const y = e.nativeEvent.contentOffset.y;
          const te = todayEnd.current;
          const end = te.carousel ?? (te.pair != null ? te.pairTop + te.pair : null);
          // No today card measured (a fresh learner): the hero/rows carry the
          // action, so the button waits for a first real scroll.
          const past = end != null ? y > end - 8 : y > 240;
          setPastToday((prev) => (prev === past ? prev : past));
        }}
        scrollEventThrottle={16}
        refreshControl={
          <RefreshControl refreshing={isFetching} onRefresh={refetch} tintColor={colors.azure} colors={[colors.azure]} />
        }
      >
        {/* 1. Header (Ted: no greeting): the date left, Sandra + search + the avatar right, then the week. */}
        <View style={{ paddingHorizontal: GUTTER, paddingTop: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
            <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <Text accessibilityRole="header" numberOfLines={1} style={{ flexShrink: 1, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted }}>{dateLine}</Text>
              {/* Real data only (P4-R3): no flame for a 0-day streak; the rank when this week's board has it. */}
              {user?.uid && streakDays >= 1 ? (
                <IconStat size={17} icon={Flame} value={streakDays}
                  accessibilityLabel={streakDays === 1 ? t('Série : 1 jour', 'Seri : 1 jou') : t(`Série : ${streakDays} jours`, `Seri : ${streakDays} jou`)} />
              ) : null}
              {user?.uid && rank ? (
                <IconStat size={17} icon={Trophy} value={rank}
                  unit={rank === 1 ? (isCreole ? 'ye' : 'er') : (isCreole ? 'yèm' : 'e')}
                  onPress={goLeaderboard}
                  accessibilityLabel={t(`Classement : ${rank}e cette semaine`, `Klasman : ${rank}yèm semèn sa a`)} />
              ) : null}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginRight: -11 }}>
              {iconButton(() => (navigation as any).navigate('Sandra'), 'Sandra', <MessageCircle size={22} color={colors.ink} strokeWidth={1.75} />)}
              {iconButton(() => navigation.getParent()?.navigate('Search'), t('Rechercher', 'Chèche'), <SearchIcon size={22} color={colors.ink} strokeWidth={1.75} />)}
              {/* Mes amis (R6): signed-in only, badge = requests waiting. */}
              <FriendsHeaderButton />
              {/* Profil lives behind the avatar on every tab (initial signed in, glyph for a guest). */}
              <View style={{ marginLeft: 11, marginRight: 11 }}><AvatarButton /></View>
            </View>
          </View>
        </View>

        {isNew ? (
          // A brand-new learner with no class: the class picker is the hero.
          <View style={{ marginTop: 24, gap: 28 }}>
            {spotlightBlock ? <View style={{ paddingHorizontal: GUTTER }}>{spotlightBlock}</View> : null}
            <View style={{ paddingHorizontal: GUTTER }}><ClassPickerCard /></View>
            {nextStepBlock}
            <View style={{ paddingHorizontal: GUTTER }}>
              <ExploreRow items={explore} t={t} />
            </View>
            {!isAuthenticated ? <View style={{ paddingHorizontal: GUTTER }}><GuestPrompt testID="home-guest-prompt" /></View> : null}
            <View style={{ paddingHorizontal: GUTTER }}><HowItWorksCard /></View>
          </View>
        ) : (
          <>
            {/* Final week: the countdown + the most-asked chapters first. */}
            {finalWeek ? (
              <View style={{ paddingHorizontal: GUTTER, marginTop: 20 }}>
                <FinalWeek daysLeft={momentDays as number} busyKey={skillBusy} onOpen={(r) => openWeak({ key: r.chapterId, title: r.title, subject: r.subject, chapterId: r.chapterId, state: 'weak', pct: null })} t={t} />
              </View>
            ) : null}
            {spotlightBlock ? <View style={{ paddingHorizontal: GUTTER, marginTop: 20 }}>{spotlightBlock}</View> : null}
            {/* 2. The one big element (on a Bac blanc day, the timed paper). */}
            {topCard}
            {/* The hero only when it is not today's first card (a paper left
                mid-run, the done day, a lesson / course without a plan). */}
            {heroShown ? <View style={{ marginTop: finalWeek ? 32 : 16 }}>{hero}</View> : null}
            <View onLayout={(e) => { const l = e.nativeEvent.layout; todayEnd.current.carousel = cards.length ? l.y + l.height : null; }}>
              <TodayCarousel title={t('Pour aujourd’hui', 'Pou jodi a')} cards={cards} t={t} gutter={GUTTER} />
            </View>

            <View style={{ paddingHorizontal: GUTTER }} onLayout={(e) => { todayEnd.current.pairTop = e.nativeEvent.layout.y; }}>
              {/* 3. Pour aujourd'hui: two or three plain rows. */}
              <View onLayout={(e) => { const l = e.nativeEvent.layout; todayEnd.current.pair = l.y + l.height; }}>
              <TodayPair
                title={cards.length ? undefined : t('Pour aujourd’hui', 'Pou jodi a')}
                lead={leadIsStep ? null : lead}
                school={(myEntry as any)?.school ?? null}
                hideArena={spotlight?.kind === 'arena'}
                reviewDue={0}
                reviewPlaces={duePlaces}
                onOpenReview={openReview}
                // One today: no second "Examen blanc" row while today's task is pending.
                onStartMock={isAuthenticated && mockStart && !taskPending && planKind !== 'mock' && planKind !== 'bacBlanc' ? () => { tapLight(); openMockExam(); } : null}
                // Known values only: the subject (no invented "2 h").
                mockMeta={mockTarget.kind !== 'landing' ? subjectDisplayName(mockTarget.subject) : undefined}
              />
              </View>

              {/* 3b. À travailler (before the daily: here, below today's set). */}

              {/* R6: the one sign-in ask, quiet and in the content (no bar). */}
              {!isAuthenticated ? <GuestPrompt testID="home-guest-prompt" style={{ marginTop: 28 }} /> : null}

              {/* 4. Mes cours (max 3). */}
              {showCourseSection ? courseSection : null}

              {/* 6. Explorer: every part of the app, quiet shortcuts. */}
              <ExploreRow items={explore} t={t} />

              {/* 7. Mon école: one row (signed in, school set, ≥ 3 active this week). */}
              {schoolRow ? (
                <MySchoolRow name={schoolRow.name} rank={schoolRow.rank} members={schoolRow.members} status={schoolRow.status} onPress={() => { tapLight(); (navigation as any).navigate('MySchool'); }} t={t} />
              ) : askSchool ? (
                <AddSchoolRow onPress={() => { tapLight(); if (!user?.uid) openSignIn(); else if (!savingSchool) setSchoolPickerOpen(true); }} t={t} />
              ) : null}

              {/* 8. Jeux, last (the défi lives in Arène / Jeux). */}
              <GamesRail
                isCreole={isCreole}
                highScores={((triviaProfile as any)?.games?.highScores || {}) as Record<string, number>}
                onGame={(id) => { tapLight(); openTrivia(id === 'trivia' ? { intent: 'practice', nonce: Date.now() } : { game: id, nonce: Date.now() }); }}
                onAll={() => { tapLight(); openJeux(); }}
                t={t}
              />
            </View>
          </>
        )}
      </ScrollView>

      <SchoolPicker visible={schoolPickerOpen} onSelect={(sc) => chooseSchool(sc.name)} onClose={() => setSchoolPickerOpen(false)} />
      <ReviewSession visible={reviewOpen} onClose={() => setReviewOpen(false)} isCreole={isCreole} />

      {/* R6 (Ted: the "Mon plan / Reprendre" bar looked odd): the next step is
          ONE compact button floating above the tab bar, no band, no second
          action (Mon plan lives in Explorer). Guests get no sign-in bar: one
          quiet GuestPrompt sits in the content instead. */}
      {firstRunDialog && !isAuthenticated ? null : barPrimary ? (
        <Animated.View pointerEvents={bottomBar.hidden ? 'none' : 'box-none'} style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }, bottomBar.style]}>
          <FloatingPrimary
            testID="home-primary"
            label={barPrimary.label}
            icon={barPrimary.icon}
            onPress={barPrimary.onPress}
            loading={(barPrimary as any).loading}
            accessibilityLabel={barPrimary.accessibilityLabel}
          />
        </Animated.View>
      ) : null}
    </SafeAreaView>
  );
}
