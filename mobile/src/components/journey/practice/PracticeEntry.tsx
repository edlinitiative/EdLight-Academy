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
import { View, Text, ScrollView } from 'react-native';
import { Info, WifiOff, Smartphone, ListChecks, Lightbulb, Target, TimerOff } from 'lucide-react-native';
import { useTheme, fonts } from '../../../theme/theme';
import { TextLink, PageTitle } from '../../bd';
import SubpageHeader from '../../ui/SubpageHeader';
import { Seg } from './bdPractice';
import Button from '../../ui/Button';
import { modeRules, offlineNote, questionsLabel, saveNote, type Tx } from './copy';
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

  const RULE_ICONS = [ListChecks, Lightbulb, Target, TimerOff];
  const startCount = mode === 'quiz' ? quizLength : pool;
  const startLabel = startCount > 0
    ? `${t('Commencer', 'Kòmanse')} / ${questionsLabel(startCount, t)}`
    : t('Commencer', 'Kòmanse');

  const meta = { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: colors.muted } as const;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 20 }}>
        {onBackToLesson && scope.lesson ? (
          <SubpageHeader inset={false} crumb={t('Leçon', 'Leson')} onBack={onBackToLesson} style={{ backgroundColor: 'transparent', paddingTop: 0 }} />
        ) : <View style={{ height: 12 }} />}

        {/* Topic */}
        <Text style={{ fontFamily: fonts.regular, fontSize: 15, color: colors.faint }}>
          {scope.lesson
            ? <>{t('Après la leçon ', 'Apre leson ')}<Text style={{ fontFamily: fonts.medium, color: colors.ink }}>{scope.lesson.title}</Text></>
            : wide ? t('Pratiquer tout le cours', 'Pratike tout kou a') : t('Pratiquer ce chapitre', 'Pratike chapit sa a')}
        </Text>
        <PageTitle style={{ marginTop: 6 }}>{scope.unit?.label || ''}</PageTitle>
        <Text style={{ fontFamily: fonts.regular, fontSize: 15, color: colors.muted, marginTop: 6 }}>
          {[chapter, subjectLabel, wide ? t(`${questionsLabel(pool, t)} dans ce cours`, `${pool} kesyon nan kou sa a`) : t(`${questionsLabel(pool, t)} dans ce chapitre`, `${pool} kesyon nan chapit sa a`)].filter(Boolean).join(' / ')}
        </Text>

        {/* The plan: the mode, then what it means. Flat, no frame. */}
        <View style={{ marginTop: 24 }}>
          {canQuiz ? (
            <Seg<SessionMode>
              label={t('Comment veux-tu t’entraîner ?', 'Kijan ou vle antrene ?')}
              options={[
                { key: 'quiz', label: `${t('Quiz noté', 'Kwiz ak nòt')} / ${quizLength}`, accessibilityLabel: `${t('Quiz', 'Kwiz')} / ${questionsLabel(quizLength, t)}` },
                { key: 'practice', label: t('Entraînement libre', 'Pratik lib') },
              ]}
              value={mode}
              onChange={onMode}
            />
          ) : (
            <Text style={meta}>
              {t('Aucune question de ce chapitre ne se corrige automatiquement : le quiz avec score n’est pas possible ici.',
                'Okenn kesyon nan chapit sa a pa korije otomatikman : kwiz ak nòt pa posib isit la.')}
            </Text>
          )}

          <View style={{ gap: 8, marginTop: 16 }}>
            {rules.map((line, i) => {
              const Icon = RULE_ICONS[i] ?? ListChecks;
              return (
                <View key={line} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
                  <AppIcon as={Icon} color={colors.faint} size="sm" style={{ marginTop: 3 }} />
                  <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: colors.ink, flex: 1 }}>{line}</Text>
                </View>
              );
            })}
          </View>
          {canQuiz && mode === 'quiz' && scope.quizCount < requestedLength ? (
            <Text style={[meta, { marginTop: 12 }]}>
              {t(`Ce chapitre a ${questionsLabel(quizLength, t)} corrigeable${quizLength > 1 ? 's' : ''} : le quiz en aura ${quizLength}.`,
                `Chapit sa a gen ${quizLength} kesyon ki ka korije : kwiz la ap genyen ${quizLength}.`)}
            </Text>
          ) : null}
        </View>

        {/* What is saved / what works offline */}
        <View style={{ gap: 10, marginTop: 20 }}>
          <Text style={meta}>{saveNote(signedIn, t)}</Text>
          {!signedIn ? (
            <TextLink small label={t('Connecte-toi pour les retrouver sur tous tes appareils', 'Konekte pou jwenn yo sou tout aparèy ou')} onPress={onSignIn} />
          ) : null}
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
            {online === false ? <AppIcon as={WifiOff} color={colors.faint} size="sm" style={{ marginTop: 3 }} /> : <AppIcon as={Smartphone} color={colors.faint} size="sm" style={{ marginTop: 3 }} />}
            <Text style={[meta, { flex: 1 }]}>{offlineNote(online, t)}</Text>
          </View>
        </View>
      </ScrollView>

      <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8, backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.border }}>
        <Button
          label={startLabel}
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
