import React from 'react';
import { View, Text } from 'react-native';
import { ChevronRight, ClipboardList, CirclePlay } from 'lucide-react-native';
import { useNavigation } from '@react-navigation/native';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import useStore from '../contexts/store';
import { useTheme } from '../theme/theme';
import { TextLink, Press, Row } from './bd';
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
  const { colors, fonts } = useTheme();
  const lastActivity = useStore((s) => s.lastActivity);
  const clearActivity = useStore((s) => s.clearActivity);
  const language = useStore((s) => s.language);
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);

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

  // The same plain row as NextStepCard without imagery: 16pt inset, hairlines,
  // title and "Reprendre" on one baseline, and a quiet dismiss.
  const metaLine = [eyebrow, lastActivity.subtitle].filter(Boolean).join(' · ');
  const resumeLabel = t('Reprendre', 'Kontinye');
  if (inline) {
    return (
      <Row
        onPress={handleResume}
        accessibilityLabel={`${resumeLabel}: ${eyebrow}, ${lastActivity.title}`}
        // r12: the small leading line icon (exam paper or lesson).
        left={lastActivity.type === 'exam'
          ? <ClipboardList size={20} color={colors.muted} strokeWidth={2} />
          : <CirclePlay size={20} color={colors.muted} strokeWidth={2} />}
        title={<Text style={{ fontFamily: fonts.bold, fontSize: 15, lineHeight: 20, color: colors.ink }} numberOfLines={1}>{lastActivity.title}</Text>}
        subtitle={(
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 16, marginTop: 2 }}>
            <Text style={{ flexShrink: 1, fontFamily: fonts.regular, fontSize: 13, lineHeight: 17, color: colors.faint }} numberOfLines={1}>{[metaLine, resumeLabel].filter(Boolean).join(' · ')}</Text>
            <TextLink label={t('Ignorer', 'Inyore')} small onPress={clearActivity} style={{ color: colors.muted, fontSize: 13 }} />
          </View>
        )}
        // r10: the same chevron as every "Pour aujourd’hui" row; the action
        // word closes the value line.
        right={<ChevronRight color={colors.faint} size={18} />}
      />
    );
  }
  return (
    <View style={{ marginHorizontal: 16, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.border, paddingTop: 9 }}>
      <Press
        onPress={handleResume}
        accessibilityRole="button"
        accessibilityLabel={`${resumeLabel}: ${eyebrow}, ${lastActivity.title}`}
        style={({ pressed }) => ({ minHeight: 42, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
      >
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12 }}>
          <Text style={{ flex: 1, minWidth: 0, fontFamily: fonts.bold, fontSize: 17, lineHeight: 21, color: colors.ink }} numberOfLines={1}>
            {lastActivity.title}
          </Text>
          <Text style={{ fontFamily: fonts.bold, fontSize: 15, lineHeight: 21, color: colors.azure }}>{resumeLabel}</Text>
        </View>
        <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, marginTop: 1 }} numberOfLines={1}>
          {metaLine}
        </Text>
      </Press>
      <View style={{ alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' }}>
        <TextLink label={t('Ignorer', 'Inyore')} small onPress={clearActivity} style={{ color: colors.muted }} />
      </View>
    </View>
  );
}
