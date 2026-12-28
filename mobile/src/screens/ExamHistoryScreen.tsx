/**
 * ExamHistoryScreen — "Mes résultats": every submitted exam, newest first.
 *
 * Rows resolve their title/subject/level from the slim catalog index and tap
 * through to the full ExamResults review. Reached from the ExamLanding hub.
 */

import React, { useCallback, useState } from 'react';
import { View, FlatList } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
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
import { BackLink, PageTitle, HeroBlock, StatNumber, Label, ValueRow, MiniBar } from '../components/bd';
import { subjectIcon } from '../utils/subjectIcon';
import { isCustomExamId } from '../utils/customExam';
import { useBacBlanc } from '../hooks/useBacBlanc';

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
              meta: [lvl, entry?.year].filter(Boolean).join('  /  '),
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
    <View style={{ paddingHorizontal: GUTTER, paddingBottom: 8 }}>
      <BackLink label={t('Examens', 'Egzamen')} onPress={() => { tapLight(); navigation.goBack(); }} />
      <PageTitle>{t('Mes résultats', 'Rezilta mwen yo')}</PageTitle>
    </View>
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
        subtitle={[sx.track, when].filter(Boolean).join('  /  ')}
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
          icon={<BarChart3 color={colors.azure} size={34} strokeWidth={1.75} />}
          title={t('Connectez-vous pour voir vos résultats', 'Konekte pou wè rezilta ou yo')}
          description={t('Vos scores d’examens sont enregistrés sur votre compte.', 'Nòt egzamen ou yo anrejistre sou kont ou.')}
          ctaLabel={t('Se connecter', 'Konekte')}
          onCta={() => toggleAuthModal()}
        />
      );
    }
    if (error) {
      return (
        <ErrorState
          title={t('Impossible de charger vos résultats.', 'Nou pa ka chaje rezilta ou yo.')}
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
          icon={<BarChart3 color={colors.azure} size={34} strokeWidth={1.75} />}
          title={t('Aucun examen terminé pour l’instant', 'Ou poko fini okenn egzamen')}
          description={t('Passez un examen blanc. Votre score apparaîtra ici.', 'Fè yon egzamen blan. Nòt ou ap parèt la.')}
          ctaLabel={t('Voir les examens', 'Gade egzamen yo')}
          onCta={() => navigation.navigate(examStackRoot(navigation) as 'ExamLanding')}
        />
      );
    }
    return (
      <FlatList
        data={rows}
        keyExtractor={(r) => r.examId}
        contentContainerStyle={{ paddingHorizontal: GUTTER, paddingBottom: 110 }}
        ListHeaderComponent={average != null || sessionRows.length ? (
          <View>
          {average != null ? (
          <HeroBlock style={{ marginTop: 8, marginBottom: 8 }}>
            <View accessible accessibilityLabel={t(`Moyenne ${average} %, ${rows.length} examens`, `Mwayèn ${average} %, ${rows.length} egzamen`)}
              style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
              <View>
                <Label size={15}>{t('Moyenne', 'Mwayèn')}</Label>
                <StatNumber value={average} unit="%" size={44} style={{ marginTop: 4 }} />
              </View>
              <View style={{ flexDirection: 'row', gap: 24 }}>
                {best != null ? (
                  <View style={{ alignItems: 'flex-end' }}>
                    <StatNumber value={best} unit="%" size={20} />
                    <Label>{t('Meilleur', 'Pi bon')}</Label>
                  </View>
                ) : null}
                <View style={{ alignItems: 'flex-end' }}>
                  <StatNumber value={rows.length} size={20} />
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
              icon={isCustomExamId(item.examId) && !item.subject ? FilePlus2 : subjectIcon(item.subject || item.title)}
              title={item.title}
              subtitle={[item.meta, when].filter(Boolean).join('  /  ') || undefined}
              value={pct != null ? `${pct} %` : '—'}
              valueBelow={pct != null ? <MiniBar value={pct} width={56} style={{ marginTop: 5 }} /> : undefined}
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
