/**
 * Examens tab root = Mon Bac (Ted, 2026-12-29: "someone in NS4 shouldn't see
 * the 9th grade exam"). The student's own exam, from the class (utils/monBac
 * resolveMyExam): Bac {série} / 9ᵉ AF / Concours {école}. Order:
 *   resume row  ·  (a) where you stand  ·  (b) this week  ·  (c) examen blanc
 *   (d) Matières  ·  (e) Annales + Hors ligne  ·  quiet "Autres examens" link.
 * Below the first national exam (7ᵉ–8ᵉ, NS I–III, no class yet) the page is
 * "light": (d) + (e) only, Quiz rapides as the primary. The title opens the
 * setup sheet (asked once when class / filière / school is missing).
 * Every other level's papers moved to OtherExamsScreen.
 */
import React from 'react';
import { View, Text, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation, useScrollToTop, useFocusEffect, useRoute, useIsFocused } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { X, History, Zap, Calendar, ChevronDown, GraduationCap } from 'lucide-react-native';
import useStore from '../contexts/store';
import { useTheme, fonts, CORNER } from '../theme/theme';
import {
  ProgressRing, ValueRow, ActionBar, actionBarSpace, TextLink, Press, IconButton, metaLine, SECTION_GAP,
} from '../components/bd';
import { Skeleton, InlineError } from '../components/StateViews';
import { usePackSummary } from '../components/OfflinePacksEntry';
import { useStudyCalendar } from '../hooks/useStudyCalendar';
import { useToday } from '../hooks/useToday';
import { useMonBac } from '../hooks/useMonBac';
import { DAILY_PRACTICE_ENABLED } from '../utils/dailyPractice';
import { useContentContainerStyle } from '../components/ui/ContentContainer';
import { tapLight } from '../utils/haptics';
import { fetchCatalogIndex } from '../utils/examCatalog';
import { normalizeSubject, normalizeLevel, normalizeYear, normalizeExamTitle } from '../utils/examUtils';
import { ExamsParamList } from '../navigation/ExamsNavigator';
import type { LastActivity } from '../contexts/store';
import { isOtherAccountDraft } from '../../../shared/examDraft';
import StandingBlock from '../components/monbac/StandingBlock';
import WeekPlan from '../components/monbac/WeekPlan';
import MockRow from '../components/monbac/MockRow';
import SubjectRows from '../components/monbac/SubjectRows';
import AnnalesList from '../components/monbac/AnnalesList';
import MonBacSetupSheet from '../components/monbac/MonBacSetupSheet';

type Nav = NativeStackNavigationProp<ExamsParamList, 'ExamLanding'>;

// ─── "Continuer" (unfinished exam) ──────────────────────────────────────────
//
// WHICH SIGNAL, AND WHY — three candidates exist for "started but not
// submitted"; we use the local AsyncStorage draft mirror that ExamTakeScreen
// writes:
//
//   1. `edlight-exam-draft-<examId>` (AsyncStorage)  ← CHOSEN
//      ExamTakeScreen's `flushDraft()` writes this on a 10s timer, on blur /
//      unmount, and on AppState background — but ONLY while `phase ===
//      'questions'`, so its mere existence means the student actually started
//      answering, not just opened the overview. `doSubmit()` removes the key,
//      so it is also self-clearing on submit. It carries `updated_at_ms`,
//      which is what makes "the most recent one" answerable, and it is local:
//      no network, no auth, no flicker, works offline and for guests.
//
//   2. `users/{uid}/examAttempts/{examId}.status === 'in_progress'` (Firestore)
//      Authoritative and cross-device, but finding "the most recent" needs a
//      whole collection query (no helper exists in services/examAttempts.ts,
//      which only reads one doc by id), costs a network round-trip on every
//      tab visit, and is unavailable to signed-out students. ExamTakeScreen
//      itself already treats the local mirror as the newer/truer copy when the
//      two disagree (an app kill can lose the debounced Firestore write).
//
//   3. `lastActivity` in contexts/store.ts
//      Wrong shape for this feature: it is a single slot for ANY activity
//      type, so opening one lesson overwrites the exam — exactly the loss the
//      feedback is about. It IS a good metadata cache though, so we use it as
//      the title/level fallback when the catalog lookup can't resolve the id.
/** Taller bottom fade than the ActionBar default, so the last Matières row
 *  dissolves under the bar instead of being cut (R14). */
const EXAMS_FADE = 56;
const EXAM_DRAFT_PREFIX = 'edlight-exam-draft-';
const CONTINUE_DISMISS_KEY = 'edlight-exam-continue-dismissed';

// Raw catalog `level` / `niveau` strings → this stack's ExamTake route level.
// Mirrors ExamBrowserScreen's LEVEL_FILTER_MAP (module-local there, so it can't
// be imported); keep the two in sync.
const LEVEL_FILTER_MAP: Record<string, string[]> = {
  terminale: ['baccalaureat', 'bac', 'terminale'],
  '9e': ['9eme', '9ème', '9e', 'neuvieme', 'neuvième'],
  university: ['universite', 'université', 'university'],
};

type ResumableExam = {
  examId: string;
  /** ExamTake requires a level param, so this is always resolved to something. */
  level: string;
  title: string;
  /** "Bac · Juillet 2022" — enough to recognise which exam this is. */
  context: string;
  answered: number;
  /** Questions in the paper, from the catalog index (0 = unknown). */
  total: number;
  updatedAt: number;
};

function relativeWhen(ms: number, isCreole: boolean): string {
  const diff = Date.now() - ms;
  if (!ms || diff < 0) return '';
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return isCreole ? 'kounye a' : "à l'instant";
  if (mins < 60) return isCreole ? `${mins} min pase` : `il y a ${mins} min`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return isCreole ? `${hrs} è pase` : `il y a ${hrs} h`;
  const days = Math.floor(hrs / 24);
  return isCreole ? `${days} jou pase` : `il y a ${days} j`;
}

/**
 * Newest unfinished exam, or null. Resolves entirely from cached local data in
 * the common case (draft mirror + AsyncStorage-cached catalog index).
 */
async function findResumableExam(
  fallbackLevel: string,
  lastActivity: LastActivity | null,
  uid?: string | null,
): Promise<ResumableExam | null> {
  let keys: readonly string[] = [];
  try {
    keys = await AsyncStorage.getAllKeys();
  } catch {
    return null;
  }
  const draftKeys = keys.filter((k) => k.startsWith(EXAM_DRAFT_PREFIX));
  if (draftKeys.length === 0) return null;

  let best: { examId: string; answered: number; updatedAt: number } | null = null;
  try {
    for (const [key, raw] of await AsyncStorage.multiGet(draftKeys)) {
      if (!raw) continue;
      let draft: any;
      try { draft = JSON.parse(raw); } catch { continue; }
      // Only `in_progress` counts; a submitted exam belongs on the results screen.
      if (!draft || draft.status !== 'in_progress') continue;
      // Another account's paper on this shared phone is not this student's.
      if (isOtherAccountDraft(draft, uid)) continue;
      const examId = key.slice(EXAM_DRAFT_PREFIX.length);
      if (!examId) continue;
      const updatedAt = Number(draft.updated_at_ms) || 0;
      if (best && updatedAt <= best.updatedAt) continue;
      best = {
        examId,
        answered: draft.answers && typeof draft.answers === 'object' ? Object.keys(draft.answers).length : 0,
        updatedAt,
      };
    }
  } catch {
    return null;
  }
  if (!best) return null;

  // Dismissed? Only stays hidden while the draft is unchanged — answering more
  // questions bumps `updated_at_ms` and brings the card back.
  try {
    const raw = await AsyncStorage.getItem(CONTINUE_DISMISS_KEY);
    if (raw) {
      const dismissed = JSON.parse(raw);
      if (dismissed?.examId === best.examId && Number(dismissed.ts) >= best.updatedAt) return null;
    }
  } catch { /* ignore corrupt value */ }

  // Metadata. The draft mirror stores answers only, so titles come from the
  // slim catalog index (AsyncStorage-cached, so usually no network).
  let title = '';
  let context = '';
  let level = fallbackLevel;
  let total = 0;
  try {
    const entry = (await fetchCatalogIndex()).find(
      (e: any) => String(e?.exam_id ?? e?.id ?? '') === best!.examId,
    );
    if (entry) {
      total = Number(entry._questionCount) || 0;
      title = normalizeSubject(entry.subject ?? '') || normalizeExamTitle(entry) || '';
      const rawLevel = String(entry.level ?? entry.niveau ?? '');
      const { session, year } = normalizeYear(entry.year);
      context = metaLine(normalizeLevel(rawLevel), session || (year ? String(year) : ''));
      const lvl = rawLevel.toLowerCase();
      const match = Object.entries(LEVEL_FILTER_MAP).find(([, needles]) => needles.some((n) => lvl.includes(n)));
      if (match) level = match[0];
    }
  } catch { /* offline / cold cache — fall through to lastActivity */ }

  // Fallback metadata: `lastActivity` still holds this exam's title when it was
  // the most recent thing the student touched.
  if (lastActivity?.type === 'exam' && lastActivity.path === best.examId) {
    if (!title) title = lastActivity.title;
    if (!context && lastActivity.subtitle) context = lastActivity.subtitle;
    if (lastActivity.level) level = lastActivity.level;
  }

  return { ...best, level, total, title: title || 'Examen', context };
}

export default function ExamLandingScreen() {
  const navigation = useNavigation<Nav>();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const centerColumn = useContentContainerStyle('readable');
  // Tapping the active tab scrolls this screen back to the top.
  const scrollRef = React.useRef<any>(null);
  useScrollToTop(scrollRef);
  const { language, lastActivity } = useStore();
  const uid = useStore((s) => s.user?.uid ?? null);
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);

  const vm = useMonBac();
  const { exam, standing } = vm;
  const own = exam.own;
  // The paper list's filter for this exam: the série, or the school.
  const scopeParam = exam.kind === 'bac' && exam.track ? { track: exam.track }
    : exam.kind === 'concours' && exam.school ? { school: exam.school } : {};

  // ── Setup sheet: once for what is missing, then from the title ───────────
  const focused = useIsFocused();
  const [sheet, setSheet] = React.useState<null | 'auto' | 'hand'>(null);
  React.useEffect(() => {
    if (focused && vm.setup.autoOpen && sheet == null) setSheet('auto');
  }, [focused, vm.setup.autoOpen]); // eslint-disable-line react-hooks/exhaustive-deps
  const closeSheet = () => { setSheet(null); vm.setup.markSeen(); };
  // The école visée is read from the phone: re-read it once the sheet saved.
  const doneSheet = () => { closeSheet(); vm.setup.refresh(); setTimeout(() => vm.setup.refresh(), 600); };
  const openSheet = () => { tapLight(); setSheet('hand'); };

  // ── Examen en cours (resume) ─────────────────────────────────────────────
  const [resume, setResume] = React.useState<ResumableExam | null>(null);
  useFocusEffect(
    React.useCallback(() => {
      let active = true;
      findResumableExam(exam.level, lastActivity, uid)
        .then((r) => { if (active) setResume(r); })
        .catch(() => { /* keep whatever is on screen */ });
      return () => { active = false; };
    }, [exam.level, lastActivity, uid]),
  );
  function continueExam(target: ResumableExam) {
    tapLight();
    navigation.navigate('ExamTake', { level: target.level, examId: target.examId, autostart: true });
  }
  const resumeMeta = React.useMemo(() => {
    if (!resume) return '';
    const answered = resume.answered > 0
      ? (resume.total > 0
        ? t(`${resume.answered} réponse${resume.answered > 1 ? 's' : ''} sur ${resume.total}`, `${resume.answered} repons sou ${resume.total}`)
        : t(`${resume.answered} réponse${resume.answered > 1 ? 's' : ''}`, `${resume.answered} repons`))
      : '';
    return metaLine(answered, relativeWhen(resume.updatedAt, isCreole));
  }, [resume, isCreole]); // eslint-disable-line react-hooks/exhaustive-deps
  function dismissResume(target: ResumableExam) {
    tapLight();
    AsyncStorage.setItem(CONTINUE_DISMISS_KEY, JSON.stringify({ examId: target.examId, ts: target.updatedAt })).catch(() => {});
    setResume(null);
  }
  const resumePct = resume && resume.total > 0 ? Math.min(100, Math.round((resume.answered / resume.total) * 100)) : null;

  // ── Today (the one shared start, R10/R12) ────────────────────────────────
  const cal = useStudyCalendar();
  const today = useToday(cal);
  const tk = today.today?.kind ?? null;
  const diagnosticFirst = tk === 'diagnostic' || tk === 'diagnostic-resume';
  const startTodayShared = () => { tapLight(); void today.start(navigation, { inExamsStack: true }); };
  const todayItem = cal.todayItem;
  const todayIsDone = todayItem && (todayItem.kind === 'mock' || todayItem.kind === 'bacBlanc') ? cal.isDone(todayItem.date) : !!cal.daily.done;

  // A tapped plan reminder opens today's item (App.tsx: plan-* → { startToday }).
  const startParam = (useRoute() as any).params?.startToday as number | undefined;
  const handledStart = React.useRef<number | undefined>(undefined);
  React.useEffect(() => {
    if (!startParam || handledStart.current === startParam || !todayItem || cal.daily.core.length === 0) return;
    handledStart.current = startParam;
    if (!todayIsDone) void today.start(navigation, { inExamsStack: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startParam, todayItem, cal.daily.core.length]);

  // ── Navigation ───────────────────────────────────────────────────────────
  const openPlan = () => { tapLight(); (navigation as any).navigate('StudyPlan'); };
  const openQuizzes = () => { tapLight(); navigation.navigate('Quizzes', undefined); };
  const openProgress = () => { tapLight(); navigation.navigate('ExamPreparation', undefined); };
  const openSubject = (subject: string) => { tapLight(); navigation.navigate('SubjectReadiness', { subject }); };
  const openYear = (year: string) => { tapLight(); navigation.navigate('ExamBrowser', { level: exam.level, explicit: true, ...scopeParam, year }); };
  const openAll = () => { tapLight(); navigation.navigate('ExamBrowser', { level: exam.level, explicit: true, ...scopeParam }); };
  const openOther = () => { tapLight(); navigation.navigate('OtherExams'); };
  const openMock = () => {
    if (!vm.mock) return;
    tapLight();
    navigation.navigate('ExamOverview', { level: exam.level, examId: vm.mock.examId });
  };
  const packs = usePackSummary('exam');
  const openOffline = () => { tapLight(); navigation.navigate('OfflinePacks', { kind: 'exam', level: exam.catalogLevel }); };

  // Bottom bar (R10): ONE start. Own exam: the shared today (Mesurer mon
  // niveau first, then the daily, Mon plan once done). Light mode: Quiz rapides.
  const hasDaily = DAILY_PRACTICE_ENABLED && own;
  const primaryKind: 'today' | 'quiz' | null = !today.today ? (own ? null : 'quiz')
    : diagnosticFirst ? 'today' : !hasDaily ? 'quiz' : 'today';

  const valueMode: 'estimate' | 'readiness' | 'none' = !own ? 'none' : standing.mode === 'estimate' ? 'estimate' : 'readiness';
  const scopeEmpty = !vm.loading.catalog && !vm.catalogFailed && vm.subjects.length === 0 && vm.annales.total === 0;

  return (
    <SafeAreaView className="flex-1" style={{ backgroundColor: colors.bg }} edges={['top']}>
      <ScrollView alwaysBounceVertical={false} ref={scrollRef} className="flex-1" contentContainerStyle={[{ paddingBottom: actionBarSpace(insets.bottom) + EXAMS_FADE }, centerColumn]} showsVerticalScrollIndicator={false}>
        <View style={{ paddingHorizontal: 20, paddingTop: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          {/* The title is the exam; tapping it changes it (the setup sheet). */}
          <Press
            onPress={openSheet}
            accessibilityRole="button"
            accessibilityLabel={t(`${exam.title.fr}. Changer d’examen`, `${exam.title.ht}. Chanje egzamen`)}
            style={({ pressed }) => ({ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6, opacity: pressed ? 0.55 : 1 })}
          >
            <Text accessibilityRole="header" numberOfLines={1} style={{ flexShrink: 1, fontFamily: fonts.heading, fontSize: 28, lineHeight: 34, letterSpacing: -0.8, color: colors.ink }}>
              {t(exam.title.fr, exam.title.ht)}
            </Text>
            <ChevronDown color={colors.muted} size={16} strokeWidth={2} style={{ marginTop: 4 }} />
          </Press>
          <IconButton icon={History} color={colors.ink} edge="right" accessibilityLabel={t('Mes résultats', 'Rezilta mwen yo')}
            onPress={() => { tapLight(); navigation.navigate('ExamHistory'); }} />
        </View>

        <View style={{ paddingHorizontal: 20 }}>
          {/* Examen en cours: ring, paper, Reprendre. */}
          {resume ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, marginTop: 8 }}>
              {resumePct != null ? <ProgressRing value={resumePct} size={40} label={`${resumePct}`} onSurface={false} /> : null}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={{ fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, color: colors.ink }}>{resume.title}</Text>
                <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted }}>{metaLine(resume.context, resumeMeta)}</Text>
              </View>
              <TextLink
                label={t('Reprendre', 'Kontinye')}
                accessibilityLabel={t(`Reprendre l'examen en cours : ${resume.title}`, `Kontinye egzamen an kou a: ${resume.title}`)}
                onPress={() => continueExam(resume)}
              />
              <TouchableOpacity
                onPress={() => dismissResume(resume)}
                accessibilityRole="button"
                accessibilityLabel={t('Ignorer cet examen en cours', 'Inyore egzamen an kou a')}
                style={{ width: 44, height: 44, marginRight: -13, alignItems: 'center', justifyContent: 'center' }}
              >
                <X color={colors.muted} size={18} />
              </TouchableOpacity>
            </View>
          ) : null}

          {/* No class yet (sheet dismissed): one row to choose it. */}
          {exam.missing.includes('grade') ? (
            <ValueRow icon={GraduationCap} title={t('Choisir ma classe', 'Chwazi klas mwen')} onPress={openSheet}
              accessibilityLabel={t('Choisir ma classe', 'Chwazi klas mwen')} last style={{ marginTop: 8, paddingVertical: 10, minHeight: 52 }} />
          ) : null}

          {/* (a) Where you stand. */}
          {own ? (
            vm.loading.readiness ? (
              <Skeleton width="100%" height={96} radius={CORNER} style={{ marginTop: 16 }} />
            ) : standing.mode !== 'none' ? (
              <View style={{ marginTop: 16 }}>
                <StandingBlock standing={standing} kind={exam.kind} t={t} onPress={standing.mode === 'countdown' ? undefined : openProgress} />
              </View>
            ) : null
          ) : null}

          {/* (b) This week of the plan. */}
          {own && vm.plan ? (
            <WeekPlan plan={vm.plan} ht={isCreole} t={t} onToday={startTodayShared} onPlan={openPlan} is9e={exam.kind === '9e'} />
          ) : null}

          {/* (c) Examen blanc: the real paper it opens. */}
          {own && vm.mock ? (
            <View style={{ marginTop: vm.plan ? 0 : 16 }}>
              <MockRow mock={vm.mock} t={t} onPress={openMock} />
            </View>
          ) : null}

          {/* (d) Matières. */}
          {vm.loading.catalog ? (
            <View style={{ marginTop: SECTION_GAP }}>
              {Array.from({ length: 5 }).map((_, i) => (
                <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 16 }}>
                  <Skeleton width={20} height={20} />
                  <View style={{ flex: 1, gap: 6 }}>
                    <Skeleton width="50%" height={16} />
                    <Skeleton width="30%" height={12} />
                  </View>
                </View>
              ))}
            </View>
          ) : vm.catalogFailed && vm.subjects.length === 0 ? (
            <View style={{ marginTop: SECTION_GAP }}>
              <InlineError
                message={t('La liste des sujets n’a pas pu être chargée.', 'Lis sijè yo pa t ka chaje.')}
                onRetry={vm.retryCatalog}
              />
            </View>
          ) : (
            <SubjectRows subjects={vm.subjects} mode={valueMode} t={t} onOpen={openSubject} />
          )}

          {/* (e) Annales, Hors ligne, Autres examens. */}
          {scopeEmpty ? (
            <ValueRow title={t('Autres examens', 'Lòt egzamen')} onPress={openOther} last style={{ marginTop: 16 }} />
          ) : !vm.loading.catalog ? (
            <AnnalesList annales={vm.annales} t={t} onYear={openYear} onAll={openAll} packs={packs} onOffline={openOffline} onOther={openOther} />
          ) : null}
        </View>
      </ScrollView>

      <ActionBar
        fade={EXAMS_FADE}
        secondary={(primaryKind === 'today' && (tk === 'daily' || tk === 'weak-set'))
          ? { label: t('Mon plan', 'Plan mwen'), icon: Calendar, onPress: openPlan } : undefined}
        primary={primaryKind === 'today' && today.today
          ? {
            label: today.today.label,
            icon: today.today.Icon,
            onPress: startTodayShared,
            loading: today.busy,
            accessibilityLabel: today.today.accessibilityLabel,
          }
          : primaryKind === 'quiz' ? { label: t('Quiz rapides', 'Quiz rapid'), icon: Zap, onPress: openQuizzes } : undefined}
      />

      <MonBacSetupSheet
        visible={sheet != null}
        missing={sheet === 'auto' ? vm.setup.missing : []}
        onDone={doneSheet}
        onClose={closeSheet}
      />
    </SafeAreaView>
  );
}
