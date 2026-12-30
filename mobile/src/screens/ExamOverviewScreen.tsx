/**
 * ExamOverviewScreen — the Coursera-style landing page for ONE exam.
 *
 * Sits between the browser and the take flow: what the paper covers
 * (stats, structure, question types, topics, filières), what YOU did with it
 * (best score, in-progress draft), and one clear CTA. Starting from here
 * passes `autostart` so ExamTake skips its own intro phase.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute, useFocusEffect, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ChevronRight, ChevronDown, Play, RotateCcw, FileCheck } from 'lucide-react-native';
import useStore from '../contexts/store';
import { useTheme, typeScale, fonts, CORNER } from '../theme/theme';
import { Sheet, SECTION_GAP, HeroBlock, StatNumber, Label, MiniBar, ActionBar, actionBarSpace, META_SEP, metaLine } from '../components/bd';
import { SectionTitle } from '../components/exams/kit';
import SubpageHeader from '../components/exams/SubpageHeader';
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
import Icon from '../components/ui/Icon';

type Nav = NativeStackNavigationProp<ExamsParamList, 'ExamOverview'>;
type Route = RouteProp<ExamsParamList, 'ExamOverview'>;

const GUTTER = 20; // R7: the app's 20pt gutter (was 16)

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
    return { title: own.title || h.title, subtitle: metaLine(subj, own.subtitle) };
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
  // R7: part labels are labels, not sentences ("…(1 à 10)." → "…(1 à 10)").
  const noStop = (x: string) => String(x ?? '').replace(/[\s.]+$/u, '');
  const rawRows = sections.map((s, i) => ({
    ...(() => { const r = splitSection(s.section_title, i); return { name: noStop(r.name), detail: noStop(r.detail) }; })(),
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

  // One meta line (r6): "Bac / Juillet 2025 / Difficulté moyenne". The
  // subject is dropped when the back label already names it.
  const subjLabel = subjectDisplayName(subject);
  const ownSub = backLabel === subjLabel && heading.subtitle.startsWith(`${subjLabel}${META_SEP}`)
    ? heading.subtitle.slice(subjLabel.length + META_SEP.length)
    : heading.subtitle;
  const shortSession = (raw: string) => {
    const x = raw.replace(/^(session\s+(de\s+|d[’']\s*)?|sesyon\s+)/i, '').trim();
    return x ? x.charAt(0).toLocaleUpperCase('fr') + x.slice(1) : raw;
  };
  const shortLevel = /^bac/i.test(levelLabel) ? 'Bac' : levelLabel;
  const identity = [
    shortLevel,
    // R6: the paper's own subtitle uses "·" and repeats the subject (the
    // title): "/" only, and the subject once.
    shortSession((ownSub || session || (yearNum ? String(yearNum) : ''))
      .split(/\s*·\s*/).map((x) => x.trim()).filter((x) => x && x !== subjLabel && x !== title).join(META_SEP)),
    essayExam ? t('Rédaction', 'Redaksyon') : '',
    langLabel && slim?.language !== 'fr' ? langLabel : '',
    diff ? t(diff.fr, diff.ht) : '',
  ].filter(Boolean).join(META_SEP);

  const header = (
    // R7 (one header variant): the paper's name in the bar, where it came from under it.
    <SubpageHeader title={loading ? null : title} crumb={backLabel} sub={loading ? null : identity || null} onBack={() => { tapLight(); navigation.goBack(); }} />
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
  const facts: { value: string; label: string }[] = [
    { value: durationValue, label: t('Durée', 'Dire') },
    { value: qValue, label: t(qCount > 1 ? 'Questions' : 'Question', 'Kesyon') },
    points > 0
      ? { value: String(points), label: t('Points', 'Pwen') }
      : { value: String(sectionRows.length || '—'), label: t('Parties', 'Pati') },
  ];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      {header}
      <ScrollView alwaysBounceVertical={false}
        contentContainerStyle={{ paddingHorizontal: GUTTER, paddingTop: 4, paddingBottom: actionBarSpace(insets.bottom) }}
      >
        {/* The paper in numbers — the screen's one tonal block (direction A). */}
        <HeroBlock style={{ marginTop: 8, paddingVertical: 14, paddingHorizontal: 16 }}>
          <View accessible accessibilityLabel={facts.map((f) => `${f.value} ${f.label}`).join(', ')} style={{ flexDirection: 'row' }}>
            {facts.map((f) => (
              <View key={f.label} style={{ flex: 1 }}>
                <Label>{f.label}</Label>
                <StatNumber value={f.value} size={22} style={{ marginTop: 2 }} />
              </View>
            ))}
          </View>
          {pct != null ? (
            <View accessible accessibilityLabel={t(`Dernière tentative : ${pct} sur 100`, `Dènye tantativ : ${pct} sou 100`)} style={{ marginTop: 12 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <Label>{t('Dernière tentative', 'Dènye tantativ')}{bestDate ? ` / ${bestDate}` : ''}</Label>
                <StatNumber value={pct} unit="/100" size={15} />
              </View>
              <MiniBar value={pct} onSurface style={{ marginTop: 6 }} />
            </View>
          ) : null}
        </HeroBlock>

        {/* In progress — what is saved, as one quiet line. */}
        {hasDraft && (
          <Text style={{ marginTop: 12, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, fontVariant: ['tabular-nums'] }}>
            {t(
              `En cours${META_SEP}${draftAnswered} réponse${(draftAnswered || 0) > 1 ? 's' : ''} enregistrée${(draftAnswered || 0) > 1 ? 's' : ''}`,
              `An kou${META_SEP}${draftAnswered} repons anrejistre`,
            )}
          </Text>
        )}

        {/* Structure — each part, its size, its weight. */}
        {(sectionRows.length > 0 || topics.length > 0) && (
          <View style={{ marginTop: SECTION_GAP }}>
            <SectionTitle title={t('Structure', 'Estrikti')} style={{ marginTop: 0 }} />
            <Sheet style={{ borderTopWidth: 0 }}>
              {sectionRows.map((row, i) => (
                // Read-only facts: regular-weight label, the question count
                // as the right value (no chevron, nothing to tap).
                <View
                  key={i}
                  accessible
                  accessibilityLabel={`${partTitle([row.name, row.detail].filter(Boolean).join(', '))}, ${t(`${row.count} question${row.count > 1 ? 's' : ''}`, `${row.count} kesyon`)}${row.points > 0 ? `, ${row.points} ${t('points', 'pwen')}` : ''}`}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingVertical: 12, borderBottomWidth: i < sectionRows.length - 1 || topics.length > 0 ? StyleSheet.hairlineWidth : 0, borderBottomColor: colors.border }}
                >
                  <Text numberOfLines={3} style={{ flex: 1, fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: colors.ink }}>
                    {partTitle(metaLine(row.name, row.detail))}
                  </Text>
                  <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.muted, fontVariant: ['tabular-nums'] }}>
                    {partCount(row)}{row.points > 0 ? ` / ${row.points} ${t('pts', 'pwen')}` : ''}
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
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingVertical: 12 }}
                  >
                    <Text style={{ flex: 1, fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: colors.ink }}>
                      {t(topics.length > 1 ? 'Thèmes' : 'Thème', 'Tèm')}
                    </Text>
                    <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.muted, fontVariant: ['tabular-nums'] }}>{topics.length}</Text>
                    {topicsOpen ? <Icon as={ChevronDown} color={colors.faint} size="md" /> : <Icon as={ChevronRight} color={colors.faint} size="md" />}
                  </TouchableOpacity>
                  {topicsOpen ? (
                    <Text style={{ paddingBottom: 14, fontFamily: fonts.regular, fontSize: 13, lineHeight: 19, color: colors.muted }}>
                      {topics.join(META_SEP)}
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
            {/* R6 (Ted: "should be bullets to select"): Correction is a
                SectionTitle over two radio rows — a 20pt ring (filled dot
                when chosen), the option in 15 medium and what it means in
                13 muted. Filled ground on the chosen row, never an outline. */}
            <SectionTitle title={t('Correction', 'Koreksyon')} style={{ marginTop: 0 }} />
            <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
              {([
                { key: 'immediate' as const, label: t('Après chaque question', 'Apre chak kesyon'), sub: t('Une réponse vérifiée est verrouillée.', 'Yon repons ou verifye pa ka chanje.') },
                { key: 'end' as const, label: t('À la fin', 'Alafen'), sub: t('Tu peux modifier tes réponses jusqu’à la remise.', 'Ou ka chanje repons ou jiskaske ou remèt.') },
              ]).map((o) => {
                const on = feedbackMode === o.key;
                return (
                  <TouchableOpacity
                    key={o.key}
                    activeOpacity={0.7}
                    onPress={() => { if (!on) { tapLight(); setFeedbackMode(o.key); } }}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={`${o.label}. ${o.sub}`}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 14, paddingVertical: 10, borderRadius: CORNER, backgroundColor: on ? colors.azureSoft : colors.surface }}
                  >
                    {/* R7 (no outline-only marks): a filled disc, ink blue with a white
                        centre when chosen, a quiet grey disc otherwise. */}
                    <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: on ? colors.azureFill : colors.faint, opacity: on ? 1 : 0.6, alignItems: 'center', justifyContent: 'center' }}>
                      {on ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#FFFFFF' }} /> : null}
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: colors.ink }}>{o.label}</Text>
                      <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, marginTop: 1 }}>{o.sub}</Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        ) : null}

      </ScrollView>

      {/* The one primary, in thumb reach above the tab bar; the correction of
          the last attempt is the text action beside it. */}
      <ActionBar
        secondary={best ? { label: t('Correction', 'Koreksyon'), icon: FileCheck, onPress: () => { tapLight(); navigation.navigate('ExamResults', { level, examId }); }, accessibilityLabel: t('Voir la correction', 'Wè koreksyon an') } : undefined}
        primary={{ label: ctaLabel, icon: best && !hasDraft ? RotateCcw : Play, onPress: start }}
      />
    </SafeAreaView>
  );
}
