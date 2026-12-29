import React from 'react';
import { View, Text, ScrollView } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { normalizeExamTitle, normalizeSubject, normalizeLevel, subjectDisplayName } from '../utils/examUtils';
import { examHeading } from '../../../shared/examNaming';
import useStore from '../contexts/store';
import { useColors, fonts } from '../theme/theme';
import { Play } from 'lucide-react-native';
import { HeroBlock, StatNumber, Label, ActionBar, actionBarSpace } from './bd';
import { SectionTitle } from './exams/kit';
import SubpageHeader, { SUBPAGE_TITLE } from './exams/SubpageHeader';
import { subjectIcon } from '../utils/subjectIcon';
import { useSubjectAccentFn } from '../theme/subjectAccent';
import { partTitle } from './ExamSectionContext';
import AppIcon from './ui/Icon';

export type ExamSectionSummary = { title: string; count: number };

/**
 * The exam's intro step inside the take screen (shown when it is opened
 * without the overview page, e.g. resuming). Same heading as the overview
 * page (« Mathématiques · Graphe », the rest as one meta line), three stats,
 * the parts as one sheet of rows, and the one solid button right after them.
 */
export default function ExamOverview({
  exam,
  sections,
  questionCount,
  hasProgress,
  answeredCount,
  onStart,
  onBack,
  backLabel,
}: {
  exam: any;
  sections: ExamSectionSummary[];
  questionCount: number;
  hasProgress: boolean;
  answeredCount: number;
  onStart: () => void;
  onBack: () => void;
  /** The parent screen's name, for the back control. */
  backLabel?: string;
}) {
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const accentOf = useSubjectAccentFn();
  const language = useStore((s) => s.language);
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);

  const subject = normalizeSubject(String(exam?.subject ?? ''));
  // The paper's own name as the title (« Graphe »), the subject leading the
  // meta line; a paper without a nickname is titled by its subject.
  const heading = (() => {
    // A generated paper ("Créer un examen") is named by its own title, its
    // subjects as the meta line.
    if (exam?.custom) return { title: String(exam.exam_title || ''), subtitle: String(exam.subject || '').split(',').map((x) => subjectDisplayName(x.trim())).join(', ') };
    const subj = subject && subject !== 'Autre' ? subjectDisplayName(subject) : '';
    const lang = isCreole ? 'ht' : 'fr';
    const h = examHeading(exam, subj, lang);
    if (!h.title) return { title: normalizeExamTitle(exam), subtitle: '' };
    if (!subj || h.title === subj) return h;
    const own = examHeading(exam, '', lang);
    return { title: own.title || h.title, subtitle: [subj, own.subtitle].filter(Boolean).join(' / ') };
  })();
  const levelLabel = normalizeLevel(String(exam?.level ?? ''));
  const meta = [heading.subtitle, levelLabel].filter(Boolean).join(' / ');

  const durationMin = Number(exam?.duration_minutes) || 0;
  const totalPoints = Number(exam?.total_points) || 0;
  const duration = durationMin
    ? (durationMin % 60 === 0 ? `${durationMin / 60} h` : durationMin > 60 ? `${Math.floor(durationMin / 60)} h ${durationMin % 60}` : `${durationMin} min`)
    : '';

  const stats = [
    duration ? { label: t('Durée', 'Dire'), value: duration } : null,
    { label: t(questionCount > 1 ? 'Questions' : 'Question', 'Kesyon'), value: String(questionCount) },
    totalPoints > 0 ? { label: t('Points', 'Pwen'), value: String(totalPoints) } : null,
  ].filter(Boolean) as { label: string; value: string }[];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <SubpageHeader crumb={backLabel || t('Examens', 'Egzamen')} onBack={onBack} />

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: actionBarSpace(insets.bottom, false) }}>
        <Text accessibilityRole="header" numberOfLines={3} style={{ fontFamily: fonts.heading, fontSize: SUBPAGE_TITLE.size, lineHeight: SUBPAGE_TITLE.lineHeight, letterSpacing: SUBPAGE_TITLE.tracking, color: colors.ink }}>{heading.title}</Text>
        {meta ? <Text style={{ marginTop: 2, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted }}>{meta}</Text> : null}

        {/* The paper in numbers — the one tonal block (direction A). */}
        <HeroBlock style={{ marginTop: 16, paddingVertical: 14, paddingHorizontal: 16 }}>
          <View accessible accessibilityLabel={stats.map((s) => `${s.value} ${s.label}`).join(', ')} style={{ flexDirection: 'row' }}>
            {stats.map((it) => (
              <View key={it.label} style={{ width: '33.333%' }}>
                <Label>{it.label}</Label>
                <StatNumber value={it.value} size={22} style={{ marginTop: 2 }} />
              </View>
            ))}
          </View>
          {hasProgress ? (
            <Label style={{ marginTop: 12 }}>
              {t(`${answeredCount}/${questionCount} répondues`, `${answeredCount}/${questionCount} reponn`)}
            </Label>
          ) : null}
        </HeroBlock>

        {sections.length > 0 ? (
          <>
            <SectionTitle title={t('Structure', 'Estrikti')} />
            {sections.map((sec, i) => {
              const Glyph = exam?.custom ? subjectIcon(sec.title) : null;
              return (
                <View
                  key={i}
                  accessible
                  accessibilityLabel={`${partTitle(sec.title)}, ${sec.count} ${t(sec.count > 1 ? 'questions' : 'question', 'kesyon')}`}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44, borderBottomWidth: i === sections.length - 1 ? 0 : 1, borderBottomColor: colors.border }}
                >
                  {Glyph ? <AppIcon as={Glyph} color={accentOf(sec.title)} size="md" /> : null}
                  <Text numberOfLines={2} style={{ flex: 1, fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: colors.ink }}>{partTitle(sec.title)}</Text>
                  <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.muted, fontVariant: ['tabular-nums'] }}>
                    {sec.count}
                    <Text>
                      {/exercice/i.test(sec.title)
                        ? t(` exercice${sec.count > 1 ? 's' : ''}`, ' egzèsis')
                        : t(` question${sec.count > 1 ? 's' : ''}`, ' kesyon')}
                    </Text>
                  </Text>
                </View>
              );
            })}
          </>
        ) : null}
      </ScrollView>

      {/* The one primary in thumb reach (the tab bar is hidden here: focus mode). */}
      <ActionBar
        tabBar={false}
        primary={{ label: hasProgress ? t('Reprendre l’examen', 'Kontinye egzamen an') : t('Commencer l’examen', 'Kòmanse egzamen an'), icon: Play, onPress: onStart }}
      />
    </SafeAreaView>
  );
}
