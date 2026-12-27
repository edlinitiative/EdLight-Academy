import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useScrollToTop } from '@react-navigation/native';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { Search as SearchIcon } from 'lucide-react-native';
import { Fill, TextLink, SectionHead, Stats } from '../components/bd';
import { courseVideoThumbs, lessonVideoThumbs } from '../utils/videoThumb';
import { courseCoverFor } from '../utils/courseCovers';
import { withBoardCover } from '../components/courses/BoardCover';
import { FollowInstagramPrompt } from '../components/FollowInstagram';
import SandraFab, { useSandraFabScroll, SANDRA_FAB_CLEARANCE } from '../components/SandraFab';
import useStore from '../contexts/store';
import { useCourses } from '../hooks/useData';
import { useStreak } from '../hooks/useStreak';
import { useAllProgress } from '../hooks/useProgress';
import { useLeaderboard } from '../hooks/useLeaderboard';
import Avatar from '../components/ui/Avatar';
import { useMyAvatar } from '../hooks/useMyAvatar';
import PressableScale from '../components/ui/PressableScale';
import { type ProgressMap } from '../utils/mastery';
import ReadinessCard from '../components/ReadinessCard';
import { gradeProfile } from '../config/trackConfig';
import Leaderboard from '../components/Leaderboard';
import ResumeBanner from '../components/ResumeBanner';
import NextStepCard from '../components/NextStepCard';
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
import { railCourses } from '../components/home/homeLayout';
import SpotlightCard, { type SpotlightTarget } from '../components/home/SpotlightCard';
import { useHomeSpotlight } from '../components/home/useHomeSpotlight';

type Nav = BottomTabNavigationProp<TabParamList>;

/** Page gutter and section rhythm (DIRECTION §1: 20 / 28). */
const GUTTER = 16;
const SECTION_GAP = 32;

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
          {t("Les cours n'ont pas pu se charger", 'Kou yo pa t ka chaje')}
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
  // Sandra's button steps aside while the student scrolls, so it never sits
  // on a card they are reading.
  const fab = useSandraFabScroll();
  const { colors, fonts } = useTheme();
  const { user, language, enrolledCourses, quizAttempts, lastActivity, grade, gradeChosen, setPendingDailyChallenge, progress: lessonProgress, review } = useStore();
  const { avatar: myAvatar } = useMyAvatar();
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
  const dueReviewCount = React.useMemo(() => dueQuestionIds(review).length, [review]);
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

  // ---------------------------------------------------------------------------
  // Blocks
  // ---------------------------------------------------------------------------

  // THE next action (LJ-01) — resume the exact lesson / exam / review / a real
  // first lesson. It survives a course-feed failure when saved state can
  // answer (audit #5); when it can't, the region says so locally.
  // Missed questions are a row of "Pour aujourd'hui" below, so the block
  // carries no review link of its own (except for a new student, who has no list).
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
    <View style={{ paddingHorizontal: GUTTER }}><ResumeBanner /></View>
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

  // Greeting (Boards): the date, "Bonjour, <prénom>", then the real stats.
  const firstName = String(user?.name || user?.displayName || '').trim().split(/\s+/)[0] || '';
  const today = React.useMemo(() => {
    try {
      const d = new Intl.DateTimeFormat(isCreole ? 'fr-HT' : 'fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
      return d.charAt(0).toUpperCase() + d.slice(1);
    } catch { return ''; }
  }, [isCreole]);
  const streakDays = streak?.currentStreak ?? 0;
  // Weekly XP only when the board actually holds this week's entry for them.
  const weekXp = myEntry && !showingLastWeek ? Number((myEntry as any).xp) || 0 : null;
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
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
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
        contentContainerStyle={[{ paddingBottom: 100 + SANDRA_FAB_CLEARANCE }, centerColumn]}
        showsVerticalScrollIndicator={false}
        onScroll={fab.onScroll}
        scrollEventThrottle={16}
        onScrollEndDrag={fab.onRest}
        onMomentumScrollEnd={fab.onRest}
        refreshControl={
          <RefreshControl
            refreshing={isFetching}
            onRefresh={refetch}
            tintColor={colors.azure}
            colors={[colors.azure]}
          />
        }
      >
        {/* Greeting + stats (web dashboard, mockup 08). */}
        <View style={{ paddingHorizontal: GUTTER, paddingTop: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
            <View style={{ flex: 1, minWidth: 0, paddingTop: 6 }}>
              {today ? (
                <Text style={{ fontFamily: fonts.regular, fontSize: 14, lineHeight: 19, color: colors.faint }}>{today}</Text>
              ) : null}
              <Text accessibilityRole="header" numberOfLines={2} style={{ fontFamily: fonts.heading, fontSize: 28, lineHeight: 34, letterSpacing: -0.8, color: colors.ink, marginTop: 2 }}>
                {firstName ? `${t('Bonjour', 'Bonjou')}, ${firstName}` : t('Bonjour', 'Bonjou')}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginRight: -8 }}>
              {iconButton(
                () => navigation.getParent()?.navigate('Search'),
                t('Rechercher', 'Chèche'),
                <SearchIcon size={22} color={colors.ink} strokeWidth={2} />,
              )}
              {iconButton(
                () => navigation.navigate('Profile'),
                t('Ouvrir le profil', 'Louvri pwofil la'),
                <Avatar name={user?.name || user?.displayName || ''} seed={user?.uid || ''} config={myAvatar} size={34} radius={17} />,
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
            {/* Reprendre: the real lesson board, edge to edge. */}
            <View style={{ marginTop: 24 }}>{nextStepBlock}</View>

            {/* Pour aujourd'hui: the daily challenge, missed questions, the Arène. */}
            <View style={{ paddingHorizontal: GUTTER, marginTop: SECTION_GAP }}>
              <SectionHead title={t("Pour aujourd'hui", 'Pou jodi a')} />
              <TodayPair
                onStartDaily={startDaily}
                school={(myEntry as any)?.school ?? null}
                hideArena={spotlight?.kind === 'arena'}
                reviewDue={nextStep?.kind === 'review' ? 0 : dueReviewCount}
                onOpenReview={() => setReviewOpen(true)}
              />
            </View>

            {showCourseSection ? courseSection : null}
          </>
        )}

        {/* Readiness — Bac-track only (same gate as Profile). */}
        {isBacTrack && (
          <View style={{ paddingHorizontal: GUTTER, marginTop: SECTION_GAP }}>
            <ReadinessCard
              // initial:false keeps ExamLanding mounted beneath ExamBrowser.
              onFocusPress={(subject) =>
                (navigation as any).navigate('Exams', {
                  screen: 'ExamBrowser',
                  initial: false,
                  params: { level: 'terminale', subject },
                })
              }
            />
          </View>
        )}

        {!isNew ? (
          <View style={{ paddingHorizontal: GUTTER, marginTop: SECTION_GAP }}>
            <SectionHead
              title={t('Classement', 'Klasman')}
              action={t('Voir tout', 'Wè tout')}
              onAction={() => { tapLight(); (navigation as any).navigate('Leaderboard'); }}
            />
            {/* The school race sits directly above the personal board: the
                collective ranking is what makes students recruit. It
                self-hides, so it carries its own bottom gap. */}
            <View style={{ gap: 14 }}>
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

      {/* Sandra — AI tutor, always within thumb's reach */}
      <SandraFab hidden={fab.hidden} onPress={() => (navigation as any).navigate('Sandra')} />

      {/* Revizyon — a quiz built from the student's own missed questions */}
      <ReviewSession
        visible={reviewOpen}
        onClose={() => setReviewOpen(false)}
        isCreole={isCreole}
      />

    </SafeAreaView>
  );
}
