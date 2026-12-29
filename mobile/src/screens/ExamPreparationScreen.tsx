/**
 * Ma préparation (Ted, 2026-12-28): readiness for the student's own exam
 * (Bac for NS4, 9e AF for 9e — utils/examReadiness), subject by subject,
 * weakest first, each with the papers and questions its score comes from.
 * Opened from the Examens readiness strip (and Home's strip: navigate to the
 * Exams stack route 'ExamPreparation').
 */
import React from 'react';
import { View, ScrollView, Text } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { FileText, Calendar } from 'lucide-react-native';
import useStore from '../contexts/store';
import { useTheme, fonts } from '../theme/theme';
import {
  StatNumber, Label, Meter, ActionBar, actionBarSpace, metaLine,
} from '../components/bd';
import { SectionTitle, ValueRow } from '../components/exams/kit';
import SubpageHeader from '../components/exams/SubpageHeader';
import { Skeleton, SkeletonGroup, SkeletonRows } from '../components/StateViews';
import SubjectIcon from '../components/ui/SubjectIcon';
import { useSubjectAccentFn } from '../theme/subjectAccent';
import { useContentContainerStyle } from '../components/ui/ContentContainer';
import { tapLight } from '../utils/haptics';
import { subjectDisplayName } from '../utils/examUtils';
import { readinessExamForGrade, daysUntilExam, type PreparationRow } from '../utils/examReadiness';
import { useReadinessTarget, useProfileDetails } from '../hooks/useProfileDetails';
import { resolveMyExam } from '../utils/monBac';
import { useExamPreparation } from '../hooks/useExamPreparation';
import { useMockReadiness } from '../hooks/useDailyPractice';
import { ReadinessChart, Sparkline } from '../components/exams/ReadinessChart';
import { usePercentileSuffix } from '../components/monbac/PercentileRow';
import type { ExamsParamList } from '../navigation/ExamsNavigator';
import { CORNER } from '../theme/theme';
import Icon from '../components/ui/Icon';

type Nav = NativeStackNavigationProp<ExamsParamList, 'ExamPreparation'>;

export default function ExamPreparationScreen() {
  // The Objectif marker: the student's Note visée ×5 (Profil), else 80.
  const readinessTarget = useReadinessTarget();
  const navigation = useNavigation<Nav>();
  const { colors } = useTheme();
  const accentOf = useSubjectAccentFn();
  const insets = useSafeAreaInsets();
  const centerColumn = useContentContainerStyle('readable');
  const language = useStore((s) => s.language);
  const grade = useStore((s) => s.grade);
  const t = (fr: string, ht: string) => (language === 'ht' ? ht : fr);

  const exam = readinessExamForGrade(grade);
  // Mon Bac's title ("Bac SMP") is the way back.
  const track = useStore((s) => s.track);
  const uid = useStore((s) => s.user?.uid ?? null);
  const { targetSchool } = useProfileDetails(uid);
  const myExam = resolveMyExam({ grade, track, school: targetSchool });
  const prep = useExamPreparation(exam);
  // Entraînement du jour → "Prêt pour un examen blanc" (MOCK_READY).
  const mockReady = useMockReadiness();
  const percentileSuffix = usePercentileSuffix(); // Top X % / +n pts en 30 j, appended to a subject's meta
  const level = exam === '9e' ? '9e' : 'terminale';
  const examName = exam === '9e' ? t('le 9e', '9yèm nan') : t('le Bac', 'Bak la');
  // MENFP 2026-2027 calendar; hidden once the session starts.
  const examDays = daysUntilExam(exam);

  const openSubject = (subject: string) => {
    tapLight();
    navigation.navigate('ExamBrowser', { level, subject, explicit: true });
  };
  const basis = (r: PreparationRow) => (r.exams > 0
    ? [
      t(`${r.exams} examen${r.exams > 1 ? 's' : ''}`, `${r.exams} egzamen`),
      r.questions > 0 ? t(`${r.questions} questions`, `${r.questions} kesyon`) : '',
    ].filter(Boolean).join(' / ')
    : undefined);

  return (
    <SafeAreaView className="flex-1" style={{ backgroundColor: colors.bg }} edges={['top']}>
      <ScrollView contentContainerStyle={[{ paddingHorizontal: 20, paddingBottom: actionBarSpace(insets.bottom) }, centerColumn]} showsVerticalScrollIndicator={false}>
        <SubpageHeader inset={false} crumb={t(myExam.title.fr, myExam.title.ht)} onBack={() => { tapLight(); navigation.goBack(); }} title={t('Ma progression', 'Pwogrè mwen')} />

        {!exam ? (
          <Label size={15} style={{ marginTop: 16, lineHeight: 22 }}>{t('Pas d’examen national pour ta classe.', 'Pa gen egzamen nasyonal pou klas ou.')}</Label>
        ) : prep.isLoading ? (
          <SkeletonGroup style={{ marginTop: 16 }}>
            <Skeleton height={80} radius={CORNER} />
            <SkeletonRows rows={5} value style={{ marginTop: 12 }} />
          </SkeletonGroup>
        ) : (
          <>
            {/* Overall — a compact strip (≤ 88pt, Ted: "card is too big"):
                label + days left on one line, then % with the thin meter. */}
            <View
              accessible
              accessibilityLabel={[
                prep.overall != null
                  ? t(`Prêt pour ${examName} : ${prep.overall} %, objectif ${readinessTarget}`, `Prè pou ${examName} : ${prep.overall} %, objektif ${readinessTarget}`)
                  : t(`Prêt pour ${examName} : pas encore de score`, `Prè pou ${examName} : poko gen nòt`),
                examDays != null ? t(`${examDays} jours avant l’examen`, `${examDays} jou anvan egzamen an`) : '',
              ].filter(Boolean).join('. ')}
              style={{ marginTop: 16, backgroundColor: colors.surface, borderRadius: CORNER, paddingHorizontal: 16, paddingVertical: 12, gap: 6 }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Label style={{ flex: 1 }}>{t(`Prêt pour ${examName}`, `Prè pou ${examName}`)}</Label>
                {examDays != null ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                    <Icon as={Calendar} color={colors.muted} size="xs" />
                    <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, fontVariant: ['tabular-nums'] }}>{exam === '9e' ? t(`9e dans ${examDays} j`, `9yèm nan ${examDays} j`) : t(`Bac dans ${examDays} j`, `Bak nan ${examDays} j`)}</Text>
                  </View>
                ) : null}
              </View>
              {prep.overall != null ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                  <StatNumber value={prep.overall} unit="%" size={28} />
                  <View style={{ flex: 1 }}>
                    <Meter value={prep.overall} target={readinessTarget} height={4} />
                    <Label tone="accent" style={{ alignSelf: 'flex-end', marginTop: 4 }}>{t(`Objectif ${readinessTarget}`, `Objektif ${readinessTarget}`)}</Label>
                  </View>
                </View>
              ) : (
                <Label size={15} style={{ lineHeight: 22 }}>{t('Fais un examen blanc pour voir ton score', 'Fè yon egzamen blan pou wè nòt ou')}</Label>
              )}
            </View>

            {/* Évolution — readiness over time, same formula as the strip. */}
            <SectionTitle title={t('Évolution', 'Evolisyon')} />
            {prep.history.overall.length >= 2 ? (
              <ReadinessChart
                points={prep.history.overall}
                target={readinessTarget}
                ht={language === 'ht'}
                accessibilityLabel={t(
                  `Évolution : de ${prep.history.overall[0].value} % à ${prep.history.overall[prep.history.overall.length - 1].value} %`,
                  `Evolisyon : soti ${prep.history.overall[0].value} % rive ${prep.history.overall[prep.history.overall.length - 1].value} %`,
                )}
              />
            ) : (
              <Label size={15} style={{ lineHeight: 22 }}>{t('Ta courbe apparaît après deux examens.', 'Koub ou parèt apre de egzamen.')}</Label>
            )}

            <SectionTitle title={t('Matières', 'Matyè')} />
            {prep.rows.map((r) => {
              const name = subjectDisplayName(r.subject);
              const ready = !!mockReady[r.subject]?.ready;
              const readyLine = ready ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: r.pct != null ? 6 : 0 }}>
                  <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.azure }} />
                  <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.azure }}>{t('Prêt pour un examen blanc', 'Pare pou yon egzamen blan')}</Text>
                </View>
              ) : null;
              return (
                <ValueRow
                  key={r.subject}
                  iconNode={<SubjectIcon subject={r.subject} />}
                  title={name}
                  subtitle={metaLine(basis(r), percentileSuffix(r.subject)) || undefined}
                  below={r.pct != null || ready ? (
                    <>
                      {r.pct != null ? <Meter value={r.pct} target={readinessTarget} height={4} onSurface={false} color={accentOf(r.subject)} /> : null}
                      {readyLine}
                    </>
                  ) : undefined}
                  // No score yet: a quiet grey dash (the row itself starts the subject).
                  value={r.pct != null ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Sparkline points={prep.history.bySubject[r.subject] ?? []} />
                      <Text style={{ minWidth: 44, textAlign: 'right', fontFamily: fonts.medium, fontSize: 15, color: colors.ink, fontVariant: ['tabular-nums'] }}>{r.pct} %</Text>
                    </View>
                  ) : <Text style={{ fontFamily: fonts.regular, fontSize: 15, color: colors.faint }}>—</Text>}
                  chevron
                  // Scored → its analysis page; not started → its papers.
                  onPress={r.pct != null
                    ? () => { tapLight(); navigation.navigate('SubjectReadiness', { subject: r.subject }); }
                    : (prep.paperCounts[r.subject] ?? 0) > 0 ? () => openSubject(r.subject) : undefined}
                  accessibilityLabel={r.pct != null
                    ? `${name}, ${r.pct} %, ${basis(r) ?? ''}${ready ? `, ${t('prêt pour un examen blanc', 'pare pou yon egzamen blan')}` : ''}`
                    : `${name}, ${t('pas encore de score. Commencer', 'poko gen nòt. Kòmanse')}${ready ? `, ${t('prêt pour un examen blanc', 'pare pou yon egzamen blan')}` : ''}`}
                  // No hairlines (Ted's no-lines rule): spacing alone separates rows.
                  last
                  style={{ paddingVertical: 10, minHeight: 52 }}
                />
              );
            })}
          </>
        )}
      </ScrollView>

      <ActionBar
        secondary={{ label: t('Mon plan', 'Plan mwen'), icon: Calendar, onPress: () => { tapLight(); (navigation as any).navigate('StudyPlan'); } }}
        primary={{
          label: t('Examen blanc', 'Egzamen blan'),
          icon: FileText,
          onPress: () => {
            tapLight();
            const m = prep.mockTarget;
            if (m.kind === 'browser') navigation.navigate('ExamBrowser', { level, subject: m.subject, explicit: true });
            else if (m.kind === 'overview') navigation.navigate('ExamOverview', { level, examId: m.examId });
            else navigation.navigate('ExamLanding');
          },
        }}
      />
    </SafeAreaView>
  );
}
