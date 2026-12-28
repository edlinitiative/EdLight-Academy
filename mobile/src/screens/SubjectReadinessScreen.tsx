/**
 * The subject page (Mon Bac, SPEC §5), for every subject of the student's
 * exam, measured or not. Opened from Mon Bac's Matières, Ma progression and
 * Cours › Au Bac par matière.
 *   header        icon + name, coef / papers
 *   number        /20 (estimate mode), % (readiness), nothing unmeasured
 *   À travailler  weakest chapters, tap = 5 targeted questions
 *   Au Bac        chapters by how often they come up in this exam's papers
 *   Sujets        this subject's papers, newest first
 *   Mes copies    scored attempts
 *   Évolution     the curve, once two points exist
 * Bottom: Examen blanc (a timed real paper) + S'entraîner.
 */
import React from 'react';
import { View, Text, ScrollView } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Dumbbell, FileText, Archive } from 'lucide-react-native';
import useStore from '../contexts/store';
import { useTheme, fonts, CORNER } from '../theme/theme';
import { BackLink, StatNumber, Label, SectionTitle, ValueRow, ActionBar, actionBarSpace, metaLine } from '../components/bd';
import { Skeleton } from '../components/StateViews';
import { useContentContainerStyle } from '../components/ui/ContentContainer';
import { usePq } from '../components/journey/practice/bdPractice';
import { ReadinessChart, shortDate } from '../components/exams/ReadinessChart';
import { tapLight } from '../utils/haptics';
import { subjectIcon } from '../utils/subjectIcon';
import { subjectDisplayName, normalizeExamTitle, normalizeYear, examTitleParts } from '../utils/examUtils';
import { sessionRowName } from '../../../shared/examNaming';
import { useQuery } from '@tanstack/react-query';
import { fetchCatalogIndex } from '../utils/examCatalog';
import { useReadinessTarget } from '../hooks/useProfileDetails';
import { isCustomExamId } from '../utils/customExam';
import { courseSubjectCode, SUBJECT_META } from '../utils/subjectMeta';
import { useCourses } from '../hooks/useData';
import type { ExamsParamList } from '../navigation/ExamsNavigator';
import { skillStateLabel } from '../utils/skills';
import SkillStatus from '../components/ui/SkillStatus';
import { prepareSkillPractice, usePracticeRunner, currentLevelId } from '../hooks/usePracticeSessions';
import { prepareChapterBac } from '../components/courses/auBac';
import { useMonBacSubject } from '../hooks/useMonBacSubject';
import { durationLabel } from '../components/monbac/MockRow';

type Nav = NativeStackNavigationProp<ExamsParamList, 'SubjectReadiness'>;
type Route = RouteProp<ExamsParamList, 'SubjectReadiness'>;

const PAPERS_SHOWN = 4;

/** The video course to practise a subject in: the exam year's course first. */
function courseForSubject(courses: any[] | undefined, subject: string, kind: 'bac' | '9e' | 'concours'): any | null {
  const matches = (courses ?? []).filter((c) => {
    const code = courseSubjectCode(c);
    return code && SUBJECT_META[code]?.name === subject;
  });
  const want = kind === '9e' ? /9/ : /ns\s*-?\s*(4|iv)\b|terminale/i;
  return matches.find((c) => want.test(`${c?.id ?? ''} ${c?.code ?? ''} ${c?.name ?? ''}`)) ?? matches[0] ?? null;
}

export default function SubjectReadinessScreen() {
  const readinessTarget = useReadinessTarget();
  const navigation = useNavigation<Nav>();
  const { subject, from } = useRoute<Route>().params;
  const { colors } = useTheme();
  const pq = usePq();
  const insets = useSafeAreaInsets();
  const centerColumn = useContentContainerStyle('readable');
  const language = useStore((s) => s.language);
  const ht = language === 'ht';
  const t = (fr: string, h: string) => (ht ? h : fr);

  const s = useMonBacSubject(subject);
  const { exam } = s;
  const { data: courses } = useCourses();
  const name = subjectDisplayName(subject);
  const Glyph = subjectIcon(subject);
  const estimate = s.mode === 'estimate' && s.note20 != null;
  const showPct = !estimate && exam.own && s.pct != null;

  // ── Practice runs (5 targeted questions, immediate feedback) ─────────────
  const run = usePracticeRunner();
  const [busy, setBusy] = React.useState<string | null>(null);
  const practiseChapter = (c: { key: string; chapterId: string; title: string; subject?: string }) => {
    tapLight();
    if (run.busy) return;
    setBusy(c.key);
    void run.run(
      () => prepareSkillPractice({ chapterId: c.chapterId, subject: c.subject || subject, title: c.title }, 5),
      (examId) => navigation.navigate('ExamTake', {
        level: currentLevelId(), examId, autostart: true, feedbackMode: 'immediate', paperName: c.title,
      }),
    ).finally(() => setBusy(null));
  };
  const auLabel = exam.kind === '9e' ? t('Au 9e AF', 'Nan 9yèm AF') : exam.kind === 'concours' ? t('Au concours', 'Nan konkou a') : t('Au Bac', 'Nan Bak la');
  const practiseFrequent = (c: { chapterId: string; title: string }) => {
    // Bac papers: the Au Bac set (real Bac questions of that chapter). The
    // 9e / concours draw from the chapter's practice questions instead.
    if (exam.kind !== 'bac') { practiseChapter({ key: `freq:${c.chapterId}`, chapterId: c.chapterId, title: c.title }); return; }
    tapLight();
    if (run.busy) return;
    setBusy(`freq:${c.chapterId}`);
    void run.run(
      () => prepareChapterBac(c.chapterId, c.title),
      (examId) => navigation.navigate('ExamTake', {
        level: 'terminale', examId, autostart: true, feedbackMode: 'immediate', paperName: t('Au Bac', 'Nan Bak'), paperSub: c.title,
      }),
    ).finally(() => setBusy(null));
  };

  // S'entraîner: the weakest chapter's 5 questions, else the subject's course.
  const weakest = s.weakChapters[0];
  const practise = () => {
    if (weakest) { practiseChapter({ key: weakest.skillId, chapterId: weakest.chapterId, title: weakest.title, subject: weakest.subject }); return; }
    tapLight();
    const course = courseForSubject(courses as any[], subject, exam.kind);
    navigation.navigate('Quizzes', course ? { courseId: course.id } : undefined);
  };
  // Examen blanc: the newest timed paper of this subject (else the newest).
  const mockPaper = s.papers.find((p) => p.minutes) ?? s.papers[0] ?? null;
  const openPaper = (examId: string) => { tapLight(); navigation.navigate('ExamOverview', { level: exam.level, examId }); };
  const scopeParam = exam.kind === 'bac' && exam.track ? { track: exam.track } : exam.kind === 'concours' && exam.school ? { school: exam.school } : {};
  const openAllPapers = () => { tapLight(); navigation.navigate('ExamBrowser', { level: exam.level, subject, explicit: true, ...scopeParam }); };

  // Same-year papers differ by session / topic: name them as the paper list does.
  const { data: catalog } = useQuery({ queryKey: ['exam-catalog-index-raw'], queryFn: fetchCatalogIndex, staleTime: Infinity });
  const paperName = React.useCallback((examId: string): string => {
    const e = Array.isArray(catalog) ? (catalog as any[]).find((x) => String(x?.exam_id ?? x?.id ?? '') === examId) : null;
    if (!e) return '';
    const parts = examTitleParts(e);
    const named = sessionRowName({ ...e, _topic: parts.topic, _session: parts.session, _examType: parts.examType }, ht ? 'ht' : 'fr');
    const y = String(e?.year ?? '');
    const strip = (x: string) => (y && x.endsWith(` ${y}`) ? x.slice(0, -(y.length + 1)) : x);
    return strip(named.title);
  }, [catalog, ht]);

  const header = metaLine(
    s.coef ? t(`coef ${s.coef}`, `koef ${s.coef}`) : '',
    s.papers.length ? t(`${s.papers.length} sujet${s.papers.length === 1 ? '' : 's'}`, `${s.papers.length} sijè`) : '',
  );
  const rowStyle = { paddingVertical: 10, minHeight: 52 };

  return (
    <SafeAreaView className="flex-1" style={{ backgroundColor: colors.bg }} edges={['top']}>
      <ScrollView contentContainerStyle={[{ paddingHorizontal: 20, paddingBottom: actionBarSpace(insets.bottom) }, centerColumn]} showsVerticalScrollIndicator={false}>
        <BackLink
          label={from === 'courses' ? t('Cours', 'Kou') : t(exam.title.fr, exam.title.ht)}
          onPress={() => {
            if (from === 'courses') { navigation.goBack(); (navigation as any).navigate('Courses'); return; }
            navigation.goBack();
          }}
          style={{ marginTop: 4 }}
        />

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 }}>
          <Glyph color={colors.azure} size={22} strokeWidth={1.75} />
          <Text accessibilityRole="header" numberOfLines={1} style={{ flexShrink: 1, fontFamily: fonts.heading, fontSize: 28, lineHeight: 34, letterSpacing: -0.8, color: colors.ink }}>{name}</Text>
        </View>
        {header ? <Label size={15} style={{ marginTop: 2 }}>{header}</Label> : null}

        {s.loading ? (
          <Skeleton width="100%" height={180} radius={CORNER} style={{ marginTop: 16 }} />
        ) : (
          <>
            {estimate || showPct ? (
              <View
                accessible
                accessibilityLabel={[
                  estimate ? t(`${s.note20} sur 20`, `${s.note20} sou 20`) : `${t('Prêt', 'Prè')} ${s.pct} %`,
                  s.trend != null && s.trend !== 0 ? `${s.trend > 0 ? '+' : ''}${s.trend} ${t('en 30 jours', 'nan 30 jou')}` : '',
                ].filter(Boolean).join(', ')}
                style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12, marginTop: 12 }}
              >
                {estimate ? (
                  <Text>
                    <StatNumber value={s.note20!} size={44} />
                    <Text style={{ fontFamily: fonts.regular, fontSize: 20, color: colors.muted }}>{' /20'}</Text>
                  </Text>
                ) : <StatNumber value={s.pct!} unit="%" size={44} />}
                {s.trend != null && s.trend !== 0 ? (
                  <Text style={{ fontFamily: fonts.heading, fontSize: 15, color: s.trend > 0 ? pq.ok : pq.bad, fontVariant: ['tabular-nums'] }}>
                    {s.trend > 0 ? `▲ +${s.trend}` : `▼ −${Math.abs(s.trend)}`}
                    <Text style={{ fontFamily: fonts.regular, color: colors.muted }}>{t('  en 30 j', '  nan 30 j')}</Text>
                  </Text>
                ) : null}
              </View>
            ) : null}

            {s.weakChapters.length > 0 ? (
              <>
                <SectionTitle title={t('À travailler', 'Pou travay')} meta={String(s.weakChapters.length)} />
                {s.weakChapters.map((c) => (
                  <ValueRow
                    key={c.skillId}
                    title={c.title}
                    subtitle={busy === c.skillId
                      ? t('Préparation…', 'N ap prepare…')
                      : <SkillStatus state={c.state} isCreole={ht} size={15} style={{ marginTop: 2 }} />}
                    value={c.pct != null ? String(c.pct) : undefined}
                    valueSuffix={c.pct != null ? ' %' : undefined}
                    onPress={() => practiseChapter({ key: c.skillId, chapterId: c.chapterId, title: c.title, subject: c.subject })}
                    accessibilityLabel={[c.title, skillStateLabel(c.state, ht), c.pct != null ? `${c.pct} %` : null, t('5 questions', '5 kesyon')].filter(Boolean).join(', ')}
                    last
                    style={rowStyle}
                  />
                ))}
              </>
            ) : null}

            {s.chapterFreq.length > 0 ? (
              <>
                <SectionTitle title={auLabel} />
                {s.chapterFreq.map((c) => {
                  const q = t(`${c.questions} questions`, `${c.questions} kesyon`);
                  return (
                    <ValueRow
                      key={c.chapterId}
                      title={c.title}
                      subtitle={busy === `freq:${c.chapterId}` ? t('Préparation…', 'N ap prepare…') : undefined}
                      value={<Text style={{ fontFamily: fonts.regular, fontSize: 15, color: colors.muted, fontVariant: ['tabular-nums'] }}>{q}</Text>}
                      onPress={() => practiseFrequent(c)}
                      accessibilityLabel={`${c.title}, ${q}`}
                      last
                      style={rowStyle}
                    />
                  );
                })}
              </>
            ) : null}

            {s.papers.length > 0 ? (
              <>
                <SectionTitle title={t('Sujets', 'Sijè')} action={s.papers.length > PAPERS_SHOWN ? t('Tous', 'Tout') : undefined} onAction={openAllPapers} />
                {s.papers.slice(0, PAPERS_SHOWN).map((p) => {
                  const title = p.year ? String(p.year) : t('Modèle', 'Modèl');
                  const sub = metaLine(paperName(p.examId), durationLabel(p.minutes));
                  return (
                    <ValueRow key={p.examId} icon={Archive} title={title} subtitle={sub || undefined} onPress={() => openPaper(p.examId)}
                      accessibilityLabel={`${name} ${title}${sub ? `, ${sub}` : ''}`} last style={rowStyle} />
                  );
                })}
              </>
            ) : null}

            {s.attempts.length > 0 ? (
              <>
                <SectionTitle title={t('Mes copies', 'Kopi mwen')} meta={String(s.attempts.length)} />
                {s.attempts.map((a, i) => {
                  const custom = isCustomExamId(a.examId);
                  const { year } = normalizeYear(a.entry?.year);
                  const title = custom
                    ? t('Examen personnalisé', 'Egzamen pèsonalize')
                    : metaLine(a.t ? shortDate(a.t, ht) : '', year ? String(year) : '') || (a.entry ? normalizeExamTitle(a.entry) : String(a.result?.title || '')) || name;
                  const on20 = estimate && a.note20 != null;
                  return (
                    <ValueRow
                      key={`${a.examId}-${a.t}-${i}`}
                      title={title}
                      subtitle={custom && a.t ? shortDate(a.t, ht) : undefined}
                      value={String(on20 ? a.note20 : a.pct)}
                      valueSuffix={on20 ? ' /20' : '/100'}
                      onPress={() => { tapLight(); navigation.navigate('ExamResults', { level: exam.level, examId: a.examId }); }}
                      accessibilityLabel={`${title}, ${on20 ? t(`${a.note20} sur 20`, `${a.note20} sou 20`) : t(`${a.pct} sur 100`, `${a.pct} sou 100`)}`}
                      last
                      style={rowStyle}
                    />
                  );
                })}
              </>
            ) : null}

            {s.series.length >= 2 ? (
              <>
                <SectionTitle title={t('Évolution', 'Evolisyon')} />
                <ReadinessChart
                  points={s.series}
                  target={readinessTarget}
                  ht={ht}
                  accessibilityLabel={t(`${name} : de ${s.series[0].value} % à ${s.series[s.series.length - 1].value} %`, `${name} : soti ${s.series[0].value} % rive ${s.series[s.series.length - 1].value} %`)}
                />
              </>
            ) : null}
          </>
        )}
      </ScrollView>

      <ActionBar
        secondary={{ label: t('S’entraîner', 'Antrene'), icon: Dumbbell, onPress: practise }}
        primary={mockPaper ? { label: t('Examen blanc', 'Egzamen blan'), icon: FileText, onPress: () => openPaper(mockPaper.examId) } : undefined}
      />
    </SafeAreaView>
  );
}
