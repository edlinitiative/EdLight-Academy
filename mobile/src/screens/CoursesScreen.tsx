import React, { useState, useMemo } from 'react';
import { View, Text, ScrollView, RefreshControl, FlatList } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useScrollToTop, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Search, X, BookOpen, ChevronRight } from 'lucide-react-native';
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
import { Title, Tabs, Sheet, Row, SectionHead } from '../components/bd';
import { CourseTile, CourseResultRow } from '../components/courses/CourseCards';
import { joinNames, subjectRank } from '../components/courses/courseOutline';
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
 * Then the two practice entries, then "Autres niveaux" (one shelf per subject
 * across the other classes: revision below, preview above).
 *
 * No band, no greeting. Courses that are only announced show no card — one
 * honest line names them.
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

  // The student's class pill always comes first; the rest keep catalogue order.
  const pillLevels = useMemo(() => {
    if (!myLevelAvailable) return availableLevels;
    return [
      ...availableLevels.filter((l) => l.code === myLevel),
      ...availableLevels.filter((l) => l.code !== myLevel),
    ];
  }, [availableLevels, myLevel, myLevelAvailable]);

  const levelCourses = useMemo(
    () => all
      .filter((c) => c.level === selectedLevel)
      .sort((a, b) => subjectRank(a.subject) - subjectRank(b.subject)),
    [all, selectedLevel],
  );
  const openCourses = useMemo(() => levelCourses.filter((c) => !c.comingSoon), [levelCourses]);
  const soonNames = useMemo(
    () => levelCourses.filter((c) => c.comingSoon).map((c) => subjectName(c.subject, isCreole)),
    [levelCourses, isCreole],
  );

  /** Each open course of the class, with its real completion count. */
  const classCourses = useMemo(
    () => openCourses
      .map((course) => ({ course, lessons: countLessons(course), done: summarizeCourse(course, progress as ProgressMap).completed }))
      .filter((c) => c.lessons > 0),
    [openCourses, progress],
  );

  // "Autres niveaux": every other level's open courses, one shelf per subject.
  // Cards are ordered levels-below-first (revision before preview), nearest first.
  const otherShelves = useMemo(() => {
    if (!selectedLevel) return [];
    const selectedIdx = LEVELS.findIndex((l) => l.code === selectedLevel);
    const cardRank = (levelCode: string) => {
      const i = LEVELS.findIndex((l) => l.code === levelCode);
      return i < selectedIdx ? selectedIdx - i : 100 + (i - selectedIdx);
    };
    const bySubject = new Map<string, any[]>();
    for (const c of all) {
      if (c.level === selectedLevel || c.comingSoon) continue;
      bySubject.set(c.subject, [...(bySubject.get(c.subject) ?? []), c]);
    }
    return Array.from(bySubject.entries())
      .map(([code, group]) => ({ code, courses: group.sort((a, b) => cardRank(a.level) - cardRank(b.level)) }))
      .sort((a, b) => subjectRank(a.code) - subjectRank(b.code));
  }, [all, selectedLevel]);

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
      {searchOpen ? <X color={colors.ink} size={22} strokeWidth={2} /> : <Search color={colors.ink} size={22} strokeWidth={2} />}
    </PressableScale>
  );

  const header = (
    <View style={[{ backgroundColor: colors.bg, paddingHorizontal: 16, paddingTop: 12 }, centerColumn]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Title>{t('Cours', 'Kou')}</Title>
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
          contentContainerStyle={[{ flexGrow: 1, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 140 }, centerColumn]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={isFetching} onRefresh={refetch} tintColor={colors.azure} />}
          ListHeaderComponent={
            searchResults.length > 0 ? (
              <Text style={{ fontFamily: fonts.regular, fontSize: 14, lineHeight: 19, color: colors.muted, marginBottom: 10 }}>
                {searchResults.length} {t('cours', 'kou')}
              </Text>
            ) : null
          }
          ListEmptyComponent={
            <EmptyState
              icon={<Search color={colors.azure} size={34} strokeWidth={1.75} />}
              message={t('Aucun cours trouvé.', 'Nou pa jwenn okenn kou.')}
              description={t('Essaie un autre mot-clé ou explore les cours par classe.', 'Eseye yon lòt mo oswa gade kou yo pa klas.')}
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
          contentContainerStyle={{ paddingBottom: 140 }}
          showsVerticalScrollIndicator={false}
          stickyHeaderIndices={[0]}
        >
          {/* Class tabs — sticky, so the filter stays reachable down the page. */}
          <View style={[{ backgroundColor: colors.bg, paddingHorizontal: 16, paddingTop: 8 }, centerColumn]}>
            <View accessibilityRole="tablist" style={{ borderBottomWidth: 1, borderBottomColor: colors.border }}>
              <Tabs
                items={pillLevels.map((l) => ({
                  key: l.code,
                  label: l.code === myLevel ? `${l.label} · ${t('Ma classe', 'Klas mwen')}` : l.label,
                }))}
                value={selectedLevel ?? ''}
                onChange={(k) => setLevelChoice(k)}
                style={{ marginBottom: -1 }}
              />
            </View>
          </View>

          <View style={[{ paddingHorizontal: 16 }, centerColumn]}>
            {classCourses.length === 0 ? (
              <View style={{ marginTop: 16 }}>
                <EmptyState
                  icon={<BookOpen color={colors.azure} size={34} strokeWidth={1.75} />}
                  message={t('Pas encore de cours ici', 'Poko gen kou la a')}
                  description={t("Cette classe n'a pas encore de cours vidéo. Reviens bientôt !", 'Klas sa a poko gen kou videyo. Tounen talè !')}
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
                    lessons={lessons}
                    done={done}
                    isCreole={isCreole}
                    width="48%"
                    onPress={() => openCourse(course)}
                  />
                )))}
              </View>
            )}

            {soonNames.length > 0 ? (
              <Text style={{ fontFamily: fonts.regular, fontSize: 14, lineHeight: 19, color: colors.muted, marginTop: 20 }}>
                {soonNames.length > 1
                  ? t(`${joinNames(soonNames, false)} arrivent bientôt.`, `${joinNames(soonNames, true)} ap vini talè.`)
                  : t(`${soonNames[0]} arrive bientôt.`, `${soonNames[0]} ap vini talè.`)}
              </Text>
            ) : null}

            {/* Practice for the selected class */}
            {openCourses.length > 0 ? (
              <View style={{ marginTop: 32 }}>
                <SectionHead title={t("S'entraîner", 'Egzèse w')} />
                <Sheet>
                  <Row
                    title={t('Banque de questions', 'Bank kesyon')}
                    subtitle={t('Par matière et chapitre', 'Pa matyè ak chapit')}
                    onPress={() => navigation.navigate('Quizzes', {})}
                    accessibilityLabel={`${t('Banque de questions', 'Bank kesyon')}. ${t('Par matière et chapitre', 'Pa matyè ak chapit')}`}
                    right={<ChevronRight color={colors.faint} size={18} />}
                  />
                  {chapterTestTarget ? (
                    <Row
                      title={t('Tests de chapitre', 'Tès chapit')}
                      subtitle={t('Vise la maîtrise', 'Vize metriz la')}
                      onPress={() => openCourse(chapterTestTarget.course, chapterTestTarget.chapterIndex)}
                      accessibilityLabel={`${t('Tests de chapitre', 'Tès chapit')}. ${t('Vise la maîtrise', 'Vize metriz la')}`}
                      right={<ChevronRight color={colors.faint} size={18} />}
                    />
                  ) : null}
                </Sheet>
              </View>
            ) : null}

            {otherShelves.length > 0 ? (
              <SectionHead title={t('Autres niveaux', 'Lòt nivo yo')} style={{ marginTop: 32, marginBottom: 0 }} />
            ) : null}

            {otherShelves.map(({ code, courses: group }) => (
              <View key={code} style={{ marginTop: 18 }}>
                <Text
                  accessibilityRole="header"
                  style={{ marginBottom: 10, fontSize: 15, lineHeight: 20, color: colors.muted, fontFamily: fonts.bold }}
                >
                  {subjectName(code, isCreole)}
                </Text>
                {grid(group.map((course) => (
                  <CourseTile
                    key={course.id}
                    course={course}
                    levelLabel={levelLabelOf(course.level)}
                    showLevel
                    mine={course.level === myLevel}
                    lessons={countLessons(course)}
                    done={summarizeCourse(course, progress as ProgressMap).completed}
                    isCreole={isCreole}
                    width="48%"
                    onPress={() => openCourse(course)}
                  />
                )))}
              </View>
            ))}
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
