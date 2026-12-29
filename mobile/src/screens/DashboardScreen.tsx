/**
 * Accueil — Ted's design pack 01-accueil (P4, 2026-12-28).
 *
 *   header        "edlight." wordmark, the real streak (flame + count) and the
 *                 avatar (Profil). A guest gets ONE sign-in affordance: the
 *                 "Se connecter" link, and no avatar on Accueil.
 *   greeting      "Bonjour, <prénom>." + "<école> / <classe>" (parts that exist)
 *   search        opens the Search screen
 *   Reprendre     the lesson in progress (real still, watched bar), else the
 *                 next recommended lesson; a paper left mid-run; today's plan
 *                 task, read from Mon plan's own selector (cal.todayItem) so the
 *                 two always agree. A guest's first task is "Mesurer mon niveau".
 *   Tes objectifs Baccalauréat / Préfac / Progresser
 *   Ton établissement  school + active learners + rank (real only); else
 *                 "Ajoute ton école"
 *   Tes matières  4 subject covers
 *   Recommandé pour toi  2 lessons (recommended.ts); one lesson = one row
 *   Dans l'Arène  one row (a live event when there is one)
 *   Ta progression  accuracy this week (+ change) and the targeted next
 *                 action: the diagnostic day's weak set or the weakest
 *                 chapter; mistakes to review when due.
 *
 * Removed with the pack: Explorer, Jeux rail, Mes cours list, the bottom bar.
 * Voice: "tu" (Ted, 2026-12-28). Covers: a curated course cover or the
 * IllustrationCover, never an auto frame from the recording.
 */
import React, { useEffect } from 'react';
import { View, Text, ScrollView, RefreshControl } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useScrollToTop, useIsFocused } from '@react-navigation/native';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { Flame } from 'lucide-react-native';
import { Fill, TextLink } from '../components/bd';
import { tabBarSpace } from '../navigation/tabBarSpace';
import { courseCoverFor } from '../utils/courseCovers';
import { withBoardCover, boardCropFor } from '../components/courses/BoardCover';
import useStore from '../contexts/store';
import { useCourses } from '../hooks/useData';
import { useStreak } from '../hooks/useStreak';
import { useAllProgress } from '../hooks/useProgress';
import { useLeaderboard, useCollectives } from '../hooks/useLeaderboard';
import { type ProgressMap } from '../utils/mastery';
import { gradeProfile, TRACK_COEFFICIENTS } from '../config/trackConfig';
import { useNextStepModel, sentenceCaseTitle } from '../components/NextStepCard';
import ReviewSession from '../components/ReviewSession';
import { computeNextStep } from '../utils/nextStep';
import { dueQuestionIds, dueExamQuestionIds, dueReviewCount as countDueReviews } from '../utils/review';
import { prepareExamReview, prepareSkillPractice, usePracticeRunner, currentLevelId } from '../hooks/usePracticeSessions';
import { useSkills } from '../services/skillStore';
import { weakestSkillsOf } from '../utils/skills';
import { chapterIndexOf, skillTitle } from '../utils/skillProgress';
import { TabParamList } from '../navigation/TabNavigator';
import { resetTabToRoot } from '../navigation/navHelpers';
import { useTheme, fonts } from '../theme/theme';
import { useContentContainerStyle } from '../components/ui/ContentContainer';
import ScreenHeader from '../components/ui/ScreenHeader';
import { tapLight } from '../utils/haptics';
import { completedByCourse as toCompletedByCourse } from '../components/journey/home/homeJourney';
import ClassPickerCard from '../components/home/ClassPickerCard';
import { railCourses, courseSubjectName, courseTitleWithoutLevel } from '../components/home/homeLayout';
import { READINESS_ROUTE, type WeakRow } from '../components/home/HomeSections';
import { recommendedLessons } from '../components/home/recommended';
import { readinessExamForGrade } from '../utils/examReadiness';
import { useMonBac } from '../hooks/useMonBac';
import { tileValue } from '../components/monbac/monBacView';
import FinalWeek from '../components/home/FinalWeek';
import SchoolPicker from '../components/SchoolPicker';
import { useChangeSchool } from '../hooks/useChangeSchool';
import { useStudyCalendar } from '../hooks/useStudyCalendar';
import { isDailyExamId, todayDailySize, localDateKey } from '../utils/dailyPractice';
import { practiceKindOf } from '../utils/similarQuestions';
import { maybeAskAfterFirstSession, maybeAskOnDiagnosticDay } from '../services/notificationService';
import { subjectDisplayName } from '../utils/examUtils';
import { useTrivia } from '../hooks/useTrivia';
import { rankTeams, teamStandingFor, normalizeName } from '../../../shared/leaderboardAgg';
import { displaySchoolName } from '../components/arena/schoolName';
import { displayCourseName } from '../utils/courseName';
import { spotlightCopy } from '../components/home/SpotlightCard';
import { useHomeSpotlight } from '../components/home/useHomeSpotlight';
import { useToday } from '../hooks/useToday';
import { workList } from '../utils/diagnosticSummary';
import { homeMoment, schoolRowFacts, moreLabel } from '../utils/homeDay';
import { useExamScope } from '../hooks/useAskedChapters';
import { gradeShortLabel, ordinal } from '../components/profile/gradeLabel';
import {
  ACC_GUTTER, AccSection, SearchBar, ResumeLesson, LineRow, RowArt, GoalTiles, SchoolCard, SubjectGrid, RecommendedGrid, ProgressCard,
  type GoalKey, type SubjectCell, type RecommendedCell,
} from '../components/home/AccueilSections';
import { homeTodayTask, weekAccuracy, greetingLine, schoolClassLine, weakRowMeta } from '../components/home/accueil';
import Icon from '../components/ui/Icon';

type Nav = BottomTabNavigationProp<TabParamList>;

/** A course's hand-picked cover (courseCovers + BoardCover's extra table), or []. */
export function curatedCoverUris(course: any): string[] {
  const cover = courseCoverFor(course);
  return withBoardCover(course, cover ? [cover] : []);
}
const GUTTER = ACC_GUTTER;

/** Tile labels on Home's subject grid: the long names shortened. */
const SHORT_SUBJECT: Record<string, string> = { 'Mathématiques': 'Maths', 'Philosophie': 'Philo', 'Informatique': 'Info', 'Histoire-Géo': 'Histoire', 'Histoire-Géographie': 'Histoire', 'Sciences sociales': 'Sc. sociales' };
export function shortSubjectName(name: string): string { return SHORT_SUBJECT[name] ?? name; }

/** A course section that could not load: said locally, with its own retry. */
function CourseFeedError({ onRetry, isCreole }: { onRetry: () => void; isCreole: boolean }) {
  const { colors } = useTheme();
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  return (
    <Fill>
      <View accessibilityLiveRegion="polite">
        <Text style={{ fontFamily: fonts.bold, fontSize: 15, lineHeight: 20, color: colors.ink }}>
          {t('Les cours n’ont pas pu se charger', 'Kou yo pa t ka chaje')}
        </Text>
        <View style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
          <TextLink label={t('Réessayer', 'Eseye ankò')} accessibilityLabel={t('Réessayer de charger les cours', 'Eseye chaje kou yo ankò')} onPress={onRetry} />
        </View>
      </View>
    </Fill>
  );
}

export default function DashboardScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { user, language, enrolledCourses, lastActivity, grade, gradeChosen, progress: lessonProgress, review, isAuthenticated, track } = useStore();
  const centerColumn = useContentContainerStyle('readable');
  const scrollRef = React.useRef<any>(null);
  useScrollToTop(scrollRef);
  const [reviewOpen, setReviewOpen] = React.useState(false);
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const nav = navigation as any;

  const { data: courses, isLoading, isError, refetch, isFetching } = useCourses();
  const { streak } = useStreak();
  const { progress: allProgress } = useAllProgress();
  const { myEntry, showingLastWeek, myRank } = useLeaderboard(25);
  const spotlight = useHomeSpotlight();
  const completedMap = React.useMemo(() => toCompletedByCourse(allProgress), [allProgress]);

  // ── Mistakes to review (quiz bank + past exams) ─────────────────────
  const dueIds = React.useMemo(() => dueQuestionIds(review), [review]);
  const dueExamIds = React.useMemo(() => dueExamQuestionIds(review), [review]);
  const dueReviewCount = React.useMemo(() => countDueReviews(review), [review]);
  const examReview = usePracticeRunner();
  const openReview = () => {
    if (dueIds.length > 0 || dueExamIds.length === 0) { setReviewOpen(true); return; }
    void examReview.run(prepareExamReview, (examId) => nav.navigate('Exams', {
      screen: 'ExamTake', initial: false,
      params: { level: currentLevelId(), examId, autostart: true, feedbackMode: 'immediate', paperName: t('Mes erreurs', 'Erè mwen yo') },
    }));
  };

  // ── The next lesson / paper (utils/nextStep) ────────────────────────
  const nextStep = React.useMemo(
    () => computeNextStep({
      courses, enrolledCourses, progress: lessonProgress as ProgressMap, lastActivity, dueReviewCount,
      now: Date.now(), grade, gradeChosen, completedByCourse: completedMap,
    }),
    [courses, enrolledCourses, lessonProgress, lastActivity, dueReviewCount, grade, gradeChosen, completedMap],
  );
  const nextModel = useNextStepModel(nextStep, { onOpenReview: () => setReviewOpen(true), reviewDue: 0 });
  const lessonTarget = nextModel.lessonTarget;
  const lessonCourse = React.useMemo(
    () => (lessonTarget && courses ? courses.find((x: any) => x.id === lessonTarget.courseId) ?? null : null),
    [lessonTarget, courses],
  );
  // The course's curated cover only (P4 R1): an auto frame from the recording
  // (white board, the recorder's colour picker) never leads; without a
  // curated cover the row draws the subject's IllustrationCover.
  const lessonThumbs = React.useMemo(() => (lessonCourse ? curatedCoverUris(lessonCourse) : []), [lessonCourse]);

  const rail = React.useMemo(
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
  const coursesPending = !courses && isLoading;
  const coursesFailed = !courses && isError;
  const isNew = !grade;

  const goCourse = (course: any, lessonId?: string) => nav.navigate('Courses', {
    screen: 'CourseDetail', initial: false,
    params: { courseId: course.id, courseName: course.name, autoplay: true, ...(lessonId ? { lessonId } : {}) },
  });
  // "Tout voir" lands on the course LIST ROOT (navHelpers: RN7 navigate pushes).
  const goCourseList = () => resetTabToRoot(navigation, 'Courses', 'CourseList', { resetAt: Date.now() });

  // ── Today (Mon plan's selector) ──────────────────────────────────────
  const cal = useStudyCalendar();
  const today = useToday(cal);
  const tk = today.today?.kind ?? null;
  const homeFocused = useIsFocused();
  useEffect(() => {
    if (!homeFocused || !cal.daily.done) return undefined;
    const id = setTimeout(() => { maybeAskAfterFirstSession().catch(() => {}); }, 600);
    return () => clearTimeout(id);
  }, [homeFocused, cal.daily.done]);
  const diagAskedRef = React.useRef(false);
  useEffect(() => {
    if (!homeFocused || tk !== 'weak-set' || diagAskedRef.current) return undefined;
    const id = setTimeout(() => { diagAskedRef.current = true; maybeAskOnDiagnosticDay().catch(() => {}); }, 600);
    return () => clearTimeout(id);
  }, [homeFocused, tk]);

  const diagnosticToday = tk === 'diagnostic' || tk === 'diagnostic-resume';
  const guestPlan = !isAuthenticated && !!tk && !diagnosticToday;
  const todayItem = cal.todayItem;
  const todayDone = todayItem ? cal.isDone(todayItem.date) : false;
  const dailyRun = cal.daily.done as { correct: number; total: number } | null | undefined;
  // The SAME item and title as Mon plan's "Aujourd'hui" row (components/home/accueil).
  const task = homeTodayTask({
    item: todayItem, done: todayDone,
    result: dailyRun && dailyRun.total > 0 ? { correct: dailyRun.correct, total: dailyRun.total } : null,
    size: todayDailySize(cal.daily), t, nameOf: subjectDisplayName, is9e: cal.anchor.kind === '9e',
  });
  const showTask = !diagnosticToday && !!task && (isAuthenticated || guestPlan);
  const openPlan = () => { tapLight(); nav.navigate('StudyPlan'); };
  // Mon plan's Commencer, verbatim: cal.targetFor(today's item).
  const [planBusy, setPlanBusy] = React.useState(false);
  const startPlanItem = async () => {
    if (!todayItem || planBusy) return;
    tapLight();
    setPlanBusy(true);
    try {
      const target = await cal.targetFor(todayItem, t('Entraînement du jour', 'Antrènman jodi a'));
      if (target) nav.navigate('Exams', { screen: target.screen, params: target.params, initial: false });
    } finally {
      setPlanBusy(false);
    }
  };
  const startToday = () => { tapLight(); void today.start(navigation, { inExamsStack: false }); };

  // A paper left mid-run (never the diagnostic: useToday owns it).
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
      default: return single || t('Mon examen', 'Egzamen mwen');
    }
  })();

  // ── À travailler (diagnostic + skill model), for the next action ────
  const uid = user?.uid ?? null;
  const skillMap = useSkills(uid);
  const work = React.useMemo(() => workList(today.summary, skillMap), [today.summary, skillMap]);
  const chapterIdx = React.useMemo(() => chapterIndexOf(courses), [courses]);
  const inExamScope = useExamScope();
  const weakRows: WeakRow[] = React.useMemo(() => {
    const scoped = work.work.filter((w) => inExamScope({ chapterId: w.chapterId, subject: w.subject }));
    if (scoped.length) {
      return scoped.map((w) => {
        const named = skillTitle({ skillId: w.skillId, chapterId: w.chapterId, subject: w.subject }, chapterIdx, isCreole);
        return {
          key: w.skillId,
          title: (w.kind === 'chapter' && w.label && (!named || named === w.subject) ? w.label : named) || w.label || w.skillId,
          subject: w.subject, state: w.state === 'new' ? 'weak' : w.state,
          pct: w.total ? Math.round((w.correct / w.total) * 100) : null, chapterId: w.chapterId, correct: w.correct, n: w.total,
        } as WeakRow;
      });
    }
    return weakestSkillsOf(skillMap, 6).filter((w) => inExamScope({ chapterId: w.chapterId, subject: w.subject })).slice(0, 2).map((w) => ({
      key: w.skillId, title: skillTitle(w, chapterIdx, isCreole), subject: w.subject, state: w.state, pct: w.pct,
      chapterId: w.chapterId, correct: (skillMap as any)?.[w.skillId]?.correct ?? 0, n: w.answered,
    } as WeakRow));
  }, [work, skillMap, chapterIdx, isCreole, inExamScope]);
  const skillRun = usePracticeRunner();
  const [skillBusy, setSkillBusy] = React.useState<string | null>(null);
  const openWeak = (row: { key: string; chapterId?: string | null; subject?: string | null; title: string }) => {
    tapLight();
    if (skillRun.busy) return;
    setSkillBusy(row.key);
    void skillRun.run(
      () => prepareSkillPractice({ chapterId: row.chapterId ?? undefined, subject: row.subject ?? undefined, title: row.title } as any),
      (examId) => nav.navigate('Exams', {
        screen: 'ExamTake', initial: false,
        params: { level: currentLevelId(), examId, autostart: true, feedbackMode: 'immediate', paperName: row.title },
      }),
    ).finally(() => setSkillBusy(null));
  };
  const weakStart = today.today?.start.action === 'weak-set' ? today.today.start : null;
  const accuracy = React.useMemo(() => weekAccuracy(skillMap as any, Date.now()), [skillMap]);

  // ── Final week (the countdown + most-asked chapters) ────────────────
  const monBac = useMonBac();
  const momentDays = monBac.standing.daysLeft ?? cal.daysLeft;
  const moment = homeMoment({
    todayKind: todayItem?.kind ?? null,
    todayDone: !!((cal as any).doneDates ?? {})[localDateKey()],
    dailyDone: !!cal.daily.done,
    daysLeft: momentDays,
  });
  const finalWeek = moment === 'final-week' && momentDays != null && monBac.exam.own;

  // ── Header facts ─────────────────────────────────────────────────────
  const firstName = isAuthenticated ? String(user?.name || user?.displayName || '').trim().split(/\s+/)[0] || '' : '';
  const streakDays = streak?.currentStreak ?? 0;
  const rank = myEntry && !showingLastWeek && myRank ? Number(myRank) : null;
  const { profile: triviaProfile, isLoading: triviaLoading } = useTrivia();
  const { groups: schoolWeek } = useCollectives('school', 'week', !!uid);
  const mySchool: string | null = uid
    ? (((triviaProfile as any)?.leaderboard?.school || (myEntry as any)?.school || null) as string | null)
    : null;
  const schoolLine = schoolClassLine(mySchool ? displaySchoolName(mySchool) : null, gradeShortLabel(grade, isCreole));
  const school = React.useMemo(() => {
    if (!mySchool) return null;
    const mine = teamStandingFor(rankTeams(schoolWeek ?? []), mySchool);
    const group = (schoolWeek ?? []).find((g: any) => g.key === normalizeName(mySchool));
    // Learners and rank only past the "≥ 3 active this week" gate (homeDay).
    const facts = schoolRowFacts({ school: mySchool, members: group ? Number(group.members) : null, rank: mine?.qualified ? mine.rank : null });
    return { name: displaySchoolName(mySchool), members: facts?.members ?? null, rank: facts?.rank ?? null };
  }, [mySchool, schoolWeek]);
  const askSchool = !mySchool && !(uid && triviaLoading);
  const [schoolPickerOpen, setSchoolPickerOpen] = React.useState(false);
  const { choose: chooseSchool, saving: savingSchool } = useChangeSchool(mySchool);
  const toggleAuthModal = useStore((s) => s.toggleAuthModal);
  const setActiveTab = useStore((s) => s.setActiveTab);
  const openSignIn = () => { tapLight(); setActiveTab('signin'); toggleAuthModal(); };
  // Mon école is a tab (P4 nav).
  const openSchool = () => { tapLight(); nav.navigate('School'); };

  // ── Tes objectifs ────────────────────────────────────────────────────
  const readinessExam = readinessExamForGrade(grade);
  const examLevel = grade ? gradeProfile(grade).examLevel : null;
  const goalActive: GoalKey | null = !grade ? null : examLevel === 'baccalaureat' || examLevel === '9eme_af' ? 'bac' : examLevel === 'universite' ? 'prefac' : 'progress';
  const goals: { key: GoalKey; label: string }[] = [
    { key: 'bac', label: examLevel === '9eme_af' ? t('9e AF', '9yèm AF') : t('Baccalauréat', 'Bakaloreya') },
    { key: 'prefac', label: t('Préfac', 'Prefak') },
    { key: 'progress', label: t('Progresser', 'Pwogrese') },
  ];
  const openGoal = (key: GoalKey) => {
    tapLight();
    if (key === 'bac') resetTabToRoot(navigation, 'Exams', 'ExamLanding');
    else if (key === 'prefac') nav.navigate('Exams', { screen: 'ExamBrowser', initial: false, params: { level: 'university' } });
    else if (readinessExam) nav.navigate('Exams', { screen: READINESS_ROUTE, initial: false });
    else nav.navigate('Profile');
  };

  // ── Mes matières: the exam's subjects, else the class's courses ─────
  const subjectItems: SubjectCell[] = React.useMemo(() => {
    if (monBac.subjects.length) {
      return monBac.subjects.map((s) => {
        const v = tileValue(s, 'readiness', t);
        return {
          key: s.subject, subject: s.subject, name: shortSubjectName(subjectDisplayName(s.subject)), spoken: v?.spoken ?? null,
          onPress: () => { tapLight(); nav.navigate('Exams', { screen: 'SubjectReadiness', params: { subject: s.subject }, initial: false }); },
        };
      });
    }
    return rail.map((r) => ({
      key: String(r.course.id), subject: r.course,
      name: shortSubjectName(courseSubjectName(r.course) ?? courseTitleWithoutLevel(displayCourseName(r.course.name))),
      onPress: () => { tapLight(); goCourse(r.course); },
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [monBac.subjects, rail, isCreole]);
  const openSubjectsAll = () => { tapLight(); if (monBac.subjects.length) resetTabToRoot(navigation, 'Exams', 'ExamLanding'); else goCourseList(); };

  // ── Recommandé (weak chapters first, then the rail's next lessons) ──
  const heroLessonId = lessonTarget?.lessonId ?? null;
  const recommended: RecommendedCell[] = React.useMemo(() => {
    const recs = recommendedLessons({
      courses, weakChapterIds: weakRows.map((r) => r.chapterId), chapterIndex: chapterIdx as any,
      railCourseIds: rail.map((r) => String(r.course.id)), completedByCourse: completedMap,
      mastery: lessonProgress as ProgressMap, skipLessonId: heroLessonId,
    });
    return recs.map(({ ref }) => {
      const c = ref.course;
      const subject = courseSubjectName(c) ?? courseTitleWithoutLevel(displayCourseName(c?.name ?? ''));
      const mins = typeof ref.lesson?.duration === 'number' && ref.lesson.duration > 0 ? `${Math.round(ref.lesson.duration)} min` : null;
      return {
        key: String(ref.lesson.id),
        title: sentenceCaseTitle(String(ref.lesson?.title ?? '').trim()) || subject,
        meta: [subject, mins].filter(Boolean).join(' / ') || null,
        uris: curatedCoverUris(c),
        crop: boardCropFor(c), subject: c, duration: mins,
        onPress: () => { tapLight(); goCourse(c, ref.lesson.id); },
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courses, weakRows, chapterIdx, rail, completedMap, lessonProgress, heroLessonId]);

  // ── Reprendre ────────────────────────────────────────────────────────
  // The lesson in progress; with none, the next recommended lesson leads
  // (and leaves the Recommandé pair).
  const lessonRow = lessonTarget ? {
    uris: lessonThumbs, crop: lessonCourse ? boardCropFor(lessonCourse) : 0, subject: lessonCourse ?? lessonTarget.courseName,
    subjectName: lessonCourse ? (courseSubjectName(lessonCourse) ?? null) : null,
    title: sentenceCaseTitle(nextModel.title || lessonTarget.lessonTitle),
    meta: nextModel.remainingMin != null ? t(`${nextModel.remainingMin} min restantes`, `${nextModel.remainingMin} min ki rete`) : null,
    pct: nextModel.watchPct, duration: nextModel.lessonDuration ? `${nextModel.lessonDuration} min` : null,
    onPress: nextModel.press,
  } : null;
  const fallbackRec = !lessonRow && !examStep ? recommended[0] ?? null : null;
  const recShown = fallbackRec ? recommended.slice(1, 3) : recommended.slice(0, 2);
  const taskTile = (() => {
    if (!task) return <RowArt name="plan" />;
    if (task.kind === 'practice' && todayItem?.subject) return <RowArt subject={todayItem.subject} />;
    if (task.kind === 'mock' || task.kind === 'bacBlanc') return <RowArt name="bac" />;
    return <RowArt name="plan" />;
  })();
  const reprendreRows: React.ReactNode[] = [];
  if (examStep) {
    const p = nextModel.examProgress;
    reprendreRows.push(
      <LineRow key="exam" tile={<RowArt name="revision" />} title={resumeTitle}
        meta={p ? t(`Question ${Math.min(p.done + 1, p.total)} sur ${p.total}`, `Kesyon ${Math.min(p.done + 1, p.total)} sou ${p.total}`) : null}
        pct={p && p.total > 0 ? Math.round((p.done / p.total) * 100) : null} onPress={nextModel.press} />,
    );
  }
  if (diagnosticToday && today.today) {
    reprendreRows.push(
      <LineRow key="diag" tile={<RowArt name="progress" />} title={today.today.title} meta={today.today.meta}
        busy={today.busy} onPress={startToday} />,
    );
  } else if (showTask && task) {
    reprendreRows.push(
      <LineRow key="task" tile={taskTile} title={task.title} meta={task.meta}
        accessibilityLabel={[t('Aujourd’hui', 'Jodi a'), task.title, task.meta].filter(Boolean).join(', ')}
        busy={planBusy} onPress={task.done || task.kind === 'rest' ? openPlan : startPlanItem} />,
    );
  }
  const hasReprendre = !!lessonRow || !!fallbackRec || reprendreRows.length > 0 || coursesPending || coursesFailed;

  // ── Ta progression: the next action ──────────────────────────────────
  const nextAction = weakStart ? {
    key: 'weak-set', title: weakStart.title, meta: t(`${weakStart.count} questions ciblées`, `${weakStart.count} kesyon sible`),
    subject: weakStart.subject ?? null, busy: today.busy, onPress: startToday,
  } : weakRows[0] ? {
    key: weakRows[0].key, title: weakRows[0].title, meta: weakRowMeta(weakRows[0], t, subjectDisplayName),
    subject: weakRows[0].subject ?? null, busy: skillBusy === weakRows[0].key, onPress: () => openWeak(weakRows[0]),
  } : null;
  const reviewDue = nextStep?.kind === 'review' ? nextStep.dueCount : dueReviewCount;
  const progressRows: React.ReactNode[] = [];
  if (nextAction) {
    progressRows.push(
      <LineRow key="next" tile={nextAction.subject ? <RowArt subject={nextAction.subject} /> : <RowArt name="progress" />}
        title={nextAction.title} meta={nextAction.meta} busy={nextAction.busy} onPress={nextAction.onPress} />,
    );
  }
  if (reviewDue > 0) {
    progressRows.push(
      <LineRow key="review" tile={<RowArt name="revision" />} title={t('Mes erreurs', 'Erè mwen yo')}
        meta={reviewDue === 1 ? t('1 question à revoir', '1 kesyon pou revize') : t(`${reviewDue} questions à revoir`, `${reviewDue} kesyon pou revize`)}
        onPress={() => { tapLight(); openReview(); }} />,
    );
  }

  // ── Dans l'Arène ─────────────────────────────────────────────────────
  const spot = spotlight ? spotlightCopy(spotlight, t) : null;
  const myRankLine = rank ? t(`Tu es ${ordinal(rank, false)} cette semaine`, `Ou se ${ordinal(rank, true)} semèn sa a`) : null;
  const arena = spot ? {
    title: spot.eyebrow, meta: spot.pill, onPress: () => { tapLight(); nav.navigate(spot.target.screen, spot.target.params); },
  } : school?.rank ? {
    title: t(`Ton école est ${ordinal(school.rank, false)}`, `Lekòl ou se ${ordinal(school.rank, true)}`),
    meta: myRankLine, onPress: () => { tapLight(); nav.navigate('Trivia'); },
  } : {
    title: t('Partie rapide', 'Pati rapid'), meta: myRankLine, onPress: () => { tapLight(); nav.navigate('ArenaQuick'); },
  };

  const lastOf = (rows: React.ReactNode[]) => rows.map((r, i) => (i === rows.length - 1 && React.isValidElement(r) ? React.cloneElement(r as React.ReactElement<any>, { last: true }) : r));

  return (
    <SafeAreaView className="flex-1" style={{ backgroundColor: colors.bg }} edges={['top']}>
      <ScrollView
        ref={scrollRef}
        style={{ backgroundColor: colors.bg }}
        className="flex-1"
        contentContainerStyle={[{ paddingBottom: tabBarSpace(insets.bottom) + 16 }, centerColumn]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={isFetching} onRefresh={refetch} tintColor={colors.azure} colors={[colors.azure]} />}
      >
        <ScreenHeader
          wordmark
          // A guest gets one sign-in affordance (the link), not link + avatar.
          showAvatar={isAuthenticated}
          // The streak shows once there is one (a flame beside "0" is noise).
          right={uid && streakDays > 0 ? (
            <View accessible accessibilityLabel={streakDays === 1 ? t('Série : 1 jour', 'Seri : 1 jou') : t(`Série : ${streakDays} jours`, `Seri : ${streakDays} jou`)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 3, height: 44, paddingHorizontal: 4 }}>
              <Icon as={Flame} size="md" color={colors.ink} />
              <Text maxFontSizeMultiplier={1.2} style={{ fontFamily: fonts.medium, fontSize: 15, color: colors.ink, fontVariant: ['tabular-nums'] }}>{streakDays}</Text>
            </View>
          ) : !isAuthenticated ? (
            <TextLink small label={t('Se connecter', 'Konekte')} onPress={openSignIn} />
          ) : null}
        >
          <Text accessibilityRole="header" maxFontSizeMultiplier={1.3}
            style={{ marginTop: 16, fontFamily: fonts.heading, fontSize: 28, lineHeight: 34, letterSpacing: -0.8, color: colors.ink }}>
            {greetingLine(firstName, t)}
          </Text>
          {schoolLine ? (
            <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, marginTop: 2 }}>{schoolLine}</Text>
          ) : null}
          <SearchBar label={t('Que veux-tu apprendre ?', 'Kisa ou vle aprann ?')} onPress={() => { tapLight(); navigation.getParent()?.navigate('Search' as never); }} />
        </ScreenHeader>

        <View style={{ paddingHorizontal: GUTTER }}>
          {finalWeek ? (
            <View style={{ marginTop: 24 }}>
              <FinalWeek daysLeft={momentDays as number} busyKey={skillBusy} onOpen={(r) => openWeak({ key: r.chapterId, title: r.title, subject: r.subject, chapterId: r.chapterId })} t={t} />
            </View>
          ) : null}

          {isNew ? <View style={{ marginTop: 24 }}><ClassPickerCard /></View> : null}

          {hasReprendre ? (
            <AccSection title={t('Reprendre', 'Kontinye')}
              action={showTask ? t('Mon plan', 'Plan mwen') : t('Tout voir', 'Wè tout')}
              onAction={showTask ? openPlan : () => { tapLight(); goCourseList(); }}>
              {lessonRow ? (
                <ResumeLesson {...lessonRow} accessibilityLabel={[t('Reprendre', 'Kontinye'), lessonRow.title, lessonRow.subjectName, lessonRow.meta].filter(Boolean).join(', ')} />
              ) : fallbackRec ? (
                <ResumeLesson uris={fallbackRec.uris} crop={fallbackRec.crop} subject={fallbackRec.subject}
                  subjectName={courseSubjectName(fallbackRec.subject) ?? null} title={fallbackRec.title}
                  meta={null} pct={null} duration={fallbackRec.duration ?? null} onPress={fallbackRec.onPress}
                  accessibilityLabel={[t('Commencer', 'Kòmanse'), fallbackRec.title, fallbackRec.meta].filter(Boolean).join(', ')} />
              ) : coursesPending ? (
                <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                  <View style={{ width: 128, height: 72, borderRadius: 10, backgroundColor: colors.surface }} />
                  <View style={{ flex: 1, gap: 8 }}>
                    <View style={{ height: 14, width: '70%', borderRadius: 4, backgroundColor: colors.surface }} />
                    <View style={{ height: 12, width: '40%', borderRadius: 4, backgroundColor: colors.surface }} />
                  </View>
                </View>
              ) : coursesFailed ? (
                <CourseFeedError onRetry={() => refetch()} isCreole={isCreole} />
              ) : null}
              {reprendreRows.length ? (
                <View style={{ marginTop: lessonRow || fallbackRec || coursesPending || coursesFailed ? 8 : 0 }}>{lastOf(reprendreRows)}</View>
              ) : null}
            </AccSection>
          ) : null}

          <AccSection title={t('Tes objectifs', 'Objektif ou yo')}>
            <GoalTiles items={goals} active={goalActive} onOpen={openGoal} />
          </AccSection>

          {school ? (
            <AccSection title={t('Ton établissement', 'Lekòl ou')} action={t('Mon école', 'Lekòl mwen')} onAction={openSchool}>
              <SchoolCard name={school.name} members={school.members} rank={school.rank} onPress={openSchool} t={t} />
            </AccSection>
          ) : null}

          {subjectItems.length ? (
            <AccSection title={t('Tes matières', 'Matyè ou yo')} action={t('Tout voir', 'Wè tout')} onAction={openSubjectsAll}>
              <SubjectGrid items={subjectItems} />
            </AccSection>
          ) : null}

          {recShown.length ? (
            <AccSection title={t('Recommandé pour toi', 'Rekòmande pou ou')}>
              <RecommendedGrid items={recShown} />
            </AccSection>
          ) : null}

          {/* No school yet: an optional offer, placed after the learning
              sections so it never becomes the page's focal point (handoff
              brief: "optional school selection, not a blocked homepage"). */}
          {!school && askSchool ? (
            <AccSection title={t('Ton établissement', 'Lekòl ou')}>
              <LineRow last tile={<RowArt name="school" />} title={t('Ajoute ton école', 'Ajoute lekòl ou')}
                meta={t('Pour la représenter dans l’Arène', 'Pou reprezante l nan Arèn nan')}
                onPress={() => { tapLight(); if (!uid) openSignIn(); else if (!savingSchool) setSchoolPickerOpen(true); }} />
            </AccSection>
          ) : null}

          <AccSection title={t('Dans l’Arène', 'Nan Arèn nan')}>
            <LineRow last tile={<RowArt name="arena" />} title={arena.title} meta={arena.meta} onPress={arena.onPress} />
          </AccSection>

          {accuracy || progressRows.length ? (
            <AccSection title={t('Ta progression', 'Pwogrè ou')}>
              {accuracy ? <ProgressCard pct={accuracy.pct} delta={accuracy.delta} t={t} /> : null}
              {progressRows.length ? <View style={{ marginTop: accuracy ? 4 : 0 }}>{lastOf(progressRows)}</View> : null}
            </AccSection>
          ) : null}
        </View>
      </ScrollView>

      <SchoolPicker visible={schoolPickerOpen} onSelect={(sc) => chooseSchool(sc.name)} onClose={() => setSchoolPickerOpen(false)} />
      <ReviewSession visible={reviewOpen} onClose={() => setReviewOpen(false)} isCreole={isCreole} />
    </SafeAreaView>
  );
}
