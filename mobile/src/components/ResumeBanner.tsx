import React from 'react';
import { View, StyleSheet } from 'react-native';
import { ClipboardList, CirclePlay } from 'lucide-react-native';
import { useNavigation } from '@react-navigation/native';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import useStore from '../contexts/store';
import { useTheme } from '../theme/theme';
import { TextLink, ValueRow, Tile, useTileWidth } from './bd';
import { TabParamList } from '../navigation/TabNavigator';

type Nav = BottomTabNavigationProp<TabParamList>;

const EYEBROW: Record<string, string> = {
  lesson: 'Leçon',
  exam: 'Examen',
  quiz: 'Quiz',
};

const EYEBROW_HT: Record<string, string> = {
  lesson: 'Leson',
  exam: 'Egzamen',
  quiz: 'Quiz',
};

/** `inline`: a bd Row of the enclosing "Pour aujourd’hui" sheet (r7). */
export default function ResumeBanner({ inline = false }: { inline?: boolean } = {}) {
  const navigation = useNavigation<Nav>();
  const { colors } = useTheme();
  const lastActivity = useStore((s) => s.lastActivity);
  const clearActivity = useStore((s) => s.clearActivity);
  const language = useStore((s) => s.language);
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const tileW = useTileWidth();

  if (!lastActivity) return null;

  const eyebrow = t(EYEBROW[lastActivity.type] ?? 'Activité', EYEBROW_HT[lastActivity.type] ?? 'Aktivite');

  function handleResume() {
    const a = lastActivity!;
    // Deep-link into the actual exam / course, not just the tab. Previously this
    // only navigated to the tab root ('Exams' / 'Courses'), so tapping Reprendre
    // dropped the user on the exam list instead of reopening what they left off.
    if (a.type === 'exam') {
      // initial:false for the same reason as the lesson branch below — without it
      // ExamTake is the stack's only route and leaving the exam exits the tab.
      (navigation as any).navigate('Exams', {
        screen: 'ExamTake',
        initial: false,
        params: { level: a.level ?? '', examId: a.path },
      });
    } else {
      // lesson (path = courseId) → reopen the course AT the lesson left off.
      // initial:false keeps CourseList mounted beneath, so the back button pops
      // to the course list instead of bubbling up to the Home tab.
      (navigation as any).navigate('Courses', {
        screen: 'CourseDetail',
        initial: false,
        params: { courseId: a.path, courseName: a.subtitle, lessonId: a.lessonId },
      });
    }
  }

  // Direction A: a hairline row — ink line icon, title, "Leçon / Course",
  // and a quiet "Ignorer" in the value slot.
  const metaLine = [eyebrow, lastActivity.subtitle].filter(Boolean).join(' / ');
  const resumeLabel = t('Reprendre', 'Kontinye');
  const row = (
    <ValueRow
      icon={lastActivity.type === 'exam' ? ClipboardList : CirclePlay}
      title={lastActivity.title}
      subtitle={metaLine || undefined}
      value={<TextLink label={t('Ignorer', 'Inyore')} small onPress={clearActivity} style={{ color: colors.muted }} />}
      onPress={handleResume}
      accessibilityLabel={`${resumeLabel}: ${eyebrow}, ${lastActivity.title}`}
    />
  );
  if (inline) {
    return (
      <Tile
        width={tileW}
        icon={lastActivity.type === 'exam' ? ClipboardList : CirclePlay}
        title={lastActivity.title}
        meta={metaLine || null}
        onPress={handleResume}
        accessibilityLabel={`${resumeLabel}: ${eyebrow}, ${lastActivity.title}`}
        extra={<View style={{ alignSelf: 'flex-start', marginTop: 6 }}><TextLink label={t('Ignorer', 'Inyore')} small onPress={clearActivity} style={{ color: colors.muted, fontSize: 13 }} /></View>}
      />
    );
  }
  return (
    <View style={{ marginHorizontal: 20, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }}>
      {row}
    </View>
  );
}
