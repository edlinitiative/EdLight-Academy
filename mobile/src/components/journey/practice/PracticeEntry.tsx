/**
 * PracticeEntry — the compact confirmation before a session (LJ-06, LJ-07):
 * topic, mode, the REAL count, what is saved, what works offline, one
 * « Commencer ». Rendered only once the scope is resolved against loaded
 * data, so the count is never a placeholder.
 *
 * ScopeNotice — what a handoff asked for that the bank cannot serve, said
 * plainly, with an explicit choice. Never a silent swap to unrelated questions.
 */
import React from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { Info, WifiOff, ListChecks, TimerOff } from 'lucide-react-native';
import { useTheme, fonts } from '../../../theme/theme';
import { TextLink } from '../../bd';
import SubpageHeader from '../../ui/SubpageHeader';
import Segmented from '../../ui/Segmented';
import Button from '../../ui/Button';
import { modeRules, offlineNote, questionsLabel, type Tx } from './copy';
import { QUIZ_LENGTH, type SessionMode } from './session';
import type { ResolvedScope } from './practiceScope';
import AppIcon from '../../ui/Icon';

export default function PracticeEntry({
  scope,
  subjectLabel,
  mode,
  onMode,
  signedIn,
  online,
  onSignIn,
  onStart,
  onChange,
  onBackToLesson,
  quizLength: requestedLength = QUIZ_LENGTH,
  t,
}: {
  scope: ResolvedScope;
  /** "Chimie · NS1" */
  subjectLabel: string;
  mode: SessionMode;
  onMode: (m: SessionMode) => void;
  signedIn: boolean;
  online: boolean | null;
  onSignIn: () => void;
  onStart: () => void;
  onChange: () => void;
  /** Present only when a lesson sits under this screen in the stack. */
  onBackToLesson?: () => void;
  /** The quiz length chosen on the hub. */
  quizLength?: number;
  t: Tx;
}) {
  const { colors } = useTheme();
  const quizLength = Math.min(requestedLength, scope.quizCount);
  const canQuiz = quizLength > 0;
  const pool = scope.poolCount;
  const wide = scope.unit?.value === '*';
  const chapter = scope.unitIndex ? t(`Chapitre ${scope.unitIndex}`, `Chapit ${scope.unitIndex}`) : '';
  const rules = modeRules(mode, quizLength, t);

  const startCount = mode === 'quiz' ? quizLength : pool;
  const RULE_ICONS = [ListChecks, TimerOff];
  // R7 (lead: no "/" inside a button label): just « Commencer ».
  const startLabel = t('Commencer', 'Kòmanse');
  // R7: one short meta line ("Chapitre 3 / Maths / 35 questions"), 2 lines max.
  const metaLine = [chapter, subjectLabel, questionsLabel(pool, t)].filter(Boolean).join(' / ');

  const meta = { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: colors.muted } as const;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {/* R7: the one SubpageHeader (22 title in the bar, the facts under it);
          no "Après la leçon …" line (it repeated the lesson behind it). */}
      <SubpageHeader
        back={!!(onBackToLesson && scope.lesson)}
        onBack={onBackToLesson}
        backLabel={t('Retour à la leçon', 'Retounen nan leson an')}
        title={scope.unit?.label || (wide ? t('Tout le cours', 'Tout kou a') : t('Ce chapitre', 'Chapit sa a'))}
        sub={metaLine}
      />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 20 }}>
        {/* The mode (the app's filled segment), then two short lines. */}
        <View>
          {canQuiz ? (
            <View accessibilityLabel={t('Comment veux-tu t’entraîner ?', 'Kijan ou vle antrene ?')}>
              <Segmented<SessionMode>
                options={[
                  { key: 'quiz', label: t('Quiz noté', 'Kwiz ak nòt'), accessibilityLabel: `${t('Quiz noté', 'Kwiz ak nòt')}, ${questionsLabel(quizLength, t)}` },
                  { key: 'practice', label: t('Entraînement libre', 'Pratik lib') },
                ]}
                value={mode}
                onChange={onMode}
              />
            </View>
          ) : (
            <Text style={meta}>
              {t('Ce chapitre n’a pas de questions corrigées automatiquement : pas de quiz noté ici.',
                'Chapit sa a pa gen kesyon ki korije otomatikman : pa gen kwiz ak nòt isit la.')}
            </Text>
          )}

          <View style={{ gap: 10, marginTop: 20 }}>
            {rules.map((line, i) => {
              const Icon = RULE_ICONS[i] ?? ListChecks;
              return (
                <View key={line} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                  <AppIcon as={Icon} color={colors.muted} size="sm" />
                  <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: colors.ink, flex: 1 }}>{line}</Text>
                </View>
              );
            })}
            {/* Only when it matters: no connection (the bank still works on the phone). */}
            {online === false ? (
              <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                <AppIcon as={WifiOff} color={colors.muted} size="sm" />
                <Text style={[meta, { flex: 1 }]}>{offlineNote(online, t)}</Text>
              </View>
            ) : null}
          </View>
          {canQuiz && mode === 'quiz' && scope.quizCount < requestedLength ? (
            <Text style={[meta, { marginTop: 12 }]}>
              {t(`Ce chapitre a ${questionsLabel(quizLength, t)} corrigeable${quizLength > 1 ? 's' : ''} : le quiz en aura ${quizLength}.`,
                `Chapit sa a gen ${quizLength} kesyon ki ka korije : kwiz la ap genyen ${quizLength}.`)}
            </Text>
          ) : null}
          {!signedIn ? (
            <View style={{ marginTop: 16, alignSelf: 'flex-start' }}>
              <TextLink small label={t('Se connecter pour garder tes erreurs', 'Konekte pou kenbe erè ou yo')} onPress={onSignIn} />
            </View>
          ) : null}
        </View>
      </ScrollView>

      <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8, backgroundColor: colors.bg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }}>
        <Button
          label={startLabel}
          accessibilityLabel={startCount > 0 ? `${startLabel}, ${questionsLabel(startCount, t)}` : startLabel}
          onPress={onStart}
          disabled={mode === 'quiz' ? !canQuiz : pool === 0}
          size="lg"
          fullWidth
        />
        <View style={{ alignItems: 'center', minHeight: 44, justifyContent: 'center', marginTop: 4 }}>
          <TextLink label={t('Choisir un autre chapitre', 'Chwazi yon lòt chapit')} onPress={onChange} />
        </View>
      </View>
    </View>
  );
}

export function ScopeNotice({
  scope, courseLabel, onCourseWide, t,
}: {
  scope: ResolvedScope;
  courseLabel: string;
  onCourseWide?: () => void;
  t: Tx;
}) {
  const { colors } = useTheme();
  let text = '';
  if (scope.status === 'unknown-course') {
    text = t('Ce lien de pratique ne correspond à aucun cours disponible. Choisis une matière et un chapitre ci-dessous.',
      'Lyen pratik sa a pa koresponn ak okenn kou ki disponib. Chwazi yon matyè ak yon chapit anba a.');
  } else if (scope.status === 'unknown-unit') {
    text = t(`Le chapitre demandé n’existe plus dans ${courseLabel}. Choisis un chapitre ci-dessous.`,
      `Chapit ou mande a pa egziste ankò nan ${courseLabel}. Chwazi yon chapit anba a.`);
  } else if (scope.status === 'empty-unit') {
    text = t(`« ${scope.unit?.label} » n’a pas encore de questions. Choisis un autre chapitre ci-dessous.`,
      `« ${scope.unit?.label} » poko gen kesyon. Chwazi yon lòt chapit anba a.`);
  } else if (scope.status === 'course-only') {
    text = t(`Choisis un chapitre de ${courseLabel} ci-dessous.`, `Chwazi yon chapit nan ${courseLabel} anba a.`);
  }
  if (!text) return null;
  const wide = scope.coursePoolCount;
  return (
    <View accessibilityRole="alert" style={{ backgroundColor: colors.surface, paddingVertical: 16, paddingHorizontal: 16, gap: 12, marginBottom: 14, flexDirection: 'row' }}>
      <AppIcon as={Info} color={colors.azure} size="md" style={{ marginTop: 2 }} />
      <View style={{ flex: 1, gap: 8 }}>
        <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: colors.ink }}>{text}</Text>
        {onCourseWide && scope.status !== 'unknown-course' && wide > 0 ? (
          <TextLink
            small
            label={t(`S’entraîner sur tout le cours / ${questionsLabel(wide, t)}`, `Pratike sou tout kou a / ${wide} kesyon`)}
            onPress={onCourseWide}
          />
        ) : null}
      </View>
    </View>
  );
}
