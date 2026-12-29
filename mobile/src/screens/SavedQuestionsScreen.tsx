/**
 * "À revoir": the questions a student saved from the question screen's
 * bookmark, grouped by subject, newest first. "Réviser" turns them into a
 * practice set (immediate feedback), like "Mes erreurs"; a row opens a set of
 * that one question. Long-press a row, or tap its bookmark, to remove it.
 */
import React, { useMemo } from 'react';
import { View, Text, SectionList, Pressable, Alert } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Bookmark, Play } from 'lucide-react-native';
import { EmptyState } from '../components/StateViews';
import useStore from '../contexts/store';
import { useTheme, fonts } from '../theme/theme';
import { ActionBar, actionBarSpace, metaLine } from '../components/bd';
import SubpageHeader from '../components/exams/SubpageHeader';
import UiSectionTitle from '../components/ui/SectionTitle';
import MathText from '../components/MathText';
import { MATH_SUBJECTS } from '../components/ScaffoldAnswer';
import { chapterInfo } from '../data/questionChapters';
import { subjectIcon } from '../utils/subjectIcon';
import { useSubjectAccentFn } from '../theme/subjectAccent';
import { tapLight, tapMedium } from '../utils/haptics';
import { useSavedQuestions, prepareSavedSet, type SavedQuestion } from '../hooks/useSavedQuestions';
import { usePracticeRunner, currentLevelId } from '../hooks/usePracticeSessions';
import type { ExamsParamList } from '../navigation/ExamsNavigator';
import AppIcon from '../components/ui/Icon';
import { artFor } from '../components/illustrations/slots';

type Nav = NativeStackNavigationProp<ExamsParamList, 'SavedQuestions'>;
const GUTTER = 20;

export default function SavedQuestionsScreen() {
  const navigation = useNavigation<Nav>();
  const language = useStore((s: any) => s.language);
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const { colors } = useTheme();
  const accentOf = useSubjectAccentFn();
  const insets = useSafeAreaInsets();
  const { count, items, remove } = useSavedQuestions();
  const runner = usePracticeRunner();

  const sections = useMemo(() => {
    const groups = new Map<string, SavedQuestion[]>();
    for (const e of items) {
      const s = e.subject || t('Autre', 'Lòt');
      if (!groups.has(s)) groups.set(s, []);
      groups.get(s)!.push(e);
    }
    return Array.from(groups, ([title, data]) => ({ title, data }));
  }, [items, isCreole]);

  const revise = (keys?: string[]) => {
    if (runner.busy) return;
    tapMedium();
    const title = t('À revoir', 'Pou revize');
    void runner.run(
      () => prepareSavedSet({ items, keys, level: currentLevelId(), title }),
      (examId) => navigation.navigate('ExamTake', { level: currentLevelId(), examId, autostart: true, feedbackMode: 'immediate', paperName: title }),
    ).then((ok) => {
      if (!ok) Alert.alert(t('Questions indisponibles hors ligne', 'Kesyon yo pa disponib san entènèt'));
    });
  };

  const askRemove = (e: SavedQuestion) => {
    tapLight();
    Alert.alert(t('Retirer cette question ?', 'Retire kesyon sa a?'), undefined, [
      { text: t('Annuler', 'Anile'), style: 'cancel' },
      { text: t('Retirer', 'Retire'), style: 'destructive', onPress: () => remove(e.key) },
    ]);
  };

  const dateOf = (ms: number) => new Date(ms).toLocaleDateString(isCreole ? 'fr-HT' : 'fr-FR', { day: 'numeric', month: 'short' });
  const chapterOf = (e: SavedQuestion) => {
    const info = chapterInfo(e.chapter);
    return String((isCreole && info?.titleHt) || info?.title || '').trim();
  };

  const header = (
    <SubpageHeader style={{ paddingBottom: 4 }} crumb={t('Examens', 'Egzamen')} onBack={() => { tapLight(); navigation.goBack(); }}
      title={t('À revoir', 'Pou revize')} sub={count ? t(`${count} question${count > 1 ? 's' : ''}`, `${count} kesyon`) : null} />
  );

  if (!count) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
        {header}
        <View style={{ flex: 1, paddingBottom: 80 }}>
          <EmptyState illustration={artFor('etat.enregistre')} title={t('Aucune question enregistrée', 'Pa gen kesyon ki anrejistre')} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      {header}
      <SectionList
        sections={sections}
        keyExtractor={(e) => e.key}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{ paddingHorizontal: GUTTER, paddingBottom: actionBarSpace(insets.bottom) }}
        renderSectionHeader={({ section }) => {
          const Icon = subjectIcon(section.title);
          return (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 24, marginBottom: 4 }}>
              {Icon ? <AppIcon as={Icon} color={accentOf(section.title)} size="sm" /> : null}
              <UiSectionTitle title={section.title} note={String(section.data.length)} style={{ flex: 1, marginTop: 0, marginBottom: 0 }} />
            </View>
          );
        }}
        renderItem={({ item: e }) => {
          // The section already names the subject: the row says chapter / date.
          const meta = metaLine(chapterOf(e), dateOf(e.savedAt));
          return (
            <Pressable
              onPress={() => revise([e.key])}
              onLongPress={() => askRemove(e)}
              delayLongPress={350}
              accessibilityRole="button"
              accessibilityLabel={`${e.snippet}. ${metaLine(e.subject, meta)}`}
              accessibilityHint={t('Appui long pour retirer', 'Peze lontan pou retire')}
              accessibilityActions={[{ name: 'remove', label: t('Retirer', 'Retire') }]}
              onAccessibilityAction={(ev) => { if (ev.nativeEvent.actionName === 'remove') remove(e.key); }}
            >
              {({ pressed }) => (
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingVertical: 12, opacity: pressed ? 0.6 : 1 }}>
              <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                <MathText text={e.snippet} autoMath={MATH_SUBJECTS.has(e.subject)} style={{ fontSize: 15, lineHeight: 22, color: colors.ink }} />
                <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted }}>{meta}</Text>
              </View>
              <Pressable
                onPress={() => { tapLight(); remove(e.key); }}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={t('Retirer', 'Retire')}
                style={({ pressed }) => ({ width: 36, height: 36, marginRight: -8, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.5 : 1 })}
              >
                <AppIcon as={Bookmark} color={colors.azure} fill={colors.azure} size="md" />
              </Pressable>
              </View>
              )}
            </Pressable>
          );
        }}
      />
      <ActionBar
        primary={{
          label: t('Réviser', 'Revize'),
          icon: Play,
          loading: runner.busy,
          onPress: () => revise(),
          accessibilityLabel: t(`Réviser ${count} questions`, `Revize ${count} kesyon`),
        }}
      />
    </SafeAreaView>
  );
}
