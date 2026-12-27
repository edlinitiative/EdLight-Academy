import { Press } from '../components/bd';
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, Pressable, RefreshControl, Modal, FlatList,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReduceMotion, modalAnimation } from '../utils/motion';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  ChevronLeft, ChevronRight, CheckCircle2, SlidersHorizontal, X,
} from 'lucide-react-native';
import { fetchFullCatalog } from '../utils/examCatalog';
import { normalizeSubject, normalizeExamTitle, examTitleParts, subjectDisplayName, isListedExam } from '../utils/examUtils';
import { loadAllExamResultSummaries } from '../services/examResults';
import { sessionRowName } from '../../../shared/examNaming';
import useStore from '../contexts/store';
import { gradeProfile } from '../config/trackConfig';
import { deriveSignals, selectAdaptiveItems } from '../services/adaptiveEngine';
import { useColors, useTheme, fonts } from '../theme/theme';
import { ErrorState, EmptyState, Skeleton } from '../components/StateViews';
import SearchField from '../components/ui/SearchField';
import Button from '../components/ui/Button';
import { useContentContainerStyle } from '../components/ui/ContentContainer';
import { ExamsParamList } from '../navigation/ExamsNavigator';
import { examStackRoot } from '../navigation/navHelpers';

type Route = RouteProp<ExamsParamList, 'ExamBrowser'>;
type Nav = NativeStackNavigationProp<ExamsParamList, 'ExamBrowser'>;

// Screen title per level — [fr, ht], resolved through the screen's `t` helper.
const LEVEL_LABEL: Record<string, [string, string]> = {
  terminale: ['Terminale (Bac)', 'Tèminal (Bak)'],
  '9e': ['9ème Année', '9yèm Ane'],
  university: ['Université', 'Inivèsite'],
};

const LEVEL_FILTER_MAP: Record<string, string[]> = {
  terminale: ['baccalaureat', 'bac', 'terminale'],
  '9e': ['9eme', '9ème', '9e', 'neuvieme', 'neuvième'],
  university: ['universite', 'université', 'university'],
};

// gradeProfile().examLevel → this screen's route-level keys, so a student's
// grade can pick the default pool (POSTBAC → université concours, 9e → 9ème).
const EXAM_LEVEL_TO_ROUTE: Record<string, string> = {
  baccalaureat: 'terminale',
  universite: 'university',
  '9eme_af': '9e',
};

// Short, human labels for the dismissible "level context" chip (FR / HT).
const CURATED_LEVEL_LABEL: Record<string, [string, string]> = {
  terminale: ['Terminale · Bac', 'Tèminal · Bak'],
  '9e': ['9ème année', '9yèm ane'],
  university: ['Préfac · Concours', 'Prefak · Konkou'],
};

/**
 * One paper as a row of a ruled sheet (EdLight Code's list: one surface,
 * hairlines between rows, no card per item). Under a subject the row is named
 * by what tells papers apart (nickname, filière, session: shared/examNaming,
 * the web's naming); the year is the section heading, so it only leads the
 * row when years are mixed (search, "sorted for your level").
 */
function ExamRow({
  exam,
  attemptInfo,
  onPress,
  showSubject,
  showYear,
  first,
  last: _last,
}: {
  exam: any;
  attemptInfo?: { percentage: number | null; attempted: boolean } | null;
  onPress: () => void;
  showSubject: boolean;
  showYear: boolean;
  first: boolean;
  last: boolean;
}) {
  const language = useStore((s) => s.language);
  const { colors } = useTheme();
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);

  const parts = examTitleParts(exam);
  const subject = parts.subject || normalizeSubject(exam.subject ?? '') || t('Examen', 'Egzamen');
  const subjectLabel = subjectDisplayName(subject);
  const named = sessionRowName({ ...exam, _topic: parts.topic, _session: parts.session, _examType: parts.examType }, isCreole ? 'ht' : 'fr');
  const yearNum = parts.year ? Number(parts.year) : 0;

  const durationMin = Number(exam.duration_minutes) || 0;
  const duration = durationMin
    ? (durationMin >= 60 ? `${Math.floor(durationMin / 60)} h${durationMin % 60 ? ` ${String(durationMin % 60).padStart(2, '0')}` : ''}` : `${durationMin} min`)
    : '';
  const title = showSubject ? subjectLabel : named.title;
  const meta = [showSubject ? named.title : '', named.subtitle, duration].filter(Boolean).join(' · ');

  const done = !!attemptInfo?.attempted;
  const pct = typeof attemptInfo?.percentage === 'number' ? Math.round(attemptInfo.percentage) : null;
  const good = pct != null && pct >= 50;
  const a11y = [subjectLabel, yearNum ? String(yearNum) : '', named.title, named.subtitle, duration, pct != null ? `${pct}%` : ''].filter(Boolean).join(', ');

  return (
    <Press
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      style={({ pressed }) => ({
        // Boards: one sheet of hairline rows on the white page (no fill card).
        flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, minHeight: 68,
        backgroundColor: pressed ? colors.surface : 'transparent',
        borderTopWidth: first ? 1 : 0, borderBottomWidth: 1, borderColor: colors.border,
      })}
    >
      {showYear ? (
        <Text
          maxFontSizeMultiplier={1.3}
          style={{ width: 46, fontFamily: fonts.heading, fontSize: 15, lineHeight: 19, color: colors.faint, fontVariant: ['tabular-nums'] }}
        >
          {yearNum ? String(yearNum) : t('Type', 'Tip')}
        </Text>
      ) : null}
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={{ fontFamily: fonts.bold, fontSize: 16, lineHeight: 20, color: colors.ink }} numberOfLines={1}>{title}</Text>
        {meta ? <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.faint }} numberOfLines={2}>{meta}</Text> : null}
      </View>
      {/* A finished paper shows its score: the number is the reason to come back. */}
      {done ? (
        pct !== null ? (
          <Text style={{ fontFamily: fonts.heading, fontSize: 14, lineHeight: 18, color: good ? colors.successInk : colors.warnInk, fontVariant: ['tabular-nums'] }}>
            {pct} %
          </Text>
        ) : (
          <CheckCircle2 color={colors.successInk} size={20} />
        )
      ) : (
        <ChevronRight color={colors.faint} size={20} />
      )}
    </Press>
  );
}

type ListItem =
  | { kind: 'year'; key: string; label: string; count: number }
  | { kind: 'exam'; key: string; exam: any; first: boolean; last: boolean };

export default function ExamBrowserScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const route = useRoute<Route>();
  const { level, subject: initialSubject, explicit } = route.params;
  const { user, language } = useStore();
  const grade = useStore((s) => s.grade);
  const colors = useColors();
  const { typeScale, isDark } = useTheme();
  const centerColumn = useContentContainerStyle('readable');
  const reduceMotion = useReduceMotion();
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);

  const [catalog, setCatalog] = useState<any[]>([]);
  const [results, setResults] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [search, setSearch] = useState('');
  const [subject, setSubject] = useState(initialSubject ?? 'Tout');
  const [yearFilter, setYearFilter] = useState('Tout');
  const [statusFilter, setStatusFilter] = useState<'all' | 'done' | 'todo'>('all');
  const [showFilters, setShowFilters] = useState(false);

  // ── Grade-based curation ──────────────────────────────────────────────────
  // Map the student's grade to an exam level; when it differs from the browser's
  // default (terminale) pool, default-filter to it so a post-Bac (or 9e) student
  // isn't dumped into 470 Bac papers. Only ever curates away from the default
  // terminale pool — an explicit level choice (9e / université card) is left as
  // is. Dismissible, never locked (see the level chip below).
  const curatedLevel = useMemo(() => {
    const mapped = EXAM_LEVEL_TO_ROUTE[gradeProfile(grade).examLevel ?? ''] ?? null;
    if (explicit) return null; // chosen on the landing's level switch
    return level === 'terminale' && mapped && mapped !== 'terminale' ? mapped : null;
  }, [grade, level, explicit]);
  const [activeLevel, setActiveLevel] = useState<string>(curatedLevel ?? level);
  const levelTouched = useRef(false);
  // Late store hydration: snap to the curated level once grade resolves, unless
  // the student has already chosen a level via the chip.
  useEffect(() => {
    if (!levelTouched.current && curatedLevel && activeLevel === level && curatedLevel !== level) {
      setActiveLevel(curatedLevel);
    }
  }, [curatedLevel, level, activeLevel]);

  // Re-apply the subject filter when navigated here with a new `subject` param
  // while this screen is already mounted (e.g. the readiness "Focus recommandé"
  // chip or a "Par matière" link tapped from another tab). useState only reads
  // its initial value on first mount, so without this the filter would go stale.
  useEffect(() => {
    if (initialSubject) setSubject(initialSubject);
  }, [initialSubject]);

  const load = useCallback(() => {
    let active = true;
    setLoading(true);
    setError(false);
    // The catalog index is cache-first and drives the list — render as soon
    // as it arrives. The "done / best score" badges come from Firestore and
    // fill in when ready; they must never block the list behind a spinner.
    // The full catalog is kept so the in-browser level filter (grade curation /
    // "tous les niveaux") can switch pools without a re-fetch.
    fetchFullCatalog()
      .then((cat) => { if (active) setCatalog(cat); })
      .catch(() => { if (active) setError(true); })
      .finally(() => { if (active) setLoading(false); });

    if (user?.uid) {
      loadAllExamResultSummaries(user.uid)
        .then((res) => { if (active) setResults(res); })
        .catch(() => {});
    } else {
      setResults({});
    }
    return () => { active = false; };
  }, [user?.uid, retryCount]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    return load();
  }, [load]);

  // Level-filtered, year-sorted pool the list renders. Level comes from the
  // in-browser selector (grade-curated by default); 'all' shows every level.
  const exams = useMemo(() => {
    let pool = catalog.filter(isListedExam);
    if (activeLevel !== 'all') {
      const filters = LEVEL_FILTER_MAP[activeLevel] ?? [];
      pool = pool.filter((e: any) => {
        const lvl = String(e.level ?? e.niveau ?? '').toLowerCase();
        return filters.some((f) => lvl.includes(f));
      });
    }
    return [...pool].sort((a: any, b: any) => {
      const ya = parseInt(String(a.year ?? '0'), 10);
      const yb = parseInt(String(b.year ?? '0'), 10);
      return yb - ya;
    });
  }, [catalog, activeLevel]);

  // Per-subject ability estimate (Adaptive Engine, Slice 3a): fold the student's
  // past exam results into a 0–100 skill per subject, reusing data already loaded
  // on this screen (catalog → subject, results → percentages). No extra fetch.
  const ability = useMemo(() => {
    const subjectById: Record<string, string> = {};
    catalog.forEach((e: any) => {
      const id = String(e.exam_id ?? e.id ?? '');
      if (id) subjectById[id] = normalizeSubject(e.subject ?? '');
    });
    const attempts = Object.entries(results)
      .map(([examId, r]: [string, any]) => ({
        subject: subjectById[examId] || '',
        quizId: examId,
        percentage: typeof r?.percentage === 'number' ? r.percentage : 0,
        timeSpent: 0,
        attemptedAtMs: typeof r?.submittedAtMs === 'number' ? r.submittedAtMs : 0,
      }))
      .filter((a) => a.attemptedAtMs && a.subject);
    return deriveSignals(attempts).ability;
  }, [catalog, results]);

  const subjects = useMemo(() => {
    const s = new Set<string>();
    exams.forEach((e) => {
      const subj = normalizeSubject(e.subject ?? '');
      if (subj && subj !== 'Autre') s.add(subj);
    });
    return ['Tout', ...Array.from(s).sort()];
  }, [exams]);

  const years = useMemo(() => {
    const y = new Set<string>();
    exams.forEach((e) => { if (e.year) y.add(String(e.year)); });
    return ['Tout', ...Array.from(y).sort((a, b) => parseInt(b) - parseInt(a))];
  }, [exams]);

  const filtered = useMemo(() => {
    return exams.filter((e) => {
      if (subject !== 'Tout') {
        const subj = normalizeSubject(e.subject ?? '');
        if (subj !== subject) return false;
      }
      if (yearFilter !== 'Tout' && String(e.year) !== yearFilter) return false;
      if (statusFilter !== 'all') {
        const examId = String(e.exam_id ?? e.id ?? '');
        const done = !!results[examId];
        if (statusFilter === 'done' && !done) return false;
        if (statusFilter === 'todo' && done) return false;
      }
      if (search) {
        const q = search.toLowerCase();
        const title = normalizeExamTitle(e).toLowerCase();
        return title.includes(q) || (e.subject ?? '').toLowerCase().includes(q);
      }
      return true;
    });
  }, [exams, subject, yearFilter, statusFilter, search, results]);

  // When a single subject is in focus and we know the student's level in it,
  // order those papers by challenge fit (stretch the strong, on-ramp the rest);
  // otherwise keep the year-desc default. Cold start (no ability) → unchanged.
  const displayed = useMemo(() => {
    const a = subject !== 'Tout' ? (ability[subject] ?? 0) : 0;
    if (!(a > 0)) return filtered;
    return selectAdaptiveItems(filtered, { ability: a });
  }, [filtered, ability, subject]);
  const adaptiveActive = subject !== 'Tout' && (ability[subject] ?? 0) > 0;
  // Year sections (the web's subject page) unless the order is not by year:
  // a search, or "sorted for your level". Then the year leads each row.
  const grouped = !adaptiveActive && !search;
  const listItems = useMemo<ListItem[]>(() => {
    const out: ListItem[] = [];
    if (!grouped) {
      displayed.forEach((exam, i) => out.push({ kind: 'exam', key: String(exam.exam_id ?? exam.id ?? i), exam, first: i === 0, last: i === displayed.length - 1 }));
      return out;
    }
    const groups = new Map<string, any[]>();
    for (const e of displayed) {
      const y = /^\d{4}$/.test(String(e.year ?? '')) ? String(e.year) : '';
      if (!groups.has(y)) groups.set(y, []);
      groups.get(y)!.push(e);
    }
    const keys = [...groups.keys()].sort((a, b) => (b ? parseInt(b, 10) : 0) - (a ? parseInt(a, 10) : 0));
    for (const y of keys) {
      const list = groups.get(y)!;
      out.push({ kind: 'year', key: `y-${y || 'type'}`, label: y || t('Sujets types', 'Sijè tip'), count: list.length });
      list.forEach((exam, i) => out.push({ kind: 'exam', key: String(exam.exam_id ?? exam.id ?? `${y}-${i}`), exam, first: i === 0, last: i === list.length - 1 }));
    }
    return out;
  }, [displayed, grouped, isCreole]); // eslint-disable-line react-hooks/exhaustive-deps

  const activeFilterCount = [subject !== 'Tout', yearFilter !== 'Tout', statusFilter !== 'all'].filter(Boolean).length;
  const levelLabelPair = LEVEL_LABEL[activeLevel] ?? LEVEL_LABEL[level];
  const levelTitle = activeLevel === 'all'
    ? t('Tous les examens', 'Tout egzamen')
    : (levelLabelPair ? t(levelLabelPair[0], levelLabelPair[1]) : level);
  const screenTitle = subject !== 'Tout' ? subjectDisplayName(subject) : levelTitle;
  const inSubject = subject !== 'Tout' ? exams.filter((e) => normalizeSubject(e.subject ?? '') === subject) : exams;
  const inSubjectDone = inSubject.filter((e) => !!results[String(e.exam_id ?? e.id ?? '')]).length;
  const curatedChipLabel = activeLevel === 'all'
    ? t('Tous les niveaux', 'Tout nivo')
    : (CURATED_LEVEL_LABEL[activeLevel]
        ? t(CURATED_LEVEL_LABEL[activeLevel][0], CURATED_LEVEL_LABEL[activeLevel][1])
        : activeLevel);

  // Stay inside the Exams stack: canGoBack() also counts the parent tab
  // navigator's history, so it's true even when this screen is the stack's
  // only route (e.g. entered straight from Home's readiness card) — goBack()
  // then switched TABS and landed the student on Accueil. Only pop when this
  // stack really has something underneath; otherwise reset to the level picker.
  const goBackToExams = useCallback(() => {
    const stackRoutes = navigation.getState()?.routes ?? [];
    if (stackRoutes.length > 1) navigation.goBack();
    else navigation.reset({ index: 0, routes: [{ name: examStackRoot(navigation) as 'ExamLanding' }] });
  }, [navigation]);

  // Toggle the level chip between the grade-curated pool and every level.
  function toggleLevel() {
    levelTouched.current = true;
    setSubject('Tout');
    setYearFilter('Tout');
    setStatusFilter('all');
    setSearch('');
    setActiveLevel((cur) => (cur === curatedLevel ? 'all' : (curatedLevel ?? level)));
  }

  // One header for the loading, error and loaded states, so nothing shifts.
  const headerRow = (withFilters: boolean) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingTop: 4, paddingBottom: 8, backgroundColor: colors.bg }}>
      <TouchableOpacity
        onPress={goBackToExams}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={t('Retour', 'Retounen')}
        style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
      >
        <ChevronLeft color={colors.ink} size={26} />
      </TouchableOpacity>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text accessibilityRole="header" numberOfLines={1} style={[typeScale.section, { color: colors.ink }]}>{screenTitle}</Text>
        {withFilters && exams.length > 0 ? (
          <Text style={[typeScale.meta, { color: colors.muted }]}>
            {[subject !== 'Tout' ? levelTitle : '', `${inSubject.length} ${t('sujets', 'sijè')}`, inSubjectDone > 0 ? `${inSubjectDone} ${t(inSubjectDone > 1 ? 'terminés' : 'terminé', 'fini')}` : ''].filter(Boolean).join(' · ')}
          </Text>
        ) : null}
      </View>
      {withFilters ? (
        <TouchableOpacity
          onPress={() => setShowFilters(true)}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={activeFilterCount > 0 ? t(`Filtres, ${activeFilterCount} actifs`, `Filt, ${activeFilterCount} aktif`) : t('Filtres', 'Filt')}
          style={{
            flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 14, marginRight: 6,
            borderRadius: 8, backgroundColor: colors.surface,
          }}
        >
          <SlidersHorizontal color={activeFilterCount > 0 ? colors.azure : colors.ink} size={17} />
          <Text style={{ fontFamily: fonts.bold, fontSize: 14, lineHeight: 18, color: activeFilterCount > 0 ? colors.azure : colors.ink }}>
            {activeFilterCount > 0 ? String(activeFilterCount) : t('Filtres', 'Filt')}
          </Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );

  if (loading)
    return (
      <SafeAreaView className="flex-1" style={{ backgroundColor: colors.bg }} edges={['top']}>
        {headerRow(false)}
        <View style={{ paddingHorizontal: 16, paddingTop: 6 }}>
          <Skeleton height={44} radius={10} />
        </View>
        {/* Card skeletons match the real ExamCard so nothing resizes on load. */}
        <View style={{ marginHorizontal: 16, marginTop: 16, borderTopWidth: 1, borderTopColor: colors.border }}>
          {Array.from({ length: 7 }).map((_, i) => (
            <View key={i} style={{ paddingVertical: 14, minHeight: 68, gap: 8, borderBottomWidth: 1, borderBottomColor: colors.border }}>
              <Skeleton width="55%" height={16} />
              <Skeleton width="40%" height={14} />
            </View>
          ))}
        </View>
      </SafeAreaView>
    );
  // The loading branch above deliberately carries the header "so nothing
  // shifts" — the error branch has to do the same, or a failed catalog fetch
  // drops the student on a bare message with no back arrow.
  if (error)
    return (
      <SafeAreaView className="flex-1" style={{ backgroundColor: colors.bg }} edges={['top']}>
        {headerRow(false)}
        <ErrorState onRetry={() => setRetryCount((n) => n + 1)} secondaryLabel={t('Retour', 'Retounen')} onSecondary={goBackToExams} />
      </SafeAreaView>
    );

  return (
    <SafeAreaView className="flex-1" style={{ backgroundColor: colors.bg }} edges={['top']}>
      {headerRow(true)}

      {/* Level context — grade-curated by default (e.g. "Préfac · Concours"),
          with a one-tap escape to browse every level. Only shown when the
          student's grade implies a different pool than the default Bac papers. */}
      {curatedLevel ? (
        <View style={{ paddingHorizontal: 16, paddingTop: 4, backgroundColor: colors.bg }}>
          <View
            style={{
              flexDirection: 'row', alignItems: 'center', gap: 12,
              paddingLeft: 16, paddingRight: 8, paddingVertical: 8,
              backgroundColor: colors.surface,
            }}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontFamily: fonts.bold, fontSize: 14, lineHeight: 18, color: colors.ink }} numberOfLines={1}>
                {curatedChipLabel}
              </Text>
              <Text style={[typeScale.label, { color: colors.muted }]} numberOfLines={1}>
                {activeLevel === curatedLevel
                  ? t('Adapté à ton profil', 'Adapte pou pwofil ou')
                  : t('Affichage de tous les examens', 'N ap montre tout egzamen')}
              </Text>
            </View>
            <TouchableOpacity
              onPress={toggleLevel}
              accessibilityRole="button"
              accessibilityLabel={
                activeLevel === curatedLevel
                  ? t('Voir tous les niveaux', 'Wè tout nivo')
                  : t('Revenir à mon niveau', 'Retounen nan nivo mwen')
              }
              style={{ minHeight: 44, paddingHorizontal: 10, justifyContent: 'center' }}
            >
              <Text style={{ fontFamily: fonts.bold, fontSize: 14, lineHeight: 18, color: colors.azure }}>
                {activeLevel === curatedLevel ? t('Tous les niveaux', 'Tout nivo') : t('Mon niveau', 'Nivo mwen')}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : null}

      {/* Search */}
      <View style={{ paddingTop: 10, paddingBottom: 6, backgroundColor: colors.bg }}>
        <SearchField
          value={search}
          onChangeText={setSearch}
          placeholder={t('Rechercher un examen…', 'Chèche yon egzamen…')}
          clearLabel={t('Effacer', 'Efase')}
          keyboardAppearance={isDark ? 'dark' : 'light'}
          style={{ marginHorizontal: 16, marginBottom: 12 }}
        />
        {/* Matière chips — ink-filled when active, grey otherwise. */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
          {subjects.map((s) => {
            const active = subject === s;
            return (
              <TouchableOpacity
                key={s}
                onPress={() => setSubject(s)}
                activeOpacity={0.8}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={{
                  minHeight: 40, paddingHorizontal: 14, borderRadius: 8, justifyContent: 'center',
                  backgroundColor: active ? colors.azureFill : colors.surface,
                }}
              >
                <Text style={{ fontFamily: fonts.bold, fontSize: 14, lineHeight: 18, color: active ? '#ffffff' : colors.ink }}>
                  {s === 'Tout' ? t('Toutes', 'Tout') : subjectDisplayName(s)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Active filters row */}
      {(yearFilter !== 'Tout' || statusFilter !== 'all') && (
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingVertical: 6, backgroundColor: colors.bg }}>
          {yearFilter !== 'Tout' && (
            <TouchableOpacity
              onPress={() => setYearFilter('Tout')}
              accessibilityRole="button"
              accessibilityLabel={t(`Retirer le filtre ${yearFilter}`, `Retire filt ${yearFilter}`)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 12, borderRadius: 8, backgroundColor: colors.surface }}
            >
              <Text style={{ fontFamily: fonts.bold, fontSize: 14, lineHeight: 18, color: colors.ink }}>{yearFilter}</Text>
              <X color={colors.muted} size={14} />
            </TouchableOpacity>
          )}
          {statusFilter !== 'all' && (
            <TouchableOpacity
              onPress={() => setStatusFilter('all')}
              accessibilityRole="button"
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 12, borderRadius: 8, backgroundColor: colors.surface }}
            >
              <Text style={{ fontFamily: fonts.bold, fontSize: 14, lineHeight: 18, color: colors.ink }}>{statusFilter === 'done' ? t('Terminés', 'Fini') : t('À faire', 'Pou fè')}</Text>
              <X color={colors.muted} size={14} />
            </TouchableOpacity>
          )}
          <TouchableOpacity onPress={() => { setYearFilter('Tout'); setStatusFilter('all'); }} accessibilityRole="button" style={{ minHeight: 36, justifyContent: 'center', paddingHorizontal: 6 }}>
            <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: colors.azure }}>{t('Effacer tout', 'Efase tout')}</Text>
          </TouchableOpacity>
        </View>
      )}

      <FlatList
        className="flex-1"
        data={listItems}
        keyExtractor={(item) => item.key}
        contentContainerStyle={[{ flexGrow: 1, paddingHorizontal: 16, paddingTop: 4, paddingBottom: 110 }, centerColumn]}
        refreshControl={
          <RefreshControl
            refreshing={false}
            onRefresh={() => setRetryCount((n) => n + 1)}
            tintColor={colors.azure}
            colors={[colors.azure]}
          />
        }
        ListHeaderComponent={
          displayed.length > 0 && !grouped ? (
            <View style={{ marginBottom: 12 }}>
              <Text style={[typeScale.meta, { color: colors.muted }]}>{displayed.length} {t('résultat', 'rezilta')}{displayed.length > 1 ? t('s', '') : ''}</Text>
              {adaptiveActive && (
                <Text style={[typeScale.meta, { color: colors.muted, marginTop: 2 }]}>
                  {t('Trié pour ton niveau', 'Klase pou nivo ou')}
                </Text>
              )}
            </View>
          ) : null
        }
        ListEmptyComponent={
          <EmptyState
            message={t('Aucun examen trouvé.', 'Nou pa jwenn okenn egzamen.')}
            ctaLabel={activeFilterCount > 0 || search ? t('Effacer les filtres', 'Efase filt yo') : undefined}
            onCta={() => { setSubject('Tout'); setYearFilter('Tout'); setStatusFilter('all'); setSearch(''); }}
          />
        }
        renderItem={({ item }) => {
          if (item.kind === 'year') {
            return (
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10, marginTop: 24, marginBottom: 8 }}>
                <Text accessibilityRole="header" style={{ fontFamily: fonts.heading, fontSize: 22, lineHeight: 26, letterSpacing: -0.4, color: colors.ink, fontVariant: ['tabular-nums'] }}>{item.label}</Text>
                <Text style={[typeScale.meta, { color: colors.muted }]}>{t(`${item.count} sujet${item.count > 1 ? 's' : ''}`, `${item.count} sijè`)}</Text>
              </View>
            );
          }
          const examId = String(item.exam.exam_id ?? item.exam.id ?? item.key);
          return (
            <ExamRow
              exam={item.exam}
              attemptInfo={results[examId] ?? null}
              showSubject={subject === 'Tout'}
              showYear={!grouped}
              first={item.first}
              last={item.last}
              onPress={() => navigation.navigate('ExamOverview', { level: activeLevel !== 'all' ? activeLevel : level, examId })}
            />
          );
        }}
      />

      {/* Filter modal */}
      <Modal visible={showFilters} transparent animationType={modalAnimation(reduceMotion, 'slide')} onRequestClose={() => setShowFilters(false)}>
        <TouchableOpacity
          style={{ flex: 1, backgroundColor: 'rgba(15,30,56,0.45)' }}
          activeOpacity={1}
          onPress={() => setShowFilters(false)}
          accessibilityRole="button"
          accessibilityLabel={t('Fermer', 'Fèmen')}
        />
        <View
          accessibilityViewIsModal
          style={{ backgroundColor: colors.bg, borderTopLeftRadius: 14, borderTopRightRadius: 14, paddingHorizontal: 16, paddingTop: 10, paddingBottom: Math.max(36, insets.bottom + 12) }}
        >
          <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, marginBottom: 14 }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}>
            <Text accessibilityRole="header" style={[typeScale.section, { color: colors.ink }]}>{t('Filtres', 'Filt')}</Text>
            <TouchableOpacity
              onPress={() => setShowFilters(false)}
              accessibilityRole="button"
              accessibilityLabel={t('Fermer', 'Fèmen')}
              style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -10 }}
            >
              <X color={colors.muted} size={22} />
            </TouchableOpacity>
          </View>

          {/* Year filter */}
          <Text style={[typeScale.meta, { color: colors.muted, marginBottom: 10 }]}>{t('Année', 'Ane')}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ marginBottom: 16 }}>
            {years.map((y) => {
              const on = yearFilter === y;
              return (
                <TouchableOpacity
                  key={y}
                  onPress={() => setYearFilter(y)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  style={{ minHeight: 40, paddingHorizontal: 14, borderRadius: 8, justifyContent: 'center', backgroundColor: on ? colors.azureFill : colors.surface }}
                >
                  <Text style={{ fontFamily: fonts.bold, fontSize: 14, lineHeight: 18, color: on ? '#ffffff' : colors.ink }}>{y === 'Tout' ? t('Toutes', 'Tout') : y}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Status filter */}
          <Text style={[typeScale.meta, { color: colors.muted, marginBottom: 10 }]}>{t('Statut', 'Eta')}</Text>
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 24 }}>
            {([
              { key: 'all', label: t('Tous', 'Tout') },
              { key: 'todo', label: t('À faire', 'Pou fè') },
              { key: 'done', label: t('Terminés', 'Fini') },
            ] as const).map((o) => {
              const on = statusFilter === o.key;
              return (
                <TouchableOpacity
                  key={o.key}
                  onPress={() => setStatusFilter(o.key)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  style={{ minHeight: 40, paddingHorizontal: 14, borderRadius: 8, justifyContent: 'center', backgroundColor: on ? colors.azureFill : colors.surface }}
                >
                  <Text style={{ fontFamily: fonts.bold, fontSize: 14, lineHeight: 18, color: on ? '#ffffff' : colors.ink }}>{o.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Button label={t('Appliquer', 'Aplike')} onPress={() => setShowFilters(false)} size="lg" fullWidth style={{ borderRadius: 10 }} />
        </View>
      </Modal>
    </SafeAreaView>
  );
}
