import React from 'react';
import { View, Text, ScrollView } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { normalizeExamTitle, normalizeSubject, normalizeLevel, subjectDisplayName } from '../utils/examUtils';
import { examHeading } from '../../../shared/examNaming';
import useStore from '../contexts/store';
import { useColors, fonts } from '../theme/theme';
import Button from './ui/Button';
import { Sheet, BackLink, PageTitle, SectionHead, SECTION_GAP } from './bd';
import { partTitle } from './ExamSectionContext';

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
  const language = useStore((s) => s.language);
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);

  const subject = normalizeSubject(String(exam?.subject ?? ''));
  // The paper's own name as the title (« Graphe »), the subject leading the
  // meta line; a paper without a nickname is titled by its subject.
  const heading = (() => {
    const subj = subject && subject !== 'Autre' ? subjectDisplayName(subject) : '';
    const lang = isCreole ? 'ht' : 'fr';
    const h = examHeading(exam, subj, lang);
    if (!h.title) return { title: normalizeExamTitle(exam), subtitle: '' };
    if (!subj || h.title === subj) return h;
    const own = examHeading(exam, '', lang);
    return { title: own.title || h.title, subtitle: [subj, own.subtitle].filter(Boolean).join(' · ') };
  })();
  const levelLabel = normalizeLevel(String(exam?.level ?? ''));
  const meta = [heading.subtitle, levelLabel].filter(Boolean).join(' · ');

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
      <View style={{ paddingHorizontal: 16 }}>
        <BackLink label={backLabel || t('Examens', 'Egzamen')} onPress={onBack} />
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: Math.max(insets.bottom, 16) + 16 }}>
        <PageTitle sub={meta || undefined}>{heading.title}</PageTitle>

        {/* The paper in numbers: equal columns (1/3 width each), no rules. */}
        <View accessible accessibilityLabel={stats.map((s) => `${s.value} ${s.label}`).join(', ')} style={{ flexDirection: 'row', marginTop: 24 }}>
          {stats.map((it) => (
            <View key={it.label} style={{ width: '33.333%' }}>
              <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.faint }}>{it.label}</Text>
              <Text style={{ fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, letterSpacing: -0.5, color: colors.ink, marginTop: 2, fontVariant: ['tabular-nums'] }}>{it.value}</Text>
            </View>
          ))}
        </View>

        {hasProgress ? (
          <Text style={{ marginTop: 16, fontFamily: fonts.regular, fontSize: 15, color: colors.muted, fontVariant: ['tabular-nums'] }}>
            {t(`${answeredCount}/${questionCount} répondues`, `${answeredCount}/${questionCount} reponn`)}
          </Text>
        ) : null}

        {sections.length > 0 ? (
          <View style={{ marginTop: SECTION_GAP }}>
            <SectionHead title={t('Structure', 'Estrikti')} />
            <Sheet>
              {sections.map((sec, i) => (
                <View
                  key={i}
                  accessible
                  accessibilityLabel={`${partTitle(sec.title)}, ${sec.count} ${t(sec.count > 1 ? 'questions' : 'question', 'kesyon')}`}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, borderBottomWidth: 1, borderBottomColor: colors.border }}
                >
                  <Text numberOfLines={2} style={{ flex: 1, fontFamily: fonts.regular, fontSize: 16, lineHeight: 21, color: colors.ink }}>{partTitle(sec.title)}</Text>
                  <Text style={{ fontFamily: fonts.regular, fontSize: 15, color: colors.muted, fontVariant: ['tabular-nums'] }}>
                    {/exercice/i.test(sec.title)
                      ? t(`${sec.count} exercice${sec.count > 1 ? 's' : ''}`, `${sec.count} egzèsis`)
                      : t(`${sec.count} question${sec.count > 1 ? 's' : ''}`, `${sec.count} kesyon`)}
                  </Text>
                </View>
              ))}
            </Sheet>
          </View>
        ) : null}

        {/* The one primary, right after the content (no empty gap above it).
            The tab bar is hidden here (focus mode), so nothing covers it. */}
        <Button
          onPress={onStart}
          variant="primary"
          size="lg"
          fullWidth
          style={{ marginTop: 32 }}
          label={hasProgress ? t('Reprendre l’examen', 'Kontinye egzamen an') : t('Commencer l’examen', 'Kòmanse egzamen an')}
        />
      </ScrollView>
    </SafeAreaView>
  );
}
