/**
 * Chapitres fréquents (Mon Bac shortcut): the chapters most worth the
 * student's time across the scope's subjects (MB2: coefficient × the
 * chapter's share of its subject's real questions × the student's need;
 * hooks/useAskedChapters, the same list as Home's final week). Tap = 5 targeted
 * questions of that chapter with immediate feedback: Bac chapters from Bac
 * papers (prepareChapterBac), 9e / concours from the skill set builder.
 */
import React from 'react';
import { View, Text, ActivityIndicator } from 'react-native';
import useStore from '../../contexts/store';
import { useTheme, fonts } from '../../theme/theme';
import { ValueRow, META_SEP } from '../bd';
import { subjectDisplayName } from '../../utils/examUtils';
import { subjectIcon } from '../../utils/subjectIcon';
import type { MyExam } from '../../utils/monBac';
import { useAskedChapters, type AskedRow } from '../../hooks/useAskedChapters';
import { prepareChapterBac } from '../../components/courses/auBac';
import { prepareSkillPractice, usePracticeRunner, currentLevelId } from '../../hooks/usePracticeSessions';
import { tapLight } from '../../utils/haptics';
import MonBacSheet from './MonBacSheet';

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
  // MB2 (1): the ONE ranking with Home's final week (hooks/useAskedChapters:
  // coefficient × share × the student's need, mastered dropped, ≤ 3 a subject).
  const { rows, loading } = useAskedChapters({ max: FREQUENT_MAX, enabled: visible });

  const runner = usePracticeRunner();
  const [busy, setBusy] = React.useState<string | null>(null);
  const start = (c: AskedRow) => {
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
      {loading ? (
        <View style={{ paddingVertical: 32, alignItems: 'center' }}><ActivityIndicator color={colors.azure} /></View>
      ) : rows.length === 0 ? (
        <Text style={{ paddingVertical: 24, fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted }}>
          {t('Pas encore de chapitres pour cet examen.', 'Poko gen chapit pou egzamen sa a.')}
        </Text>
      ) : rows.map((c) => {
        const Icon = subjectIcon(c.displaySubject);
        const meta = [subjectDisplayName(c.displaySubject), t(`${c.questions} questions`, `${c.questions} kesyon`)].filter(Boolean).join(META_SEP);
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
