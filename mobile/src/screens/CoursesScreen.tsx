import React, { useState, useMemo, useEffect } from 'react';
import { View, Text, ScrollView, RefreshControl, useWindowDimensions } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { tabBarSpace } from '../navigation/tabBarSpace';
import { useNavigation, useScrollToTop, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Search } from 'lucide-react-native';
import { dueReviewCount } from '../utils/review';
import { useSavedQuestions } from '../hooks/useSavedQuestions';
import { useMasteryScope } from '../hooks/useMasteryScope';
import { useCourses, usePracticeQuizzes } from '../hooks/useData';
import { SUBJECT_META } from '../utils/subjectMeta';
import { subjectDisplayName } from '../utils/examUtils';
import { useStudentSubjects } from '../hooks/useStudentSubjects';
import type { StudentSubject } from '../utils/studentSubjects';
import StatusTag from '../components/ui/StatusTag';
import useStore from '../contexts/store';
import { ErrorState, EmptyState, SkeletonGrid, SkeletonRows } from '../components/StateViews';
import { summarize, courseLessonIds, chapterTestReady, type ProgressMap } from '../utils/mastery';
import { CoursesParamList } from '../navigation/CoursesNavigator';
import { useTheme, fonts } from '../theme/theme';
import { useContentContainerStyle } from '../components/ui/ContentContainer';
import ScreenHeader from '../components/ui/ScreenHeader';
import { displayCourseName } from '../utils/courseName';
import { META_SEP, Press } from '../components/bd';
import { compareCourseNames, courseSubjectName } from '../components/home/homeLayout';
import { trackCoefficients, bankQuestionCount, chapterTestCount } from '../components/courses/subjectOrder';
import { locateLesson } from '../components/journey/home/homeJourney';
import { IllustrationTile, SubjectTile } from '../components/illustrations';
import { CoursTabs, ClassChips, SectionHead, Still, Poster, MediaRow, ThinBar, RowStill, COURS_GUTTER, ROW_ART } from '../components/courses/CoursParts';
import { CourseTile } from '../components/courses/CourseCards';
import { boardCropFor } from '../components/courses/BoardCover';
import {
  chapterProgress, expressLessons, isOriginalSeries, videoCount, durationBadge, courseStills, lessonStills, isLessonDone, type ExpressItem,
} from '../components/courses/coursData';
import { lessonMinutes } from '../components/courses/courseOutline';
import { packLibrary } from '../services/offlinePacks';
import { formatPackSize, type StoredPack } from '../../../shared/offlinePacks';
import { tapLight } from '../utils/haptics';
import Icon from '../components/ui/Icon';

type Nav = NativeStackNavigationProp<CoursesParamList, 'CourseList'>;

/**
 * Cours (P4, Ted's design pack 02-apprendre, titled "Cours").
 *
 * Header (title, "Ton programme / NS IV", avatar → Profil), the search bar
 * (opens the app-wide search, which finds courses AND lessons), then four
 * segments:
 *   Mes cours    Mes matières (utils/studentSubjects: the one subject list, 2 × 2 + Tout voir),
 *                Continuer à apprendre (the real last lesson), Les séries
 *                originales (EdLight's story series), Révision express (short
 *                videos), S'entraîner (+ the Révision hub).
 * Imagery: the pastel covers; a real image only when the catalogue carries a
 * designed cover (never a frame auto-picked from a recording).
 *   Séries       the original series, then every class's courses (NS I–IV).
 *   Express      every short video of the class (hidden when there are none).
 *   Téléchargés  the offline packs on this phone.
 * Everything the old page reached (other classes, question bank, chapter
 * tests, Révision, Au Bac) is still one tap away.
 */
const LEVELS = [
  { code: 'NSI', label: 'NS I' },
  { code: 'NSII', label: 'NS II' },
  { code: 'NSIII', label: 'NS III' },
  { code: 'NSIV', label: 'NS IV' },
];

/** Bac-only subject rows under the boards before "Toutes les matières du Bac". */
const BAC_ROWS = 3;
/** Révision express rows on Mes cours before "Tout voir". */
const EXPRESS_ROWS = 2;

type Segment = 'mine' | 'series' | 'express' | 'downloads';

const levelLabelOf = (code: string) => LEVELS.find((l) => l.code === code)?.label ?? code;

/** "Mathématiques NS IV" → "Mathématiques" when the context already says NS IV. */
function withoutLevel(name: string, levelLabel: string): string {
  const stripped = name.replace(new RegExp(`\\s*[·-]?\\s*${levelLabel.replace(/\s+/g, '\\s*')}$`, 'i'), '').trim();
  return stripped || name;
}

function subjectName(code: string, isCreole: boolean) {
  const meta = SUBJECT_META[code];
  return meta ? (isCreole ? meta.nameHt : meta.name) : code;
}

function countLessons(course: any): number {
  const units = Array.isArray(course?.modules) ? course.modules : [];
  return units.reduce((s: number, u: any) => s + (u?.lessons?.length ?? 0), 0) || course?.videoCount || 0;
}

export default function CoursesScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<RouteProp<CoursesParamList, 'CourseList'>>();
  // Tapping the active tab scrolls this screen back to the top.
  const scrollRef = React.useRef<any>(null);
  useScrollToTop(scrollRef);
  const { language, progress } = useStore();
  // The lesson the student was last in (the same record Home resumes from).
  const lastActivity = useStore((s) => s.lastActivity);
  const lastLesson = lastActivity?.type === 'lesson' && lastActivity.path ? lastActivity : null;
  const { colors } = useTheme();
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const insets = useSafeAreaInsets();
  const centerColumn = useContentContainerStyle('readable');
  const { width: windowW } = useWindowDimensions();
  const [innerW, setInnerW] = useState(windowW - COURS_GUTTER * 2);
  const halfW = Math.floor((innerW - 12) / 2);

  // Révision: the hub's counts as the row's meta.
  const review = useStore((s) => s.review);
  const { count: savedCount } = useSavedQuestions();
  const mastery = useMasteryScope();
  const revisionDue = useMemo(() => dueReviewCount(review), [review]) + savedCount;
  const revisionMeta = [
    revisionDue > 0 ? t(`${revisionDue} à revoir`, `${revisionDue} pou revize`) : '',
    mastery.ready && mastery.mastered > 0 ? t(`${mastery.mastered} maîtrisées`, `${mastery.mastered} metrize`) : '',
  ].filter(Boolean).join(META_SEP);
  const openRevision = () => {
    tapLight();
    (navigation as any).navigate('Exams', { screen: 'Revision', params: { backLabel: t('Cours', 'Kou') }, initial: false });
  };
  const openSearch = () => { tapLight(); (navigation as any).getParent()?.navigate('Search'); };

  const { data: courses, isLoading, isError, refetch, isFetching } = useCourses();
  const [segment, setSegment] = useState<Segment>('mine');
  // Séries' class filter. null = "auto": the student's class.
  const [levelChoice, setLevelChoice] = useState<string | null>(null);

  // Entry points that mean "show me the whole catalog" (Home's "Voir tout")
  // send a `resetAt` nonce: back to Mes cours, the student's own class.
  const resetAt = route.params?.resetAt;
  useEffect(() => {
    if (resetAt) {
      setLevelChoice(null);
      setSegment('mine');
    }
  }, [resetAt]);

  const lessonIdsByCourse = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const c of courses ?? []) m.set(c.id, courseLessonIds(c));
    return m;
  }, [courses]);

  const all = useMemo(() => courses ?? [], [courses]);

  const availableLevels = useMemo(
    () => LEVELS.filter((l) => all.some((c) => c.level === l.code && !c.comingSoon)),
    [all],
  );
  // THE student's subjects and class (utils/studentSubjects): the same list,
  // in the same order, as Accueil "Tes matières" and Examens (R2).
  const { subjects: mySubjects, classLevel } = useStudentSubjects();
  const [subjectsAll, setSubjectsAll] = useState(false);
  const courseSubjects = useMemo(() => mySubjects.filter((s) => !!s.course), [mySubjects]);
  const bacOnlySubjects = useMemo(() => mySubjects.filter((s) => !s.course), [mySubjects]);
  const classLabel = classLevel ? levelLabelOf(classLevel) : '';
  const seriesLevel = levelChoice ?? classLevel;

  // The filière's coefficient, heaviest first, then the name (Home's order).
  const storeTrack = useStore((s) => s.track);
  const coefficients = useMemo(() => trackCoefficients(storeTrack), [storeTrack]);
  const coursesOf = useMemo(() => (level: string | null) => {
    const weight = (c: any) => { const sub = courseSubjectName(c); return sub ? (coefficients[sub] ?? 0) : 0; };
    return all
      .filter((c) => c.level === level && !c.comingSoon && countLessons(c) > 0)
      .sort((a, b) => weight(b) - weight(a) || compareCourseNames(a, b));
  }, [all, coefficients]);
  const openCourses = useMemo(() => coursesOf(classLevel), [coursesOf, classLevel]);
  const seriesCourses = useMemo(() => coursesOf(seriesLevel), [coursesOf, seriesLevel]);

  /** The original series, the ones outside the student's class first. */
  const originals = useMemo(
    () => all
      .filter((c) => isOriginalSeries(c) && !c.comingSoon && countLessons(c) > 0)
      .sort((a, b) => Number(a.level === classLevel) - Number(b.level === classLevel) || compareCourseNames(a, b)
        || String(a.level).localeCompare(String(b.level))),
    [all, classLevel],
  );

  const express = useMemo(() => expressLessons(openCourses), [openCourses]);

  // Continuer à apprendre: the real last lesson, its still and chapter bar.
  const resume = useMemo(() => {
    if (!lastLesson) return null;
    const course = all.find((c) => c.id === lastLesson.path);
    const ref = course ? locateLesson(course, lastLesson.lessonId) : null;
    return { course, ref };
  }, [lastLesson, all]);

  // "Tests de chapitre" lands on the syllabus that owns the tests: the class's
  // most-advanced course, or its first open course when nothing is started.
  const chapterTestTarget = useMemo(() => {
    if (openCourses.length === 0) return null;
    let best = openCourses[0];
    let bestPoints = -1;
    for (const c of openCourses) {
      const s = summarize(lessonIdsByCourse.get(c.id) ?? [], progress as ProgressMap);
      if (s.started > 0 && s.points > bestPoints) { best = c; bestPoints = s.points; }
    }
    const modules: any[] = Array.isArray(best?.modules) ? best.modules : [];
    const ready = modules.findIndex((m) => {
      const ids = (Array.isArray(m?.lessons) ? m.lessons : []).map((l: any) => l?.id).filter(Boolean);
      return ids.length > 0 && chapterTestReady(summarize(ids, progress as ProgressMap));
    });
    return { course: best, chapterIndex: ready >= 0 ? ready : undefined };
  }, [openCourses, lessonIdsByCourse, progress]);

  // S’entraîner counts: only true numbers; nothing shows while the bank loads.
  const quizzesQ = usePracticeQuizzes();
  const bankCount = useMemo(
    () => (quizzesQ.data ? bankQuestionCount(quizzesQ.data as any[], classLevel) : null),
    [quizzesQ.data, classLevel],
  );
  const bankMeta = bankCount
    ? t(`${bankCount} questions des cours${classLabel ? ` ${classLabel}` : ''}`, `${bankCount} kesyon kou${classLabel ? ` ${classLabel}` : ''}`)
    : '';
  const testCounts = useMemo(
    // NS IV revises for the Bac: its tests are never locked (CourseDetail).
    () => chapterTestCount(openCourses, (ids, c) => c?.level === 'NSIV' || chapterTestReady(summarize(ids, progress as ProgressMap))),
    [openCourses, progress],
  );
  const testsMeta = testCounts.total === 0 ? ''
    : testCounts.open === testCounts.total || testCounts.open === 0 ? t(`${testCounts.total} tests`, `${testCounts.total} tès`)
    : t(`${testCounts.open} prêts / ${testCounts.total} tests`, `${testCounts.open} pare / ${testCounts.total} tès`);

  // "Au Bac par matière" left the Cours tab in R2: its subjects are Mes
  // matières now (one source), and each subject's Bac status and practice
  // live on Examens › the subject page (SubjectReadiness).

  // Téléchargés: the packs on this phone, live.
  const [stored, setStored] = useState<StoredPack[]>([]);
  useEffect(() => {
    let alive = true;
    packLibrary.list().then((p) => { if (alive) setStored(p); }).catch(() => {});
    const off = packLibrary.subscribe((p) => { if (alive) setStored(p); });
    return () => { alive = false; off?.(); };
  }, []);
  const openPacks = (kind?: 'exam' | 'practice', level?: string) => {
    tapLight();
    (navigation as any).navigate('Exams', { screen: 'OfflinePacks', params: { ...(kind ? { kind } : {}), ...(level ? { level } : {}) }, initial: false });
  };

  const openCourse = (course: any, chapterIndex?: number) =>
    navigation.navigate('CourseDetail', {
      courseId: course.id,
      courseName: course.name,
      ...(chapterIndex != null ? { chapterIndex } : {}),
    });
  const openLesson = (course: any, lessonId: string) =>
    navigation.navigate('CourseDetail', { courseId: course.id, courseName: course.name, lessonId });

  const segments = useMemo(() => {
    const out: { key: Segment; label: string }[] = [
      { key: 'mine', label: t('Mes cours', 'Kou mwen') },
      { key: 'series', label: t('Séries', 'Seri') },
    ];
    if (express.length > 0) out.push({ key: 'express', label: 'Express' });
    out.push({ key: 'downloads', label: t('Téléchargés', 'Telechaje') });
    return out;
  }, [express.length, isCreole]); // eslint-disable-line react-hooks/exhaustive-deps
  // A segment that vanished (no Express any more) falls back to Mes cours.
  const activeSegment: Segment = segments.some((s) => s.key === segment) ? segment : 'mine';

  const header = (
    <ScreenHeader
      title={t('Cours', 'Kou')}
      subtitle={classLabel ? `${t('Ton programme', 'Pwogram ou')}${META_SEP}${classLabel}` : t('Ton programme', 'Pwogram ou')}
      style={centerColumn}
    >
      {/* The pack's search bar: one tap into the app-wide search. */}
      <Press
        onPress={openSearch}
        accessibilityRole="search"
        accessibilityLabel={t('Rechercher dans EdLight', 'Chèche nan EdLight')}
        style={({ pressed }) => ({
          marginTop: 16, minHeight: 44, borderRadius: 10, backgroundColor: colors.surface,
          flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, opacity: pressed ? 0.7 : 1,
        })}
      >
        <Icon as={Search} color={colors.muted} size="md" />
        <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted }}>{t('Rechercher dans EdLight', 'Chèche nan EdLight')}</Text>
      </Press>
      <CoursTabs options={segments} value={activeSegment} onChange={setSegment} style={{ marginTop: 18 }} />
    </ScreenHeader>
  );

  if (!courses && (isLoading || isError)) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
        {header}
        {isLoading ? (
          <View style={[{ paddingHorizontal: COURS_GUTTER, marginTop: 24 }, centerColumn]}>
            <SkeletonGrid tiles={4} label={t('Chargement des cours…', 'N ap chaje kou yo…')} />
            <SkeletonRows rows={2} style={{ marginTop: 24 }} />
          </View>
        ) : <ErrorState title={t('Les cours n’ont pas pu être chargés', 'Kou yo pa t ka chaje')} onRetry={() => refetch()} />}
      </SafeAreaView>
    );
  }

  /* ── Pieces ────────────────────────────────────────────────────────── */
  const grid = (children: React.ReactNode) => (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 22 }}>{children}</View>
  );

  /** Lessons done in a course (watched or more), for the board's bar and "3/24 leçons". */
  const doneIn = (course: any) => (lessonIdsByCourse.get(course.id) ?? []).filter((id) => isLessonDone(id, progress as ProgressMap)).length;

  /**
   * A subject with a class course (one subject source), as main showed it:
   * the course's real board still, its name in bold, "3/24 leçons" + bar;
   * "● À travailler" first when the subject has chapters to work on.
   */
  const subjectCard = (s: StudentSubject) => {
    const course = s.course;
    const lessons = countLessons(course);
    const done = doneIn(course);
    const count = done > 0 ? `${done}/${lessons} ${t('leçons', 'leson')}` : t(`${lessons} ${lessons > 1 ? 'leçons' : 'leçon'}`, `${lessons} leson`);
    return (
      <CourseTile
        key={s.subject}
        course={course}
        levelLabel={levelLabelOf(course.level)}
        showLevel={false}
        title={withoutLevel(displayCourseName(course.name), levelLabelOf(course.level))}
        lessons={lessons}
        done={done}
        isCreole={isCreole}
        width={halfW}
        onPress={() => openCourse(course)}
        status={s.weak > 0 ? <StatusTag state="weak" detail={count} isCreole={isCreole} /> : undefined}
      />
    );
  };

  /**
   * A subject with Bac questions but no class course: a quiet row (44pt
   * subject tile, no pastel cover grid), to the subject's Bac page.
   */
  const bacSubjectRow = (s: StudentSubject, last: boolean) => {
    const name = subjectDisplayName(s.subject);
    const count = t(`${s.bacCount} questions du Bac`, `${s.bacCount} kesyon Bak`);
    return (
      <MediaRow
        key={s.subject}
        leading={<SubjectTile subject={s.subject} size={ROW_ART} />}
        title={name}
        meta={s.weak > 0 ? <View style={{ marginTop: 2 }}><StatusTag state="weak" detail={count} isCreole={isCreole} /></View> : count}
        accessibilityLabel={[name, s.weak > 0 ? t('À travailler', 'Pou travay') : '', count].filter(Boolean).join(', ')}
        onPress={() => {
          tapLight();
          (navigation as any).navigate('Exams', { screen: 'SubjectReadiness', initial: false, params: { subject: s.subject, from: 'courses' } });
        }}
        last={last}
      />
    );
  };

  /** A class course (Séries > Cours par classe): main's board tile. */
  const courseCard = (course: any) => (
    <CourseTile
      key={course.id}
      course={course}
      levelLabel={levelLabelOf(course.level)}
      showLevel={false}
      title={withoutLevel(displayCourseName(course.name), levelLabelOf(course.level))}
      lessons={countLessons(course)}
      done={doneIn(course)}
      isCreole={isCreole}
      width={halfW}
      onPress={() => openCourse(course)}
    />
  );

  /** A series poster (3:4, series only): "Histoire d'Haïti", "NS I / 7 épisodes". */
  const seriesCard = (course: any) => {
    const level = levelLabelOf(course.level);
    const title = withoutLevel(displayCourseName(course.name), level);
    const n = videoCount(course) || countLessons(course);
    const meta = [level, t(`${n} ${n > 1 ? 'épisodes' : 'épisode'}`, `${n} epizòd`)].filter(Boolean).join(META_SEP);
    return (
      <Press key={course.id} onPress={() => openCourse(course)} accessibilityRole="button" accessibilityLabel={`${title}, ${meta}`}
        style={({ pressed }) => ({ width: halfW, opacity: pressed ? 0.7 : 1 })}>
        <Poster uris={courseStills(course)} subject={course} width={halfW} />
        <Text numberOfLines={2} style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: colors.ink, marginTop: 7 }}>{title}</Text>
        <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, fontVariant: ['tabular-nums'] }}>{meta}</Text>
      </Press>
    );
  };

  /**
   * One series alone (R2): a full-width 16:9 banner, title and meta below,
   * never a half-width poster beside an empty half. Posters (3:4) from two up.
   */
  const seriesBanner = (course: any) => {
    const level = levelLabelOf(course.level);
    const title = withoutLevel(displayCourseName(course.name), level);
    const n = videoCount(course) || countLessons(course);
    const meta = [level, t(`${n} ${n > 1 ? 'épisodes' : 'épisode'}`, `${n} epizòd`)].filter(Boolean).join(META_SEP);
    return (
      <Press key={course.id} onPress={() => openCourse(course)} accessibilityRole="button" accessibilityLabel={`${title}, ${meta}`}
        style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
        <Still uris={courseStills(course)} subject={course} width={innerW} aspect="wide" crop={boardCropFor(course)} />
        <Text numberOfLines={2} style={{ fontFamily: fonts.bold, fontSize: 17, lineHeight: 21, color: colors.ink, marginTop: 10 }}>{title}</Text>
        <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 17, color: colors.faint, marginTop: 2, fontVariant: ['tabular-nums'] }}>{meta}</Text>
      </Press>
    );
  };
  const seriesShelf = (list: any[]) => (list.length === 1 ? seriesBanner(list[0]) : grid(list.map(seriesCard)));

  const expressRow = (it: ExpressItem, last: boolean) => (
    <MediaRow
      key={`${it.course.id}:${it.lesson.id}`}
      leading={<RowStill uris={lessonStills(it.lesson, it.course)} subject={it.course} topic={it.course?.modules?.[it.unitIndex]?.title || it.lesson.title} crop={boardCropFor(it.course)} />}
      title={it.lesson.title}
      meta={`${Math.round(it.minutes)} min${META_SEP}${withoutLevel(displayCourseName(it.course.name), levelLabelOf(it.course.level))}`}
      onPress={() => openLesson(it.course, it.lesson.id)}
      last={last}
    />
  );

  const revisionRow = (last: boolean) => (
    <MediaRow
      leading={<IllustrationTile name="revision" size={ROW_ART} />}
      title={t('Révision', 'Revizyon')}
      meta={revisionMeta || t('Tes questions à revoir', 'Kesyon pou revize')}
      onPress={openRevision}
      last={last}
    />
  );

  const empty = (
    <View style={{ marginTop: 24 }}>
      <EmptyState inline illustration="empty" title={t('Pas encore de cours ici', 'Poko gen kou la a')} />
    </View>
  );

  /* ── Segments ──────────────────────────────────────────────────────── */
  const mine = openCourses.length === 0 && mySubjects.length === 0 ? empty : (
    <>
      {/* One subject source (utils/studentSubjects): the class courses as
          boards, then the Bac-only subjects as quiet rows, same order. */}
      <SectionHead title={t('Mes matières', 'Matyè mwen')} style={{ marginTop: 24 }} />
      {courseSubjects.length > 0 ? grid(courseSubjects.map(subjectCard)) : null}
      {bacOnlySubjects.length > 0 ? (
        <View style={{ marginTop: courseSubjects.length > 0 ? 18 : 0 }}>
          {(subjectsAll ? bacOnlySubjects : bacOnlySubjects.slice(0, BAC_ROWS)).map((s, i, arr) =>
            bacSubjectRow(s, i === arr.length - 1 && (subjectsAll || bacOnlySubjects.length <= BAC_ROWS)))}
          {!subjectsAll && bacOnlySubjects.length > BAC_ROWS ? (
            <MediaRow
              leading={<IllustrationTile name="bac" size={ROW_ART} />}
              title={t('Toutes les matières du Bac', 'Tout matyè Bak yo')}
              meta={t(`${bacOnlySubjects.length - BAC_ROWS} de plus`, `${bacOnlySubjects.length - BAC_ROWS} anplis`)}
              onPress={() => setSubjectsAll(true)}
              last
            />
          ) : null}
        </View>
      ) : null}

      {resume?.course && resume.ref ? (() => {
        const { course, ref } = resume;
        const cp = chapterProgress(ref.unit, progress as ProgressMap);
        const subj = subjectName(course.subject, isCreole);
        const meta = `${subj}${META_SEP}${t('Chapitre', 'Chapit')} ${ref.unitIndex + 1}`;
        return (
          <>
            <SectionHead title={t('Continuer à apprendre', 'Kontinye aprann')} />
            <Press onPress={() => openLesson(course, ref.lesson.id)} accessibilityRole="button"
              accessibilityLabel={`${t('Continuer', 'Kontinye')} : ${ref.lesson.title}, ${meta}`}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, opacity: pressed ? 0.7 : 1 })}>
              <Still uris={lessonStills(ref.lesson, course)} subject={course} topic={ref.unit?.title} crop={boardCropFor(course)}
                width={128} aspect="wide" play playSize={30} duration={durationBadge(lessonMinutes(ref.lesson))} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={2} style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: colors.ink }}>{ref.lesson.title}</Text>
                <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted }}>{meta}</Text>
                <ThinBar pct={cp.pct} style={{ marginTop: 8 }} />
              </View>
            </Press>
          </>
        );
      })() : null}

      {originals.length > 0 ? (
        <>
          <SectionHead title={t('Les séries originales', 'Seri orijinal yo')} action={t('Tout voir', 'Wè tout')} onAction={() => setSegment('series')} />
          {seriesShelf(originals.slice(0, 2))}
        </>
      ) : null}

      {express.length > 0 ? (
        <>
          <SectionHead
            title={t('Révision express', 'Revizyon ekspre')}
            {...(express.length > EXPRESS_ROWS ? { action: t('Tout voir', 'Wè tout'), onAction: () => setSegment('express') } : {})}
          />
          {express.slice(0, EXPRESS_ROWS).map((it, i, arr) => expressRow(it, i === arr.length - 1))}
        </>
      ) : null}

      <SectionHead title={t('S’entraîner', 'Egzèse w')} />
      {revisionRow(false)}
      <MediaRow
        leading={<IllustrationTile name="cards" size={ROW_ART} />}
        title={t('Banque de questions', 'Bank kesyon')}
        meta={bankMeta || undefined}
        onPress={() => navigation.navigate('Quizzes', (classLevel ? { level: classLevel } : {}) as any)}
        last={!chapterTestTarget}
      />
      {chapterTestTarget ? (
        <MediaRow
          leading={<IllustrationTile name="progress" size={ROW_ART} />}
          title={t('Tests de chapitre', 'Tès chapit')}
          meta={testsMeta || undefined}
          onPress={() => openCourse(chapterTestTarget.course, chapterTestTarget.chapterIndex)}
          last
        />
      ) : null}

    </>
  );

  const series = (
    <>
      {originals.length > 0 ? (
        <>
          <SectionHead title={t('Les séries originales', 'Seri orijinal yo')} />
          {seriesShelf(originals)}
        </>
      ) : null}
      <SectionHead title={t('Cours par classe', 'Kou pa klas')} />
      {availableLevels.length > 1 ? (
        <ClassChips
          options={availableLevels.map((l) => ({ key: l.code, label: l.label }))}
          value={seriesLevel ?? availableLevels[0].code}
          onChange={(k) => setLevelChoice(k)}
          style={{ marginBottom: 14, marginTop: -2 }}
        />
      ) : null}
      {seriesCourses.length > 0 ? grid(seriesCourses.map(courseCard)) : empty}
    </>
  );

  const expressList = (
    <>
      <SectionHead title={t('Révision express', 'Revizyon ekspre')} />
      {express.map((it, i, arr) => expressRow(it, i === arr.length - 1))}
    </>
  );

  const downloads = (
    <>
      <SectionHead title={t('Sur ce téléphone', 'Sou telefòn sa a')} />
      {stored.length === 0 ? (
        <EmptyState
          inline
          illustration="offline"
          title={t('Aucun téléchargement', 'Pa gen telechajman')}
          ctaLabel={t('Télécharger des examens', 'Telechaje egzamen')}
          onCta={() => openPacks('exam', classLevel ?? undefined)}
        />
      ) : (
        <>
          {stored.map((p) => {
            const meta = [
              p.questionCount > 0 ? t(`${p.questionCount} questions`, `${p.questionCount} kesyon`) : '',
              formatPackSize(p.sizeBytes),
            ].filter(Boolean).join(META_SEP);
            return (
              <MediaRow
                key={p.id}
                leading={<IllustrationTile name={p.kind === 'exam' ? 'bac' : 'offline'} size={ROW_ART} />}
                title={p.title}
                meta={meta}
                onPress={() => openPacks(p.kind as 'exam' | 'practice', p.level || undefined)}
              />
            );
          })}
          <MediaRow
            leading={<IllustrationTile name="offline" size={ROW_ART} />}
            title={t('Gérer les téléchargements', 'Jere telechajman yo')}
            onPress={() => openPacks()}
            last
          />
        </>
      )}
    </>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        refreshControl={<RefreshControl refreshing={isFetching} onRefresh={refetch} tintColor={colors.azure} />}
        contentContainerStyle={{ paddingBottom: tabBarSpace(insets.bottom) + 24 }}
        showsVerticalScrollIndicator={false}
      >
        {header}
        <View
          onLayout={(e) => { const w = Math.round(e.nativeEvent.layout.width) - COURS_GUTTER * 2; if (w > 0 && w !== innerW) setInnerW(w); }}
          style={[{ paddingHorizontal: COURS_GUTTER }, centerColumn]}
        >
          {activeSegment === 'mine' ? mine
            : activeSegment === 'series' ? series
            : activeSegment === 'express' ? expressList
            : downloads}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
