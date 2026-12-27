import React from 'react';
import { View, Text, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronLeft, ArrowRight } from 'lucide-react-native';
import { normalizeExamTitle } from '../utils/examUtils';
import useStore from '../contexts/store';
import { useColors, typeScale, fonts } from '../theme/theme';
import Button from './ui/Button';
import { Stats, Sheet, Row, Fill } from './bd';
import { calmTitle } from './ExamSectionContext';

export type ExamSectionSummary = { title: string; count: number };

/**
 * The exam's intro step inside the take screen (when it is opened without the
 * overview page). Boards: the title, one stats row, the parts as one sheet of
 * rows, and one solid "Commencer". No cards, no icon tiles.
 */
export default function ExamOverview({
  exam,
  sections,
  questionCount,
  hasProgress,
  answeredCount,
  onStart,
  onBack,
}: {
  exam: any;
  sections: ExamSectionSummary[];
  questionCount: number;
  hasProgress: boolean;
  answeredCount: number;
  onStart: () => void;
  onBack: () => void;
}) {
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const language = useStore((s) => s.language);
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const title = normalizeExamTitle(exam);
  const durationMin = Number(exam?.duration_minutes) || 0;
  const totalPoints = Number(exam?.total_points) || 0;
  const duration = durationMin
    ? (durationMin % 60 === 0 ? `${durationMin / 60} h` : durationMin > 60 ? `${Math.floor(durationMin / 60)} h ${durationMin % 60}` : `${durationMin} min`)
    : '';

  const stats = [
    duration ? { label: t('Durée', 'Dire'), value: duration } : null,
    { label: t(questionCount > 1 ? 'Questions' : 'Question', 'Kesyon'), value: String(questionCount) },
    totalPoints > 0 ? { label: t('Points', 'Pwen'), value: String(totalPoints) } : null,
    sections.length > 1 ? { label: t('Parties', 'Pati'), value: String(sections.length) } : null,
  ].filter(Boolean) as { label: string; value: string }[];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, paddingVertical: 4 }}>
        <TouchableOpacity onPress={onBack} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityRole="button" accessibilityLabel={t('Retour', 'Retounen')}>
          <ChevronLeft color={colors.ink} size={26} />
        </TouchableOpacity>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 24 }}>
        <Text accessibilityRole="header" style={{ fontFamily: fonts.heading, fontSize: 24, lineHeight: 30, letterSpacing: -0.6, color: colors.ink }}>
          {title}
        </Text>

        <Stats items={stats} style={{ marginTop: 20 }} />

        {hasProgress ? (
          <Fill style={{ marginTop: 24, padding: 16 }}>
            <Text style={[typeScale.bodyMd, { color: colors.ink }]}>
              {t(
                `Progression sauvegardée : ${answeredCount} réponse${answeredCount > 1 ? 's' : ''} enregistrée${answeredCount > 1 ? 's' : ''} sur ${questionCount}.`,
                `Pwogrè konsève : ${answeredCount} repons anrejistre sou ${questionCount}.`,
              )}
            </Text>
          </Fill>
        ) : null}

        {sections.length > 0 ? (
          <View style={{ marginTop: 32 }}>
            <Text accessibilityRole="header" style={{ fontFamily: fonts.heading, fontSize: 19, letterSpacing: -0.4, color: colors.ink, marginBottom: 10 }}>
              {t('Structure', 'Estrikti')}
            </Text>
            <Sheet>
              {sections.map((sec, i) => (
                <Row
                  key={i}
                  left={<Text style={{ width: 22, fontFamily: fonts.heading, fontSize: 17, color: colors.azure }}>{String.fromCharCode(65 + (i % 26))}</Text>}
                  title={calmTitle(sec.title)}
                  right={
                    <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.faint, fontVariant: ['tabular-nums'] }}>
                      {sec.count} {t(sec.count > 1 ? 'questions' : 'question', 'kesyon')}
                    </Text>
                  }
                />
              ))}
            </Sheet>
          </View>
        ) : null}
      </ScrollView>

      {/* Start CTA — safe-area aware so it always clears the home indicator /
          Android gesture bar (the floating tab bar is hidden here via focus mode). */}
      <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: Math.max(insets.bottom, 16), backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.border }}>
        <Button
          onPress={onStart}
          variant="primary"
          size="lg"
          fullWidth
          trailingIcon={<ArrowRight color="#ffffff" size={18} strokeWidth={2.4} />}
          label={hasProgress ? t("Reprendre l'examen", 'Kontinye egzamen an') : t("Commencer l'examen", 'Kòmanse egzamen an')}
          style={{ borderRadius: 10 }}
        />
        <Text style={[typeScale.caption, { textAlign: 'center', color: colors.faint, marginTop: 8 }]}>
          {hasProgress
            ? t('Tu reprendras là où tu t’étais arrêté.', 'W ap kontinye kote ou te rete a.')
            : t('Ta progression est enregistrée automatiquement.', 'Pwogrè ou ap konsève otomatikman.')}
        </Text>
      </View>
    </SafeAreaView>
  );
}
