import React from 'react';
import { View, Text } from 'react-native';
import { ChevronRight, ClipboardList, RotateCcw, CirclePlay, GraduationCap, BookOpen } from 'lucide-react-native';
import { useNavigation } from '@react-navigation/native';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import AsyncStorage from '@react-native-async-storage/async-storage';
import useStore from '../contexts/store';
import { useTheme } from '../theme/theme';
import { TextLink, Press, Row } from './bd';
import BoardCover, { boardCropFor } from './courses/BoardCover';
import { videoPositionsKey } from '../utils/videoPositions';
import { displayCourseName } from '../utils/courseName';
import { masteryNextStep } from '../utils/mastery';
import type { NextStep, LessonStep } from '../utils/nextStep';
import { TabParamList } from '../navigation/TabNavigator';
import { tapLight } from '../utils/haptics';
import { loadExamAttemptDraft } from '../services/examAttempts';
import { subjectDisplayName } from '../utils/examUtils';
import { evidenceLabel, trackJourney } from '../utils/learningJourney';
import { LEVEL_LABEL } from './journey/home/homeJourney';
import { GRADES } from '../config/trackConfig';
import { resetTabToRoot, openPractice } from '../navigation/navHelpers';
import { readLocalExamDraft, pickResumeDraft } from '../../../shared/examDraft';

type Nav = BottomTabNavigationProp<TabParamList>;

/**
 * The Home screen's one dominant answer to "what should I do right now?".
 *
 * It renders whatever utils/nextStep computed — resume the exact lesson, pick
 * up an abandoned exam, fix missed questions, start a real first lesson for the
 * student's class, or say honestly that their class has no video courses — as a
 * single card with ONE primary action (learning-journey PRD LJ-01/LJ-02). The
 * destination is always named before the tap: the lesson title, its course and
 * chapter, and what the lesson still asks for.
 */
/**
 * Whether the card leads with the lesson board (a hero above the sections) or
 * is a plain row — Home puts the row inside "Pour aujourd’hui" (r7). Mirrors
 * `showImagery && thumbs` below.
 */
export function nextStepHasImagery(step: NonNullable<NextStep>, thumbs?: string[]): boolean {
  if ((thumbs?.length ?? 0) === 0) return false;
  switch (step.kind) {
    case 'welcome-back': return !!step.target;
    case 'lesson': return !step.fromSaved;
    case 'choose-class': return !!step.suggestion;
    default: return false;
  }
}

export default function NextStepCard({
  step, onOpenReview, thumbs, reviewDue = 0, inline = false,
}: {
  step: NonNullable<NextStep>;
  /** Render the imagery-less row as a bd Row of the enclosing Sheet (no own hairline box). */
  inline?: boolean;
  onOpenReview: () => void;
  /** Missed questions waiting; shown as the card's "↺ N à revoir" link. */
  reviewDue?: number;
  /**
   * Ordered video-still candidates, sharpest first. A list rather than one URL
   * because the sharp `hq720` still isn't served for every upload: the card
   * walks down on load failure instead of dropping straight to no image.
   */
  thumbs?: string[];
}) {
  const navigation = useNavigation<Nav>();
  const { colors, fonts } = useTheme();
  // How far into the paper the student already is — "4 réponses" says more
  // than a title next to a generic glyph.
  const [examProgress, setExamProgress] = React.useState<{ done: number; total: number } | null>(null);
  const user = useStore((st) => st.user);
  const grade = useStore((st) => st.grade);
  const setGradeChosen = useStore((st) => st.setGradeChosen);
  const examPath = step.kind === 'resume-exam' ? step.resume.path : null;

  React.useEffect(() => {
    if (!examPath) { setExamProgress(null); return; }
    let active = true;
    (async () => {
      let draft: any = null;
      try { if (user?.uid) draft = await loadExamAttemptDraft(user.uid, String(examPath)); } catch { /* offline */ }
      // Same rule as ExamOverview/ExamTake: newest wins, own account only.
      let local: any = null;
      try {
        local = readLocalExamDraft(await AsyncStorage.getItem(`edlight-exam-draft-${examPath}`), user?.uid);
      } catch { /* storage unavailable */ }
      draft = pickResumeDraft(draft, local);
      if (!active) return;
      const done = draft?.answers ? Object.keys(draft.answers).length : 0;
      const total = Number(draft?.questionCount) || 0;
      setExamProgress(done > 0 ? { done, total } : null);
    })();
    return () => { active = false; };
  }, [examPath, user?.uid]);
  const language = useStore((s) => s.language);
  // The opened lesson's saved video position (LessonPlayer's bridge writes it).
  const watchLesson = step.kind === 'lesson' ? step : step.kind === 'welcome-back' ? (step.target ?? null) : null;
  const watchKey = watchLesson ? `${watchLesson.courseId}:${watchLesson.lessonId}` : null;
  const [watch, setWatch] = React.useState<{ t: number; d: number } | null>(null);
  React.useEffect(() => {
    if (!watchKey) { setWatch(null); return; }
    let active = true;
    AsyncStorage.getItem(videoPositionsKey(user?.uid))
      .then((raw) => {
        if (!active) return;
        const rec = raw ? JSON.parse(raw)?.[watchKey] : null;
        const t = Number(rec?.t); const d = Number(rec?.d);
        setWatch(Number.isFinite(t) && t >= 15 && Number.isFinite(d) && d > t ? { t, d } : null);
      })
      .catch(() => { if (active) setWatch(null); });
    return () => { active = false; };
  }, [watchKey, user?.uid]);
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);

  const openLesson = (s: LessonStep, kind: string) => {
    trackJourney('learning_next_action_selected', {
      kind, reason: s.reason, course_id: s.courseId, lesson_id: s.lessonId, from_saved: !!s.fromSaved,
    });
    if (s.reason === 'resume' || s.reason === 'next') {
      trackJourney('lesson_resume_requested', { course_id: s.courseId, lesson_id: s.lessonId, reason: s.reason });
    }
    (navigation as any).navigate('Courses', {
      screen: 'CourseDetail',
      initial: false,
      params: { courseId: s.courseId, courseName: s.courseName, lessonId: s.lessonId },
    });
  };
  const resumeActivity = (resume: { type: string; path: string; level?: string; lessonId?: string; subtitle?: string }) => {
    if (resume.type === 'exam') {
      (navigation as any).navigate('Exams', {
        screen: 'ExamTake',
        initial: false,
        params: { level: resume.level ?? '', examId: resume.path },
      });
    } else {
      (navigation as any).navigate('Courses', {
        screen: 'CourseDetail',
        initial: false,
        params: { courseId: resume.path, courseName: resume.subtitle, lessonId: resume.lessonId },
      });
    }
  };
  // Exams tab, with quick practice on top for quiz-primary grades.
  const openPracticeTab = () => openPractice(navigation, grade);
  const openCatalogue = () => resetTabToRoot(navigation, 'Courses', 'CourseList', { resetAt: Date.now() });
  const chooseClass = () => setGradeChosen(false); // the always-mounted WelcomeGradeModal opens

  /** "Chapitre 2" — where the lesson sits (the board and title say the rest). */
  const placeOf = (s: LessonStep) => (s.unitIndex != null ? `${t('Chapitre', 'Chapit')} ${s.unitIndex + 1}` : '');
  /** Status in the shared evidence words, plus what the ladder still asks. */
  const statusOf = (s: LessonStep) => {
    const parts: string[] = [];
    // Nothing recorded yet: the button already says "Commencer".
    if (!s.evidence) return '';
    parts.push(evidenceLabel(s.evidence, isCreole));
    const ask = masteryNextStep(s.level, isCreole);
    if (ask) parts.push(ask);
    return parts.join(' · ');
  };
  const lessonCta = (s: LessonStep) => {
    if (s.action === 'practice' || s.action === 'perfect') return t('S’entraîner sur cette leçon', 'Antrene w sou leson sa a');
    if (s.action === 'test') return t('Ouvrir le test du chapitre', 'Louvri tès chapit la');
    switch (s.reason) {
      case 'resume': return t('Reprendre la leçon', 'Kontinye leson an');
      case 'next': return t('Leçon suivante', 'Pwochen leson');
      case 'start': return t('Commencer la leçon', 'Kòmanse leson an');
      default: return s.isStart ? t('Commencer la leçon', 'Kòmanse leson an') : t('Continuer le cours', 'Kontinye kou a');
    }
  };
  /** The hero's ink-blue text action (r8): one or two words and a "›". */
  const lessonShort = (s: LessonStep) => {
    if (s.action === 'practice' || s.action === 'perfect') return t('S’entraîner', 'Antrene w');
    if (s.action === 'test') return t('Test du chapitre', 'Tès chapit la');
    switch (s.reason) {
      case 'resume': return t('Reprendre', 'Kontinye');
      case 'next': return t('Leçon suivante', 'Pwochen leson');
      case 'start': return t('Commencer', 'Kòmanse');
      default: return s.isStart ? t('Commencer', 'Kòmanse') : t('Continuer', 'Kontinye');
    }
  };
  const lessonEyebrow = (s: LessonStep) => {
    if (s.reason === 'resume') return t('Reprendre', 'Kontinye');
    if (s.reason === 'next') return t('Leçon suivante', 'Pwochen leson');
    if (s.reason === 'start') return t('Ta première leçon', 'Premye leson ou');
    return t('Continuer', 'Kontinye');
  };

  let eyebrow = '';
  let title = '';
  let course: string | null = null;
  let place: string | null = null;
  let meta: string | null = null;
  let note: string | null = null;
  let tag: string | null = null;
  let cta = '';
  /** The compact row's text action (no imagery): one or two words. */
  let short = '';
  let onPress: () => void = () => {};
  let secondary: { label: string; onPress: () => void; review?: boolean }[] = [];
  let lessonDuration: number | null = null;
  let showImagery = false;
  /** The hero's text action; falls back to the full CTA. */
  let heroAction = '';

  switch (step.kind) {
    case 'welcome-back': {
      eyebrow = t('Content de te revoir', 'Nou kontan wè w ankò');
      const target = step.target;
      if (target) {
        title = target.lessonTitle || step.resume.title;
        course = target.courseName || step.resume.subtitle || null;
        place = placeOf(target) || null;
        meta = statusOf(target) || null;
        cta = target.reason === 'resume' ? t('Reprendre la leçon', 'Kontinye leson an') : lessonCta(target);
        heroAction = lessonShort(target);
        onPress = () => openLesson(target, 'welcome-back');
        lessonDuration = target.duration ?? null;
        showImagery = true;
      } else {
        title = step.resume.type === 'exam' ? subjectDisplayName(step.resume.title) : step.resume.title;
        meta = step.resume.subtitle ?? null;
        cta = t('Reprendre où tu t’étais arrêté', 'Kontinye kote ou te rete a');
        short = t('Reprendre', 'Kontinye');
        onPress = () => {
          trackJourney('learning_next_action_selected', { kind: 'welcome-back', type: step.resume.type });
          resumeActivity(step.resume);
        };
      }
      break;
    }
    case 'resume-exam': {
      // "Mathématiques · 2025" — the paper in one line; where the student is
      // ("Question 3/15") is the value line. The caption only stands in when
      // the draft can't be read.
      title = [subjectDisplayName(step.resume.title), step.resume.subtitle].filter(Boolean).join(' · ');
      meta = examProgress
        ? (examProgress.total > 0
            ? `${t('Question', 'Kesyon')} ${Math.min(examProgress.done + 1, examProgress.total)}/${examProgress.total}`
            : `${examProgress.done} ${t('réponses', 'repons')}`)
        : null;
      // "Examen en cours · Question 3/15" (r7): the status, then where.
      eyebrow = t('Examen en cours', 'Egzamen ou an ap tann ou');
      cta = t('Reprendre l’examen', 'Kontinye egzamen an');
      short = t('Reprendre', 'Kontinye');
      onPress = () => {
        trackJourney('learning_next_action_selected', { kind: 'resume-exam' });
        resumeActivity(step.resume);
      };
      break;
    }
    case 'review':
      eyebrow = t('Révision', 'Revizyon');
      title = t('Revois tes erreurs', 'Revize erè ou yo');
      meta = `${step.dueCount} ${t('questions manquées à revoir', 'kesyon rate pou revize')}`;
      cta = t('Commencer la révision', 'Kòmanse revizyon an');
      short = t('Commencer', 'Kòmanse');
      onPress = () => {
        trackJourney('learning_next_action_selected', { kind: 'review', due: step.dueCount });
        onOpenReview();
      };
      break;
    case 'lesson': {
      eyebrow = lessonEyebrow(step);
      title = step.lessonTitle || step.unitTitle || step.courseName;
      course = step.courseName || null;
      place = placeOf(step) || null;
      meta = statusOf(step) || null;
      if (step.otherLevel && step.courseLevel) {
        tag = `${t('Autre niveau', 'Lòt nivo')} · ${LEVEL_LABEL[step.courseLevel] ?? step.courseLevel}`;
      }
      if (step.staleLink) {
        note = t(
          "Ta dernière leçon n'est plus disponible. Voici la suite de ton cours.",
          'Dènye leson ou an pa disponib ankò. Men rès kou ou a.',
        );
      }
      cta = lessonCta(step);
      heroAction = lessonShort(step);
      onPress = () => openLesson(step, 'lesson');
      lessonDuration = step.duration ?? null;
      showImagery = !step.fromSaved;
      break;
    }
    case 'uncovered': {
      const g = GRADES.find((x) => x.code === step.grade);
      const gradeName = g ? (isCreole ? g.labelHt : g.label) : step.grade;
      eyebrow = t('Ta classe', 'Klas ou');
      title = t(
        `Pas encore de cours vidéo pour ${gradeName}`,
        `Poko gen kou videyo pou ${gradeName}`,
      );
      cta = t('S’entraîner', 'Antrene w');
      onPress = () => {
        trackJourney('learning_next_action_selected', { kind: 'uncovered', grade: step.grade });
        openPracticeTab();
      };
      const s = step.suggestion;
      if (s) {
        secondary.push({
          label: `${t('Voir', 'Gade')} ${s.courseName}${s.courseLevel ? ` (${t('autre niveau', 'lòt nivo')})` : ''}`,
          onPress: () => openLesson(s, 'uncovered-suggestion'),
        });
      }
      secondary.push({ label: t('Changer de classe', 'Chanje klas'), onPress: chooseClass });
      break;
    }
    case 'choose-class': {
      eyebrow = t('Pour commencer', 'Pou kòmanse');
      const s = step.suggestion;
      if (s) {
        title = s.lessonTitle;
        course = s.courseName || null;
        place = placeOf(s) || null;
        meta = null;
        cta = t('Commencer cette leçon', 'Kòmanse leson sa a');
        heroAction = t('Commencer', 'Kòmanse');
        onPress = () => openLesson(s, 'choose-class');
        lessonDuration = s.duration ?? null;
        showImagery = true;
        secondary = [{ label: t('Choisir ma classe d’abord', 'Chwazi klas mwen anvan'), onPress: chooseClass }];
      } else {
        title = t('Choisis ta classe', 'Chwazi klas ou');
        cta = t('Choisir ma classe', 'Chwazi klas mwen');
        short = t('Choisir', 'Chwazi');
        onPress = chooseClass;
      }
      break;
    }
    case 'level-empty':
      eyebrow = LEVEL_LABEL[step.level] ?? step.level;
      title = t('Les cours de ta classe arrivent bientôt', 'Kou klas ou yo ap vini talè');
      cta = t('Voir tous les cours', 'Wè tout kou yo');
      short = t('Voir', 'Wè');
      onPress = () => {
        trackJourney('learning_next_action_selected', { kind: 'level-empty', level: step.level });
        openCatalogue();
      };
      secondary = [{ label: t('S’entraîner', 'Antrene w'), onPress: openPracticeTab }];
      break;
    case 'caught-up':
      eyebrow = step.level ? (LEVEL_LABEL[step.level] ?? step.level) : t('Tes cours', 'Kou ou yo');
      title = t('Toutes tes leçons sont maîtrisées', 'Tout leson ou yo metrize');
      cta = t('S’entraîner', 'Antrene w');
      onPress = () => {
        trackJourney('learning_next_action_selected', { kind: 'caught-up' });
        openPracticeTab();
      };
      secondary = [{ label: t('Voir tous les cours', 'Wè tout kou yo'), onPress: openCatalogue }];
      break;
  }

  const showThumb = showImagery && (thumbs?.length ?? 0) > 0;
  // The lesson the card opens, for its watch position and level tab.
  const lessonTarget: LessonStep | null = step.kind === 'lesson'
    ? step
    : step.kind === 'welcome-back' ? (step.target ?? null)
      : step.kind === 'choose-class' ? (step.suggestion ?? null) : null;
  // "il te reste 4 min": the saved video position (utils/videoPositions) over
  // its real duration — only when both are stored, never estimated.
  const remainingMin = watch && watch.d > 0 ? Math.max(1, Math.ceil((watch.d - watch.t) / 60)) : null;
  const watchPct = watch && watch.d > 0 ? Math.round((watch.t / watch.d) * 100) : null;
  if (remainingMin != null) {
    meta = [meta, t(`il te reste ${remainingMin} min`, `rete ${remainingMin} min`)].filter(Boolean).join(' · ');
  } else if (lessonDuration) {
    meta = [meta, `${lessonDuration} min`].filter(Boolean).join(' · ');
  }
  // Missed questions live in "Pour aujourd'hui" on Home; elsewhere (no list)
  // they fold into this block as a quiet link, unless the block IS the review.
  if (step.kind !== 'review' && reviewDue > 0) {
    secondary = [
      {
        label: reviewDue === 1
          ? t('1 question à revoir', '1 kesyon pou revize')
          : `${reviewDue} ${t('questions à revoir', 'kesyon pou revize')}`,
        onPress: () => {
          trackJourney('learning_next_action_selected', { kind: 'review-link', due: reviewDue });
          onOpenReview();
        },
        review: true,
      },
      ...secondary,
    ];
  }
  const press = () => { tapLight(); onPress(); };

  const where = [course ? displayCourseName(course) : null, place].filter(Boolean).join(' · ');
  const levelTab = lessonTarget?.courseLevel ? (LEVEL_LABEL[lessonTarget.courseLevel] ?? null) : null;

  // The hero (r11): the board and the title block are ONE tappable block
  // that opens the lesson, so it carries no separate text action. Title 20
  // (a step under the 22 section headers), "Mathématiques NS IV · Chapitre 1
  // · 9 min" under it.
  const heroText = (
    <>
      <Text style={{ fontFamily: fonts.heading, fontSize: 20, lineHeight: 25, letterSpacing: -0.5, color: colors.ink }} numberOfLines={3}>
        {title}
      </Text>
      {where || meta ? (
        <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 19, color: colors.muted, marginTop: 4 }} numberOfLines={3}>
          {[where, meta].filter(Boolean).join(' · ')}
        </Text>
      ) : null}
      {tag ? (
        <Text style={{ fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: colors.ink, marginTop: 8 }}>{tag}</Text>
      ) : null}
      {note ? (
        <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted, marginTop: 8 }}>
          {note}
        </Text>
      ) : null}
    </>
  );
  const heroSecondary = secondary.length > 0 ? (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 20, rowGap: 4, marginTop: 4 }}>
      {secondary.map((s) => (
        <View key={s.label} style={{ minHeight: 44, justifyContent: 'center' }}>
          <TextLink label={s.label} small onPress={() => { tapLight(); s.onPress(); }} />
        </View>
      ))}
    </View>
  ) : null;

  if (!showThumb) {
    // No imagery: one compact row on the fill — title, one meta line, and a
    // text action on the right. A full-width button for one action was a
    // 175pt block (premium pass).
    const metaLine = [eyebrow, where, meta, tag].filter(Boolean).join(' · ');
    if (inline) {
      // r12: the small leading line icon, by what the row opens.
      const LeadIcon = step.kind === 'resume-exam' ? ClipboardList
        : step.kind === 'review' ? RotateCcw
          : step.kind === 'choose-class' ? GraduationCap
            : lessonTarget ? CirclePlay : BookOpen;
      const inlineIcon = <LeadIcon size={20} color={colors.muted} strokeWidth={2} />;
      // A row of the enclosing "Pour aujourd’hui" sheet: title + value line.
      // r10: every row there ends with the same chevron; the action word
      // closes the value line instead ("Examen en cours · Reprendre").
      const inlineLine = [metaLine, short || cta].filter(Boolean).join(' · ');
      return (
        <View>
          <Row
            onPress={press}
            accessibilityLabel={`${cta}. ${[title, metaLine].filter(Boolean).join('. ')}`}
            left={inlineIcon}
            title={<Text style={{ fontFamily: fonts.bold, fontSize: 15, lineHeight: 20, color: colors.ink }} numberOfLines={1}>{title}</Text>}
            subtitle={
              <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 17, color: colors.faint, marginTop: 2, fontVariant: ['tabular-nums'] }} numberOfLines={1}>{inlineLine}</Text>
            }
            right={<ChevronRight color={colors.faint} size={18} />}
            style={note || secondary.length > 0 ? { borderBottomWidth: 0 } : undefined}
          />
          {note || secondary.length > 0 ? (
            <View style={{ borderBottomWidth: 1, borderBottomColor: colors.border, paddingBottom: 4 }}>
              {note ? (
                <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted }}>{note}</Text>
              ) : null}
              {secondary.length > 0 ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 20 }}>
                  {secondary.map((s) => (
                    <View key={s.label} style={{ minHeight: 44, justifyContent: 'center' }}>
                      <TextLink label={s.label} small onPress={() => { tapLight(); s.onPress(); }} />
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      );
    }
    // A normal row on the 16pt content inset (no band, no fill): hairlines
    // above and below like the list rows; the title and the action share one
    // baseline.
    return (
      <View style={{ marginHorizontal: 16, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.border, paddingVertical: 9 }}>
        <Press
          onPress={press}
          accessibilityRole="button"
          accessibilityLabel={`${cta}. ${[title, metaLine].filter(Boolean).join('. ')}`}
          style={({ pressed }) => ({ minHeight: 42, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
        >
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12 }}>
            <Text style={{ flex: 1, minWidth: 0, fontFamily: fonts.bold, fontSize: 17, lineHeight: 21, color: colors.ink }} numberOfLines={1}>
              {title}
            </Text>
            <Text style={{ fontFamily: fonts.bold, fontSize: 15, lineHeight: 21, color: colors.azure }}>{short || cta}</Text>
          </View>
          {metaLine ? (
            <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, marginTop: 1, fontVariant: ['tabular-nums'] }} numberOfLines={1}>
              {metaLine}
            </Text>
          ) : null}
        </Press>
        {note ? (
          <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, marginTop: 8 }}>{note}</Text>
        ) : null}
        {secondary.length > 0 ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 20, marginTop: 4 }}>
            {secondary.map((s) => (
              <View key={s.label} style={{ minHeight: 44, justifyContent: 'center' }}>
                <TextLink label={s.label} small onPress={() => { tapLight(); s.onPress(); }} />
              </View>
            ))}
          </View>
        ) : null}
      </View>
    );
  }
  return (
    <View>
      <Press
        onPress={press}
        accessibilityRole="button"
        accessibilityLabel={[`${cta}. ${title}`, where, meta, tag, note].filter(Boolean).join('. ')}
        style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
      >
        {/* The real lesson board, edge to edge — the signature (Boards). */}
        <BoardCover
          uris={thumbs ?? []}
          play
          progress={watchPct}
          crop={lessonTarget ? boardCropFor({ id: lessonTarget.courseId }) : 0}
        />
        <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>{heroText}</View>
      </Press>
      {heroSecondary ? <View style={{ paddingHorizontal: 16 }}>{heroSecondary}</View> : null}
    </View>
  );
}
