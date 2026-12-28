import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useScrollToTop } from '@react-navigation/native';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { Search as SearchIcon, MessageCircle } from 'lucide-react-native';
import { Fill, TextLink, SectionHead, Stats, LargeTitle, Press, SECTION_GAP, BottomAction, BOTTOM_ACTION_HEIGHT_WITH_LINK } from '../components/bd';
import Button from '../components/ui/Button';
import { weekId, prevWeekId, weekNumber } from '../services/leaderboardService';
import { courseVideoThumbs, lessonVideoThumbs } from '../utils/videoThumb';
import { courseCoverFor } from '../utils/courseCovers';
import { withBoardCover } from '../components/courses/BoardCover';
import { FollowInstagramPrompt } from '../components/FollowInstagram';
import useStore from '../contexts/store';
import { useCourses } from '../hooks/useData';
import { useStreak } from '../hooks/useStreak';
import { useAllProgress } from '../hooks/useProgress';
import { useLeaderboard } from '../hooks/useLeaderboard';
import PressableScale from '../components/ui/PressableScale';
import { type ProgressMap } from '../utils/mastery';
import HomeReadiness, { useMockExamStart } from '../components/home/HomeReadiness';
import { useReadiness } from '../hooks/useReadiness';
import { gradeProfile } from '../config/trackConfig';
import Leaderboard from '../components/Leaderboard';
import ResumeBanner from '../components/ResumeBanner';
import NextStepCard, { nextStepHasImagery } from '../components/NextStepCard';
import { practicePackLabel } from '../services/dataService';
import TournamentCard from '../components/TournamentCard';
import ReviewSession from '../components/ReviewSession';
import { computeNextStep } from '../utils/nextStep';
import { dueQuestionIds } from '../utils/review';
import { TabParamList } from '../navigation/TabNavigator';
import { resetTabToRoot } from '../navigation/navHelpers';
import { useTheme } from '../theme/theme';
import { useContentContainerStyle } from '../components/ui/ContentContainer';
import { tapLight } from '../utils/haptics';
import {
  completedByCourse as toCompletedByCourse, locateLesson,
} from '../components/journey/home/homeJourney';
import TodayPair from '../components/home/TodayPair';
import CourseRail, { CourseRailSkeleton } from '../components/home/CourseRail';
import ClassPickerCard, { HowItWorksCard } from '../components/home/ClassPickerCard';
import { railCourses, reviewPlaces } from '../components/home/homeLayout';
import { displayCourseName } from '../utils/courseName';
import SpotlightCard, { type SpotlightTarget } from '../components/home/SpotlightCard';
import { useHomeSpotlight } from '../components/home/useHomeSpotlight';

type Nav = BottomTabNavigationProp<TabParamList>;

/** Page gutter (16); section rhythm is bd's SECTION_GAP (32). */
const GUTTER = 16;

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
        <Text style={{ fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.muted, marginTop: 4 }}>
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
  const { colors, fonts } = useTheme();
  const { user, language, enrolledCourses, quizAttempts, lastActivity, grade, gradeChosen, setPendingDailyChallenge, progress: lessonProgress, review, isAuthenticated, toggleAuthModal, setActiveTab } = useStore();
  const centerColumn = useContentContainerStyle('readable'); // iPad: center a capped column
  const scrollRef = React.useRef<any>(null);
  useScrollToTop(scrollRef);
  const [reviewOpen, setReviewOpen] = React.useState(false);
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);

  const { data: courses, isLoading, isError, refetch, isFetching } = useCourses();
  const { streak } = useStreak();
  const { progress: allProgress } = useAllProgress();
  const { myEntry, showingLastWeek } = useLeaderboard(25);
  // Something time-sensitive the student can act on now (the Arène event, a
  // tournament they are in) — when present it is the FIRST content card.
  const spotlight = useHomeSpotlight();

  const allAttemptsList = Object.values(quizAttempts as Record<string, any[]>).flat();

  // "Has used the app for a while" gate for the one-time Instagram prompt:
  // a 2-day streak, a few quizzes, or a few finished lessons all qualify.
  const completedMap = React.useMemo(() => toCompletedByCourse(allProgress), [allProgress]);
  const lessonsDone = (allProgress ?? []).reduce(
    (sum: number, p: any) => sum + (p?.completedLessons?.length ?? 0), 0);
  const igPromptEligible =
    (streak?.currentStreak ?? 0) >= 2 || allAttemptsList.length >= 3 || lessonsDone >= 3;

  // The one dominant "what now?" answer — resume, review, or the next rung of
  // the mastery ladder (utils/nextStep). Recomputed as the inputs change; the
  // card below the hero renders it.
  const dueIds = React.useMemo(() => dueQuestionIds(review), [review]);
  const dueReviewCount = dueIds.length;
  // Where the due mistakes are (chapters), for the review row's value line.
  const duePlaces = React.useMemo(
    // All of them: the row says "3 chapitres" when there are several.
    () => reviewPlaces(dueIds, review as any, courses, (c) => displayCourseName(c?.name ?? ''), (code) => practicePackLabel(code).title),
    [dueIds, review, courses],
  );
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
    const own = at ? lessonVideoThumbs(at.lesson?.videoUrl, at.lesson?.thumbnail) : [];
    // Web parity: the course's hand-picked board leads (a lesson's own first
    // frame is often a blank board or the tablet's colour menu), then the
    // lesson's own stills, then the rest of the course's.
    const course = courseVideoThumbs(c);
    const cover = courseCoverFor(c);
    const lead = cover ? [cover] : [];
    return withBoardCover(c, [...lead, ...own.filter((u) => u !== cover), ...course.filter((u) => u !== cover && !own.includes(u))]);
  }, [nextStep, courses]);

  // "Mes cours": enrolled, worked-in, then the rest of the class.
  const rail = React.useMemo(
    () => railCourses({
      courses,
      enrolledIds: enrolledCourses.map((c: any) => c.id),
      mastery: lessonProgress as ProgressMap,
      completedByCourse: completedMap,
      grade,
    }),
    [courses, enrolledCourses, lessonProgress, completedMap, grade],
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
  const startDaily = () => { setPendingDailyChallenge(true); navigation.navigate('Trivia'); };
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
  const { hasData: readinessScored, isLoading: readinessLoading } = useReadiness() as any;
  // No mock exam scored yet: "Commencer un examen blanc" is a row of "Pour
  // aujourd’hui" (no section of its own); once scored, the readiness section.
  const mockStart = useMockExamStart(isBacTrack);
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
    <NextStepCard inline step={nextStep} thumbs={nextStepThumb} reviewDue={0} onOpenReview={() => setReviewOpen(true)} />
  ) : (
    <ResumeBanner inline />
  );
  const nextStepBlock = nextStep ? (
    <NextStepCard step={nextStep} thumbs={nextStepThumb} reviewDue={isNew ? dueReviewCount : 0} onOpenReview={() => setReviewOpen(true)} />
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

  const courseSection = (
    <View style={{ paddingHorizontal: GUTTER, marginTop: SECTION_GAP }}>
      <SectionHead
        title={t('Mes cours', 'Kou mwen yo')}
        action={t('Catalogue', 'Katalòg')}
        onAction={() => { tapLight(); goCourseList(); }}
      />
      {coursesPending ? (
        <CourseRailSkeleton />
      ) : coursesFailed ? (
        // Shown here only when the next-step block above did not already say it.
        nextStep ? <View style={{ marginHorizontal: -GUTTER }}><CourseFeedError onRetry={() => refetch()} isCreole={isCreole} /></View> : null
      ) : (
        <CourseRail rows={rail} isCreole={isCreole} onOpenCourse={goCourse} />
      )}
    </View>
  );
  const showCourseSection = coursesPending || (coursesFailed && !!nextStep) || rail.length > 0;

  // Greeting: "Bonjour, <prénom>" on the same large-title spec as the other
  // tabs (bd Title), then the real stats.
  const firstName = String(user?.name || user?.displayName || '').trim().split(/\s+/)[0] || '';
  const streakDays = streak?.currentStreak ?? 0;
  // Weekly XP only when the board actually holds this week's entry for them.
  const weekXp = myEntry && !showingLastWeek ? Number((myEntry as any).xp) || 0 : null;
  // The week the Home board shows (its Monday fallback is last week's board).
  const boardWeek = `${t('Semaine', 'Semèn')} ${weekNumber(showingLastWeek ? prevWeekId() : weekId())}`;
  const stats: { label: string; value: string }[] = [];
  if (user?.uid) {
    stats.push({ label: t('Série', 'Seri'), value: streakDays === 1 ? t('1 jour', '1 jou') : t(`${streakDays} jours`, `${streakDays} jou`) });
    if (weekXp != null) stats.push({ label: t('Cette semaine', 'Semèn sa a'), value: `${weekXp} XP` });
  }
  if (lessonsDone > 0) stats.push({ label: t('Leçons terminées', 'Leson fini'), value: String(lessonsDone) });

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  const iconButton = (onPress: () => void, label: string, child: React.ReactNode) => (
    <TouchableOpacity
      onPress={() => { tapLight(); onPress(); }}
      activeOpacity={0.7}
      hitSlop={{ top: 0, bottom: 0, left: 10, right: 10 }}
      accessibilityRole="button"
      accessibilityLabel={label}
      // 28pt glyphs, 20pt apart (the row's gap); the 44pt height keeps the target.
      style={{ width: 28, height: 44, alignItems: 'center', justifyContent: 'center' }}
    >
      {child}
    </TouchableOpacity>
  );

  return (
    <SafeAreaView className="flex-1" style={{ backgroundColor: colors.bg }} edges={['top']}>
      <ScrollView
        ref={scrollRef}
        style={{ backgroundColor: colors.bg }}
        className="flex-1"
        contentContainerStyle={[{ paddingBottom: isAuthenticated ? 100 : 100 + BOTTOM_ACTION_HEIGHT_WITH_LINK }, centerColumn]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isFetching}
            onRefresh={refetch}
            tintColor={colors.azure}
            colors={[colors.azure]}
          />
        }
      >
        {/* Greeting + stats. Same title spec and inset as Cours / Profil; the
            icons sit centred on the title line. Sandra lives here rather than
            floating, so she never covers a row. */}
        <View style={{ paddingHorizontal: GUTTER, paddingTop: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <LargeTitle>{firstName ? `${t('Bonjour', 'Bonjou')}, ${firstName}` : t('Bonjour', 'Bonjou')}</LargeTitle>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 20 }}>
              {/* Chat + search only: the Profil tab is the way to the profile. */}
              {iconButton(
                () => (navigation as any).navigate('Sandra'),
                'Sandra',
                <MessageCircle size={26} color={colors.azure} strokeWidth={1.8} />,
              )}
              {iconButton(
                () => navigation.getParent()?.navigate('Search'),
                t('Rechercher', 'Chèche'),
                <SearchIcon size={28} color={colors.azure} strokeWidth={1.8} />,
              )}
            </View>
          </View>
          {stats.length > 0 ? <Stats items={stats} style={{ marginTop: 14 }} /> : null}
        </View>

        {isNew ? (
          <View style={{ marginTop: 24, gap: SECTION_GAP }}>
            {spotlightBlock ? <View style={{ paddingHorizontal: GUTTER }}>{spotlightBlock}</View> : null}
            {/* Stitch 02: ask the class where the content will appear, then a
                real first lesson, then how the ladder works. */}
            <View style={{ paddingHorizontal: GUTTER }}><ClassPickerCard /></View>
            {nextStepBlock}
            <View style={{ paddingHorizontal: GUTTER }}><HowItWorksCard /></View>
          </View>
        ) : (
          <>
            {spotlightBlock ? (
              <View style={{ paddingHorizontal: GUTTER, marginTop: 24 }}>{spotlightBlock}</View>
            ) : null}
            {/* Reprendre: the real lesson board, edge to edge (the plain row
                lives in "Pour aujourd’hui" instead). */}
            {nextStepInline || !nextStepBlock ? null : <View style={{ marginTop: 24 }}>{nextStepBlock}</View>}

            {/* Pour aujourd'hui: the daily challenge, missed questions, the Arène. */}
            <View style={{ paddingHorizontal: GUTTER, marginTop: SECTION_GAP }}>
              <SectionHead title={t('Pour aujourd’hui', 'Pou jodi a')} />
              <TodayPair
                lead={todayLead}
                onStartDaily={startDaily}
                school={(myEntry as any)?.school ?? null}
                hideArena={spotlight?.kind === 'arena'}
                reviewDue={nextStep?.kind === 'review' ? 0 : dueReviewCount}
                reviewPlaces={duePlaces}
                onOpenReview={() => setReviewOpen(true)}
                onStartMock={mockStart ? () => openExamBrowser(mockStart) : null}
              />
            </View>

            {showCourseSection ? courseSection : null}
          </>
        )}

        {/* Readiness — Bac-track only (same gate as Profile), once scored. */}
        {isBacTrack && readinessScored && !readinessLoading && (
          <View style={{ paddingHorizontal: GUTTER, marginTop: SECTION_GAP }}>
            <HomeReadiness onFocusPress={openExamBrowser} />
          </View>
        )}

        {!isNew ? (
          <View style={{ paddingHorizontal: GUTTER, marginTop: SECTION_GAP }}>
            {/* "Classement" with the board's week as the right-side value
                ("Semaine 52"; last week's number on the Monday fallback).
                The whole head opens the full board. */}
            <Press
              onPress={() => { tapLight(); (navigation as any).navigate('Leaderboard'); }}
              accessibilityRole="button"
              accessibilityLabel={`${t('Classement', 'Klasman')}, ${boardWeek}. ${t('Voir tout', 'Wè tout')}`}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 8, opacity: pressed ? 0.6 : 1 })}
            >
              <Text style={{ fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, letterSpacing: -0.5, color: colors.ink }}>{t('Classement', 'Klasman')}</Text>
              <Text style={{ fontFamily: fonts.regular, fontSize: 15, color: colors.muted, fontVariant: ['tabular-nums'] }}>{boardWeek}</Text>
            </Press>
            {/* The school race sits directly above the personal board: the
                collective ranking is what makes students recruit. It
                self-hides, so it carries its own bottom gap. */}
            <View style={{ gap: 16 }}>
              <TournamentCard />
              <PressableScale
                onPress={() => { tapLight(); (navigation as any).navigate('Leaderboard'); }}
                pressedScale={0.99}
                accessibilityRole="button"
                accessibilityLabel={t('Classement', 'Klasman')}
              >
                <Leaderboard compact maxRows={3} />
              </PressableScale>
            </View>
          </View>
        ) : null}

        {/* One-time community nudge — only once there is real usage behind it.
            The component self-hides forever after follow or dismiss. */}
        {igPromptEligible && (
          <View style={{ paddingHorizontal: GUTTER, marginTop: SECTION_GAP }}>
            <FollowInstagramPrompt />
          </View>
        )}
      </ScrollView>

      {/* Revizyon — a quiz built from the student's own missed questions */}
      <ReviewSession
        visible={reviewOpen}
        onClose={() => setReviewOpen(false)}
        isCreole={isCreole}
      />

      {/* Guests: the save path for their progress, in thumb reach (Ted, 2026-12-27). */}
      {!isAuthenticated ? (
        <BottomAction>
          <Button label={t('Créer un compte', 'Kreye yon kont')} onPress={() => { setActiveTab('signup'); toggleAuthModal(); }} fullWidth />
          <Button variant="text" size="sm" label={t('Se connecter', 'Konekte')} onPress={() => { setActiveTab('signin'); toggleAuthModal(); }} fullWidth />
        </BottomAction>
      ) : null}
    </SafeAreaView>
  );
}
