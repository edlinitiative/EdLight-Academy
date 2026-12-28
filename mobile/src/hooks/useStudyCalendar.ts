/**
 * The student's ONE plan (utils/studyCalendar) from today to their exam:
 * Bac / 9e on the MENFP dates, pré-fac on the Université visée's concours
 * date when published (data/schoolExamDates), else a rolling 8 weeks. Built
 * from today on every open, so missed days shift the plan forward instead of
 * piling up. The done days and the last real mock per subject are kept per
 * account in AsyncStorage (edlight:calendar:<uid|guest>), so mock spacing
 * survives a re-plan.
 *
 * Also keeps the plan's local reminders in step (services/notificationService
 * syncPlanReminders: today's item at the student's hour, silent once done,
 * mock eve, J-100 / J-30 / J-7) and, after the first finished session, offers
 * the notification permission once.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import useStore from '../contexts/store';
import { EXAM_START_DATES, readinessExamForGrade } from '../utils/examReadiness';
import {
  generateCalendar, planAnchor, daysBetween, weekStrip, weekProgress, planWeekNumber, type CalendarItem,
} from '../utils/studyCalendar';
import { localDateKey } from '../utils/dailyPractice';
import { subjectDisplayName } from '../utils/examUtils';
import { schoolExamDate } from '../data/schoolExamDates';
import { syncPlanReminders, maybeAskAfterFirstSession, markPlanDayDone } from '../services/notificationService';
import { useDailyPractice } from './useDailyPractice';
import { useExamPreparation } from './useExamPreparation';

/** `start`: when the current plan began (date key) and for which target, for "Semaine N". */
type Saved = { done: Record<string, true>; lastMock: Record<string, string>; start?: { date: string; for: string } };
const keyOf = (uid: string | null) => `edlight:calendar:${uid || 'guest'}`;

/** Where an item opens, inside the Exams stack (screen + params). */
export type ExamsTarget =
  | { screen: 'ExamTake'; params: { level: string; examId: string; autostart: true; feedbackMode: 'immediate'; paperName: string } }
  | { screen: 'ExamBrowser'; params: { level: string; subject?: string; explicit: true } };

export function useStudyCalendar() {
  const uid = useStore((s) => s.user?.uid ?? null);
  const grade = useStore((s) => s.grade);
  const exam = readinessExamForGrade(grade);
  const daily = useDailyPractice();
  const prep = useExamPreparation(exam);
  const today = localDateKey();
  const [saved, setSaved] = useState<Saved>({ done: {}, lastMock: {} });
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setLoaded(false);
    AsyncStorage.getItem(keyOf(uid))
      .then((raw) => setSaved(raw ? { done: {}, lastMock: {}, ...JSON.parse(raw) } : { done: {}, lastMock: {} }))
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, [uid]);

  const persist = useCallback((next: Saved) => {
    setSaved(next);
    AsyncStorage.setItem(keyOf(uid), JSON.stringify(next)).catch(() => {});
  }, [uid]);

  const anchor = useMemo(() => planAnchor({
    exam, level: daily.level, targetSchool: daily.school, today, examDates: EXAM_START_DATES, schoolDate: schoolExamDate,
  }), [exam, daily.level, daily.school, today]);
  const daysLeft = anchor.date ? daysBetween(today, anchor.date) : null;

  // Subjects to rotate: the day's weak focus first, then the série core.
  const subjects = useMemo(
    () => [...daily.focus.weak, ...daily.core].filter((s, i, a) => a.indexOf(s) === i).slice(0, 6),
    [daily.focus.weak, daily.core],
  );
  const readySubjects = useMemo(() => Object.entries(daily.mockReady).filter(([, r]) => r.ready).map(([s]) => s), [daily.mockReady]);

  const items: CalendarItem[] = useMemo(() => generateCalendar({
    today,
    examDate: anchor.date,
    subjects,
    readySubjects,
    lastMock: saved.lastMock,
  }), [today, anchor.date, subjects, readySubjects, saved.lastMock]);

  const isDone = useCallback((date: string) => !!saved.done[date] || (date === today && !!daily.done), [saved.done, today, daily.done]);

  // Today's practice finished in the take flow → keep the mark (it outlives
  // the daily flag, so the week strip still shows it later).
  useEffect(() => {
    if (loaded && daily.done && !saved.done[today]) persist({ ...saved, done: { ...saved.done, [today]: true } });
  }, [loaded, daily.done, saved, today, persist]);

  /** Mark today (or a past day) "Fait", or undo. A mock day also records the subject's last mock. */
  const toggleDone = useCallback((item: CalendarItem) => {
    if (item.date > today) return;
    const done = { ...saved.done };
    const lastMock = { ...saved.lastMock };
    if (done[item.date]) delete done[item.date];
    else {
      done[item.date] = true;
      if (item.kind === 'mock' && item.subject) lastMock[item.subject] = item.date;
      markPlanDayDone(item.date).catch(() => {});
    }
    persist({ ...saved, done, lastMock });
  }, [saved, persist, today]);

  // The plan's start: recorded the first day it has items, restarted when the
  // target changes (another exam or Université visée). A rolling pré-fac plan
  // keeps its start although its end date moves every day.
  const planFor = `${anchor.kind}:${anchor.school ?? ''}`;
  useEffect(() => {
    if (!loaded || !items.length) return;
    if (saved.start?.for === planFor && saved.start.date <= today) return;
    persist({ ...saved, start: { date: today, for: planFor } });
  }, [loaded, items.length, saved, planFor, today, persist]);
  const weekNo = saved.start?.for === planFor ? planWeekNumber(saved.start.date, today) : null;

  const week = useMemo(() => weekStrip(items, today, isDone), [items, today, isDone]);
  const progress = useMemo(() => weekProgress(week), [week]);

  // Reminders follow the plan (deduplicated in the service).
  const doneKey = Object.keys(saved.done).sort().slice(-30).join(',');
  useEffect(() => {
    if (!loaded || !items.length) return;
    const names: Record<string, string> = {};
    for (const it of items.slice(0, 15)) if (it.subject) names[it.subject] = subjectDisplayName(it.subject);
    const doneDates = [...Object.keys(saved.done), ...(daily.done ? [today] : [])];
    syncPlanReminders({
      items: items.slice(0, 15),
      subjectNames: names,
      examKind: anchor.kind,
      examDate: anchor.date,
      schoolShort: anchor.school ?? null,
      doneDates: doneDates.filter((d, i, a) => a.indexOf(d) === i).sort().slice(-60),
      readiness: prep.overall ?? null,
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, items, doneKey, daily.done, anchor.kind, anchor.date, anchor.school, prep.overall, today]);

  // First finished session → the one-time notification offer.
  useEffect(() => {
    if (daily.done) maybeAskAfterFirstSession().catch(() => {});
  }, [daily.done]);

  /** Where an item opens: today's 10 questions, a subject's papers, or the série papers. */
  const targetFor = useCallback(async (item: CalendarItem | null, paperName: string): Promise<ExamsTarget | null> => {
    if (item?.kind === 'mock' && item.subject) return { screen: 'ExamBrowser', params: { level: daily.level, subject: item.subject, explicit: true } };
    if (item?.kind === 'bacBlanc') return { screen: 'ExamBrowser', params: { level: daily.level, explicit: true } };
    let target: ExamsTarget | null = null;
    await daily.start((examId, lvl) => {
      target = { screen: 'ExamTake', params: { level: lvl, examId, autostart: true, feedbackMode: 'immediate', paperName } };
    });
    return target;
  }, [daily]);

  return {
    exam, anchor, daysLeft, items, todayItem: items[0] ?? null, isDone, toggleDone, week, weekNo, progress, daily,
    readiness: prep.overall ?? null, targetFor,
  };
}
