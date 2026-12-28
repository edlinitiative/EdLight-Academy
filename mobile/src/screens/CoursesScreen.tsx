import React, { useState, useMemo } from 'react';
import { View, Text, ScrollView, RefreshControl, FlatList } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useScrollToTop, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Search, X, BookOpen, ChevronRight, ListChecks, ClipboardCheck, CirclePlay } from 'lucide-react-native';
import { useCourses } from '../hooks/useData';
import { SUBJECT_META } from '../utils/subjectMeta';
import useStore from '../contexts/store';
import { ErrorState, EmptyState } from '../components/StateViews';
import { summarize, courseLessonIds, chapterTestReady, type ProgressMap } from '../utils/mastery';
import { CoursesParamList } from '../navigation/CoursesNavigator';
import { useTheme } from '../theme/theme';
import PressableScale from '../components/ui/PressableScale';
import SearchField from '../components/ui/SearchField';
import { useContentContainerStyle } from '../components/ui/ContentContainer';
import { displayCourseName } from '../utils/courseName';
import { LargeTitle, Press, Sheet, Row, SectionHead, SECTION_GAP, BottomAction, BOTTOM_ACTION_HEIGHT_WITH_LINK } from '../components/bd';
import Button from '../components/ui/Button';
import { CourseTile, CourseResultRow, CourseListRow } from '../components/courses/CourseCards';
import { compareCourseNames } from '../components/home/homeLayout';
import { summarizeCourse } from '../components/journey/home/homeJourney';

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
  const isAuthenticated = useStore((s) => s.isAuthenticated);
  const toggleAuthModal = useStore((s) => s.toggleAuthModal);
  const setActiveTab = useStore((s) => s.setActiveTab);
  // Guests get the sign-in BottomAction (r8); keep the last rows clear of it.
  const guestSpace = isAuthenticated ? 0 : BOTTOM_ACTION_HEIGHT_WITH_LINK;
  const lastLesson = lastActivity?.type === 'lesson' && lastActivity.path ? lastActivity : null;
  const { colors, fonts } = useTheme();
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

  const levelCourses = useMemo(
    () => all
      .filter((c) => c.level === selectedLevel)
      // Alphabetical by subject name — the same order as Home's "Mes cours" (r7).
      .sort(compareCourseNames),
    [all, selectedLevel],
  );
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
      {searchOpen ? <X color={colors.azure} size={22} strokeWidth={2} /> : <Search color={colors.azure} size={22} strokeWidth={2} />}
    </PressableScale>
  );

  const header = (
    <View style={[{ backgroundColor: colors.bg, paddingHorizontal: 16, paddingTop: 12 }, centerColumn]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <LargeTitle>{t('Cours', 'Kou')}</LargeTitle>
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
        <View accessibilityRole="tablist" style={{ marginTop: 4, borderBottomWidth: 1, borderBottomColor: colors.border }}>
          {/* Level tabs = first-level switch (r10): 17 bold ink when chosen
              (2pt ink-blue rule), 17 medium muted otherwise. */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 24 }}>
            {availableLevels.map((l) => {
              const on = l.code === selectedLevel;
              return (
                <Press
                  key={l.code}
                  onPress={() => setLevelChoice(l.code)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  style={{ paddingVertical: 10, borderBottomWidth: 2, borderBottomColor: on ? colors.azure : 'transparent' }}
                >
                  <Text style={{ fontFamily: on ? fonts.bold : fonts.medium, fontSize: 17, lineHeight: 22, color: on ? colors.ink : colors.muted }}>{l.label}</Text>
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
          <View style={{ paddingHorizontal: 16, marginTop: 24, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 20 }}>
            {[0, 1, 2, 3].map((i) => (
              <View key={i} style={{ width: '48%' }}>
                <View style={{ aspectRatio: 16 / 9, backgroundColor: colors.surface }} />
                <View style={{ height: 14, width: '70%', marginTop: 10, backgroundColor: colors.surface }} />
              </View>
            ))}
          </View>
        ) : <ErrorState onRetry={() => refetch()} />}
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
          contentContainerStyle={[{ flexGrow: 1, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 140 + guestSpace }, centerColumn]}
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
              icon={<Search color={colors.azure} size={34} strokeWidth={1.75} />}
              message={t('Aucun cours trouvé.', 'Nou pa jwenn okenn kou.')}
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
          contentContainerStyle={{ paddingBottom: 140 + guestSpace }}
          showsVerticalScrollIndicator={false}
        >
          <View style={[{ paddingHorizontal: 16 }, centerColumn]}>
            {classCourses.length === 0 ? (
              <View style={{ marginTop: 16 }}>
                <EmptyState
                  icon={<BookOpen color={colors.azure} size={34} strokeWidth={1.75} />}
                  message={t('Pas encore de cours ici', 'Poko gen kou la a')}
                />
              </View>
            ) : classCourses.length <= 2 ? (
              // One or two courses: full-width rows, not a half-empty grid.
              <Sheet style={{ marginTop: 8, borderTopWidth: 0 }}>
                {classCourses.map(({ course, lessons, done }) => (
                  <CourseListRow
                    key={course.id}
                    course={course}
                    title={withoutLevel(displayCourseName(course.name), levelLabelOf(course.level))}
                    lessons={lessons}
                    done={done}
                    isCreole={isCreole}
                    onPress={() => openCourse(course)}
                  />
                ))}
              </Sheet>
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
                <SectionHead title={t('S’entraîner', 'Egzèse w')} />
                <Sheet>
                  {lastLesson ? (
                    <Row
                      left={<CirclePlay size={20} color={colors.muted} strokeWidth={2} />}
                      title={t('Continuer', 'Kontinye')}
                      subtitle={lastLesson.title}
                      onPress={() => navigation.navigate('CourseDetail', {
                        courseId: lastLesson.path,
                        courseName: lastLesson.subtitle,
                        ...(lastLesson.lessonId ? { lessonId: lastLesson.lessonId } : {}),
                      })}
                      accessibilityLabel={`${t('Continuer', 'Kontinye')} : ${lastLesson.title}`}
                      right={<ChevronRight color={colors.faint} size={18} />}
                      // r8: a row with a value line is 64pt, a single-line row 52pt.
                      style={{ minHeight: 64, paddingVertical: 10 }}
                    />
                  ) : null}
                  <Row
                    left={<ListChecks size={20} color={colors.muted} strokeWidth={2} />}
                    title={t('Banque de questions', 'Bank kesyon')}
                    // S’entraîner takes its level from here (r10: no level menu there).
                    onPress={() => navigation.navigate('Quizzes', (selectedLevel ? { level: selectedLevel } : {}) as any)}
                    accessibilityLabel={t('Banque de questions', 'Bank kesyon')}
                    right={<ChevronRight color={colors.faint} size={18} />}
                    style={{ minHeight: 52, paddingVertical: 10 }}
                  />
                  {chapterTestTarget ? (
                    <Row
                      left={<ClipboardCheck size={20} color={colors.muted} strokeWidth={2} />}
                      title={t('Tests de chapitre', 'Tès chapit')}
                      onPress={() => openCourse(chapterTestTarget.course, chapterTestTarget.chapterIndex)}
                      // No count: the question bank has none cheaply, and the two
                      // rows show values together or not at all (r7).
                      accessibilityLabel={t('Tests de chapitre', 'Tès chapit')}
                      right={<ChevronRight color={colors.faint} size={18} />}
                      style={{ minHeight: 52, paddingVertical: 10 }}
                    />
                  ) : null}
                </Sheet>
              </View>
            ) : null}

          </View>
        </ScrollView>
      )}
      {!isAuthenticated ? (
        <BottomAction>
          <Button label={t('Créer un compte', 'Kreye yon kont')} onPress={() => { setActiveTab('signup'); toggleAuthModal(); }} fullWidth />
          <Button variant="text" size="sm" label={t('Se connecter', 'Konekte')} onPress={() => { setActiveTab('signin'); toggleAuthModal(); }} fullWidth />
        </BottomAction>
      ) : null}
    </SafeAreaView>
  );
}
