/**
 * "Revoir la leçon" over the take screen (utils/teachLoop): the lesson the
 * missed question is tagged to, in a full-screen sheet, so the student never
 * leaves the set. "Revenir à la question" (the one primary, bottom) or the
 * back link closes it; the take screen then serves the re-test.
 *
 * The lesson: its board video (LessonPlayer, the course page's own player)
 * when it has one, the title, and its objectives when the course has them.
 * Nothing else: no explainer copy.
 */
import React from 'react';
import { Modal, View, Text, ScrollView } from 'react-native';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft } from 'lucide-react-native';
import { useColors, fonts } from '../theme/theme';
import { BackLink, ActionBar, actionBarSpace } from './bd';
import LessonPlayer from './journey/lesson/LessonPlayer';
import { useOffline } from './journey/lesson/useOnline';
import { useReduceMotion, modalAnimation } from '../utils/motion';
import type { LessonLink } from '../utils/teachLoop';

export default function LessonRevisitSheet({ lesson, onClose, isCreole, uid }: {
  /** The lesson to show; null = closed. */
  lesson: LessonLink | null;
  onClose: () => void;
  isCreole?: boolean;
  uid?: string | null;
}) {
  const colors = useColors();
  const offline = useOffline();
  const reduce = useReduceMotion();
  const insets = useSafeAreaInsets();
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const back = t('Revenir à la question', 'Retounen nan kesyon an');
  const meta = [lesson?.courseName, lesson?.minutes ? `${lesson.minutes} min` : null].filter(Boolean).join(' / ');
  return (
    <Modal visible={!!lesson} animationType={modalAnimation(reduce, 'slide')} presentationStyle="fullScreen" onRequestClose={onClose}>
      <SafeAreaProvider>
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
          <View style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 16 }}>
            <BackLink label={t('Question', 'Kesyon')} onPress={onClose} />
          </View>
          {lesson ? (
            <ScrollView alwaysBounceVertical={false} contentContainerStyle={{ paddingBottom: actionBarSpace(insets.bottom, false) }}>
              {lesson.videoUrl ? (
                <LessonPlayer
                  videoUrl={lesson.videoUrl}
                  thumbnail={lesson.thumbnail}
                  isCreole={isCreole}
                  offline={offline}
                  durationLabel={lesson.minutes ? `${lesson.minutes} min` : null}
                  positionKey={`${lesson.courseId}:${lesson.lessonId}`}
                  uid={uid}
                />
              ) : null}
              <View style={{ paddingHorizontal: 16, paddingTop: 20, gap: 6 }}>
                {lesson.title ? (
                  <Text accessibilityRole="header" style={{ fontFamily: fonts.heading, fontSize: 20, lineHeight: 26, color: colors.ink }}>{lesson.title}</Text>
                ) : null}
                {meta ? <Text style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: colors.muted }}>{meta}</Text> : null}
                {lesson.objectives ? (
                  <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: colors.ink, marginTop: 14 }}>{lesson.objectives}</Text>
                ) : null}
              </View>
            </ScrollView>
          ) : null}
          <ActionBar tabBar={false} primary={{ label: back, icon: ArrowLeft, onPress: onClose }} />
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}
