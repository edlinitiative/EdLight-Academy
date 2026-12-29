/**
 * useRevisionHub: the data and actions of the Révision hub
 * (screens/RevisionScreen), on top of the pure utils/revisionHub.
 *
 *   const hub = useRevisionHub(navigation);   // navigation of the Exams stack
 *   hub.vm            buildRevisionHub output (stats, rows, primary, empty)
 *   hub.open(key)     opens a row's existing feature:
 *                       mistakes   the same route as Home / Mon Bac "Mes erreurs"
 *                                  (quiz-bank mistakes → the Révision sheet;
 *                                  only past-exam mistakes → a set in ExamTake)
 *                       flashcards the last lesson's Flashcards (LessonPractice);
 *                                  no lesson yet → the Cours tab
 *                       saved      SavedQuestions ("À revoir")
 *                       smart      the ONE today (useToday.start)
 *   hub.startPrimary  "Réviser maintenant": due mistakes, else today's set, else saved
 *   hub.busy          a set is being built
 *   hub.reviewOpen / closeReview, hub.deckOpen / closeDeck, hub.deck: modal state
 *
 * There is no cross-subject flashcard deck in the app (flashcards are per
 * lesson, from the quiz bank), so the hub opens the student's last lesson's.
 */
import React from 'react';
import useStore from '../contexts/store';
import { useAppData, useCourses } from './useData';
import { useSavedQuestions, prepareSavedSet } from './useSavedQuestions';
import { useMasteryScope } from './useMasteryScope';
import { useStudyCalendar } from './useStudyCalendar';
import { useToday } from './useToday';
import { prepareExamReview, usePracticeRunner, currentLevelId } from './usePracticeSessions';
import { dueQuestionIds, dueExamQuestionIds, isDue, type ReviewMap } from '../utils/review';
import { todayDailySize } from '../utils/dailyPractice';
import { selectCardsScoped } from '../utils/practiceCards';
import { flatLessons } from '../components/journey/home/homeJourney';
import { subjectDisplayName } from '../utils/examUtils';
import { displayCourseName } from '../utils/courseName';
import { tapLight, tapMedium } from '../utils/haptics';
import { buildRevisionHub, type RevisionRowKey, type RevisionTodayInput } from '../utils/revisionHub';

/** "Mathématiques NS IV" → "Mathématiques". */
const courseSubject = (c: any) => displayCourseName(c?.name ?? '').replace(/\s*[-–]?\s*NS\s*[IVX\d]+$/i, '').trim();

const endOfLocalDay = (now: number) => {
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
};

export type RevisionDeckTarget = { subjectCode: string; unitNo: any; lessonNo: any; lessonId: string; lessonTitle: string };

export function useRevisionHub(navigation: any) {
  const ht = useStore((s) => s.language) === 'ht';
  const t = (fr: string, h: string) => (ht ? h : fr);
  const review = useStore((s) => s.review) as ReviewMap;
  const lastActivity = useStore((s) => s.lastActivity);
  const { data: courses, isLoading: coursesLoading } = useCourses();
  const { data: appData, isLoading: dataLoading } = useAppData();
  const saved = useSavedQuestions();
  const mastery = useMasteryScope();
  const cal = useStudyCalendar();
  const today = useToday(cal);
  const runner = usePracticeRunner();

  // Re-evaluate "due" when the screen re-renders on focus; a minute's grain is enough.
  const now = Math.floor(Date.now() / 60_000) * 60_000;

  const courseByCode = React.useMemo(() => {
    const m = new Map<string, any>();
    for (const c of (courses as any[]) ?? []) if (c?.code) m.set(String(c.code), c);
    return m;
  }, [courses]);

  const dueSubjects = React.useMemo(() => {
    const out: string[] = [];
    for (const e of Object.values(review ?? {})) {
      if (!e || !isDue(e, now)) continue;
      const name = e.subject ? subjectDisplayName(e.subject) : e.subjectCode ? courseSubject(courseByCode.get(String(e.subjectCode))) : '';
      if (name) out.push(name);
    }
    return out;
  }, [review, now, courseByCode]);

  // The last lesson's deck (flashcards are per lesson).
  const deckTarget = React.useMemo((): RevisionDeckTarget | null | 'loading' => {
    if (!lastActivity || lastActivity.type !== 'lesson' || !lastActivity.path) return null;
    if (!courses) return coursesLoading ? 'loading' : null;
    const course = (courses as any[]).find((c) => c?.id === lastActivity.path);
    if (!course?.code) return null;
    const all = flatLessons(course);
    const at = (lastActivity.lessonId && all.find((r) => r.lesson.id === lastActivity.lessonId)) || all[0];
    if (!at) return null;
    return { subjectCode: String(course.code), unitNo: at.lesson.unit_no, lessonNo: at.lesson.lesson_no, lessonId: String(at.lesson.id), lessonTitle: String(at.lesson.title ?? lastActivity.title ?? '') };
  }, [lastActivity, courses, coursesLoading]);

  const raw: any[] = (appData as any)?.quizBank?.raw ?? [];
  const deck = React.useMemo(() => {
    if (deckTarget === 'loading') return 'loading' as const;
    if (!deckTarget) return null;
    if (!raw.length && dataLoading) return 'loading' as const;
    const { cards } = selectCardsScoped(raw, deckTarget.subjectCode, deckTarget.unitNo, deckTarget.lessonNo);
    return { lessonTitle: deckTarget.lessonTitle, cards: cards.filter((c) => c.gradable !== false).length };
  }, [deckTarget, raw, dataLoading]);

  const td = today.today;
  const todayInput: RevisionTodayInput | null = td ? {
    kind: td.kind, label: td.label, meta: td.meta, variant: td.variant,
    setCount: td.start.action === 'weak-set' ? td.start.count : null,
  } : null;

  const vm = React.useMemo(() => buildRevisionHub({
    review, now, endOfDay: endOfLocalDay(now), dueSubjects,
    savedCount: saved.count, savedSubjects: saved.items.map((s) => s.subject),
    mastered: mastery.ready ? mastery.mastered : null,
    masteryTotal: mastery.ready ? mastery.total : null,
    today: todayInput,
    dailyCount: todayDailySize(cal.daily).count,
    deck, ht,
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [review, now, dueSubjects, saved.count, saved.items, mastery.ready, mastery.mastered, mastery.total, td?.kind, td?.label, td?.meta, td?.variant, cal.daily, deck, ht]);

  // ── Actions ──────────────────────────────────────────────────────────────
  const [reviewOpen, setReviewOpen] = React.useState(false);
  const [deckOpen, setDeckOpen] = React.useState(false);

  const openMistakes = () => {
    const quiz = dueQuestionIds(review);
    const exam = dueExamQuestionIds(review);
    if (quiz.length > 0 || exam.length === 0) { setReviewOpen(true); return; }
    void runner.run(prepareExamReview, (examId) => navigation.navigate('ExamTake', {
      level: currentLevelId(), examId, autostart: true, feedbackMode: 'immediate', paperName: t('Mes erreurs', 'Erè mwen yo'),
    }));
  };
  const openSavedSet = () => {
    const title = t('À revoir', 'Pou revize');
    void runner.run(
      () => prepareSavedSet({ items: saved.items, level: currentLevelId(), title }),
      (examId) => navigation.navigate('ExamTake', { level: currentLevelId(), examId, autostart: true, feedbackMode: 'immediate', paperName: title }),
    );
  };
  const startToday = () => { void today.start(navigation, { inExamsStack: true }); };

  const open = (key: RevisionRowKey) => {
    tapLight();
    switch (key) {
      case 'mistakes': openMistakes(); return;
      case 'flashcards':
        if (deckTarget && deckTarget !== 'loading') setDeckOpen(true);
        else if (!deckTarget) navigation.navigate('Courses');
        return;
      case 'saved': navigation.navigate('SavedQuestions'); return;
      case 'smart': startToday(); return;
    }
  };

  const startPrimary = () => {
    const p = vm.primary;
    if (!p) return;
    tapMedium();
    if (p.kind === 'mistakes') openMistakes();
    else if (p.kind === 'today') startToday();
    else openSavedSet();
  };

  return {
    vm, open, startPrimary, busy: runner.busy || today.busy, ht,
    reviewOpen, closeReview: () => setReviewOpen(false),
    deckOpen, closeDeck: () => setDeckOpen(false),
    deck: deckTarget && deckTarget !== 'loading' ? deckTarget : null,
  };
}
