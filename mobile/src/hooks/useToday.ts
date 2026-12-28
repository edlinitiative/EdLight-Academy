/**
 * useToday: ONE resolver for the Home and Examens bottom bars (R12 decision 1).
 * Both tabs show the same action, name, icon and numbers, and start the same
 * thing. The rules live in utils/today (resolveToday, pure and tested).
 *
 * API
 *
 *   const cal = useStudyCalendar();            // the screen's own (pass it in:
 *   const today = useToday(cal);               //  one calendar hook per screen)
 *
 *   today.today         null while a guest's diagnostic mark is being read;
 *                       else { kind, label, title, icon, Icon, meta, variant?,
 *                       start, accessibilityLabel }:
 *     kind 'diagnostic'         guest, not taken (or opened with no answer
 *                               yet: reopens that paper): "Mesurer mon
 *                               niveau", Gauge, "20 questions / 25 min"
 *          'diagnostic-resume'  answered > 0: label "Reprendre", title "Mesurer
 *                               mon niveau", Gauge, meta "Q 7/20 / 18 min"
 *                               (question on / minutes left, from the saved
 *                               draft; guests' drafts are kept on the phone)
 *          'weak-set'           the diagnostic's day: label "Entraînement du
 *                               jour" (R18), title = the weakest chapter, Target, "10 questions /
 *                               15 min" (a 5-question check when only "à
 *                               vérifier" chapters). It IS today's daily: the
 *                               same paper from either tab, and finishing it
 *                               marks the daily done
 *          'daily'              Entraînement du jour (Target, today's real
 *                               size), or variant 'mock' / 'bacBlanc'
 *                               (Examen blanc / Bac blanc, FileText, "2 h")
 *          'done'               "Mon plan", Calendar, meta "Fait / 8/10"
 *   today.busy          a set is being built (show the button's spinner)
 *   today.resolveTarget()
 *                       Promise<TodayTarget | null>: where the primary goes.
 *                       { stack: 'exams', screen, params } inside the Exams
 *                       stack, or { stack: 'root', screen: 'StudyPlan' }.
 *                       Null when nothing could be built (empty bank).
 *   today.start(navigation, { inExamsStack })
 *                       resolveTarget + navigate: from Examens pass
 *                       inExamsStack: true (navigate(screen, params)); from
 *                       Home, false (navigate('Exams', { screen, params,
 *                       initial: false })). Returns false when nothing opened.
 *   today.tomorrow      the done state's "Demain" line (utils/today
 *                       tomorrowPreview): { kind, chapterTitle, isChapter,
 *                       subject, count, minutes } or null (rest day / none)
 *   today.summary       the stored diagnostic summary (weakest / verify)
 *
 * Re-reads the diagnostic mark, summary and draft whenever the screen comes
 * into focus (the take flow writes them).
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Gauge, Target, Calendar, FileText } from 'lucide-react-native';
import useStore from '../contexts/store';
import { readLocalExamDraft, examDraftKey } from '../../../shared/examDraft';
import { practiceKindOf } from '../utils/similarQuestions';
import { EXAM_RESUME_WINDOW_MS } from '../utils/nextStep';
import { isDiagnosticDay, useDiagnosticSummary } from '../utils/diagnosticSummary';
import { todayDailySize } from '../utils/dailyPractice';
import { subjectDisplayName } from '../utils/examUtils';
import { chapterIndexOf, skillTitle } from '../utils/skillProgress';
import { resolveToday, tomorrowPreview, type Today, type TodayIcon, type DiagnosticDraft } from '../utils/today';
import { diagnosticDoneKey, GUEST_DRAFT_OWNER, prepareWeakSet, currentLevelId } from './usePracticeSessions';
import { useSkills } from '../services/skillStore';
import { useCourses } from './useData';
import type { useStudyCalendar } from './useStudyCalendar';

export type { Today, TodayKind, TodayStart, TomorrowPreview } from '../utils/today';
export { resolveToday, tomorrowPreview } from '../utils/today';

export const TODAY_ICONS: Record<TodayIcon, any> = { gauge: Gauge, target: Target, calendar: Calendar, file: FileText };

export type TodayTarget =
  | { stack: 'exams'; screen: string; params: Record<string, unknown> }
  | { stack: 'root'; screen: 'StudyPlan' };

type Cal = ReturnType<typeof useStudyCalendar>;

/** The diagnostic left mid-run: the last exam activity, if it is a diagnostic, and its saved draft. */
async function readDiagnosticDraft(last: any, uid: string | null): Promise<DiagnosticDraft | null> {
  if (!last || last.type !== 'exam' || practiceKindOf(last.path) !== 'diagnostic') return null;
  if (Date.now() - Number(last.ts || 0) > EXAM_RESUME_WINDOW_MS) return null;
  const examId = String(last.path);
  let draft: any = null;
  try { draft = readLocalExamDraft(await AsyncStorage.getItem(examDraftKey(examId)), uid || GUEST_DRAFT_OWNER); } catch { /* storage */ }
  const answered = draft?.answers ? Object.keys(draft.answers).length : 0;
  const total = Number(draft?.questionCount) || 0;
  return { examId, level: String(last.level ?? currentLevelId()), answered, total };
}

export function useToday(cal: Cal) {
  const uid = useStore((s) => s.user?.uid ?? null);
  const isAuthenticated = useStore((s) => s.isAuthenticated);
  const lastActivity = useStore((s) => s.lastActivity);
  const ht = useStore((s) => s.language) === 'ht';
  const diag = useDiagnosticSummary();
  const skills = useSkills(uid);
  const { data: courses } = useCourses();
  const chapterIdx = useMemo(() => chapterIndexOf(courses as any[]), [courses]);

  // The done-mark and the half-done draft, re-read on focus.
  const [mark, setMark] = useState<{ loaded: boolean; done: boolean }>({ loaded: false, done: false });
  const [draft, setDraft] = useState<DiagnosticDraft | null>(null);
  const read = useCallback(() => {
    let live = true;
    AsyncStorage.getItem(diagnosticDoneKey(uid))
      .then((raw) => { const d = raw ? JSON.parse(raw) : null; if (live) setMark({ loaded: true, done: !!d && Number(d.total) > 0 }); })
      .catch(() => { if (live) setMark({ loaded: true, done: false }); });
    readDiagnosticDraft(lastActivity, uid).then((d) => { if (live) setDraft(d); });
    return () => { live = false; };
  }, [uid, lastActivity]);
  useEffect(read, [read]);
  useFocusEffect(React.useCallback(() => read(), [read]));

  const todayItem = cal.todayItem;
  const size = todayDailySize(cal.daily);
  const dailyDone = cal.daily.done ? { correct: cal.daily.done.correct, total: cal.daily.done.total } : null;
  const today = useMemo(() => {
    const r = resolveToday({
      isAuthenticated,
      diagnosticLoaded: mark.loaded,
      diagnosticDone: mark.done,
      diagnosticDraft: draft,
      summary: diag.summary,
      weakTitle: (w) => (w.chapterId ? skillTitle({ skillId: w.skillId, chapterId: w.chapterId }, chapterIdx, ht) : '') || w.label,
      daily: { done: dailyDone, size },
      todayItem,
      todayItemDone: todayItem ? cal.isDone(todayItem.date) : false,
      ht,
    });
    return r ? { ...r, Icon: TODAY_ICONS[r.icon] } : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, mark.loaded, mark.done, draft, diag.summary, chapterIdx, ht, dailyDone?.correct, dailyDone?.total, size.count, size.minutes, todayItem, cal.isDone]);

  const [busy, setBusy] = useState(false);
  const resolveTarget = useCallback(async (): Promise<TodayTarget | null> => {
    const s = today?.start;
    if (!s) return null;
    switch (s.action) {
      case 'diagnostic': return { stack: 'exams', screen: 'Diagnostic', params: { exam: cal.exam } };
      case 'resume': return { stack: 'exams', screen: 'ExamTake', params: { level: s.level, examId: s.examId } };
      case 'plan': return { stack: 'root', screen: 'StudyPlan' };
      case 'weak-set': {
        const examId = await prepareWeakSet({ chapterId: s.chapterId, subject: s.subject, title: s.title }, s.count, { uid });
        // R20: the take screen names the action ("Entraînement du jour", the
        // button's words); each question's subject line carries its chapter.
        return examId ? { stack: 'exams', screen: 'ExamTake', params: { level: currentLevelId(), examId, autostart: true, feedbackMode: 'immediate', paperName: today!.label } } : null;
      }
      case 'daily': {
        const target = await cal.targetFor(s.item, today!.title);
        return target ? { stack: 'exams', screen: target.screen, params: target.params as any } : null;
      }
      default: return null;
    }
  }, [today, cal, uid]);

  const start = useCallback(async (navigation: any, opts: { inExamsStack: boolean }): Promise<boolean> => {
    if (busy || cal.daily.busy) return false;
    setBusy(true);
    try {
      const target = await resolveTarget();
      if (!target) return false;
      if (target.stack === 'root') navigation.navigate(target.screen);
      else if (opts.inExamsStack) navigation.navigate(target.screen, target.params);
      else navigation.navigate('Exams', { screen: target.screen, params: target.params, initial: false });
      return true;
    } catch {
      return false;
    } finally {
      setBusy(false);
    }
  }, [busy, cal.daily.busy, resolveTarget]);

  // MB4 (2): after the diagnostic day's weak set, "Demain" moves on to the
  // subject's next weak chapter instead of repeating today's.
  const tomorrow = useMemo(() => {
    if (today?.kind !== 'done') return null;
    const s = diag.summary;
    const w = s && isDiagnosticDay(s) ? (s.weakest?.[0] ?? s.verify?.[0] ?? null) : null;
    return tomorrowPreview(cal, { skills, ht, subjectName: subjectDisplayName, avoid: w?.chapterId ? [w.chapterId] : [] });
  }, [today?.kind, cal, skills, ht, diag.summary]);

  return { today, busy: busy || cal.daily.busy, resolveTarget, start, tomorrow, summary: diag.summary };
}
