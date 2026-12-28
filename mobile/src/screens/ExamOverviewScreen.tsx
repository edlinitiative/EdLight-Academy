/**
 * ExamOverviewScreen — the Coursera-style landing page for ONE exam.
 *
 * Sits between the browser and the take flow: what the paper covers
 * (stats, structure, question types, topics, filières), what YOU did with it
 * (best score, in-progress draft), and one clear CTA. Starting from here
 * passes `autostart` so ExamTake skips its own intro phase.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute, useFocusEffect, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ChevronRight, ChevronDown, Clock, ListChecks, Award, Layers, ClipboardCheck } from 'lucide-react-native';
import useStore from '../contexts/store';
import { useTheme, typeScale, fonts } from '../theme/theme';
import Button from '../components/ui/Button';
import { Sheet, BackLink, PageTitle, SectionHead, Segmented, BottomAction, BOTTOM_ACTION_HEIGHT, SECTION_GAP } from '../components/bd';
import { partTitle } from '../components/ExamSectionContext';
import { ListSkeleton, ErrorState } from '../components/StateViews';
import { fetchCatalogIndex, fetchSingleExam } from '../utils/examCatalog';
import { normalizeExamTitle, normalizeSubject, normalizeLevel, normalizeYear, subjectDisplayName, isEssayExam } from '../utils/examUtils';
import { loadExamResult } from '../services/examResults';
import { examHeading } from '../../../shared/examNaming';
import { loadExamAttemptDraft } from '../services/examAttempts';
import { readLocalExamDraft, pickResumeDraft, draftPosition } from '../../../shared/examDraft';
import type { ExamsParamList } from '../navigation/ExamsNavigator';
import { tapLight, tapMedium } from '../utils/haptics';
import { tabBarSpace } from '../navigation/tabBarSpace';

type Nav = NativeStackNavigationProp<ExamsParamList, 'ExamOverview'>;
type Route = RouteProp<ExamsParamList, 'ExamOverview'>;

const GUTTER = 16;

const DIFFICULTY_META: Record<number, { fr: string; ht: string }> = {
  // Labelled ("Difficulté moyenne"): a bare "Moyen" in the meta line read
  // like a grade, not a difficulty.
  1: { fr: 'Difficulté faible', ht: 'Fasil' },
  2: { fr: 'Difficulté faible', ht: 'Fasil' },
  3: { fr: 'Difficulté moyenne', ht: 'Difikilte mwayen' },
  4: { fr: 'Difficulté élevée', ht: 'Difisil' },
  5: { fr: 'Difficulté élevée', ht: 'Difisil' },
};

const LANG_LABEL: Record<string, string> = { fr: 'Français', ht: 'Kreyòl', en: 'English', es: 'Español' };

export default function ExamOverviewScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<Route>();
  const { level, examId } = route.params;
  const { user, language } = useStore();
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const [slim, setSlim] = useState<any | null>(null);
  const [full, setFull] = useState<any | null>(null);
  // The web's "Mode de correction": see each answer's correction right away
  // (and lock it), or everything after handing the paper in.
  const [feedbackMode, setFeedbackMode] = useState<'immediate' | 'end'>('end');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [best, setBest] = useState<{ percentage: number | null; submittedAtMs: number | null } | null>(null);
  const [draftAnswered, setDraftAnswered] = useState<number | null>(null);
  const [topicsOpen, setTopicsOpen] = useState(false);

  // Catalog entry (stats) + full paper (structure) — both cached layers.
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);
    Promise.all([
      fetchCatalogIndex().catch(() => []),
      fetchSingleExam(examId),
    ])
      .then(([idx, fullExam]) => {
        if (!active) return;
        const entry = (idx || []).find((e: any) => String(e?.exam_id) === String(examId)) || null;
        setSlim(entry);
        setFull(fullExam);
        setLoading(false);
        if (!entry && !fullExam) setError(true);
      })
      .catch(() => { if (active) { setError(true); setLoading(false); } });
    return () => { active = false; };
  }, [examId, retryCount]);

  // Best score + in-progress draft — re-checked on focus so submitting and
  // coming back updates the banner/CTA without a reload.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      (async () => {
        if (!user?.uid) { setBest(null); setDraftAnswered(null); return; }
        try {
          const r = await loadExamResult(user.uid, String(examId));
          if (active && r) {
            const pct = typeof r?.summary?.percentage === 'number' ? r.summary.percentage
              : typeof r?.percentage === 'number' ? r.percentage : null;
            setBest({ percentage: pct, submittedAtMs: r?.submitted_at_ms ?? r?.created_at_ms ?? null });
          } else if (active) setBest(null);
        } catch { if (active) setBest(null); }

        // Draft: newer of Firestore doc vs AsyncStorage mirror (same rule as ExamTake).
        try {
          let draft: any = null;
          try { draft = await loadExamAttemptDraft(user.uid, String(examId)); } catch { /* ignore */ }
          let local: any = null;
          try {
            // Only this account's mirror (shared phones).
            local = readLocalExamDraft(await AsyncStorage.getItem(`edlight-exam-draft-${examId}`), user.uid);
          } catch { /* storage unavailable */ }
          draft = pickResumeDraft(draft, local);
          if (!active) return;
          if (draft) {
            const n = draft.answers ? Object.keys(draft.answers).length : 0;
            setDraftAnswered(n > 0 || (draftPosition(draft) ?? 0) > 0 ? n : null);
          } else {
            setDraftAnswered(null);
          }
        } catch { if (active) setDraftAnswered(null); }
      })();
      return () => { active = false; };
    }, [user?.uid, examId]),
  );

  const subject = slim?.subject ? normalizeSubject(slim.subject) : (full?.subject ? normalizeSubject(full.subject) : '');
  // The paper's own name as the title (« Graphe »); the subject leads the meta
  // line. A paper without a nickname is titled by its subject.
  const heading = useMemo(() => {
    const src = slim || full;
    if (!src) return { title: t('Examen', 'Egzamen'), subtitle: '' };
    const subj = subjectDisplayName(subject);
    const lang = isCreole ? 'ht' : 'fr';
    const h = examHeading(src, subj, lang);
    if (!h.title) return { title: normalizeExamTitle(src), subtitle: '' };
    if (!subj || h.title === subj) return h;
    const own = examHeading(src, '', lang);
    return { title: own.title || h.title, subtitle: [subj, own.subtitle].filter(Boolean).join(' · ') };
  }, [full, slim, subject, isCreole]); // eslint-disable-line react-hooks/exhaustive-deps
  const title = heading.title;

  const sections: any[] = full?.sections || [];
  // Section titles arrive SHOUTED from the PDFs ("PREMIÈRE PARTIE"): sentence-case them.
  const sentence = (x: string) => {
    const str = String(x || '').trim();
    if (!str || str !== str.toUpperCase()) return str;
    const low = str.toLocaleLowerCase('fr');
    return low.charAt(0).toLocaleUpperCase('fr') + low.slice(1);
  };
  // "PARTIE A.- Recopier et compléter…" → name "Partie A", detail "Recopier…".
  const splitSection = (raw: string, i: number) => {
    const str = sentence(raw);
    const m = str.match(/^(partie|section|exercice|probl[eè]me)\s+([a-z0-9]{1,4})\s*[.:)\-–—]*\s*(.*)$/i);
    if (m) {
      const word = m[1].charAt(0).toLocaleUpperCase('fr') + m[1].slice(1).toLocaleLowerCase('fr');
      return { name: `${word} ${m[2].toUpperCase()}`, detail: m[3].trim() };
    }
    return { name: str || `${t('Partie', 'Pati')} ${i + 1}`, detail: '' };
  };
  const rawRows = sections.map((s, i) => ({
    ...splitSection(s.section_title, i),
    count: (s.questions || []).length,
    points: (s.questions || []).reduce((n: number, q: any) => n + (Number(q?.points) || 0), 0),
  }));
  // Optional exercises ("traiter trois des cinq") make the per-part sums
  // exceed the paper's total: then the per-part points would mislead — hide them.
  const totalPts = Number(slim?.total_points || full?.total_points) || 0;
  const sumPts = rawRows.reduce((n, r) => n + r.points, 0);
  const pointsHonest = totalPts > 0 && sumPts > 0 && sumPts <= totalPts;
  const sectionRows = rawRows.map((r) => ({ ...r, points: pointsHonest ? r.points : 0 }));

  const qCount = slim?._questionCount
    || sections.reduce((n, s) => n + (s.questions || []).length, 0)
    || 0;
  const duration = slim?.duration_minutes || full?.duration_minutes || 0;
  const points = slim?.total_points || full?.total_points || 0;
  const essayExam = isEssayExam(slim);
  const diff = slim?.difficulty ? DIFFICULTY_META[slim.difficulty] : null;
  const langLabel = slim?.language ? (LANG_LABEL[slim.language] || String(slim.language).toUpperCase()) : null;
  // Catalog topics are noisy (section headers mixed in): keep real theme names.
  const topics: string[] = Array.isArray(slim?.topics)
    ? slim.topics.filter((x: any) => typeof x === 'string' && x.length >= 2 && x.length <= 40 && !/^[A-Z0-9IVX]+\s*[-–.)]/.test(x) && !/\d\s*$/.test(x)).slice(0, 8)
    : [];

  const pct = best?.percentage != null ? Math.round(best.percentage) : null;
  const bestDate = best?.submittedAtMs
    ? new Date(best.submittedAtMs).toLocaleDateString(isCreole ? 'fr-HT' : 'fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })
    : null;

  const hasDraft = draftAnswered != null;
  const ctaLabel = hasDraft
    ? t('Reprendre l’examen', 'Kontinye egzamen an')
    : best
      ? t('Refaire l’examen', 'Refè egzamen an')
      : t('Commencer l’examen', 'Kòmanse egzamen an');

  const start = () => {
    tapMedium();
    // A paper in progress keeps the mode it was started with (from its draft).
    navigation.navigate('ExamTake', { level, examId, autostart: true, paperName: title, ...(hasDraft ? {} : { feedbackMode }) });
  };

  const levelLabel = normalizeLevel(String(slim?.level ?? full?.level ?? ''));
  const { year: yearNum, session } = normalizeYear(slim?.year ?? full?.year);
  // The back label names the real parent: the subject's list when we came
  // from it, the Examens landing otherwise.
  const backLabel = (() => {
    const routes = navigation.getState()?.routes ?? [];
    const here = routes.findIndex((r) => r.key === route.key);
    const prev: any = here > 0 ? routes[here - 1] : null;
    if (prev?.name === 'ExamBrowser' && prev.params?.subject) return subjectDisplayName(prev.params.subject);
    return t('Examens', 'Egzamen');
  })();

  // One meta line (r6): "Bac · Juillet 2025 · Difficulté moyenne". The
  // subject is dropped when the back label already names it.
  const subjLabel = subjectDisplayName(subject);
  const ownSub = backLabel === subjLabel && heading.subtitle.startsWith(`${subjLabel} · `)
    ? heading.subtitle.slice(subjLabel.length + 3)
    : heading.subtitle;
  const shortSession = (raw: string) => {
    const x = raw.replace(/^(session\s+(de\s+|d[’']\s*)?|sesyon\s+)/i, '').trim();
    return x ? x.charAt(0).toLocaleUpperCase('fr') + x.slice(1) : raw;
  };
  const shortLevel = /^bac/i.test(levelLabel) ? 'Bac' : levelLabel;
  const identity = [
    shortLevel,
    shortSession(ownSub || session || (yearNum ? String(yearNum) : '')),
    essayExam ? t('Rédaction', 'Redaksyon') : '',
    langLabel && slim?.language !== 'fr' ? langLabel : '',
    diff ? t(diff.fr, diff.ht) : '',
  ].filter(Boolean).join(' · ');

  const header = (
    <View style={{ paddingHorizontal: 16, paddingBottom: 4 }}>
      <BackLink label={backLabel} onPress={() => { tapLight(); navigation.goBack(); }} />
    </View>
  );

  if (loading) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
        {header}
        <ListSkeleton rows={6} />
      </SafeAreaView>
    );
  }

  if (error || (!slim && !full)) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
        {header}
        <ErrorState
          title={t('Impossible de charger l’examen.', 'Nou pa ka chaje egzamen an.')}
          onRetry={() => setRetryCount((n) => n + 1)}
          secondaryLabel={t('Retour', 'Retounen')}
          onSecondary={() => navigation.goBack()}
        />
      </SafeAreaView>
    );
  }

  // "10 questions", or "5 exercices" when the part is made of exercises.
  const partCount = (row: { name: string; detail: string; count: number }) => {
    const ex = /exercice/i.test(`${row.name} ${row.detail}`);
    const many = row.count > 1;
    return ex
      ? t(`${row.count} exercice${many ? 's' : ''}`, `${row.count} egzèsis`)
      : t(`${row.count} question${many ? 's' : ''}`, `${row.count} kesyon`);
  };

  const durationValue = duration > 0
    ? (duration % 60 === 0 ? `${duration / 60} h` : duration > 60 ? `${Math.floor(duration / 60)} h ${duration % 60}` : `${duration} min`)
    : t('Libre', 'Lib');
  // r11: the stat is the plain total (15), never "10 + 5" — the Structure
  // rows below carry the split.
  const qValue = String(qCount || '—');
  const facts: { value: string; label: string; Icon: any }[] = [
    { value: durationValue, label: t('Durée', 'Dire'), Icon: Clock },
    { value: qValue, label: t(qCount > 1 ? 'Questions' : 'Question', 'Kesyon'), Icon: ListChecks },
    points > 0
      ? { value: String(points), label: t('Points', 'Pwen'), Icon: Award }
      : { value: String(sectionRows.length || '—'), label: t('Parties', 'Pati'), Icon: Layers },
  ];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      {header}
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: GUTTER, paddingTop: 8, paddingBottom: tabBarSpace(insets.bottom) + BOTTOM_ACTION_HEIGHT + 16 }}
      >
        {/* Identity */}
        <PageTitle sub={identity || undefined}>{title}</PageTitle>

        {/* The paper in numbers: three equal columns (1/3 width each), no rules. */}
        <View accessible accessibilityLabel={facts.map((f) => `${f.value} ${f.label}`).join(', ')} style={{ flexDirection: 'row', marginTop: 24 }}>
          {facts.map((f) => (
            <View key={f.label} style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <f.Icon color={colors.muted} size={15} strokeWidth={2} />
                <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.faint }}>{f.label}</Text>
              </View>
              <Text style={{ fontFamily: fonts.heading, fontSize: 28, lineHeight: 34, letterSpacing: -0.8, color: colors.ink, marginTop: 2, fontVariant: ['tabular-nums'] }}>{f.value}</Text>
            </View>
          ))}
        </View>

        {/* In progress — what is saved, as one quiet line. */}
        {hasDraft && (
          <Text style={{ marginTop: 16, fontFamily: fonts.regular, fontSize: 15, color: colors.muted, fontVariant: ['tabular-nums'] }}>
            {t(
              `En cours · ${draftAnswered} réponse${(draftAnswered || 0) > 1 ? 's' : ''} enregistrée${(draftAnswered || 0) > 1 ? 's' : ''}`,
              `An kou · ${draftAnswered} repons anrejistre`,
            )}
          </Text>
        )}

        {/* Structure — each part, its size, its weight. */}
        {(sectionRows.length > 0 || topics.length > 0) && (
          <View style={{ marginTop: SECTION_GAP }}>
            <SectionHead title={t('Structure', 'Estrikti')} />
            <Sheet>
              {sectionRows.map((row, i) => (
                // Read-only facts: regular-weight label, the question count
                // as the right value (no chevron, nothing to tap).
                <View
                  key={i}
                  accessible
                  accessibilityLabel={`${partTitle([row.name, row.detail].filter(Boolean).join(' · '))}, ${t(`${row.count} question${row.count > 1 ? 's' : ''}`, `${row.count} kesyon`)}${row.points > 0 ? `, ${row.points} ${t('points', 'pwen')}` : ''}`}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, borderBottomWidth: 1, borderBottomColor: colors.border }}
                >
                  <Text numberOfLines={2} style={{ flex: 1, fontFamily: fonts.medium, fontSize: 17, lineHeight: 21, color: colors.ink }}>
                    {partTitle([row.name, row.detail].filter(Boolean).join(' · '))}
                  </Text>
                  <Text style={{ fontFamily: fonts.regular, fontSize: 17, color: colors.muted, fontVariant: ['tabular-nums'] }}>
                    {partCount(row)}{row.points > 0 ? ` · ${row.points} ${t('pts', 'pwen')}` : ''}
                  </Text>
                </View>
              ))}
              {/* Themes — the last Structure row; tapping it unfolds the list. */}
              {topics.length > 0 ? (
                <>
                  <TouchableOpacity
                    onPress={() => { tapLight(); setTopicsOpen((o) => !o); }}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: topicsOpen }}
                    accessibilityLabel={t(`${topics.length} thèmes`, `${topics.length} tèm`)}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, borderBottomWidth: topicsOpen ? 0 : 1, borderBottomColor: colors.border }}
                  >
                    <Text style={{ flex: 1, fontFamily: fonts.medium, fontSize: 17, lineHeight: 21, color: colors.ink }}>
                      {t(topics.length > 1 ? 'Thèmes' : 'Thème', 'Tèm')}
                    </Text>
                    <Text style={{ fontFamily: fonts.regular, fontSize: 17, color: colors.muted, fontVariant: ['tabular-nums'] }}>{topics.length}</Text>
                    {topicsOpen ? <ChevronDown color={colors.faint} size={18} /> : <ChevronRight color={colors.faint} size={18} />}
                  </TouchableOpacity>
                  {topicsOpen ? (
                    <Text style={{ paddingBottom: 14, fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: colors.muted, borderBottomWidth: 1, borderBottomColor: colors.border }}>
                      {topics.join(' · ')}
                    </Text>
                  ) : null}
                </>
              ) : null}
            </Sheet>
          </View>
        )}

        {/* Settings group: Correction, 32pt under Structure (r11: Thèmes now
            lives inside the Structure group — it describes the paper). */}
        {!hasDraft ? (
          <View style={{ marginTop: SECTION_GAP }}>
            {/* Correction (web parity) — only for a fresh start: ONE row, the
                label and a text-option switch (r6), centred on each other. */}
            {!hasDraft ? (
              <View
                accessibilityLabel={feedbackMode === 'immediate'
                  ? t('Résultat immédiat : la correction après chaque question ; une réponse vérifiée est verrouillée.', 'Rezilta touswit : koreksyon an apre chak kesyon ; yon repons ou verifye pa ka chanje.')
                  : t('Résultat à la fin : tous les résultats après la remise ; les réponses restent modifiables jusque-là.', 'Rezilta alafen : tout rezilta yo apre ou remèt ; ou ka chanje repons yo jiskaske ou remèt.')}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, borderBottomWidth: 1, borderBottomColor: colors.border }}
              >
                <ClipboardCheck color={colors.muted} size={20} strokeWidth={2} />
                <Text style={{ flex: 1, fontFamily: fonts.medium, fontSize: 17, lineHeight: 21, color: colors.ink }}>{t('Correction', 'Koreksyon')}</Text>
                <Segmented<'immediate' | 'end'>
                  items={[
                    { key: 'immediate', label: t('Après chaque question', 'Apre chak kesyon') },
                    { key: 'end', label: t('À la fin', 'Alafen') },
                  ]}
                  value={feedbackMode}
                  onChange={(k) => { tapLight(); setFeedbackMode(k); }}
                  style={{ alignSelf: 'center' }}
                />
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Ta dernière tentative */}
        {best && (
          <View style={{ marginTop: SECTION_GAP, gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
              <Text accessibilityRole="header" style={{ fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, letterSpacing: -0.5, color: colors.ink, flexShrink: 1 }}>{t('Dernière tentative', 'Dènye tantativ')}</Text>
              {bestDate ? <Text style={[typeScale.meta, { color: colors.muted }]}>{bestDate}</Text> : null}
            </View>
            {pct != null ? (
              <Text accessibilityLabel={t(`${pct} sur 100`, `${pct} sou 100`)} style={{ fontFamily: fonts.heading, fontSize: 34, lineHeight: 44, letterSpacing: -1.2, color: colors.ink, fontVariant: ['tabular-nums'] }}>
                {pct}
                <Text style={{ fontFamily: fonts.headingBold, fontSize: 17, letterSpacing: 0, color: colors.muted }}>/100</Text>
              </Text>
            ) : (
              <Text style={[typeScale.body, { color: colors.muted }]}>{t('Déjà tenté', 'Ou deja eseye l')}</Text>
            )}
            <TouchableOpacity
              onPress={() => { tapLight(); navigation.navigate('ExamResults', { level, examId }); }}
              accessibilityRole="link"
              style={{ flexDirection: 'row', alignItems: 'center', gap: 2, alignSelf: 'flex-start', minHeight: 40 }}
            >
              <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: colors.azure }}>{t('Voir la correction', 'Wè koreksyon an')}</Text>
              <ChevronRight color={colors.azure} size={18} />
            </TouchableOpacity>
          </View>
        )}

      </ScrollView>

      {/* The one primary, in thumb reach above the tab bar (Ted, r6). */}
      <BottomAction>
        <Button label={ctaLabel} onPress={start} fullWidth />
      </BottomAction>
    </SafeAreaView>
  );
}
