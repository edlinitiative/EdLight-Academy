/**
 * Chapitres fréquents (Mon Bac shortcut): the chapters the exam's real papers
 * ask most, across every subject of the scope (série or school), counted from
 * the question chapter tags (no invented frequency %). Tap = 5 targeted
 * questions of that chapter with immediate feedback: Bac chapters from Bac
 * papers (prepareChapterBac), 9e / concours from the skill set builder.
 */
import React from 'react';
import { View, Text, ActivityIndicator } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import useStore from '../../contexts/store';
import { useTheme, fonts } from '../../theme/theme';
import { ValueRow, META_SEP } from '../bd';
import { fetchCatalogIndex } from '../../utils/examCatalog';
import { subjectDisplayName } from '../../utils/examUtils';
import { subjectIcon } from '../../utils/subjectIcon';
import { scopeFilter, type MyExam } from '../../utils/monBac';
import { chapterInfo } from '../../data/questionChapters';
import { chapterIndexOf } from '../../utils/skillProgress';
import { useCourses } from '../../hooks/useData';
import { prepareChapterBac, BAC_MIN } from '../../components/courses/auBac';
import { prepareSkillPractice, usePracticeRunner, currentLevelId } from '../../hooks/usePracticeSessions';
import { tapLight } from '../../utils/haptics';
import MonBacSheet from './MonBacSheet';
import { frequentChapters, type FrequentChapter } from './monBacView';

export const FREQUENT_MAX = 10;
const SET_SIZE = 5;

export default function FrequentChaptersSheet({ visible, exam, onClose, onStart }: {
  visible: boolean;
  exam: MyExam;
  onClose: () => void;
  /** The built set: the caller closes the sheet and opens ExamTake. */
  onStart: (p: { examId: string; level: string; title: string }) => void;
}) {
  const { colors } = useTheme();
  const isCreole = useStore((s) => s.language) === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const catalogQ = useQuery({ queryKey: ['exam-catalog-index-raw'], queryFn: fetchCatalogIndex, staleTime: Infinity, enabled: visible });
  const { data: courses } = useCourses();
  const chapterIndex = React.useMemo(() => chapterIndexOf(courses as any[]), [courses]);

  const rows = React.useMemo<FrequentChapter[]>(() => {
    if (!visible || !Array.isArray(catalogQ.data)) return [];
    return frequentChapters(catalogQ.data as any[], scopeFilter(exam), {
      titleOf: (id) => {
        const info = chapterInfo(id);
        return (isCreole && info?.titleHt) || info?.title || chapterIndex[id]?.title || '';
      },
      min: BAC_MIN,
      max: FREQUENT_MAX,
    });
  }, [visible, catalogQ.data, exam, isCreole, chapterIndex]);

  const runner = usePracticeRunner();
  const [busy, setBusy] = React.useState<string | null>(null);
  const start = (c: FrequentChapter) => {
    if (runner.busy) return;
    tapLight();
    setBusy(c.chapterId);
    const bac = exam.kind === 'bac';
    void runner.run(
      () => (bac ? prepareChapterBac(c.chapterId, c.title, SET_SIZE) : prepareSkillPractice({ chapterId: c.chapterId, subject: c.subject, title: c.title }, SET_SIZE)),
      (examId) => onStart({ examId, level: bac ? 'terminale' : currentLevelId(), title: c.title }),
    ).finally(() => setBusy(null));
  };

  return (
    <MonBacSheet visible={visible} title={t('Chapitres fréquents', 'Chapit ki tounen souvan')} onClose={onClose}>
      {catalogQ.isLoading ? (
        <View style={{ paddingVertical: 32, alignItems: 'center' }}><ActivityIndicator color={colors.azure} /></View>
      ) : rows.length === 0 ? (
        <Text style={{ paddingVertical: 24, fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted }}>
          {t('Pas encore de chapitres pour cet examen.', 'Poko gen chapit pou egzamen sa a.')}
        </Text>
      ) : rows.map((c) => {
        const Icon = subjectIcon(c.subject);
        const meta = [subjectDisplayName(c.subject), t(`${c.questions} questions`, `${c.questions} kesyon`)].filter(Boolean).join(META_SEP);
        return (
          <ValueRow
            key={c.chapterId}
            iconNode={busy === c.chapterId ? <ActivityIndicator size="small" color={colors.azure} style={{ width: 20 }} /> : <Icon color={colors.azure} size={20} strokeWidth={1.75} />}
            title={c.title}
            subtitle={meta}
            onPress={() => start(c)}
            accessibilityLabel={t(`${c.title}, ${meta}. 5 questions`, `${c.title}, ${meta}. 5 kesyon`)}
            last
            style={{ paddingVertical: 8, minHeight: 52 }}
          />
        );
      })}
    </MonBacSheet>
  );
}
