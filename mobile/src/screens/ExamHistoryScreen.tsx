/**
 * ExamHistoryScreen — "Mes résultats": every submitted exam, newest first.
 *
 * Rows resolve their title/subject/level from the slim catalog index and tap
 * through to the full ExamResults review. Reached from the ExamLanding hub.
 */

import React, { useCallback, useState } from 'react';
import { View, FlatList } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { tabBarSpace } from '../navigation/tabBarSpace';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { BarChart3, FilePlus2, GraduationCap } from 'lucide-react-native';
import useStore from '../contexts/store';
import { useTheme } from '../theme/theme';
import { ListSkeleton, EmptyState, ErrorState } from '../components/StateViews';
import { loadAllExamResultSummaries } from '../services/examResults';
import { fetchCatalogIndex } from '../utils/examCatalog';
import { normalizeSubject, normalizeLevel, normalizeExamTitle, subjectDisplayName } from '../utils/examUtils';
import type { ExamsParamList } from '../navigation/ExamsNavigator';
import { examStackRoot } from '../navigation/navHelpers';
import { tapLight } from '../utils/haptics';
import { HeroBlock, StatNumber, Label, MiniBar } from '../components/bd';
import { ValueRow } from '../components/exams/kit';
import SubpageHeader from '../components/exams/SubpageHeader';
import SubjectIcon from '../components/ui/SubjectIcon';
import { useSubjectAccentFn } from '../theme/subjectAccent';
import { isCustomExamId } from '../utils/customExam';
import { useBacBlanc } from '../hooks/useBacBlanc';
import Icon from '../components/ui/Icon';

type Nav = NativeStackNavigationProp<ExamsParamList, 'ExamHistory'>;

const GUTTER = 20;

// Catalog levels → the route slugs the rest of the Exams stack uses
// (same map as ExamLandingScreen's EXAM_LEVEL_TO_ID).
const RAW_LEVEL_TO_SLUG: Record<string, string> = {
  baccalaureat: 'terminale',
  universite: 'university',
  '9eme_af': '9e',
};

interface HistoryRow {
  examId: string;
  subject: string;
  title: string;
  meta: string;
  levelSlug: string;
  percentage: number | null;
  submittedAtMs: number | null;
}

export default function ExamHistoryScreen() {
  const navigation = useNavigation<Nav>();
  const { user, language, toggleAuthModal } = useStore();
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const accentOf = useSubjectAccentFn();

  const [rows, setRows] = useState<HistoryRow[] | null>(null);
  const [error, setError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (!user?.uid) { setRows([]); return; }
      (async () => {
        try {
          const [summaries, idx] = await Promise.all([
            loadAllExamResultSummaries(user.uid),
            fetchCatalogIndex().catch(() => []),
          ]);
          if (!active) return;
          const byId = new Map((idx || []).map((e: any) => [String(e?.exam_id), e]));
          const list: HistoryRow[] = Object.entries(summaries || {}).map(([examId, s]: [string, any]) => {
            const entry = byId.get(examId);
            const subject = entry?.subject ? normalizeSubject(entry.subject) : '';
            const lvl = entry?.level ? normalizeLevel(entry.level) : '';
            const custom = isCustomExamId(examId);
            return {
              examId,
              subject,
              // Raw catalog titles are the ministry's PDF header: compose a readable one.
              title: (entry ? normalizeExamTitle(entry) : '') || subjectDisplayName(subject)
                || (custom ? t('Examen personnalisé', 'Egzamen pèsonalize') : t('Examen', 'Egzamen')),
              meta: [lvl, entry?.year].filter(Boolean).join(' / '),
              levelSlug: RAW_LEVEL_TO_SLUG[entry?.level ?? ''] || 'terminale',
              percentage: typeof s?.percentage === 'number' ? s.percentage : null,
              submittedAtMs: s?.submittedAtMs ?? null,
            };
          });
          list.sort((a, b) => (b.submittedAtMs || 0) - (a.submittedAtMs || 0));
          setRows(list);
          setError(false);
        } catch {
          if (active) setError(true);
        }
      })();
      return () => { active = false; };
    }, [user?.uid, retryCount]),
  );

  const header = (
    <SubpageHeader style={{ paddingBottom: 8 }} crumb={t('Examens', 'Egzamen')} onBack={() => { tapLight(); navigation.goBack(); }} title={t('Mes résultats', 'Rezilta mwen yo')} />
  );

  // Closed Bac blancs, newest first: "Bac blanc / SMP / 14 juin   ≈ 12 /20".
  // Only the newest is reopened (the hub shows the open or newest session).
  const bb = useBacBlanc();
  const sessionRows = bb.history.map((sx, i) => {
    const when = new Date(sx.closedAtMs ?? sx.windowEndsMs).toLocaleDateString(isCreole ? 'fr-HT' : 'fr-FR', { day: 'numeric', month: 'long' });
    const value = sx.moyenne != null ? `≈ ${sx.moyenne}` : '';
    const reopen = sx.id === bb.session?.id;
    return (
      <ValueRow
        key={sx.id}
        icon={GraduationCap}
        title={t('Bac blanc', 'Bak blan')}
        subtitle={[sx.track, when].filter(Boolean).join(' / ')}
        value={value || undefined}
        valueSuffix={value ? ' /20' : undefined}
        onPress={reopen ? () => { tapLight(); navigation.navigate('BacBlanc', { sessionId: sx.id }); } : undefined}
        chevron={reopen}
        accessibilityLabel={[t('Bac blanc', 'Bak blan'), sx.track, when, sx.moyenne != null ? t(`environ ${sx.moyenne} sur 20`, `anviwon ${sx.moyenne} sou 20`) : ''].filter(Boolean).join(', ')}
        last={i === bb.history.length - 1}
      />
    );
  });

  // The hero: the average and the count, straight from the saved results.
  const scored = (rows ?? []).filter((r) => r.percentage != null);
  const average = scored.length ? Math.round(scored.reduce((n, r) => n + (r.percentage as number), 0) / scored.length) : null;
  const best = scored.length ? Math.round(Math.max(...scored.map((r) => r.percentage as number))) : null;

  const body = () => {
    if (!user?.uid) {
      return (
        <EmptyState
          Icon={BarChart3}
          title={t('Connecte-toi pour voir tes résultats', 'Konekte pou wè rezilta ou yo')}
          ctaLabel={t('Se connecter', 'Konekte')}
          onCta={() => toggleAuthModal()}
        />
      );
    }
    if (error) {
      return (
        <ErrorState
          title={t('Impossible de charger tes résultats.', 'Nou pa ka chaje rezilta ou yo.')}
          onRetry={() => setRetryCount((n) => n + 1)}
          secondaryLabel={t('Retour', 'Retounen')}
          onSecondary={() => navigation.goBack()}
        />
      );
    }
    if (rows === null) return <ListSkeleton rows={6} />;
    if (rows.length === 0) {
      return (
        <EmptyState
          Icon={BarChart3}
          title={t('Aucun examen terminé pour l’instant', 'Ou poko fini okenn egzamen')}
          ctaLabel={t('Voir les examens', 'Gade egzamen yo')}
          onCta={() => navigation.navigate(examStackRoot(navigation) as 'ExamLanding')}
        />
      );
    }
    return (
      <FlatList
        data={rows}
        keyExtractor={(r) => r.examId}
        contentContainerStyle={{ paddingHorizontal: GUTTER, paddingBottom: tabBarSpace(insets.bottom) + 24 }}
        ListHeaderComponent={average != null || sessionRows.length ? (
          <View>
          {average != null ? (
          <HeroBlock style={{ marginTop: 8, marginBottom: 8, paddingVertical: 14, paddingHorizontal: 16 }}>
            <View accessible accessibilityLabel={t(`Moyenne ${average} %, ${rows.length} examens`, `Mwayèn ${average} %, ${rows.length} egzamen`)}
              style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
              <View>
                <Label>{t('Moyenne', 'Mwayèn')}</Label>
                <StatNumber value={average} unit="%" size={28} style={{ marginTop: 2 }} />
              </View>
              <View style={{ flexDirection: 'row', gap: 24 }}>
                {best != null ? (
                  <View style={{ alignItems: 'flex-end' }}>
                    <StatNumber value={best} unit="%" size={17} />
                    <Label>{t('Meilleur', 'Pi bon')}</Label>
                  </View>
                ) : null}
                <View style={{ alignItems: 'flex-end' }}>
                  <StatNumber value={rows.length} size={17} />
                  <Label>{t(rows.length > 1 ? 'examens' : 'examen', 'egzamen')}</Label>
                </View>
              </View>
            </View>
          </HeroBlock>
          ) : null}
          {sessionRows}
          </View>
        ) : null}
        renderItem={({ item, index }) => {
          const pct = item.percentage == null ? null : Math.round(item.percentage);
          const when = item.submittedAtMs
            ? new Date(item.submittedAtMs).toLocaleDateString(isCreole ? 'fr-HT' : 'fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })
            : '';
          return (
            <ValueRow
              iconNode={isCustomExamId(item.examId) && !item.subject ? <Icon as={FilePlus2} color={colors.azure} size="md" /> : <SubjectIcon subject={item.subject || item.title} />}
              title={item.title}
              subtitle={[item.meta, when].filter(Boolean).join(' / ') || undefined}
              value={pct != null ? `${pct} %` : '—'}
              valueBelow={pct != null ? <MiniBar value={pct} width={56} color={accentOf(item.subject || item.title)} style={{ marginTop: 5 }} /> : undefined}
              onPress={() => {
                tapLight();
                navigation.navigate('ExamResults', { level: item.levelSlug, examId: item.examId });
              }}
              accessibilityLabel={[item.title, pct != null ? `${pct}%` : '', when].filter(Boolean).join(', ')}
              last={index === rows.length - 1}
            />
          );
        }}
      />
    );
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      {header}
      {body()}
    </SafeAreaView>
  );
}
