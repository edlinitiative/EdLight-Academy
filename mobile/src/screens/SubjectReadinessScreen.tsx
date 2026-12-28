/**
 * One subject's readiness (Ted, 2026-12-28: "readiness over time, broken down
 * by subjects"). Opened from a subject row on Ma préparation. Current % with
 * its change over 30 days, the subject's curve (same formula as the strip),
 * then every scored paper behind it, newest first.
 */
import React from 'react';
import { CORNER } from '../theme/theme';
import { View, Text, ScrollView } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Dumbbell, FileText } from 'lucide-react-native';
import useStore from '../contexts/store';
import { useTheme, fonts } from '../theme/theme';
import { BackLink, StatNumber, Label, SectionTitle, ValueRow, ActionBar, actionBarSpace } from '../components/bd';
import { Skeleton } from '../components/StateViews';
import { useContentContainerStyle } from '../components/ui/ContentContainer';
import { usePq } from '../components/journey/practice/bdPractice';
import { ReadinessChart, shortDate } from '../components/exams/ReadinessChart';
import { tapLight } from '../utils/haptics';
import { subjectIcon } from '../utils/subjectIcon';
import { subjectDisplayName, normalizeExamTitle, normalizeYear } from '../utils/examUtils';
import { readinessExamForGrade } from '../utils/examReadiness';
import { useReadinessTarget } from '../hooks/useProfileDetails';
import { trendOver } from '../utils/examReadinessHistory';
import { isCustomExamId } from '../utils/customExam';
import { courseSubjectCode, SUBJECT_META } from '../utils/subjectMeta';
import { useExamPreparation } from '../hooks/useExamPreparation';
import { useMockReadiness } from '../hooks/useDailyPractice';
import { MOCK_READY } from '../utils/dailyPractice';
import { useCourses } from '../hooks/useData';
import type { ExamsParamList } from '../navigation/ExamsNavigator';
import { useSkills } from '../services/skillStore';
import { chapterIndexOf, chapterRows } from '../utils/skillProgress';
import { skillStateLabel } from '../utils/skills';
import SkillStatus from '../components/ui/SkillStatus';
import { prepareSkillPractice, usePracticeRunner, currentLevelId } from '../hooks/usePracticeSessions';

type Nav = NativeStackNavigationProp<ExamsParamList, 'SubjectReadiness'>;
type Route = RouteProp<ExamsParamList, 'SubjectReadiness'>;

/** The video course to practise a subject in: the exam year's course first. */
function courseForSubject(courses: any[] | undefined, subject: string, exam: 'bac' | '9e'): any | null {
  const matches = (courses ?? []).filter((c) => {
    const code = courseSubjectCode(c);
    return code && SUBJECT_META[code]?.name === subject;
  });
  const want = exam === 'bac' ? /ns\s*-?\s*(4|iv)\b|terminale/i : /9/;
  return matches.find((c) => want.test(`${c?.id ?? ''} ${c?.code ?? ''} ${c?.name ?? ''}`)) ?? matches[0] ?? null;
}

export default function SubjectReadinessScreen() {
  // The Objectif marker: the student's Note visée ×5 (Profil), else 80.
  const readinessTarget = useReadinessTarget();
  const navigation = useNavigation<Nav>();
  const { subject, from } = useRoute<Route>().params;
  const { colors } = useTheme();
  const pq = usePq();
  const insets = useSafeAreaInsets();
  const centerColumn = useContentContainerStyle('readable');
  const language = useStore((s) => s.language);
  const grade = useStore((s) => s.grade);
  const ht = language === 'ht';
  const t = (fr: string, h: string) => (ht ? h : fr);

  const exam = readinessExamForGrade(grade) ?? 'bac';
  const level = exam === '9e' ? '9e' : 'terminale';
  const prep = useExamPreparation(exam);
  const { data: courses } = useCourses();
  const row = prep.rows.find((r) => r.subject === subject);
  // Practice toward the next examen blanc: "18/30 questions" over 14 days.
  const practice = useMockReadiness()[subject];
  const series = prep.history.bySubject[subject] ?? [];
  const attempts = prep.attemptsFor(subject);
  const trend = trendOver(series, 30);
  const name = subjectDisplayName(subject);
  const Glyph = subjectIcon(subject);
  // Par chapitre (R4): every chapter of the subject the student has answered
  // in, weakest first, as dot + label + %. Hidden until there is one.
  const uid = useStore((s) => s.user?.uid ?? null);
  const skillMap = useSkills(uid);
  const chapters = React.useMemo(
    () => chapterRows(skillMap, chapterIndexOf(courses as any[]), { subject, isCreole: ht }),
    [skillMap, courses, subject, ht],
  );
  // A chapter row is practice, not the course (R7 B #5): 5 targeted questions
  // of that chapter with immediate feedback, like Home's À travailler.
  const chapterRun = usePracticeRunner();
  const [chapterBusy, setChapterBusy] = React.useState<string | null>(null);
  const practiseChapter = (c: { skillId: string; chapterId: string; title: string; subject?: string }) => {
    tapLight();
    if (chapterRun.busy) return;
    setChapterBusy(c.skillId);
    void chapterRun.run(
      () => prepareSkillPractice({ chapterId: c.chapterId, subject: c.subject || subject, title: c.title }, 5),
      (examId) => navigation.navigate('ExamTake', {
        level: currentLevelId(), examId, autostart: true, feedbackMode: 'immediate', paperName: c.title,
      }),
    ).finally(() => setChapterBusy(null));
  };

  const practise = () => {
    tapLight();
    const course = courseForSubject(courses as any[], subject, exam);
    navigation.navigate('Quizzes', course ? { courseId: course.id } : undefined);
  };
  // This subject's papers when the level has some; otherwise the same real
  // mock paper as Ma préparation (never an empty list).
  const papers = () => {
    tapLight();
    if ((prep.paperCounts[subject] ?? 0) > 0) { navigation.navigate('ExamBrowser', { level, subject, explicit: true }); return; }
    const m = prep.mockTarget;
    if (m.kind === 'browser') navigation.navigate('ExamBrowser', { level, subject: m.subject, explicit: true });
    else if (m.kind === 'overview') navigation.navigate('ExamOverview', { level, examId: m.examId });
    else navigation.navigate('ExamLanding');
  };

  return (
    <SafeAreaView className="flex-1" style={{ backgroundColor: colors.bg }} edges={['top']}>
      <ScrollView contentContainerStyle={[{ paddingHorizontal: 20, paddingBottom: actionBarSpace(insets.bottom) }, centerColumn]} showsVerticalScrollIndicator={false}>
        {/* From Cours (Au Bac par matière) the way back is Cours, not this stack's root. */}
        <BackLink
          label={from === 'courses' ? t('Cours', 'Kou') : t('Ma préparation', 'Preparasyon mwen')}
          onPress={() => {
            if (from === 'courses') { navigation.goBack(); (navigation as any).navigate('Courses'); return; }
            navigation.goBack();
          }}
          style={{ marginTop: 4 }}
        />

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 }}>
          <Glyph color={colors.azure} size={22} strokeWidth={1.75} />
          <Text accessibilityRole="header" style={{ fontFamily: fonts.heading, fontSize: 28, lineHeight: 34, letterSpacing: -0.8, color: colors.ink }}>{name}</Text>
        </View>

        {prep.isLoading ? (
          <Skeleton width="100%" height={220} radius={CORNER} style={{ marginTop: 16 }} />
        ) : (
          <>
            {/* Current % and its change over 30 days. */}
            <View accessible accessibilityLabel={row?.pct != null
              ? `${t('Prêt', 'Prè')} ${row.pct} %${trend != null ? `, ${trend >= 0 ? '+' : ''}${trend} ${t('en 30 jours', 'nan 30 jou')}` : ''}`
              : t('Pas encore de score', 'Poko gen nòt')}
              style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12, marginTop: 12 }}>
              <StatNumber value={row?.pct ?? '—'} unit={row?.pct != null ? '%' : undefined} size={44} color={row?.pct != null ? undefined : colors.faint} />
              {trend != null && trend !== 0 ? (
                <Text style={{ fontFamily: fonts.heading, fontSize: 15, color: trend > 0 ? pq.ok : pq.bad, fontVariant: ['tabular-nums'] }}>
                  {trend > 0 ? `▲ +${trend}` : `▼ −${Math.abs(trend)}`}
                  <Text style={{ fontFamily: fonts.regular, color: colors.muted }}>{t('  en 30 j', '  nan 30 j')}</Text>
                </Text>
              ) : null}
            </View>
            {row && row.exams > 0 ? (
              <Label style={{ marginTop: 2 }}>
                {[t(`${row.exams} examen${row.exams > 1 ? 's' : ''}`, `${row.exams} egzamen`), row.questions ? t(`${row.questions} questions`, `${row.questions} kesyon`) : ''].filter(Boolean).join('  /  ')}
              </Label>
            ) : null}

            {practice && practice.questions > 0 ? (
              <View accessible accessibilityLabel={practice.ready
                ? t(`Prêt pour un examen blanc, ${practice.questions} questions en ${MOCK_READY.windowDays} jours`, `Pare pou yon egzamen blan, ${practice.questions} kesyon nan ${MOCK_READY.windowDays} jou`)
                : t(`Entraînement : ${Math.min(practice.questions, MOCK_READY.minQuestions)} questions sur ${MOCK_READY.minQuestions}`, `Antrènman : ${Math.min(practice.questions, MOCK_READY.minQuestions)} kesyon sou ${MOCK_READY.minQuestions}`)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }}>
                <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: practice.ready ? colors.azure : colors.border }} />
                <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: practice.ready ? colors.azure : colors.muted, fontVariant: ['tabular-nums'] }}>
                  {practice.ready
                    ? t('Prêt pour un examen blanc', 'Pare pou yon egzamen blan')
                    : t(`${Math.min(practice.questions, MOCK_READY.minQuestions)}/${MOCK_READY.minQuestions} questions`, `${Math.min(practice.questions, MOCK_READY.minQuestions)}/${MOCK_READY.minQuestions} kesyon`)}
                </Text>
              </View>
            ) : null}

            {chapters.length > 0 ? (
              <>
                <SectionTitle title={t('Par chapitre', 'Pa chapit')} meta={String(chapters.length)} />
                {chapters.map((c) => (
                  <ValueRow
                    key={c.skillId}
                    title={c.title}
                    subtitle={chapterBusy === c.skillId
                      ? t('Préparation…', 'N ap prepare…')
                      : <SkillStatus state={c.state} isCreole={ht} size={15} style={{ marginTop: 2 }} />}
                    value={c.pct != null ? String(c.pct) : undefined}
                    valueSuffix={c.pct != null ? ' %' : undefined}
                    onPress={() => practiseChapter(c)}
                    accessibilityLabel={[c.title, skillStateLabel(c.state, ht), c.pct != null ? `${c.pct} %` : null, t('5 questions', '5 kesyon')].filter(Boolean).join(', ')}
                    last
                    style={{ paddingVertical: 10, minHeight: 52 }}
                  />
                ))}
              </>
            ) : null}

            <SectionTitle title={t('Évolution', 'Evolisyon')} />
            {series.length >= 2 ? (
              <ReadinessChart
                points={series}
                target={readinessTarget}
                ht={ht}
                accessibilityLabel={t(`${name} : de ${series[0].value} % à ${series[series.length - 1].value} %`, `${name} : soti ${series[0].value} % rive ${series[series.length - 1].value} %`)}
              />
            ) : (
              <Label size={15}>{t('Ta courbe apparaît après deux examens.', 'Koub ou parèt apre de egzamen.')}</Label>
            )}

            {attempts.length > 0 ? (
              <>
                <SectionTitle title={t('Examens', 'Egzamen')} meta={String(attempts.length)} />
                {attempts.map((a, i) => {
                  const custom = isCustomExamId(a.examId);
                  const title = custom
                    ? t('Examen personnalisé', 'Egzamen pèsonalize')
                    : (a.entry ? normalizeExamTitle(a.entry) : String(a.result?.title || '')) || name;
                  const { year } = normalizeYear(a.entry?.year);
                  const sub = [a.t ? shortDate(a.t, ht) : '', year && !custom ? String(year) : ''].filter(Boolean).join('  /  ');
                  return (
                    <ValueRow
                      key={`${a.examId}-${a.t}-${i}`}
                      title={title}
                      subtitle={sub || undefined}
                      value={String(a.pct)}
                      valueSuffix="/100"
                      onPress={() => { tapLight(); navigation.navigate('ExamResults', { level, examId: a.examId }); }}
                      accessibilityLabel={`${title}, ${sub}, ${a.pct} ${t('sur 100', 'sou 100')}`}
                      // No hairlines: spacing separates the rows.
                      last
                      style={{ paddingVertical: 10, minHeight: 52 }}
                    />
                  );
                })}
              </>
            ) : null}
          </>
        )}
      </ScrollView>

      <ActionBar
        secondary={{ label: t('S’entraîner', 'Antrene'), icon: Dumbbell, onPress: practise }}
        primary={{ label: t('Examen blanc', 'Egzamen blan'), icon: FileText, onPress: papers }}
      />
    </SafeAreaView>
  );
}
