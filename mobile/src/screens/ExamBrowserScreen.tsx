import { LinearGradient } from 'expo-linear-gradient';
import { Press, Tabs, SECTION_GAP, MiniBar, META_SEP, metaLine } from '../components/bd';
import SubpageHeader from '../components/exams/SubpageHeader';
import UiSectionTitle from '../components/ui/SectionTitle';
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, RefreshControl, Modal, FlatList, StyleSheet,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReduceMotion, modalAnimation } from '../utils/motion';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  ChevronRight, CheckCircle2, SlidersHorizontal, X,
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
import { subjectIcon } from '../utils/subjectIcon';
import { useSubjectAccentFn } from '../theme/subjectAccent';
import { paperInTrack } from '../utils/examTracks';
import { paperInSchool, schoolOptions, schoolShortName } from '../utils/examSchools';
import { ExamsParamList } from '../navigation/ExamsNavigator';
import { examStackRoot } from '../navigation/navHelpers';
import { JS_TAB_BAR } from '../onboarding/tourGeometry';
import { CORNER } from '../theme/theme';
import Icon from '../components/ui/Icon';
import AppIcon from '../components/ui/Icon';

type Route = RouteProp<ExamsParamList, 'ExamBrowser'>;
type Nav = NativeStackNavigationProp<ExamsParamList, 'ExamBrowser'>;

// Screen title per level — [fr, ht], resolved through the screen's `t` helper.
const LEVEL_LABEL: Record<string, [string, string]> = {
  // r8: the level is named the same everywhere in the exams area ("Bac · 97 sujets").
  terminale: ['Bac', 'Bak'],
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
  terminale: ['Bac', 'Bak'],
  '9e': ['9ème année', '9yèm ane'],
  university: ['Préfac / Concours', 'Prefak / Konkou'],
};

/**
 * One paper as a row of a ruled sheet (EdLight Code's list: one surface,
 * hairlines between rows, no card per item). Under a subject the row is named
 * by what tells papers apart (nickname, filière, session: shared/examNaming,
 * the web's naming); the year is the section heading, so it only leads the
 * row when years are mixed (search, "sorted for your level").
 */
/** What a row says after its title: the parts that tell papers apart. */
function examRowMeta(exam: any, isCreole: boolean, showSubject: boolean): string {
  const parts = examTitleParts(exam);
  const named = sessionRowName({ ...exam, _topic: parts.topic, _session: parts.session, _examType: parts.examType }, isCreole ? 'ht' : 'fr');
  return metaLine(showSubject ? named.title : '', named.subtitle);
}

/** "3 h", "2 h 30", "45 min" — or '' when the paper has no duration. */
function formatDuration(exam: any): string {
  const durationMin = Number(exam?.duration_minutes) || 0;
  if (!durationMin) return '';
  return durationMin >= 60 ? `${Math.floor(durationMin / 60)} h${durationMin % 60 ? ` ${String(durationMin % 60).padStart(2, '0')}` : ''}` : `${durationMin} min`;
}

function ExamRow({
  exam,
  attemptInfo,
  onPress,
  showSubject,
  showYear,
  first,
  last,
  hideMeta,
  showDuration = true,
  groupYear,
}: {
  exam: any;
  attemptInfo?: { percentage: number | null; attempted: boolean } | null;
  onPress: () => void;
  showSubject: boolean;
  showYear: boolean;
  first: boolean;
  last: boolean;
  /** The meta every row of its year shares: said once, not on each row. */
  hideMeta?: boolean;
  /** False when this paper's duration is the one the header carries. */
  showDuration?: boolean;
  /** The year heading the row sits under: its session isn't repeated. */
  groupYear?: string;
}) {
  const language = useStore((s) => s.language);
  const { colors } = useTheme();
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);

  const parts = examTitleParts(exam);
  const subject = parts.subject || normalizeSubject(exam.subject ?? '') || t('Examen', 'Egzamen');
  const subjectLabel = subjectDisplayName(subject);
  const SubjectGlyph = subjectIcon(subject);
  // Design pass 12-28: the subject's quiet accent, icon only.
  const accentOf = useSubjectAccentFn();
  const named = sessionRowName({ ...exam, _topic: parts.topic, _session: parts.session, _examType: parts.examType }, isCreole ? 'ht' : 'fr');
  const yearNum = parts.year ? Number(parts.year) : 0;

  const duration = formatDuration(exam);
  const title = showSubject ? subjectLabel : named.title;
  // Every row carries the same two-line shape: what the paper is and where it
  // comes from ("Session de juillet 2025", "Épreuve officielle 2025"). The
  // duration is said once in the page header when every paper shares it.
  void hideMeta;
  const rawKind = named.subtitle || `${t('Épreuve officielle', 'Egzamen ofisyèl')}${yearNum ? ` ${yearNum}` : ''}`;
  // Under a year heading the row doesn't repeat it: "Session de juillet 2025"
  // under "2025" says nothing new (dropped); "Épreuve officielle 2025" keeps
  // only "Épreuve officielle".
  const kind = groupYear && rawKind.endsWith(` ${groupYear}`)
    ? (/^(Session|Sesyon)\b/i.test(rawKind) ? '' : rawKind.slice(0, -(groupYear.length + 1)))
    : rawKind;
  // r11: every row is single-line 52pt. The provenance is a short muted
  // trailing value left of the chevron: "Officielle" for an official paper,
  // "Session régulière" for a session row. The year is dropped whenever a
  // heading or the year column already says it.
  const yearShown = !!groupYear || showYear;
  const kindNoYear = yearShown && yearNum && kind.endsWith(` ${yearNum}`) ? kind.slice(0, -(String(yearNum).length + 1)) : kind;
  const kindShort = /^(Épreuve officielle|Egzamen ofisyèl)$/i.test(kindNoYear) ? t('Officielle', 'Ofisyèl') : kindNoYear;
  // Across subjects the row names the subject; its topic moves into the value.
  // R7 (item 14, "Session de juillet 2025 / Ses…"): never the year a heading
  // already says, never "Session" twice, and the value wraps under the title.
  const stripYear = (x: string) => (yearShown && yearNum && x.endsWith(` ${yearNum}`) ? x.slice(0, -(String(yearNum).length + 1)) : x);
  const topic = showSubject ? stripYear(named.title || '') : '';
  const isSession = (x: string) => /^(Session|Sesyon)\b/i.test(x);
  const kindShown = topic && isSession(topic) && isSession(kindShort) ? '' : kindShort;
  const value = metaLine(topic, kindShown, showDuration ? duration : '');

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
        // r11: 52pt rows, content centred (R7: the provenance wraps under the title).
        flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, minHeight: 52,
        opacity: pressed ? 0.6 : 1,
        borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth, borderColor: colors.border,
      })}
    >
      {showYear ? (
        <Text
          maxFontSizeMultiplier={1.3}
          style={{ width: 46, fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: colors.muted, fontVariant: ['tabular-nums'] }}
        >
          {yearNum ? String(yearNum) : t('Type', 'Tip')}
        </Text>
      ) : showSubject ? (
        // Across subjects the row is named by its subject: lead with its glyph.
        // (A year column already leads ungrouped rows; one-subject pages skip it.)
        <AppIcon as={SubjectGlyph} color={accentOf(subject)} size="md" />
      ) : null}
      {/* R7: title, then its provenance as a 13 muted line under it (2 lines
          max): no trailing value cut at half the row. */}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: colors.ink }} numberOfLines={2}>{title}</Text>
        {value ? (
          <Text style={{ marginTop: 1, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted }} numberOfLines={2}>{value}</Text>
        ) : null}
      </View>
      {/* A finished paper shows its score: the number is the reason to come back. */}
      {done ? (
        pct !== null ? (
          // Direction A: the score in ink with its 3pt bar, no traffic-light colour.
          <View style={{ alignItems: 'flex-end', minWidth: 44 }}>
            <Text style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: colors.ink, fontVariant: ['tabular-nums'] }}>
              {pct} %
            </Text>
            <MiniBar value={pct} width={44} style={{ marginTop: 4 }} />
          </View>
        ) : (
          <Icon as={CheckCircle2} color={colors.successInk} size="md" />
        )
      ) : (
        <Icon as={ChevronRight} color={colors.faint} size="md" />
      )}
    </Press>
  );
}

type ListItem =
  | { kind: 'year'; key: string; label: string; count: number }
  | { kind: 'exam'; key: string; exam: any; first: boolean; last: boolean; hideMeta?: boolean };

export default function ExamBrowserScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const route = useRoute<Route>();
  const { level, subject: initialSubject, explicit, track, school, year: initialYear } = route.params;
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
  // Mon Bac's Annales rows open the browser on one year (route param `year`).
  const [yearFilter, setYearFilter] = useState(initialYear || 'Tout');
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
    // Filière chosen on the landing: that série's papers + the common ones.
    if (track) pool = pool.filter((e: any) => paperInTrack(e, track));
    // École visée chosen on the landing (Université).
    if (school) {
      const others = schoolOptions(pool).others;
      pool = pool.filter((e: any) => paperInSchool(e, school, others));
    }
    return [...pool].sort((a: any, b: any) => {
      const ya = parseInt(String(a.year ?? '0'), 10);
      const yb = parseInt(String(b.year ?? '0'), 10);
      return yb - ya;
    });
  }, [catalog, activeLevel, track, school]);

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
    const showSubject = subject === 'Tout';
    for (const y of keys) {
      const list = groups.get(y)!;
      // The meta most rows of this year share ("Session de juillet 2025 · 3 h")
      // is dropped from those rows: only what differs is said.
      const metas = list.map((e) => examRowMeta(e, isCreole, false));
      const freq = new Map<string, number>();
      metas.forEach((m) => { if (m) freq.set(m, (freq.get(m) ?? 0) + 1); });
      let common = '';
      freq.forEach((n, m) => { if (n >= 2 && n > (freq.get(common) ?? 0)) common = m; });
      out.push({ kind: 'year', key: `y-${y || 'type'}`, label: y || t('Sujets types', 'Sijè tip'), count: list.length });
      list.forEach((exam, i) => out.push({
        kind: 'exam', key: String(exam.exam_id ?? exam.id ?? `${y}-${i}`), exam, first: i === 0, last: i === list.length - 1,
        hideMeta: !!common && metas[i] === common && !showSubject,
      }));
    }
    return out;
  }, [displayed, grouped, isCreole, subject]); // eslint-disable-line react-hooks/exhaustive-deps

  // The sheet's own filters (year, status); the subject is the page itself.
  const activeFilterCount = [yearFilter !== 'Tout', statusFilter !== 'all'].filter(Boolean).length;
  // Opened on one subject: no cross-subject switcher on its page.
  const singleSubject = !!initialSubject;
  const levelLabelPair = LEVEL_LABEL[activeLevel] ?? LEVEL_LABEL[level];
  // Filière (Bac) / école (Université) carried from the landing.
  const routeFilterLabel = track ? (track === 'LET' ? t('Lettres', 'Lèt') : track === 'ARTS' ? 'Arts' : track) : school ? schoolShortName(school) : '';
  const clearRouteFilter = () => { (navigation as any).setParams({ track: undefined, school: undefined }); };
  const levelTitle = activeLevel === 'all'
    ? t('Tous les examens', 'Tout egzamen')
    : `${levelLabelPair ? t(levelLabelPair[0], levelLabelPair[1]) : level}${track ? ` ${track === 'LET' ? t('Lettres', 'Lèt') : track === 'ARTS' ? 'Arts' : track}` : ''}${school ? `${META_SEP}${schoolShortName(school)}` : ''}`;
  const screenTitle = subject !== 'Tout' ? subjectDisplayName(subject) : levelTitle;
  const inSubject = subject !== 'Tout' ? exams.filter((e) => normalizeSubject(e.subject ?? '') === subject) : exams;
  const inSubjectDone = inSubject.filter((e) => !!results[String(e.exam_id ?? e.id ?? '')]).length;
  // The page’s usual duration ("3 h"): left to the paper page (r6); a row only
  // states its own duration when it differs.
  const sharedDuration = (() => {
    const freq = new Map<string, number>();
    inSubject.forEach((e) => { const d = formatDuration(e); if (d) freq.set(d, (freq.get(d) ?? 0) + 1); });
    let best = '';
    freq.forEach((n, d) => { if (n > (freq.get(best) ?? 0)) best = d; });
    return best;
  })();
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

  // One header for the loading, error and loaded states, so nothing shifts:
  // the app's back row (ink-blue chevron + parent label, filters on the
  // right), then the large title and its meta.
  const headerRow = (withFilters: boolean) => (
    <SubpageHeader
      style={{ backgroundColor: colors.bg, paddingBottom: 4 }}
      crumb={t('Examens', 'Egzamen')}
      onBack={goBackToExams}
      title={screenTitle}
      sub={withFilters && exams.length > 0
        ? metaLine(subject !== 'Tout' ? levelTitle : '', `${inSubject.length} ${t('sujets', 'sijè')}`, inSubjectDone > 0 ? `${inSubjectDone} ${t(inSubjectDone > 1 ? 'terminés' : 'terminé', 'fini')}` : '')
        : undefined}
      right={withFilters ? (
          <TouchableOpacity
            onPress={() => setShowFilters(true)}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={activeFilterCount > 0 ? t(`Filtres, ${activeFilterCount} actifs`, `Filt, ${activeFilterCount} aktif`) : t('Filtres', 'Filt')}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 44, minHeight: 44, justifyContent: 'center', paddingHorizontal: 10 }}
          >
            {/* Labelled, so the icon explains itself (Ted: "I don't get this page"). */}
            <Icon as={SlidersHorizontal} color={colors.azure} size="sm" />
            <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: colors.azure, fontVariant: ['tabular-nums'] }}>
              {activeFilterCount > 0 ? `${t('Filtres', 'Filt')} ${activeFilterCount}` : t('Filtres', 'Filt')}
            </Text>
          </TouchableOpacity>
      ) : null}
    />
  );

  if (loading)
    return (
      <SafeAreaView className="flex-1" style={{ backgroundColor: colors.bg }} edges={['top']}>
        {headerRow(false)}
        <View style={{ paddingHorizontal: 20, paddingTop: 6 }}>
          <Skeleton height={44} radius={CORNER} />
        </View>
        {/* Card skeletons match the real ExamCard so nothing resizes on load. */}
        <View style={{ marginHorizontal: 20, marginTop: 16, borderTopWidth: 1, borderTopColor: colors.border }}>
          {Array.from({ length: 7 }).map((_, i) => (
            <View key={i} style={{ paddingVertical: 10, minHeight: 52, gap: 6, justifyContent: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }}>
              <Skeleton width="55%" height={15} />
              <Skeleton width="40%" height={13} />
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

      {/* Level context — grade-curated by default (e.g. "Préfac / Concours"),
          with a one-tap escape to browse every level. Only shown when the
          student's grade implies a different pool than the default Bac papers. */}
      {curatedLevel ? (
        <View style={{ paddingHorizontal: 20, paddingTop: 4, backgroundColor: colors.bg }}>
          <View
            style={{
              flexDirection: 'row', alignItems: 'center', gap: 12,
              paddingVertical: 4,
              borderBottomWidth: 1, borderBottomColor: colors.border,
            }}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: colors.ink }} numberOfLines={1}>
                {curatedChipLabel}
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
              <Text style={{ fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: colors.azure }}>
                {activeLevel === curatedLevel ? t('Tous les niveaux', 'Tout nivo') : t('Mon niveau', 'Nivo mwen')}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : null}

      {/* Search */}
      <View style={{ paddingTop: 12, paddingBottom: 4, backgroundColor: colors.bg }}>
        <SearchField
          value={search}
          onChangeText={setSearch}
          placeholder={t('Rechercher un examen…', 'Chèche yon egzamen…')}
          clearLabel={t('Effacer', 'Efase')}
          keyboardAppearance={isDark ? 'dark' : 'light'}
          style={{ marginHorizontal: 20, height: 44, borderRadius: CORNER, borderWidth: 0 }}
        />
        {/* Matières — underline tabs, only when browsing every subject. */}
        {!singleSubject ? (
          <View style={{ marginHorizontal: 20, marginTop: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }}>
            <Tabs<string>
              items={subjects.map((s) => ({ key: s, label: s === 'Tout' ? t('Toutes', 'Tout') : subjectDisplayName(s) }))}
              value={subject}
              onChange={setSubject}
              style={{ marginBottom: -1 }}
              size={15}
            />
            {/* R7 (no cut word at rest): the last visible tab fades out instead of being sliced. */}
            <LinearGradient pointerEvents="none" colors={[`${colors.bg}00`, colors.bg]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }}
              style={{ position: 'absolute', right: 0, top: 0, bottom: 2, width: 48 }} />
          </View>
        ) : null}
      </View>

      {/* Active filters row — the filière / école chosen on the landing too. */}
      {(yearFilter !== 'Tout' || statusFilter !== 'all' || !!track || !!school) && (
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, paddingHorizontal: 20, paddingVertical: 6, backgroundColor: colors.bg }}>
          {routeFilterLabel ? (
            <TouchableOpacity
              onPress={clearRouteFilter}
              accessibilityRole="button"
              accessibilityLabel={t(`Retirer le filtre ${routeFilterLabel}`, `Retire filt ${routeFilterLabel}`)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 12, borderRadius: CORNER, backgroundColor: colors.surface }}
            >
              <Text style={{ fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: colors.ink }}>{routeFilterLabel}</Text>
              <Icon as={X} color={colors.muted} size="xs" />
            </TouchableOpacity>
          ) : null}
          {yearFilter !== 'Tout' && (
            <TouchableOpacity
              onPress={() => setYearFilter('Tout')}
              accessibilityRole="button"
              accessibilityLabel={t(`Retirer le filtre ${yearFilter}`, `Retire filt ${yearFilter}`)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 12, borderRadius: CORNER, backgroundColor: colors.surface }}
            >
              <Text style={{ fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: colors.ink }}>{yearFilter}</Text>
              <Icon as={X} color={colors.muted} size="xs" />
            </TouchableOpacity>
          )}
          {statusFilter !== 'all' && (
            <TouchableOpacity
              onPress={() => setStatusFilter('all')}
              accessibilityRole="button"
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 12, borderRadius: CORNER, backgroundColor: colors.surface }}
            >
              <Text style={{ fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: colors.ink }}>{statusFilter === 'done' ? t('Terminés', 'Fini') : t('À faire', 'Pou fè')}</Text>
              <Icon as={X} color={colors.muted} size="xs" />
            </TouchableOpacity>
          )}
          <TouchableOpacity onPress={() => { setYearFilter('Tout'); setStatusFilter('all'); }} accessibilityRole="button" style={{ minHeight: 36, justifyContent: 'center', paddingHorizontal: 6 }}>
            <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: colors.azure }}>{t('Effacer tout', 'Efase tout')}</Text>
          </TouchableOpacity>
        </View>
      )}

      <FlatList
        className="flex-1"
        data={listItems}
        keyExtractor={(item) => item.key}
        contentContainerStyle={[{ flexGrow: 1, paddingHorizontal: 20, paddingTop: 4, paddingBottom: Math.max(insets.bottom, JS_TAB_BAR.minBottomOffset) + JS_TAB_BAR.height + 24 }, centerColumn]}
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
          // Never a bare "nothing found": say which filter empties the list
          // and offer the way out.
          routeFilterLabel ? (
            <EmptyState
              message={t(`Pas de sujet ${subject !== 'Tout' ? `de ${subjectDisplayName(subject)} ` : ''}pour ${routeFilterLabel}.`, `Pa gen sijè ${subject !== 'Tout' ? `${subjectDisplayName(subject)} ` : ''}pou ${routeFilterLabel}.`)}
              ctaLabel={t('Voir tous les sujets', 'Wè tout sijè yo')}
              onCta={() => { clearRouteFilter(); setYearFilter('Tout'); setStatusFilter('all'); setSearch(''); }}
            />
          ) : activeFilterCount > 0 || search ? (
            <EmptyState
              message={t('Aucun sujet pour ces filtres.', 'Pa gen sijè pou filt sa yo.')}
              ctaLabel={t('Effacer les filtres', 'Efase filt yo')}
              onCta={() => { setYearFilter('Tout'); setStatusFilter('all'); setSearch(''); }}
            />
          ) : (
            <EmptyState
              message={subject !== 'Tout'
                ? t(`Pas encore de sujet de ${subjectDisplayName(subject)} à ce niveau.`, `Poko gen sijè ${subjectDisplayName(subject)} nan nivo sa a.`)
                : t('Pas encore de sujet à ce niveau.', 'Poko gen sijè nan nivo sa a.')}
              ctaLabel={subject !== 'Tout' ? t('Voir tous les sujets', 'Wè tout sijè yo') : undefined}
              onCta={() => setSubject('Tout')}
            />
          )
        }
        renderItem={({ item, index }) => {
          if (item.kind === 'year') {
            return (
              // r8: the first heading sits 24pt under the search field (its 4pt
              // bottom padding + the list's 4pt top padding + 16).
              // Sweep 12-29: the shared 17pt section title, the count as its muted note.
              <UiSectionTitle
                title={item.label}
                note={t(`${item.count} sujet${item.count > 1 ? 's' : ''}`, `${item.count} sijè`)}
                style={{ marginTop: index === 0 ? 16 : 28, marginBottom: 4 }}
              />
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
              hideMeta={item.hideMeta}
              showDuration={!sharedDuration || formatDuration(item.exam) !== sharedDuration}
              groupYear={grouped ? String(item.exam.year ?? '') : undefined}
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
          style={{ backgroundColor: colors.bg, borderTopLeftRadius: CORNER, borderTopRightRadius: CORNER, paddingHorizontal: 20, paddingTop: 10, paddingBottom: Math.max(36, insets.bottom + 12) }}
        >
          <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, marginBottom: 14 }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}>
            <Text accessibilityRole="header" style={[typeScale.cardTitle, { color: colors.ink }]}>{t('Filtres', 'Filt')}</Text>
            <TouchableOpacity
              onPress={() => setShowFilters(false)}
              accessibilityRole="button"
              accessibilityLabel={t('Fermer', 'Fèmen')}
              style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -10 }}
            >
              <Icon as={X} color={colors.muted} size="lg" />
            </TouchableOpacity>
          </View>

          {/* Year filter */}
          <Text style={[typeScale.meta, { color: colors.muted, marginBottom: 10 }]}>{t('Année', 'Ane')}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 18 }} style={{ marginBottom: 16 }}>
            {years.map((y) => {
              const on = yearFilter === y;
              return (
                <TouchableOpacity
                  key={y}
                  onPress={() => setYearFilter(y)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  style={{ minHeight: 44, justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: on ? colors.azure : 'transparent' }}
                >
                  <Text style={{ fontFamily: fonts.bold, fontSize: 15, lineHeight: 19, color: on ? colors.azure : colors.muted }}>{y === 'Tout' ? t('Toutes', 'Tout') : y}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Status filter */}
          <Text style={[typeScale.meta, { color: colors.muted, marginBottom: 10 }]}>{t('Statut', 'Eta')}</Text>
          <View style={{ flexDirection: 'row', gap: 18, marginBottom: 24 }}>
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
                  style={{ minHeight: 44, justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: on ? colors.azure : 'transparent' }}
                >
                  <Text style={{ fontFamily: fonts.bold, fontSize: 15, lineHeight: 19, color: on ? colors.azure : colors.muted }}>{o.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Button label={t('Appliquer', 'Aplike')} onPress={() => setShowFilters(false)} size="lg" fullWidth />
        </View>
      </Modal>
    </SafeAreaView>
  );
}
