import React from 'react';
import { View, Text } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import useStore from '../contexts/store';
import { useTheme } from '../theme/theme';
import Button from './ui/Button';
import { Fill, TextLink } from './bd';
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

export default function ResumeBanner() {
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

  // Boards: one fill block, the title, ONE solid action, and a quiet dismiss.
  return (
    <Fill>
      <View accessible accessibilityLabel={[eyebrow, lastActivity.title, lastActivity.subtitle].filter(Boolean).join('. ')}>
        <Text style={{ fontFamily: fonts.regular, fontSize: 14, lineHeight: 19, color: colors.muted }} numberOfLines={1}>
          {t('Reprendre', 'Kontinye')} · {eyebrow}
        </Text>
        <Text style={{ fontFamily: fonts.heading, fontSize: 19, lineHeight: 24, letterSpacing: -0.4, color: colors.ink, marginTop: 4 }} numberOfLines={2}>
          {lastActivity.title}
        </Text>
        {lastActivity.subtitle ? (
          <Text style={{ fontFamily: fonts.regular, fontSize: 14, lineHeight: 19, color: colors.muted, marginTop: 2 }} numberOfLines={1}>
            {lastActivity.subtitle}
          </Text>
        ) : null}
      </View>
      <Button
        label={t('Reprendre', 'Kontinye')}
        onPress={handleResume}
        size="lg"
        fullWidth
        accessibilityLabel={`${t('Reprendre', 'Kontinye')}: ${eyebrow}, ${lastActivity.title}`}
        style={{ marginTop: 14 }}
      />
      <View style={{ alignSelf: 'center', minHeight: 44, justifyContent: 'center', marginTop: 4 }}>
        <TextLink label={t('Ignorer', 'Inyore')} small onPress={clearActivity} />
      </View>
    </Fill>
  );
}
