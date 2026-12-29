/**
 * Bac blanc (Mon Bac phase 2, SPEC-BACBLANC §4-5): one official paper per
 * subject of the série, each its own timed sitting, inside a 7-day window.
 *
 *   hub (no session / open)   ‹ Bac SMP  ·  Bac blanc  ·  hero "Épreuves 4 / 11  ⧗ 5 j"
 *                             ·  one row per subject (coef order)  ·  primary = resume / next start
 *   report (closed)           hero "≈ 12 /20  Objectif 14  ↑ 2", "9 / 11 matières / sans Français",
 *                             "dont x pts corrigés par IA"  ·  Matières  ·  À retravailler (top 3)
 *                             ·  primary "Travailler mes erreurs"
 * Everything comes from useBacBlanc (Worker A); this file only lays it out.
 * Guests: one "Se connecter" primary (Ted's one-button guest rule).
 */
import React from 'react';
import { View, Text, ScrollView, Alert } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Play, RotateCcw, Calendar, ListChecks } from 'lucide-react-native';
import useStore from '../contexts/store';
import { useTheme, fonts, CORNER } from '../theme/theme';
import { ActionBar, GuestBar, actionBarSpace } from '../components/bd';
import { SectionTitle } from '../components/exams/kit';
import SubpageHeader from '../components/exams/SubpageHeader';
import { Skeleton, SkeletonGroup, SkeletonRows } from '../components/StateViews';
import { useContentContainerStyle } from '../components/ui/ContentContainer';
import { useBacBlanc } from '../hooks/useBacBlanc';
import { usePracticeRunner, prepareSkillPractice } from '../hooks/usePracticeSessions';
import { prepareChapterBac } from '../components/courses/auBac';
import { subjectDisplayName } from '../utils/examUtils';
import { tapLight, tapMedium } from '../utils/haptics';
import ReportHero from '../components/bacblanc/ReportHero';
import PaperRow from '../components/bacblanc/PaperRow';
import StartSheet from '../components/bacblanc/StartSheet';
import FocusChapters from '../components/bacblanc/FocusChapters';
import { prepareBacBlancMistakes } from '../components/bacblanc/mistakes';
import { shortDate } from '../components/bacblanc/format';
import type { PaperView, FocusView } from '../components/bacblanc/types';
import type { ExamsParamList } from '../navigation/ExamsNavigator';

type Nav = NativeStackNavigationProp<ExamsParamList, 'BacBlanc'>;

export default function BacBlancScreen() {
  const navigation = useNavigation<Nav>();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const column = useContentContainerStyle('readable');
  const isCreole = useStore((s) => s.language) === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const bb = useBacBlanc();
  const v = bb.view;
  const now = Date.now();
  const report = v.mode === 'report';

  const [sheetPaper, setSheetPaper] = React.useState<PaperView | null>(null);
  const [starting, setStarting] = React.useState(false);
  const runner = usePracticeRunner();
  const [busyChapter, setBusyChapter] = React.useState<string | null>(null);

  const goBack = () => { tapLight(); if (navigation.canGoBack()) navigation.goBack(); else navigation.navigate('ExamLanding'); };
  const openPlan = () => { tapLight(); (navigation as any).navigate('StudyPlan'); };

  const begin = async () => {
    if (!sheetPaper || starting) return;
    // One sitting at a time: another paper running is finished first.
    const running = v.papers.find((p: PaperView) => p.state === 'running' && p.subject !== sheetPaper.subject);
    if (running) {
      const n = subjectDisplayName(running.subject);
      setSheetPaper(null);
      Alert.alert(t(`${n} est en cours`, `${n} ap fèt`), undefined, [
        { text: t('Annuler', 'Anile'), style: 'cancel' },
        { text: t(`Reprendre ${n}`, `Repran ${n}`), onPress: () => resume(running.subject) },
      ]);
      return;
    }
    tapMedium();
    setStarting(true);
    try {
      const params = await bb.start(sheetPaper.subject);
      setSheetPaper(null);
      if (params) navigation.navigate('ExamTake', params);
    } finally {
      setStarting(false);
    }
  };
  const resume = (subject: string) => {
    const params = bb.resumeParams(subject);
    if (!params) return;
    tapLight();
    navigation.navigate('ExamTake', params);
  };
  const openPaper = (p: PaperView) => {
    if (v.guest) return;
    if (p.state === 'todo') { tapLight(); setSheetPaper(p); return; }
    if (p.state === 'running') { resume(p.subject); return; }
    if ((p.state === 'done' || p.state === 'pending' || p.state === 'unmarked') && p.examId) {
      tapLight();
      navigation.navigate('ExamResults', { level: 'terminale', examId: p.examId });
    }
  };
  const openChapter = (c: FocusView) => {
    if (runner.busy) return;
    tapLight();
    setBusyChapter(c.chapterId);
    void runner.run(
      async () => (await prepareChapterBac(c.chapterId, c.title)) ?? prepareSkillPractice({ chapterId: c.chapterId, subject: c.subject, title: c.title }, 5),
      (examId) => navigation.navigate('ExamTake', {
        level: 'terminale', examId, autostart: true, feedbackMode: 'immediate', paperName: t('Au Bac', 'Nan Bak'), paperSub: c.title,
      }),
    ).finally(() => setBusyChapter(null));
  };
  const workMistakes = () => {
    if (runner.busy) return;
    tapMedium();
    const title = t('Mes erreurs', 'Erè mwen yo');
    void runner.run(
      () => prepareBacBlancMistakes(bb.session, v.next.examIds ?? []),
      (examId) => navigation.navigate('ExamTake', { level: 'terminale', examId, autostart: true, feedbackMode: 'immediate', paperName: title }),
    ).then((ok) => {
      if (!ok) Alert.alert(t('Aucune erreur à retravailler', 'Pa gen erè pou retravay'));
    });
  };

  // ── Bottom: ONE primary, Mon plan as a quiet icon beside it ───────────────
  const next = v.next;
  const nextPaper = next.subject ? v.papers.find((p) => p.subject === next.subject) ?? null : null;
  const name = next.subject ? subjectDisplayName(next.subject) : '';
  const planIcon = { label: '', icon: Calendar, onPress: openPlan, accessibilityLabel: t('Mon plan', 'Plan mwen') };
  const primary = next.action === 'resume' && next.subject
    ? { label: t(`Reprendre ${name}`, `Repran ${name}`), icon: Play, onPress: () => resume(next.subject!) }
    : next.action === 'start' && nextPaper
      ? { label: t(`Commencer ${name}`, `Kòmanse ${name}`), icon: Play, onPress: () => { tapLight(); setSheetPaper(nextPaper); } }
      : next.action === 'mistakes'
        ? { label: t('Travailler mes erreurs', 'Travay erè mwen yo'), icon: RotateCcw, onPress: workMistakes, loading: runner.busy && !busyChapter }
        : next.action === 'report'
          ? { label: t('Voir le résultat', 'Wè rezilta a'), icon: ListChecks, onPress: () => { tapLight(); bb.refresh(); } }
          : null;

  const hasRows = v.papers.length > 0;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <ScrollView
        contentContainerStyle={[{ paddingHorizontal: 20, paddingBottom: actionBarSpace(insets.bottom) + 24 }, column]}
        showsVerticalScrollIndicator={false}
      >
        <SubpageHeader inset={false} crumb={v.track ? `Bac ${v.track}` : t('Examens', 'Egzamen')} onBack={goBack} title={t('Bac blanc', 'Bak blan')} />

        {bb.loading && !hasRows ? (
          <SkeletonGroup style={{ marginTop: 16 }}>
            <Skeleton width="100%" height={92} radius={CORNER} />
            <SkeletonRows rows={4} value style={{ marginTop: 12 }} />
          </SkeletonGroup>
        ) : !hasRows ? (
          <Text style={{ marginTop: 16, fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: colors.muted }}>
            {t('Choisis ta filière pour composer ton Bac blanc.', 'Chwazi filyè w pou konpoze Bak blan ou.')}
          </Text>
        ) : (
          <>
            <View style={{ marginTop: 16 }}>
              <ReportHero hero={v.hero} t={t} report={report} daysLeft={v.mode === 'open' ? v.windowDaysLeft : null} />
            </View>

            {report ? (
              <SectionTitle title={t('Matières', 'Matyè')} meta={v.hero.kind === 'moyenne' ? shortDate(v.hero.dateMs, isCreole) : undefined} />
            ) : <View style={{ height: 12 }} />}
            {v.papers.map((p) => (
              <PaperRow key={p.subject} paper={p} t={t} now={now} showDelta={report}
                onPress={v.guest ? undefined : () => openPaper(p)} />
            ))}

            {report && v.focus.length > 0 ? (
              <>
                <SectionTitle title={t('À retravailler', 'Pou retravay')} />
                <FocusChapters items={v.focus} t={t} onOpen={openChapter} busyId={busyChapter} />
              </>
            ) : null}
          </>
        )}
      </ScrollView>

      {v.guest ? <GuestBar /> : (
        <ActionBar
          primary={primary ?? { label: t('Mon plan', 'Plan mwen'), icon: Calendar, onPress: openPlan }}
          secondary={primary ? planIcon : undefined}
        />
      )}

      <StartSheet paper={sheetPaper} t={t} busy={starting} onStart={begin} onClose={() => setSheetPaper(null)} />
    </SafeAreaView>
  );
}
