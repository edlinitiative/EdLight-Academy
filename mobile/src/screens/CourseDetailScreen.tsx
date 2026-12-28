import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { CORNER } from '../theme/theme';
import { View, Text, ScrollView, Share, StyleSheet } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ChevronDown, ChevronUp, ChevronRight, Share2, BookX, Layers, ListChecks, Clock, Play, ArrowRight, PencilLine, Flag } from 'lucide-react-native';
import { useCourses, useAppData } from '../hooks/useData';
import useStore from '../contexts/store';
import { ErrorState, EmptyState, SkeletonGroup, Skeleton, SkeletonHeader, SkeletonRows } from '../components/StateViews';
import SubjectIcon, { useSubjectLikeAccent } from '../components/ui/SubjectIcon';
import LessonPractice from '../components/LessonPractice';
import CourseInstructorCard from '../components/CourseInstructorCard';
import ChapterTest from '../components/ChapterTest';
import PressableScale from '../components/ui/PressableScale';
import {
  Fill, PageTitle, BackLink, SECTION_GAP,
} from '../components/bd';
import { tabBarSpace } from '../navigation/tabBarSpace';
import { StatNumber, MiniBar, SectionTitle, ValueRow, ActionBar, actionBarSpace, IconButton, META_SEP, metaLine } from '../components/bd';
import BoardCover, { boardCropFor, withBoardCover } from '../components/courses/BoardCover';
import { courseVideoThumbs } from '../utils/videoThumb';
import {
  summarize, lessonMastery, masteryNextStep,
  courseLessonIds, chapterTestReady, type ProgressMap,
} from '../utils/mastery';
import PracticeSpotlight from '../components/PracticeSpotlight';
import LessonComments from '../components/LessonComments';
import LessonCompletionPanel from '../components/journey/lesson/LessonCompletionPanel';
import LessonPlayer from '../components/journey/lesson/LessonPlayer';
import ChapterOutline from '../components/journey/lesson/ChapterOutline';
import SkillStatus from '../components/ui/SkillStatus';
import { useSkills } from '../services/skillStore';
import { chapterSkill, chapterIdOfUnit } from '../utils/skillProgress';
import { skillStateLabel, type SkillState } from '../utils/skills';
import { useLessonCompletion } from '../components/journey/lesson/useLessonCompletion';
import { useOffline } from '../components/journey/lesson/useOnline';
import { chapterPractice } from '../components/journey/lesson/chapterPractice';
import {
  courseStartTarget, locateLesson, summarizeLessons, evidenceLine, lessonEvidence,
} from '../components/journey/home/homeJourney';
import {
  chapterMeta, formatMinutes, lessonMinutes, positionInChapter,
} from '../components/courses/courseOutline';
import { completeLessonDurably } from '../services/writeOutbox';
import { evidenceLabel, trackJourney } from '../utils/learningJourney';
import { success as hapticSuccess } from '../utils/haptics';
import { displayCourseName } from '../utils/courseName';
import { CoursesParamList } from '../navigation/CoursesNavigator';
import { useTheme, courseTint } from '../theme/theme';
import { useContentContainerStyle } from '../components/ui/ContentContainer';
import { useBacCounts, prepareChapterBac, BAC_MIN } from '../components/courses/auBac';
import { usePracticeRunner } from '../hooks/usePracticeSessions';

type Route = RouteProp<CoursesParamList, 'CourseDetail'>;
type Nav = NativeStackNavigationProp<CoursesParamList, 'CourseDetail'>;

export type DescriptionTopic = { label: string; detail?: string };
export type ParsedDescription = { intro: string; topics: DescriptionTopic[] };

// Course descriptions share one shape: a lead sentence, then an enumeration
// clause ("Vous y étudierez A, B (b1, b2), ainsi que C.") listing the topics.
// Rendered raw that is a six-line grey block nobody reads, so it gets split
// into a short intro + a scannable topic list.
const ENUMERATION_MARKERS = [
  /vous\s+y\s+(?:étudierez|apprendrez|découvrirez|verrez)\s*/i,
  /vous\s+(?:étudierez|apprendrez|découvrirez|verrez)\s*/i,
  /(?:w\s+ap|ou\s+pral)\s+(?:etidye|aprann|dekouvri)\s*/i,
  /au\s+programme\s*:\s*/i,
];

/** Split on commas that sit outside parentheses, so "(masse, volume)" stays whole. */
function splitTopLevel(clause: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (const ch of clause) {
    if (ch === '(') depth += 1;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    if (ch === ',' && depth === 0) {
      parts.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  parts.push(current);
  return parts;
}

function toTopic(raw: string): DescriptionTopic | null {
  const cleaned = raw
    .trim()
    // Connectors that only glue the enumeration together.
    .replace(/^(?:ainsi\s+qu[e']|et\s+enfin|puis|enfin|et)\s+/i, '')
    .replace(/^(?:epi|ansanm\s+ak|ak)\s+/i, '')
    .replace(/[.;]+$/, '')
    .trim();
  if (!cleaned) return null;
  // Parenthetical examples become a quieter second line under the topic.
  const withDetail = cleaned.match(/^(.*?)\s*\(([^()]*)\)$/);
  const label = (withDetail?.[1] ?? cleaned).trim();
  const detail = withDetail?.[2]?.trim();
  if (!label) return null;
  return {
    label: label.charAt(0).toUpperCase() + label.slice(1),
    ...(detail ? { detail } : {}),
  };
}

/**
 * Pure parser: returns the lead sentence plus the enumerated topics. Degrades
 * to `{ intro: <whole text>, topics: [] }` — i.e. the old plain paragraph —
 * whenever the shape isn't recognised (no clause, a single item, or prose-long
 * items), and to empty strings for missing/blank input so nothing renders.
 */
export function parseCourseDescription(raw?: string | null): ParsedDescription {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text) return { intro: '', topics: [] };

  let markerStart = -1;
  let markerEnd = -1;
  for (const marker of ENUMERATION_MARKERS) {
    const m = text.match(marker);
    if (m?.index != null) {
      markerStart = m.index;
      markerEnd = m.index + m[0].length;
      break;
    }
  }
  if (markerStart < 0) return { intro: text, topics: [] };

  const clause = text.slice(markerEnd).trim();
  // A single item is not a list — keep the paragraph instead of a lonely bullet.
  if (!clause.includes(',')) return { intro: text, topics: [] };

  const topics = splitTopLevel(clause)
    .map(toTopic)
    .filter((topic): topic is DescriptionTopic => topic != null);
  // Very long items mean this is prose that merely contains commas.
  const looksLikeProse = topics.some((topic) => topic.label.length > 90);
  if (topics.length < 2 || looksLikeProse) return { intro: text, topics: [] };

  const intro = text.slice(0, markerStart).trim();
  return { intro, topics };
}

/**
 * One chapter of the course plan (Boards, web course page): a hairline row
 * with the chapter number, its title, "5 leçons / 52 min" (or the chapter's
 * evidence once started), a thin bar once started, and a chevron that flips
 * when open. Open, it lists the lessons (ChapterOutline) and closes on the
 * chapter test.
 */
function ChapterCard({
  unit, index, progress, currentId, defaultOpen, onLessonPress, onChapterTest, isCreole, onLayoutY, skill, bac, testAlwaysOpen, accent,
}: {
  /** The course subject's quiet accent, for the chapter's progress bar only. */
  accent?: string;
  /** Bac-review class (NS IV): the chapter test is open from the start (test first). */
  testAlwaysOpen?: boolean;
  unit: any;
  /** The chapter's skill state (skill model), once the student has answered in it. */
  skill?: { state: SkillState; pct: number | null } | null;
  index: number;
  progress: ProgressMap;
  currentId: string | null;
  defaultOpen: boolean;
  onLessonPress: (lesson: any) => void;
  onChapterTest: (unit: any) => void;
  isCreole: boolean;
  onLayoutY?: (y: number) => void;
  /** The chapter's "Au Bac" row (tagged Bac questions), when it has enough. */
  bac?: { count: number; onPress: () => void; busy?: boolean } | null;
}) {
  const { colors, fonts } = useTheme();
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const lessons: any[] = useMemo(
    () => (Array.isArray(unit?.lessons) ? unit.lessons.filter((l: any) => l?.id) : []),
    [unit?.lessons],
  );
  const holdsCurrent = !!currentId && lessons.some((l) => l.id === currentId);
  const [open, setOpen] = useState(defaultOpen || holdsCurrent);
  // Only ever opens on a transition: a chapter the student closed stays closed.
  useEffect(() => { if (defaultOpen) setOpen(true); }, [defaultOpen]);

  const ids = useMemo(() => lessons.map((l) => l.id), [lessons]);
  const summary = useMemo(() => summarize(ids, progress), [ids, progress]);
  const evidence = useMemo(() => summarizeLessons(ids, progress), [ids, progress]);
  const minutes = useMemo(() => {
    let sum = 0; let known = false;
    for (const l of lessons) { const m = lessonMinutes(l); if (m != null) { sum += m; known = true; } }
    return known ? sum : null;
  }, [lessons]);
  const started = evidence.completed + evidence.practised > 0;
  // The test is worth offering once anything in the chapter is solid.
  // NS IV revises for the Bac: test-first, so its tests are never locked.
  const testReady = !!testAlwaysOpen || chapterTestReady(summary);
  const meta = started ? evidenceLine(evidence, isCreole) : chapterMeta({ lessonCount: lessons.length, minutes }, isCreole);

  const pct = evidence.total > 0 ? Math.round((evidence.completed / evidence.total) * 100) : 0;
  // Watched but never tested (no answer in the chapter yet): one quiet
  // "À tester" line to the chapter test, else to the chapter's Au Bac set.
  const toTest = evidence.completed > 0 && !skill && (testReady || !!bac)
    ? (testReady ? () => onChapterTest(unit) : bac!.onPress)
    : null;

  return (
    <View
      onLayout={onLayoutY ? (e) => onLayoutY(e.nativeEvent.layout.y) : undefined}
      // R6: no rule between chapters; an open chapter keeps 12pt under its list.
      style={open ? { paddingBottom: 12 } : undefined}
    >
      <PressableScale
        onPress={() => setOpen((v) => !v)}
        pressedScale={0.995}
        haptic={false}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${t('Chapitre', 'Chapit')} ${index + 1}, ${unit.title}. ${meta}${skill ? `. ${skillStateLabel(skill.state, isCreole)}${skill.pct != null ? `, ${skill.pct} %` : ''}` : ''}`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 16, paddingBottom: 12, minHeight: 68 }}
      >
        {/* 32pt number column (title on the 32 edge, same as the lesson rows).
            r11: 15 regular tabular, like the lesson numerals under it. */}
        <Text style={{ width: 32, marginRight: -12, alignSelf: 'flex-start', paddingTop: 1, fontFamily: fonts.heading, fontSize: 15, lineHeight: 22, color: started ? colors.azure : colors.muted, fontVariant: ['tabular-nums'] }}>
          {index + 1}
        </Text>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, letterSpacing: -0.2, color: colors.ink }}>{unit.title}</Text>
          {/* R4: the chapter's state (dot + label) once answered in; else its size. */}
          {skill ? (
            <SkillStatus state={skill.state} pct={skill.pct} isCreole={isCreole} size={15} style={{ marginTop: 2 }} />
          ) : (
            <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted, marginTop: 1, fontVariant: ['tabular-nums'] }}>
              {chapterMeta({ lessonCount: lessons.length, minutes }, isCreole)}
            </Text>
          )}
        </View>
        {/* Direction A: the chapter's numbers on the right once started. */}
        {started ? (
          <View style={{ alignItems: 'flex-end', width: 56 }}>
            <StatNumber value={evidence.completed} unit={`/${evidence.total}`} unitSize={13} size={15} />
            <MiniBar value={pct} width={56} color={accent} style={{ marginTop: 5 }} />
          </View>
        ) : null}
        {open
          ? <ChevronUp color={colors.faint} size={18} strokeWidth={2} />
          : <ChevronDown color={colors.faint} size={18} strokeWidth={2} />}
      </PressableScale>

      {toTest ? (
        <PressableScale
          onPress={toTest}
          pressedScale={0.99}
          haptic={false}
          accessibilityRole="button"
          accessibilityLabel={testReady
            ? t(`À tester : test du chapitre ${index + 1}`, `Pou teste : tès chapit ${index + 1}`)
            : t(`À tester : ${unit.title}, au Bac`, `Pou teste : ${unit.title}, nan Bak`)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingLeft: 32, marginTop: -8 }}
        >
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.warn }} />
          <Text style={{ flex: 1, fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: colors.ink }}>{t('À tester', 'Pou teste')}</Text>
          <ChevronRight color={colors.faint} size={18} />
        </PressableScale>
      ) : null}

      {open ? (
        <View>
          <ChapterOutline
            lessons={lessons}
            currentId={currentId}
            progress={progress}
            isCreole={isCreole}
            onLessonPress={onLessonPress}
            testReady={testReady}
            onChapterTest={() => onChapterTest(unit)}
            chapterNo={index + 1}
            // Same lesson-row geometry as the lesson page: numbers in the
            // 32pt column under the chapter number, titles on the 32 edge.
            mark="next"
            bac={bac}
            weak={skill?.state === 'weak'}
          />
        </View>
      ) : null}
    </View>
  );
}

export default function CourseDetailScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<Route>();
  const { courseId, lessonId, autoplay, chapterIndex } = route.params;
  const { data: courses, isLoading, isError, refetch } = useCourses();
  const appQuery = useAppData();
  const {
    user, isAuthenticated, progress, updateProgress, incrementGuestInteraction, recordActivity, language,
    lastActivity, practiceTipSeen, setPracticeTipSeen,
  } = useStore();
  const { colors, fonts, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const centerColumn = useContentContainerStyle('readable'); // iPad: center a capped column
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const offline = useOffline();
  const skillMap = useSkills(user?.uid ?? null);

  const [activeLesson, setActiveLesson] = useState<any | null>(null);
  /** The lesson whose player starts without the facade (pressed play on the cover). */
  const [autoStartId, setAutoStartId] = useState<string | null>(null);
  const [practiceMode, setPracticeMode] = useState<'flashcards' | 'exercices' | null>(null);
  const [testUnit, setTestUnit] = useState<any | null>(null);
  const [showPracticeTip, setShowPracticeTip] = useState(false);
  /** A deep link named a lesson the catalogue no longer has (LJ-02 stale link). */
  const [staleLesson, setStaleLesson] = useState(false);
  /** Lesson page: the back bar gets its hairline once the page scrolls under it. */
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => { setScrolled(false); }, [activeLesson?.id]);
  const practiceRowRef = useRef<View>(null);
  const landedFor = useRef<string | null>(null);
  const scrollRef = useRef<ScrollView>(null);
  // Chapter deep link from the Cours tab: scroll there once both offsets are known.
  const planY = useRef<number | null>(null);
  const chapterY = useRef<number | null>(null);
  const scrolledToChapter = useRef(false);

  // First time a lesson is opened, coach-mark the Flashcards/Exercices buttons.
  useEffect(() => {
    if (activeLesson && !practiceTipSeen) {
      const timer = setTimeout(() => setShowPracticeTip(true), 400);
      return () => clearTimeout(timer);
    }
  }, [activeLesson?.id, practiceTipSeen]);

  const course = useMemo(() => courses?.find((c) => c.id === courseId), [courses, courseId]);
  // The subject's quiet accent: icon + progress bars only (Ted 12-28).
  const subjectAccentColor = useSubjectLikeAccent(course ?? null);
  // R12: NS IV is Bac review, where testing first beats watching first, so
  // its chapter tests open from the start. NS I–III keep the "Après 1.7" gate.
  const bacReview = course?.level === 'NSIV';

  // Flat list of all lessons for prev/next navigation
  const allLessons = useMemo(() => {
    if (!course?.modules) return [];
    return course.modules.flatMap((u: any) => u?.lessons ?? []);
  }, [course]);

  const activeIndex = useMemo(() => {
    if (!activeLesson) return -1;
    return allLessons.findIndex((l: any) => l.id === activeLesson.id);
  }, [allLessons, activeLesson]);
  /** Where the open lesson sits (its chapter), for the title block and practice. */
  const activeRef = useMemo(() => locateLesson(course, activeLesson?.id), [course, activeLesson?.id]);

  // The one start/resume target, on Home's rules (LJ-03): the lesson the
  // student was in if unfinished, else the first unfinished one.
  const lastLessonHere = lastActivity?.type === 'lesson' && lastActivity.path === courseId
    ? lastActivity.lessonId ?? null
    : null;
  const startTarget = useMemo(
    () => (course ? courseStartTarget(course, progress as ProgressMap, null, lastLessonHere) : null),
    [course, progress, lastLessonHere],
  );

  // Deep-link landing, once per distinct request: open the requested lesson
  // (Reprendre), or with autoplay the course's start target — so tapping a
  // course card lands on a playable page. A lesson id the catalogue no longer
  // has is reported, never silently swapped for another lesson.
  useEffect(() => {
    if (allLessons.length === 0) return;
    const key = `${lessonId ?? ''}|${autoplay ? 1 : 0}`;
    if (landedFor.current === key) return;
    landedFor.current = key;
    if (lessonId) {
      const target = allLessons.find((l: any) => l.id === lessonId);
      trackJourney('lesson_resume_resolved', {
        course_id: courseId, lesson_id: lessonId, outcome: target ? 'found' : 'stale',
      });
      if (target) { setActiveLesson(target); setStaleLesson(false); } else setStaleLesson(true);
      return;
    }
    if (autoplay && startTarget) setActiveLesson(startTarget.ref.lesson);
    // Intentionally NOT re-running on progress changes: landing only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allLessons, lessonId, autoplay]);

  // A new chapter request from the Cours tab scrolls again.
  useEffect(() => { scrolledToChapter.current = false; chapterY.current = null; }, [chapterIndex]);

  // Whatever lesson is open is the place Home resumes (Préc./Suiv. included).
  useEffect(() => {
    if (!activeLesson || !course) return;
    recordActivity({
      type: 'lesson',
      path: course.id,
      lessonId: activeLesson.id,
      title: activeLesson.title,
      subtitle: course.name,
      ts: Date.now(),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLesson?.id, course?.id]);

  // Mastery, not consumption: still drives the chapter-test gates.
  const summary = useMemo(
    () => summarize(courseLessonIds(course), progress as ProgressMap),
    [course, progress],
  );
  // The course's evidence facts in the shared words (LJ-10).
  const evidence = useMemo(
    () => summarizeLessons(courseLessonIds(course), progress as ProgressMap),
    [course, progress],
  );
  const coverThumbs = useMemo(() => (course ? courseVideoThumbs(course) : []), [course]);

  const tint = courseTint(course?.color);
  const courseMinutes = useMemo(() => {
    let sum = 0; let known = false;
    for (const l of allLessons) { const m = lessonMinutes(l); if (m != null) { sum += m; known = true; } }
    return known ? sum : null;
  }, [allLessons]);

  // ── Completion (LJ-05): acknowledged ONLY after a server-confirmed save ──
  // Queued in the persisted outbox first, so an app kill offline can't lose it (L-3).
  const uid = isAuthenticated ? user?.uid ?? null : null;
  const saveCompletion = useCallback(
    async (u: string, c: string, l: string) => (u ? completeLessonDurably(u, c, l) : 'local' as const),
    [],
  );
  const completion = useLessonCompletion({
    uid,
    courseId: course?.id ?? null,
    offline,
    save: saveCompletion,
    onConfirmed: (id) => {
      // The existing mastery bookkeeping: `completed` earns the `seen` rung
      // and syncs to the shared mastery doc. Never mastery itself.
      updateProgress(id, { completed: true });
      incrementGuestInteraction();
      hapticSuccess();
    },
  });

  // Chapter-wide practice for the open lesson, with its real count (LJ-05/06).
  const rawBank = useMemo<any[] | undefined>(
    () => (appQuery.isError ? [] : appQuery.data?.quizBank?.raw),
    [appQuery.isError, appQuery.data],
  );
  const practice = useMemo(
    () => chapterPractice({ rawBank, courseCode: course?.code, module: activeRef?.unit, lessonId: activeLesson?.id }),
    [rawBank, course?.code, activeRef?.unit, activeLesson?.id],
  );

  // "Au Bac" (R6): each chapter's tagged Bac questions, as one quiet row that
  // opens a 5–10 question set (immediate feedback, no timer).
  const chapterIds = useMemo(
    () => (course?.modules ?? []).map((u: any, i: number) => chapterIdOfUnit(course, u, i)).filter(Boolean),
    [course],
  );
  const bacCounts = useBacCounts(chapterIds);
  const bacRun = usePracticeRunner();
  const [bacBusy, setBacBusy] = useState<string | null>(null);
  const bacRowFor = (chapterId: string, title?: string) => {
    const count = bacCounts?.[chapterId] ?? 0;
    if (!chapterId || count < BAC_MIN) return null;
    const name = String(title ?? '').trim() || t('Au Bac', 'Nan Bak');
    return {
      count,
      busy: bacBusy === chapterId,
      onPress: () => {
        if (bacRun.busy) return;
        setBacBusy(chapterId);
        trackJourney('practice_handoff_opened', { course_id: course?.id, chapter_id: chapterId, count, from: 'au-bac' });
        void bacRun.run(
          () => prepareChapterBac(chapterId, name),
          (examId) => (navigation as any).navigate('Exams', {
            screen: 'ExamTake', initial: false,
            // "Au Bac" as the title; the chapter as a 13pt grey line under
            // it (the chapter name alone truncated at 17pt: "Les Nombres Comp…").
            params: { level: 'terminale', examId, autostart: true, feedbackMode: 'immediate', paperName: t('Au Bac', 'Nan Bak'), paperSub: name },
          }),
        ).finally(() => setBacBusy(null));
      },
    };
  };

  const goBack = () => {
    // A lesson open: back returns to the course overview (LJ-04 "clear return").
    if (activeLesson) {
      setActiveLesson(null);
      setAutoStartId(null);
      scrollRef.current?.scrollTo({ y: 0, animated: false });
      return;
    }
    // Stay inside the Courses stack: canGoBack() also counts the parent tab
    // navigator, which sent deep-linked users "back" to Home. If this is the
    // only route in the stack, land on the course list instead.
    const stackRoutes = navigation.getState()?.routes ?? [];
    if (stackRoutes.length > 1) navigation.goBack();
    else navigation.reset({ index: 0, routes: [{ name: 'CourseList' }] });
  };

  const name = displayCourseName(course?.name ?? route.params.courseName ?? '');

  // Sticky bar: white, with a bottom hairline only once content scrolls under it.
  // Sticky bar (r11): opaque white; the hairline only once content is under
  // it, and then a 12pt opaque band under the rule so scrolled content is
  // clipped short of it and never touches the rule.
  const topBar = (label: string, right?: React.ReactNode, rule = false) => (
    <View style={{ zIndex: 2, backgroundColor: colors.bg }}>
      <View style={[{ flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingHorizontal: 16, backgroundColor: colors.bg, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: rule ? colors.border : 'transparent' }, centerColumn]}>
        <View style={{ flexShrink: 1 }}>
          <BackLink label={label} onPress={goBack} />
        </View>
        <View style={{ flex: 1 }} />
        {right}
      </View>
      {rule ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: '100%', height: 12, backgroundColor: colors.bg }} />
      ) : null}
    </View>
  );

  // Loading and error carry the same back bar as the loaded screen.
  const withChrome = (body: React.ReactNode) => (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      {topBar(t('Cours', 'Kou'))}
      {body}
    </SafeAreaView>
  );

  // Design pass 12-28: the overview's own shape (title, meta, still, chapter
  // rows) pulsing, so the page doesn't jump when the course arrives.
  if (!course && isLoading) {
    return withChrome(
      <SkeletonGroup label={t('Chargement du cours…', 'N ap chaje kou a…')} style={[{ paddingHorizontal: 16, paddingTop: 4 }, centerColumn]}>
        <SkeletonHeader />
        <Skeleton aspectRatio={16 / 9} radius={CORNER} style={{ marginTop: 16 }} />
        <Skeleton width={110} height={20} radius={4} style={{ marginTop: 28, marginBottom: 6 }} />
        <SkeletonRows rows={4} icon={false} />
      </SkeletonGroup>,
    );
  }
  if (!course && isError) return withChrome(<ErrorState title={t('Le cours n’a pas pu être chargé', 'Kou a pa t ka chaje')} onRetry={() => refetch()} secondaryLabel={t('Retour', 'Retounen')} onSecondary={goBack} />);
  if (!course) {
    // The catalogue loaded but this course is not in it (stale link / hidden).
    return withChrome(
      <EmptyState
        Icon={BookX}
        title={t('Ce cours n’est plus disponible', 'Kou sa a pa disponib ankò')}
        ctaLabel={t('Voir les cours', 'Wè kou yo')}
        onCta={() => navigation.reset({ index: 0, routes: [{ name: 'CourseList' }] })}
      />,
    );
  }

  // A course that loaded fine but has no lessons (empty `modules`): say "not
  // ready yet" instead of rendering "0/0 leçons" and an empty accordion.
  if (allLessons.length === 0) {
    return withChrome(
      <EmptyState
        Icon={Clock}
        title={t('Ce cours arrive bientôt', 'Kou sa a ap vini talè')}
        ctaLabel={t('Voir les autres cours', 'Wè lòt kou yo')}
        onCta={() => navigation.reset({ index: 0, routes: [{ name: 'CourseList' }] })}
      />,
    );
  }

  function onLessonPress(lesson: any, play = false) {
    setStaleLesson(false);
    setActiveLesson(lesson);
    setAutoStartId(play ? lesson.id : null);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }

  function startPractice() {
    if (practice.status !== 'ready' || !activeLesson) return;
    trackJourney('practice_handoff_opened', {
      course_id: course!.id, course_code: practice.handoff.course, unit: practice.unit,
      lesson_id: activeLesson.id, count: practice.count, from: 'lesson',
    });
    navigation.navigate('Quizzes', { courseId: course!.id, handoff: practice.handoff, ...(course!.level ? { level: course!.level } : {}) } as any);
  }

  const tryScrollToChapter = () => {
    if (scrolledToChapter.current || chapterIndex == null || activeLesson) return;
    if (planY.current == null || chapterY.current == null) return;
    scrolledToChapter.current = true;
    const y = Math.max(0, planY.current + chapterY.current - 12);
    requestAnimationFrame(() => scrollRef.current?.scrollTo({ y, animated: false }));
  };

  const isLastLesson = activeIndex === allLessons.length - 1;
  const nextLessonObj = activeIndex >= 0 && !isLastLesson ? allLessons[activeIndex + 1] : null;
  const activeEvidence = activeLesson ? lessonEvidence(activeLesson.id, progress as ProgressMap) : null;
  const isAlreadyDone = activeEvidence === 'completed' || activeEvidence === 'practised' || activeEvidence === 'mastered';
  const entry = completion.entryFor(activeLesson?.id);
  const started = evidence.completed + evidence.practised > 0;
  const pct = evidence.total > 0 ? Math.min(100, Math.round((evidence.completed / evidence.total) * 100)) : 0;
  // On the overview the next lesson (start or resume target) is marked — but
  // only once the student has begun: with no progress nothing is "current" (r10).
  const overviewCurrent = startTarget && (started || startTarget.started) ? startTarget.ref.lesson.id : null;
  const openChapter = chapterIndex ?? startTarget?.ref.unitIndex ?? 0;

  // Where the ladder stands for the open lesson, in the shared words.
  const stepLine = (() => {
    if (!activeLesson || !activeEvidence || activeEvidence === 'opened') return null;
    const step = masteryNextStep(lessonMastery((progress as ProgressMap)[activeLesson.id]), isCreole);
    if (activeEvidence === 'completed') return step ? `${t('Prochaine étape', 'Pwochen etap')} : ${step}` : null;
    return step ? `${evidenceLabel(activeEvidence, isCreole)}${META_SEP}${step}` : evidenceLabel(activeEvidence, isCreole);
  })();

  const shareCourse = () => {
    Share.share({
      message: `${metaLine(name, 'EdLight Academy')}\nhttps://academy.edlight.org/courses/${course.id}`,
    }).catch(() => { /* dismissed */ });
  };

  const shareButton = (
    <IconButton icon={Share2} edge="right" onPress={shareCourse} accessibilityLabel={t('Partager ce cours', 'Pataje kou sa a')} />
  );

  // ── Lesson mode (DIRECTION §5, Stitch 05-lesson-v1) ──────────────────────
  if (activeLesson) {
    const pos = positionInChapter(course, activeLesson.id);
    const dur = formatMinutes(lessonMinutes(activeLesson));
    const chapterLessons: any[] = (activeRef?.unit?.lessons ?? []).filter((l: any) => l?.id);
    const unitSummary = summarize(chapterLessons.map((l) => l.id), progress as ProgressMap);
    const chapterTitle = String(activeRef?.unit?.title ?? '').trim();
    const chapterNoLabel = `${t('Chapitre', 'Chapit')} ${(activeRef?.unitIndex ?? 0) + 1}`;
    // "1.2" — the number the chapter plan uses; the course name is the back label.
    const lessonNo = activeRef && pos ? `${activeRef.unitIndex + 1}.${pos.n}` : null;
    // Said in words to screen readers: "Chapitre 1 / Leçon 2 sur 5".
    const lessonPlace = [
      activeRef ? `${t('Chapitre', 'Chapit')} ${activeRef.unitIndex + 1}` : null,
      pos ? t(`Leçon ${pos.n} sur ${pos.of}`, `Leson ${pos.n} sou ${pos.of}`) : null,
    ].filter(Boolean).join(', ');
    // The ONE solid action: the chapter's exercises when the bank has them,
    // else the next lesson (web CourseDetail primaryKind).
    // R2 (review B, Cours #3): once this lesson's exercises are done and the
    // chapter test is open, the test (the only road to Maîtrisé) takes the
    // primary slot instead of re-doing the same exercises.
    const testReadyHere = (bacReview || chapterTestReady(unitSummary)) && (activeEvidence === 'practised' || activeEvidence === 'mastered');
    const primaryKind: 'test' | 'practice' | 'loading' | 'next' | null = testReadyHere
      ? 'test'
      : practice.status === 'ready'
        ? 'practice'
        : practice.status === 'loading' ? 'loading' : nextLessonObj ? 'next' : null;
    // Best score on this lesson's exercises, as the Exercices row's value.
    const lessonBest = (progress as ProgressMap)[activeLesson.id]?.bestPct;
    const goNext = () => { if (nextLessonObj) onLessonPress(nextLessonObj); };
    // Ted's rule (r6): the lesson's actions live in the bottom bar, in thumb
    // reach — the primary, and "Suivante" as the text action under it.
    const hasPrimary = primaryKind != null;
    const showNextLink = !!nextLessonObj && primaryKind !== 'next';
    // The open lesson's chapter state (skill model), once answered in.
    const pageBac = activeRef?.unit ? bacRowFor(chapterIdOfUnit(course, activeRef.unit, activeRef.unitIndex ?? 0), chapterTitle) : null;
    const pageSkill = activeRef?.unit ? chapterSkill(skillMap, chapterIdOfUnit(course, activeRef.unit, activeRef.unitIndex ?? 0)) : null;
    // Chapter progress for the lesson page's one tonal hero.
    const chapterDone = chapterLessons.filter((l) => {
      const ev = lessonEvidence(l.id, progress as ProgressMap);
      return ev === 'completed' || ev === 'practised' || ev === 'mastered';
    }).length;
    const chapterPct = chapterLessons.length > 0 ? Math.round((chapterDone / chapterLessons.length) * 100) : 0;

    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
        {topBar(name, undefined, scrolled)}
        <ScrollView alwaysBounceVertical={false}
          ref={scrollRef}
          style={{ flex: 1 }}
          contentContainerStyle={[{ paddingBottom: hasPrimary ? actionBarSpace(insets.bottom) : tabBarSpace(insets.bottom) + 16 }, centerColumn]}
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={32}
          onScroll={(e) => {
            const past = e.nativeEvent.contentOffset.y > 4;
            if (past !== scrolled) setScrolled(past);
          }}
        >
          {/* The lesson's board, edge to edge (mockup 09). */}
          {activeLesson.videoUrl ? (
            <LessonPlayer
              videoUrl={activeLesson.videoUrl}
              thumbnail={activeLesson.thumbnail}
              isCreole={isCreole}
              offline={offline}
              durationLabel={dur}
              autoStart={autoStartId === activeLesson.id}
              positionKey={courseId && activeLesson.id ? `${courseId}:${activeLesson.id}` : undefined}
              uid={uid}
              crop={boardCropFor(course)}
            />
          ) : (
            <Fill style={{ aspectRatio: 16 / 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 }}>
              <Text style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 21, color: colors.muted, textAlign: 'center' }}>
                {activeLesson.type === 'video'
                  ? t('Vidéo non disponible', 'Videyo pa disponib')
                  : t('Exercices', 'Egzèsis')}
              </Text>
            </Fill>
          )}

          <View style={{ paddingHorizontal: 16 }}>
            {/* r11: title first (20pt under the hero, like the course page),
                then "1.1 / 12 min" 6pt under it (15, like course/home), with
                the finish check at the end of that line. The 44pt tick
                overhangs the meta line (negative margins), adding no height. */}
            <Text
              accessible
              accessibilityRole="header"
              accessibilityLabel={`${lessonPlace ? `${lessonPlace}. ` : ''}${activeLesson.title}${dur ? `. ${dur}` : ''}`}
              style={{ fontFamily: fonts.heading, fontSize: 28, lineHeight: 36, letterSpacing: -0.7, color: colors.ink, marginTop: 20 }}
              numberOfLines={4}
            >
              {activeLesson.title}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 20, marginTop: 6 }}>
              {/* r12: the duration carries the line's one micro icon (Clock). */}
              <View
                importantForAccessibility="no-hide-descendants"
                accessibilityElementsHidden
                style={{ flex: 1, flexDirection: 'row', alignItems: 'center', minWidth: 0 }}
              >
                {lessonNo ? (
                  <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted, fontVariant: ['tabular-nums'] }} numberOfLines={1}>
                    {dur ? `${lessonNo}${META_SEP}` : lessonNo}
                  </Text>
                ) : null}
                {dur ? (
                  <>
                    <Clock size={15} color={colors.muted} strokeWidth={2} style={{ marginRight: 4 }} />
                    <Text style={{ flexShrink: 1, fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted, fontVariant: ['tabular-nums'] }} numberOfLines={1}>
                      {dur}
                    </Text>
                  </>
                ) : null}
              </View>
              {/* Signed out: no tick (nothing durable to mark). */}
              {uid ? <View style={{ marginVertical: -12 }}><LessonCompletionPanel
                compact
                entry={entry}
                alreadyDone={isAlreadyDone}
                isGuest={!uid}
                isCreole={isCreole}
                practice={practice}
                nextTitle={nextLessonObj?.title ?? null}
                isLast={isLastLesson}
                stepLine={stepLine}
                onComplete={() => completion.complete(activeLesson.id)}
                onPractice={startPractice}
                onNext={goNext}
              /></View> : null}
            </View>
          </View>

          {/* The lesson's own tools, as rows: Flashcards always; the lesson's
              exercises only when the chapter bank (the primary button) is absent. */}
          <View ref={practiceRowRef} collapsable={false} style={{ marginTop: 16, paddingHorizontal: 16 }}>
            <View>
              <ValueRow
                icon={Layers}
                last
                title={t('Flashcards', 'Kat etid')}
                accessibilityLabel={t('Flashcards de cette leçon', 'Kat etid leson sa a')}
                onPress={() => setPracticeMode('flashcards')}
              />
              {primaryKind !== 'practice' && primaryKind !== 'loading' ? (
                <ValueRow
                  icon={ListChecks}
                  last
                  title={t('Exercices', 'Egzèsis')}
                  value={typeof lessonBest === 'number' ? String(Math.round(lessonBest)) : undefined}
                  valueSuffix={typeof lessonBest === 'number' ? ' %' : undefined}
                  accessibilityLabel={typeof lessonBest === 'number'
                    ? t(`Exercices de cette leçon, meilleur score ${Math.round(lessonBest)} %`, `Egzèsis leson sa a, pi bon nòt ${Math.round(lessonBest)} %`)
                    : t('Exercices de cette leçon', 'Egzèsis leson sa a')}
                  onPress={() => setPracticeMode('exercices')}
                />
              ) : null}
            </View>
          </View>

          {/* No inline check here (Ted, 2026-12-27): exercises start from the
              bottom bar's « Faire les exercices » only. */}
          {/* The chapter's lessons, all of them, current on a band (web "Contenu du cours"). */}
          {chapterLessons.length > 0 ? (
            <View style={{ marginTop: SECTION_GAP, paddingHorizontal: 16 }}>
              {/* r11: the chapter's own title ("Le Mercantilisme"); when it
                  only repeats the lesson title, "Dans ce chapitre". */}
              {/* The chapter: its title, then one quiet line "2/5 leçons / 40 %". */}
              <View accessible accessibilityRole="header" style={{ marginBottom: 8 }}
                accessibilityLabel={`${chapterTitle || chapterNoLabel}. ${t(`${chapterDone} leçons sur ${chapterLessons.length}`, `${chapterDone} leson sou ${chapterLessons.length}`)}${pageSkill ? `. ${skillStateLabel(pageSkill.state, isCreole)}` : ''}`}>
                <Text numberOfLines={2} style={{ fontFamily: fonts.heading, fontSize: 20, lineHeight: 26, letterSpacing: -0.4, color: colors.ink }}>{chapterTitle || chapterNoLabel}</Text>
                <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted, marginTop: 2, fontVariant: ['tabular-nums'] }}>
                  {chapterTitle ? `${chapterNoLabel}${META_SEP}` : ''}
                  <Text style={{ fontFamily: fonts.medium, color: colors.ink }}>{chapterDone}/{chapterLessons.length}</Text>
                  {` ${t('leçons', 'leson')}`}
                  {chapterDone > 0 ? <>{META_SEP}<Text style={{ fontFamily: fonts.medium, color: colors.ink }}>{chapterPct} %</Text></> : null}
                </Text>
                {pageSkill ? <SkillStatus state={pageSkill.state} pct={pageSkill.pct} isCreole={isCreole} style={{ marginTop: 4 }} /> : null}
              </View>
              <ChapterOutline
                lessons={chapterLessons}
                currentId={activeLesson.id}
                progress={progress as ProgressMap}
                isCreole={isCreole}
                onLessonPress={onLessonPress}
                testReady={bacReview || chapterTestReady(unitSummary)}
                onChapterTest={() => setTestUnit(activeRef?.unit ?? null)}
                chapterNo={(activeRef?.unitIndex ?? 0) + 1}
                chapterLength={chapterLessons.length}
                bac={pageBac}
                weak={pageSkill?.state === 'weak'}
              />
            </View>
          ) : null}

          {/* Per-lesson discussion (shared thread with the web app). R2: one
              row with its count (no 22pt section title competing with the
              chapter list); it opens in place. */}
          <View style={{ paddingHorizontal: 16, marginTop: SECTION_GAP }}>
            <LessonComments threadKey={`comments:${course.id}:${activeLesson.id}`} isCreole={isCreole} />
          </View>
        </ScrollView>

        {hasPrimary ? (
          <ActionBar
            secondary={showNextLink ? {
              label: t('Suivante', 'Pwochen'),
              icon: ArrowRight,
              onPress: goNext,
              accessibilityLabel: `${t('Leçon suivante', 'Pwochen leson')} : ${nextLessonObj!.title}`,
            } : undefined}
            primary={primaryKind === 'test' ? {
              label: t('Test du chapitre', 'Tès chapit la'),
              icon: Flag,
              onPress: () => setTestUnit(activeRef?.unit ?? null),
            } : primaryKind === 'next' ? {
              label: t('Leçon suivante', 'Pwochen leson'),
              icon: ArrowRight,
              onPress: goNext,
              accessibilityLabel: `${t('Leçon suivante', 'Pwochen leson')} : ${nextLessonObj?.title ?? ''}`,
            } : {
              label: t('Faire les exercices', 'Fè egzèsis yo'),
              icon: PencilLine,
              onPress: startPractice,
              loading: primaryKind === 'loading',
              accessibilityLabel: practice.status === 'ready'
                ? `${t('Faire les exercices', 'Fè egzèsis yo')}, ${practice.count} ${t('questions du chapitre', 'kesyon chapit la')}`
                : t('Faire les exercices', 'Fè egzèsis yo'),
            }}
          />
        ) : null}

        <LessonPractice
          visible={practiceMode != null}
          onClose={() => setPracticeMode(null)}
          subjectCode={course.code}
          unitNo={activeLesson.unit_no}
          lessonNo={activeLesson.lesson_no}
          lessonId={activeLesson.id}
          initialMode={practiceMode ?? 'flashcards'}
          isCreole={isCreole}
        />


        <ChapterTest
          visible={testUnit != null}
          onClose={() => setTestUnit(null)}
          subjectCode={course.code}
          unitNo={testUnit?.lessons?.[0]?.unit_no ?? testUnit?.unit_no}
          unitTitle={testUnit?.title}
          lessons={testUnit?.lessons ?? []}
          isCreole={isCreole}
          tint={tint}
        />

        <PracticeSpotlight
          visible={showPracticeTip && !practiceTipSeen && practiceMode == null}
          targetRef={practiceRowRef}
          onDismiss={() => { setPracticeTipSeen(true); setShowPracticeTip(false); }}
          title={isCreole ? 'Revize leson sa a' : 'Révise cette leçon'}
          body={isCreole
            ? 'Sèvi ak Flashcards pou memorize leson sa a.'
            : 'Utilise les Flashcards pour mémoriser cette leçon.'}
          cta={isCreole ? 'Konpri' : 'Compris'}
        />
      </SafeAreaView>
    );
  }

  // ── Overview (DIRECTION §4, Stitch 04-course-overview) ───────────────────
  // "Commencer la leçon 1" / "Reprendre la leçon 1.3": short, numbered as in the plan.
  const startPos = startTarget ? positionInChapter(course, startTarget.ref.lesson.id) : null;
  const startNo = startTarget
    ? (startTarget.ref.unitIndex === 0 && startPos?.n === 1 ? '1' : `${startTarget.ref.unitIndex + 1}.${startPos?.n ?? 1}`)
    : '';
  const startLabel = startTarget
    ? (startTarget.started
      // r7: short enough for the half-width button in the one-row bottom bar.
      ? t(`Reprendre ${startNo}`, `Kontinye ${startNo}`)
      : t('Commencer', 'Kòmanse'))
    : null;
  // The cover's play disc only where it really plays the course's first lesson.
  const playsFirst = !!startTarget && startTarget.ref.lesson.id === allLessons[0]?.id;
  const openStart = (play: boolean) => {
    if (!startTarget) return;
    trackJourney('learning_next_action_selected', {
      kind: 'course-start', reason: startTarget.reason, course_id: course.id, lesson_id: startTarget.ref.lesson.id,
    });
    onLessonPress(startTarget.ref.lesson, play);
  };
  const courseMeta = [
    `${course.modules?.length ?? 0} ${t('chapitres', 'chapit')}`,
    `${summary.total} ${t('leçons', 'leson')}`,
    formatMinutes(courseMinutes),
  ].filter(Boolean).join(', ');


  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      {topBar(t('Cours', 'Kou'), shareButton, scrolled)}
      <ScrollView alwaysBounceVertical={false}
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={[{ paddingBottom: actionBarSpace(insets.bottom) }, centerColumn]}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={32}
        onScroll={(e) => {
          const past = e.nativeEvent.contentOffset.y > 4;
          if (past !== scrolled) setScrolled(past);
        }}
      >
        {staleLesson ? (
          <Fill style={{ marginHorizontal: 16, marginBottom: 14, backgroundColor: colors.warnSoft }}>
            <Text accessibilityLiveRegion="polite" style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: colors.ink }}>
              {t('Cette leçon n’est plus dans le cours.', 'Leson sa a pa nan kou a ankò.')}
            </Text>
          </Fill>
        ) : null}

        {/* Ted (2026-12-28): title, ONE quiet meta line, then the board —
            no caption block, no big numbers. Started: "8/33 leçons / 24 %"
            with the numbers in semibold ink, and a 3pt ink line under the still. */}
        <View style={{ paddingHorizontal: 16 }}>
          <PageTitle style={{ marginTop: 4 }}>{name}</PageTitle>
          {/* Design pass 12-28: the subject's icon in its quiet accent leads
              the meta line (the header's only colour besides the still). */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 }}>
          <SubjectIcon subject={course} size={16} strokeWidth={2} />
          <Text
            numberOfLines={1}
            accessibilityLabel={started ? evidenceLine(evidence, isCreole) : courseMeta}
            style={{ flexShrink: 1, fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted, fontVariant: ['tabular-nums'] }}
          >
            {started ? (
              <>
                <Text style={{ fontFamily: fonts.medium, color: colors.ink }}>{evidence.completed}/{evidence.total}</Text>
                {` ${t('leçons', 'leson')}${META_SEP}`}
                <Text style={{ fontFamily: fonts.medium, color: colors.ink }}>{pct} %</Text>
              </>
            ) : [
              `${summary.total} ${t(summary.total > 1 ? 'leçons' : 'leçon', 'leson')}`,
              `${course.modules?.length ?? 0} ${t((course.modules?.length ?? 0) > 1 ? 'chapitres' : 'chapitre', 'chapit')}`,
              formatMinutes(courseMinutes),
            ].filter(Boolean).join(META_SEP)}
          </Text>
          </View>
          <View style={{ marginTop: 16, borderRadius: CORNER, overflow: 'hidden' }}>
            <BoardCover
              uris={withBoardCover(course, coverThumbs)}
              crop={boardCropFor(course)}
              play={playsFirst}
              playSize={52}
              onPress={playsFirst ? () => openStart(true) : undefined}
              accessibilityLabel={playsFirst ? `${t('Lire', 'Jwe')} : ${startTarget!.ref.lesson.title}` : undefined}
            />
            {started ? (
              <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 3, backgroundColor: 'rgba(255,255,255,0.55)' }}>
                <View style={{ height: 3, width: `${pct}%`, backgroundColor: subjectAccentColor }} />
              </View>
            ) : null}
          </View>

          {/* The course plan: the real chapters, current/completed marked with
              a symbol AND words. */}
          <SectionTitle title={t('Chapitres', 'Chapit')} style={{ marginTop: 28 }} />
          <View
            onLayout={(e) => { planY.current = e.nativeEvent.layout.y; tryScrollToChapter(); }}
          >
            {(course.modules ?? []).map((unit: any, unitIndex: number) => (
              <ChapterCard
                key={unit.id ?? unitIndex}
                unit={unit}
                index={unitIndex}
                progress={progress as ProgressMap}
                currentId={overviewCurrent}
                defaultOpen={unitIndex === openChapter}
                onLessonPress={onLessonPress}
                onChapterTest={setTestUnit}
                testAlwaysOpen={bacReview}
                accent={subjectAccentColor}
                isCreole={isCreole}
                skill={chapterSkill(skillMap, chapterIdOfUnit(course, unit, unitIndex))}
                bac={bacRowFor(chapterIdOfUnit(course, unit, unitIndex), unit?.title)}
                onLayoutY={unitIndex === chapterIndex ? (y) => { chapterY.current = y; tryScrollToChapter(); } : undefined}
              />
            ))}
          </View>

          {/* The person behind the course — real, bound instructors only. */}
          <CourseInstructorCard courseId={courseId} />


        </View>
      </ScrollView>

      <ActionBar
        secondary={{
          label: t('S’entraîner', 'Antrene w'),
          icon: ListChecks,
          accessibilityLabel: t('S’entraîner sur ce cours', 'Antrene w sou kou sa a'),
          // r10: S’entraîner reads the level from params (the course's own).
          onPress: () => navigation.navigate('Quizzes', { courseId: course.code || course.id, ...(course.level ? { level: course.level } : {}) } as any),
        }}
        primary={startTarget && startLabel ? {
          label: startLabel,
          icon: Play,
          onPress: () => openStart(false),
          accessibilityLabel: `${startLabel} : ${startTarget.ref.lesson.title}`,
        } : undefined}
      />

      <ChapterTest
        visible={testUnit != null}
        onClose={() => setTestUnit(null)}
        subjectCode={course.code}
        unitNo={testUnit?.lessons?.[0]?.unit_no ?? testUnit?.unit_no}
        unitTitle={testUnit?.title}
        lessons={testUnit?.lessons ?? []}
        isCreole={isCreole}
        tint={tint}
      />
    </SafeAreaView>
  );
}
