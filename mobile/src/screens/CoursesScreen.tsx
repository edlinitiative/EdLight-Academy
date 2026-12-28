import React, { useState, useMemo } from 'react';
import { View, Text, ScrollView, RefreshControl, FlatList, ActivityIndicator } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { tabBarSpace, FLOATING_BAR_GAP } from '../navigation/tabBarSpace';
import { useNavigation, useScrollToTop, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Search, X, BookOpen, ListChecks, LayoutList, ClipboardCheck, CirclePlay } from 'lucide-react-native';
import { useCourses, usePracticeQuizzes } from '../hooks/useData';
import { SUBJECT_META } from '../utils/subjectMeta';
import { subjectDisplayName, normalizeSubject } from '../utils/examUtils';
import { useBacSubjects, prepareSubjectBac } from '../components/courses/auBacSubjects';
import { useExamPreparation } from '../hooks/useExamPreparation';
import { useSkills } from '../services/skillStore';
import { chapterIndexOf, chapterRows } from '../utils/skillProgress';
import { workCountBySubject, verifyCountBySubject, useDiagnosticSummary } from '../utils/diagnosticSummary';
import { skillStateLabel, type SkillState } from '../utils/skills';
import { useSkillDotColor } from '../components/ui/SkillStatus';
import { TRACK_LEVEL } from '../config/trackConfig';
import { usePracticeRunner } from '../hooks/usePracticeSessions';
import { trackJourney } from '../utils/learningJourney';
import useStore from '../contexts/store';
import { ErrorState, EmptyState, SkeletonGrid, SkeletonRows } from '../components/StateViews';
import SubjectIcon from '../components/ui/SubjectIcon';
import { summarize, courseLessonIds, chapterTestReady, type ProgressMap } from '../utils/mastery';
import { CoursesParamList } from '../navigation/CoursesNavigator';
import { useTheme } from '../theme/theme';
import { LinearGradient } from 'expo-linear-gradient';
import PressableScale from '../components/ui/PressableScale';
import SearchField from '../components/ui/SearchField';
import { useContentContainerStyle } from '../components/ui/ContentContainer';
import { displayCourseName } from '../utils/courseName';
import { PageTitle, Press, SectionTitle, ValueRow, BottomFade, SECTION_GAP, META_SEP } from '../components/bd';
import { CourseTile, CourseResultRow } from '../components/courses/CourseCards';
import { compareCourseNames, courseSubjectName } from '../components/home/homeLayout';
import { trackCoefficients, bankQuestionCount, chapterTestCount } from '../components/courses/subjectOrder';
import { summarizeCourse } from '../components/journey/home/homeJourney';
import { tapLight } from '../utils/haptics';

type Nav = NativeStackNavigationProp<CoursesParamList, 'CourseList'>;

/**
 * Cours (DIRECTION §3, Stitch 03-cours).
 *
 * The class is a FILTER, not a destination (TestFlight, 17 août): the title
 * row, the class pills (your class first and preselected), then one shelf per
 * subject of that class. Each shelf is the subject's course for the class,
 * shown as its CHAPTERS — one class plus one subject is one course, so the
 * rail is the course's plan, and a card opens the overview on that chapter.
 * Then the two practice entries. Other levels are one tab away (NS I–IV, in
 * order, the student's class preselected), so there is no "Autres niveaux".
 *
 * No band, no greeting. Courses that are only announced show nothing.
 */
const LEVELS = [
  { code: 'NSI', label: 'NS I' },
  { code: 'NSII', label: 'NS II' },
  { code: 'NSIII', label: 'NS III' },
  { code: 'NSIV', label: 'NS IV' },
];

/** The student's grade (store) → the catalogue level that is "their" class. */
const GRADE_TO_LEVEL: Record<string, string> = {
  NS1: 'NSI', NS2: 'NSII', NS3: 'NSIII', NS4: 'NSIV',
  // Post-Bac students revise Terminale material.
  POSTBAC: 'NSIV',
};

/** "Au Bac par matière" shows this many subjects before "Toutes les matières". */
const BAC_ROWS = 4;
/** Fade above the floating tab bar, matching Examens (R14). */
const COURS_FADE = 56;
/**
 * Fade under the fixed title + level tabs, the scroll's top edge. R22: 28pt
 * (R20's 16 still read as a cut), shown only once the page has scrolled, and
 * the tabs' hairline steps aside meanwhile so the two never stack.
 */
const COURS_TOP_FADE = 28;

const levelLabelOf = (code: string) => LEVELS.find((l) => l.code === code)?.label ?? code;

/** "Mathématiques NS IV" → "Mathématiques" when the tab already says NS IV. */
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
  const grade = useStore((s) => s.grade);
  // The lesson the student was last in (the same record Home resumes from).
  const lastActivity = useStore((s) => s.lastActivity);
  const lastLesson = lastActivity?.type === 'lesson' && lastActivity.path ? lastActivity : null;
  const { colors, fonts, isDark } = useTheme();
  // Bottom edge of the fixed header, for the top fade (R20).
  const [headerBottom, setHeaderBottom] = useState<number | null>(null);
  // True once the grid has moved under the header (R22: fade on, hairline off).
  const [scrolled, setScrolled] = useState(false);
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const centerColumn = useContentContainerStyle('readable');

  const { data: courses, isLoading, isError, refetch, isFetching } = useCourses();
  const [search, setSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  // null = "auto": follow the student's class (or the first level that has
  // courses). Set only by an explicit pill tap, so a grade change in Profile
  // re-anchors the tab without fighting a stale choice.
  const [levelChoice, setLevelChoice] = useState<string | null>(null);

  // Entry points that mean "show me the whole catalog" (Home's "Voir tout")
  // send a `resetAt` nonce: back to the student's own class, search cleared.
  const resetAt = route.params?.resetAt;
  React.useEffect(() => {
    if (resetAt) {
      setLevelChoice(null);
      setSearch('');
      setSearchOpen(false);
    }
  }, [resetAt]);

  // Walking every course's modules is the expensive part and does not depend
  // on progress — cached against the catalogue (low-end Android first screen).
  const lessonIdsByCourse = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const c of courses ?? []) m.set(c.id, courseLessonIds(c));
    return m;
  }, [courses]);

  const all = useMemo(() => courses ?? [], [courses]);
  const searching = search.trim().length > 0;

  const searchResults = useMemo(() => {
    if (!searching) return [];
    const q = search.toLowerCase();
    return all.filter((c) => !c.comingSoon && (
      c.name?.toLowerCase().includes(q)
      || displayCourseName(c.name).toLowerCase().includes(q)
      || c.subject?.toLowerCase().includes(q)
      || subjectName(c.subject, false).toLowerCase().includes(q)
      || subjectName(c.subject, true).toLowerCase().includes(q)
    ));
  }, [all, search, searching]);

  const availableLevels = useMemo(
    () => LEVELS.filter((l) => all.some((c) => c.level === l.code)),
    [all],
  );

  const myLevel = GRADE_TO_LEVEL[grade ?? ''] ?? null;
  const myLevelAvailable = myLevel !== null && availableLevels.some((l) => l.code === myLevel);
  // 7e–9e students have no NS class yet: NS I (what they're headed into) leads.
  const selectedLevel = levelChoice
    ?? (myLevelAvailable ? myLevel : availableLevels[0]?.code ?? null);

  // R18: the stills follow the filière's coefficient, heaviest first, then
  // the name: the same order as Home's "Mes cours" (the look is unchanged).
  const storeTrack = useStore((s) => s.track);
  const coefficients = useMemo(() => trackCoefficients(storeTrack), [storeTrack]);
  const levelCourses = useMemo(() => {
    const weight = (c: any) => { const sub = courseSubjectName(c); return sub ? (coefficients[sub] ?? 0) : 0; };
    return all
      .filter((c) => c.level === selectedLevel)
      .sort((a, b) => weight(b) - weight(a) || compareCourseNames(a, b));
  }, [all, selectedLevel, coefficients]);
  const openCourses = useMemo(() => levelCourses.filter((c) => !c.comingSoon), [levelCourses]);

  /** Each open course of the class, with its real completion count. */
  const classCourses = useMemo(
    () => openCourses
      .map((course) => ({ course, lessons: countLessons(course), done: summarizeCourse(course, progress as ProgressMap).completed }))
      .filter((c) => c.lessons > 0),
    [openCourses, progress],
  );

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
    // Open on the chapter whose test is ready (the first one), not the top
    // of the syllabus: the tile promises a test, so land beside it.
    const modules: any[] = Array.isArray(best?.modules) ? best.modules : [];
    const ready = modules.findIndex((m) => {
      const ids = (Array.isArray(m?.lessons) ? m.lessons : []).map((l: any) => l?.id).filter(Boolean);
      return ids.length > 0 && chapterTestReady(summarize(ids, progress as ProgressMap));
    });
    return { course: best, chapterIndex: ready >= 0 ? ready : undefined };
  }, [openCourses, lessonIdsByCourse, progress]);

  // S’entraîner counts (R18): the bank's questions for this class, and the
  // class's chapter tests (open now / all). Only true numbers: nothing shows
  // while the bank loads.
  const quizzesQ = usePracticeQuizzes();
  const bankCount = useMemo(
    () => (quizzesQ.data ? bankQuestionCount(quizzesQ.data as any[], selectedLevel) : null),
    [quizzesQ.data, selectedLevel],
  );
  const bankLevel = selectedLevel ? levelLabelOf(selectedLevel) : '';
  const bankMeta = bankCount
    ? t(`${bankCount} questions des cours${bankLevel ? ` ${bankLevel}` : ''}`, `${bankCount} kesyon kou${bankLevel ? ` ${bankLevel}` : ''}`)
    : '';
  const testCounts = useMemo(
    // NS IV revises for the Bac: its tests are never locked (CourseDetail).
    () => chapterTestCount(openCourses, (ids, c) => c?.level === 'NSIV' || chapterTestReady(summarize(ids, progress as ProgressMap))),
    [openCourses, progress],
  );

  // Au Bac par matière (R10, additive; R12): on NS IV, the filière's Bac
  // subjects (same paperInTrack source as Examens' selector), heaviest
  // coefficient first, each with the student's state when known.
  const uid = useStore((s) => s.user?.uid ?? null);
  const insets = useSafeAreaInsets();
  const bacTrack = storeTrack && TRACK_LEVEL[storeTrack] === 'baccalaureat' ? storeTrack : null;
  const bacOn = selectedLevel === 'NSIV';
  const bacSubjects = useBacSubjects(bacTrack, bacOn);
  const [bacAll, setBacAll] = useState(false);
  const prep = useExamPreparation(bacOn ? 'bac' : null);
  const skillMap = useSkills(uid);
  const diag = useDiagnosticSummary();
  const skillDotColor = useSkillDotColor();
  /** subject → { pct, weak chapters, worst chapter state } (only what is true). */
  const bacState = useMemo(() => {
    const out = new Map<string, { pct: number | null; weak: number; verify: number; worst: SkillState | null }>();
    if (!bacOn || !bacSubjects) return out;
    const index = chapterIndexOf(courses as any[]);
    // "n à travailler" from the one list (workList), like Home and Examens.
    const work = workCountBySubject(diag.summary, skillMap, normalizeSubject);
    // R24: a pending diagnostic check keeps the row amber ("À vérifier").
    const verify = verifyCountBySubject(diag.summary, skillMap, normalizeSubject);
    for (const { subject } of bacSubjects) {
      const rows = chapterRows(skillMap, index, { subject });
      const pct = prep.rows.find((r) => r.subject === subject)?.pct ?? null;
      out.set(subject, { pct, weak: work.get(normalizeSubject(subject)) ?? 0, verify: verify.get(normalizeSubject(subject)) ?? 0, worst: rows[0]?.state ?? null });
    }
    return out;
  }, [bacOn, bacSubjects, courses, skillMap, prep.rows, diag.summary]);
  const bacRun = usePracticeRunner();
  const [bacBusy, setBacBusy] = useState<string | null>(null);
  const openBacSubject = (subject: string, count: number) => {
    if (bacRun.busy) return;
    const st = bacState.get(subject);
    // Known readiness → the subject page (weakest chapters, 5 targeted
    // questions each). Nothing known yet → a random 10-question set.
    if (st && (st.pct != null || st.worst)) {
      trackJourney('practice_handoff_opened', { subject, count, from: 'au-bac-subject-readiness' });
      (navigation as any).navigate('Exams', { screen: 'SubjectReadiness', initial: false, params: { subject, from: 'courses' } });
      return;
    }
    const name = subjectDisplayName(subject);
    setBacBusy(subject);
    trackJourney('practice_handoff_opened', { subject, count, from: 'au-bac-subject' });
    void bacRun.run(
      () => prepareSubjectBac(subject, name, undefined, bacTrack),
      (examId) => (navigation as any).navigate('Exams', {
        screen: 'ExamTake', initial: false,
        params: { level: 'terminale', examId, autostart: true, feedbackMode: 'immediate', paperName: t('Au Bac', 'Nan Bak'), paperSub: name },
      }),
    ).finally(() => setBacBusy(null));
  };

  // "24 tests", or "3 prêts / 24 tests" once some (not all) are open; never a
  // bare "0/24", which reads as a failing score to a new student.
  const testsMeta = testCounts.total === 0 ? ''
    : testCounts.open === testCounts.total || testCounts.open === 0 ? t(`${testCounts.total} tests`, `${testCounts.total} tès`)
    : t(`${testCounts.open} prêts / ${testCounts.total} tests`, `${testCounts.open} pare / ${testCounts.total} tès`);
  const testsA11y = testCounts.total === 0 ? ''
    : testCounts.open === testCounts.total ? testsMeta
    : t(`${testCounts.open} ouverts sur ${testCounts.total}`, `${testCounts.open} louvri sou ${testCounts.total}`);

  const openCourse = (course: any, chapterIndex?: number) =>
    navigation.navigate('CourseDetail', {
      courseId: course.id,
      courseName: course.name,
      ...(chapterIndex != null ? { chapterIndex } : {}),
    });

  const searchButton = (
    <PressableScale
      onPress={() => {
        if (searchOpen) setSearch('');
        setSearchOpen(!searchOpen);
      }}
      accessibilityRole="button"
      accessibilityLabel={searchOpen ? t('Fermer la recherche', 'Fèmen rechèch la') : t('Rechercher un cours', 'Chèche yon kou')}
      style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -8 }}
    >
      {searchOpen ? <X color={colors.ink} size={22} strokeWidth={2} /> : <Search color={colors.ink} size={22} strokeWidth={2} />}
    </PressableScale>
  );

  const header = (
    <View onLayout={(e) => setHeaderBottom(e.nativeEvent.layout.y + e.nativeEvent.layout.height)} style={[{ backgroundColor: colors.bg, paddingHorizontal: 16, paddingTop: 12 }, centerColumn]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <PageTitle>{t('Cours', 'Kou')}</PageTitle>
        {searchButton}
      </View>
      {searchOpen ? (
        <View style={{ marginTop: 12 }}>
          <SearchField
            value={search}
            onChangeText={setSearch}
            placeholder={t('Chercher un cours…', 'Chèche yon kou…')}
            clearLabel={t('Effacer', 'Efase')}
            autoFocus
          />
        </View>
      ) : null}
      {/* Class tabs, NS I–IV in order: fixed with the title (opaque, one
          hairline), so the filter stays reachable while the page scrolls under. */}
      {!searching && availableLevels.length > 0 ? (
        // The hairline sits under the tabs, inset 16 like the sections below.
        <View accessibilityRole="tablist" style={{ marginTop: 4, borderBottomWidth: 1, borderBottomColor: scrolled && !searching ? 'transparent' : colors.border }}>
          {/* Level tabs: 17 semibold, the chosen one ink with a 2pt ink-blue rule. */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 24 }}>
            {availableLevels.map((l) => {
              const on = l.code === selectedLevel;
              return (
                <Press
                  key={l.code}
                  onPress={() => setLevelChoice(l.code)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  style={{ minHeight: 44, justifyContent: 'center', paddingVertical: 10, borderBottomWidth: 2, borderBottomColor: on ? colors.azure : 'transparent' }}
                >
                  <Text style={{ fontFamily: fonts.medium, fontSize: 17, lineHeight: 22, color: on ? colors.ink : colors.muted }}>{l.label}</Text>
                </Press>
              );
            })}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );

  // Loading and failure keep the page title (the shell) — a failure is said
  // in place with a retry instead of replacing the whole tab.
  if (!courses && (isLoading || isError)) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
        {header}
        {isLoading ? (
          // Design pass 12-28: the real shapes (stills two a row, then the
          // S’entraîner rows), pulsing, instead of flat grey boxes.
          <View style={[{ paddingHorizontal: 16, marginTop: 20 }, centerColumn]}>
            <SkeletonGrid tiles={4} label={t('Chargement des cours…', 'N ap chaje kou yo…')} />
            <SkeletonRows rows={2} style={{ marginTop: SECTION_GAP }} />
          </View>
        ) : <ErrorState title={t('Les cours n’ont pas pu être chargés', 'Kou yo pa t ka chaje')} onRetry={() => refetch()} />}
      </SafeAreaView>
    );
  }

  /** Two boards a row, like the website's grid at phone width. */
  const grid = (children: React.ReactNode) => (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 22 }}>
      {children}
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      {header}

      {searching ? (
        <FlatList
          ref={scrollRef}
          data={searchResults}
          keyExtractor={(course) => course.id}
          style={{ flex: 1 }}
          contentContainerStyle={[{ flexGrow: 1, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 140 }, centerColumn]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={isFetching} onRefresh={refetch} tintColor={colors.azure} />}
          ListHeaderComponent={
            searchResults.length > 0 ? (
              <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 19, color: colors.muted, marginBottom: 10 }}>
                {searchResults.length} {t('cours', 'kou')}
              </Text>
            ) : null
          }
          ListEmptyComponent={
            <EmptyState
              inline
              Icon={Search}
              title={t('Aucun cours trouvé', 'Nou pa jwenn okenn kou')}
              ctaLabel={t('Effacer la recherche', 'Efase rechèch la')}
              onCta={() => setSearch('')}
            />
          }
          renderItem={({ item: course }) => (
            <CourseResultRow
              course={course}
              levelLabel={levelLabelOf(course.level)}
              lessons={countLessons(course)}
              isCreole={isCreole}
              onPress={() => openCourse(course)}
            />
          )}
        />
      ) : (
        <ScrollView
          ref={scrollRef}
          style={{ flex: 1 }}
          refreshControl={<RefreshControl refreshing={isFetching} onRefresh={refetch} tintColor={colors.azure} />}
          contentContainerStyle={{ paddingBottom: tabBarSpace(insets.bottom) + COURS_FADE }}
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={32}
          onScroll={(e) => {
            const past = e.nativeEvent.contentOffset.y > 4;
            if (past !== scrolled) setScrolled(past);
          }}
        >
          <View style={[{ paddingHorizontal: 16 }, centerColumn]}>
            {classCourses.length === 0 ? (
              <View style={{ marginTop: 16 }}>
                <EmptyState
                  inline
                  Icon={BookOpen}
                  title={t('Pas encore de cours ici', 'Poko gen kou la a')}
                  // Another class may have courses: offer the student's own.
                  {...(levelChoice && levelChoice !== myLevel && myLevelAvailable
                    ? { ctaLabel: t('Voir ma classe', 'Wè klas mwen'), onCta: () => setLevelChoice(null) }
                    : {})}
                />
              </View>
            ) : (
              <View style={{ marginTop: 20 }}>
                {grid(classCourses.map(({ course, lessons, done }) => (
                  <CourseTile
                    key={course.id}
                    course={course}
                    levelLabel={levelLabelOf(course.level)}
                    showLevel={false}
                    title={withoutLevel(displayCourseName(course.name), levelLabelOf(course.level))}
                    lessons={lessons}
                    done={done}
                    isCreole={isCreole}
                    width="48%"
                    onPress={() => openCourse(course)}
                  />
                )))}
              </View>
            )}

            {/* Practice for the selected class */}
            {openCourses.length > 0 ? (
              <View style={{ marginTop: SECTION_GAP }}>
                {/* R6: the 20pt section title; rows separated by spacing, no rules. */}
                <SectionTitle title={t('S’entraîner', 'Egzèse w')} style={{ marginTop: 0 }} />
                {/* R14: the one row type (ValueRow, as Examens Matières / Profil). */}
                <View>
                  {lastLesson ? (
                    <ValueRow
                      icon={CirclePlay}
                      title={t('Continuer', 'Kontinye')}
                      subtitle={lastLesson.title}
                      onPress={() => navigation.navigate('CourseDetail', {
                        courseId: lastLesson.path,
                        courseName: lastLesson.subtitle,
                        ...(lastLesson.lessonId ? { lessonId: lastLesson.lessonId } : {}),
                      })}
                      accessibilityLabel={`${t('Continuer', 'Kontinye')} : ${lastLesson.title}`}
                      last
                    />
                  ) : null}
                  <ValueRow
                    icon={ListChecks}
                    title={t('Banque de questions', 'Bank kesyon')}
                    // R20: say what the count covers (this class's lesson
                    // questions), so it doesn't read as the grand total over
                    // the Au Bac rows below.
                    subtitle={bankMeta || undefined}
                    // S’entraîner takes its level from here (r10: no level menu there).
                    onPress={() => navigation.navigate('Quizzes', (selectedLevel ? { level: selectedLevel } : {}) as any)}
                    accessibilityLabel={[t('Banque de questions', 'Bank kesyon'), bankMeta].filter(Boolean).join(', ')}
                    last
                  />
                  {chapterTestTarget ? (
                    <ValueRow
                      icon={ClipboardCheck}
                      title={t('Tests de chapitre', 'Tès chapit')}
                      subtitle={testsMeta || undefined}
                      onPress={() => openCourse(chapterTestTarget.course, chapterTestTarget.chapterIndex)}
                      accessibilityLabel={[t('Tests de chapitre', 'Tès chapit'), testsA11y].filter(Boolean).join(', ')}
                      last
                    />
                  ) : null}
                </View>
              </View>
            ) : null}

            {bacSubjects && bacSubjects.length > 0 ? (
              <View style={{ marginTop: SECTION_GAP }}>
                <SectionTitle title={t('Au Bac par matière', 'Nan Bak pa matyè')} style={{ marginTop: 0 }} />
                {(bacAll ? bacSubjects : bacSubjects.slice(0, BAC_ROWS)).map(({ subject, count }) => {
                  const name = subjectDisplayName(subject);
                  const busy = bacBusy === subject;
                  const st = bacState.get(subject);
                  const known = !!st && (st.pct != null || !!st.worst);
                  // R22: Cours counts practice QUESTIONS; readiness % lives on
                  // Examens. R24: the state dot carries its word, first in the
                  // meta: "● À travailler  /  120 questions". Amber = chapters
                  // to work on or a pending check, green = up to date, else the
                  // worst chapter's skill dot. Nothing known = no dot.
                  const upToDate = st?.pct != null && st.weak === 0 && st.verify === 0 && diag.loaded;
                  const stateWords = st?.weak ? skillStateLabel('weak', isCreole)
                    : st?.verify ? t('À vérifier', 'Pou verifye')
                    : upToDate ? t('À jour', 'Ajou')
                    : st?.worst ? skillStateLabel(st.worst, isCreole) : '';
                  const dot = st?.weak || st?.verify ? { color: colors.warn, opacity: 1 }
                    : upToDate ? { color: colors.success, opacity: 1 }
                    : st?.worst ? skillDotColor(st.worst) : null;
                  const countWords = t(`${count} questions`, `${count} kesyon`);
                  const meta = dot && stateWords ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 1 }}>
                      <View style={{ width: 7, height: 7, borderRadius: 3.5, backgroundColor: dot.color, opacity: dot.opacity }} />
                      <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted, fontVariant: ['tabular-nums'] }}>{`${stateWords}${META_SEP}${countWords}`}</Text>
                    </View>
                  ) : countWords;
                  return (
                    <ValueRow
                      key={subject}
                      // Design pass 12-28: the subject's quiet accent, icon only.
                      iconNode={<SubjectIcon subject={subject} />}
                      title={name}
                      subtitle={meta}
                      value={busy ? <ActivityIndicator size="small" color={colors.muted} /> : undefined}
                      onPress={busy ? undefined : () => openBacSubject(subject, count)}
                      chevron
                      accessibilityLabel={known
                        ? [`${name} ${t('au Bac', 'nan Bak')}`, countWords, stateWords].filter(Boolean).join(', ')
                        : t(`${name} au Bac, ${count} questions. S’entraîner sur 10`, `${name} nan Bak, ${count} kesyon. Antrene w sou 10`)}
                      last
                    />
                  );
                })}
                {/* R24: "Toutes les matières" is a real row (icon, count,
                    chevron); once open the full list stays and the row goes. */}
                {bacSubjects.length > BAC_ROWS && !bacAll ? (
                  <ValueRow
                    icon={LayoutList}
                    title={t('Toutes les matières', 'Tout matyè yo')}
                    // R26: a count in the muted 15 of the counts above, not bold ink.
                    value={<Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted, fontVariant: ['tabular-nums'] }}>{bacSubjects.length}</Text>}
                    onPress={() => { tapLight(); setBacAll(true); }}
                    chevron
                    accessibilityLabel={t(`Toutes les matières, ${bacSubjects.length}`, `Tout matyè yo, ${bacSubjects.length}`)}
                    last
                  />
                ) : null}
              </View>
            ) : null}

          </View>
        </ScrollView>
      )}
      {/* R20/R22: the page dissolves under the fixed title + level tabs (as
          it does above the tab bar) instead of being sliced by the hairline.
          Only while scrolled: at rest the hairline marks the tabs' edge. */}
      {headerBottom != null && scrolled && !searching ? (
        <LinearGradient
          pointerEvents="none"
          colors={[colors.bg, isDark ? 'rgba(11,18,32,0)' : 'rgba(255,255,255,0)']}
          style={{ position: 'absolute', left: 0, right: 0, top: headerBottom, height: COURS_TOP_FADE }}
        />
      ) : null}
      {/* R14: rows dissolve above the floating tab bar instead of being cut. */}
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: tabBarSpace(insets.bottom) - FLOATING_BAR_GAP, backgroundColor: colors.bg }} />
      <BottomFade height={COURS_FADE} style={{ bottom: tabBarSpace(insets.bottom) - FLOATING_BAR_GAP - 1 }} />
    </SafeAreaView>
  );
}
