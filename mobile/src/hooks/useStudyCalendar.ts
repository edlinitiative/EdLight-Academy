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
  generateCalendar, planAnchor, daysBetween, weekStrip, weekProgress, planWeekNumber, mondayOf, bacBlancDayDone, type CalendarItem,
} from '../utils/studyCalendar';
import { readLocalSessions, subscribeBacBlanc } from '../services/bacBlancStore';
import { localDateKey } from '../utils/dailyPractice';
import { planNextKey } from '../utils/sessionSummary';
import { subjectDisplayName } from '../utils/examUtils';
import { schoolExamDate } from '../data/schoolExamDates';
import { syncPlanReminders, markPlanDayDone } from '../services/notificationService';
import { useDailyPractice } from './useDailyPractice';
import { useExamPreparation } from './useExamPreparation';

/**
 * `start`: when the current plan began (date key) and for which target, for "Semaine N".
 * `rotation`: the week's subject order, frozen on its first open (Monday key),
 * so the agenda reads the same all week. `basis` 'default' (no data yet) is
 * replaced as soon as the student has data.
 */
type Rotation = { week: string; for: string; subjects: string[]; basis: 'data' | 'default' };
type Saved = { done: Record<string, true>; lastMock: Record<string, string>; start?: { date: string; for: string }; rotation?: Rotation };
const keyOf = (uid: string | null) => `edlight:calendar:${uid || 'guest'}`;

/** Where an item opens, inside the Exams stack (screen + params). */
export type ExamsTarget =
  | { screen: 'ExamTake'; params: { level: string; examId: string; autostart: true; feedbackMode: 'immediate'; paperName: string } }
  | { screen: 'ExamBrowser'; params: { level: string; subject?: string; explicit: true } }
  /** Mon Bac phase 2: a Bac blanc day opens the Bac blanc hub. */
  | { screen: 'BacBlanc'; params: undefined };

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

  // Subjects to rotate: weakness × coefficient (daily.ranked), frozen for the
  // week so the plan doesn't reshuffle from one day to the next.
  const planFor = `${anchor.kind}:${anchor.school ?? ''}`;
  const week = mondayOf(today);
  const computed = useMemo(() => daily.ranked.slice(0, 6), [daily.ranked]);
  const basis: Rotation['basis'] = daily.hasData ? 'data' : 'default';
  const frozen = saved.rotation;
  const keepFrozen = !!frozen && frozen.week === week && frozen.for === planFor
    && (frozen.basis === 'data' || basis === 'default')
    && frozen.subjects.some((s) => daily.core.includes(s));
  const subjects = useMemo(
    () => (keepFrozen ? frozen!.subjects.filter((s) => daily.core.includes(s)) : computed),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [keepFrozen, frozen?.subjects.join('|'), computed, daily.core],
  );
  const readySubjects = useMemo(() => Object.entries(daily.mockReady).filter(([, r]) => r.ready).map(([s]) => s), [daily.mockReady]);

  const items: CalendarItem[] = useMemo(() => generateCalendar({
    today,
    examDate: anchor.date,
    subjects,
    readySubjects,
    lastMock: saved.lastMock,
    dailyQuestions: daily.count,
    dailyMinutes: daily.minutes,
  }), [today, anchor.date, subjects, readySubjects, saved.lastMock, daily.count, daily.minutes]);

  // Freeze this week's order the first time it can be computed.
  useEffect(() => {
    if (!loaded || keepFrozen || !computed.length) return;
    persist({ ...saved, rotation: { week, for: planFor, subjects: computed, basis } });
  }, [loaded, keepFrozen, computed, saved, week, planFor, basis, persist]);

  // Tomorrow's item, kept on the phone for the session result's "Demain :"
  // line (utils/sessionSummary tomorrowLine), which ExamTake builds without
  // this hook. Written only when it changes.
  const nextDay = useMemo(() => {
    const [y, m, d] = today.split('-').map(Number);
    const date = localDateKey(new Date(y, m - 1, d + 1));
    return items.find((c) => c.date === date) ?? null;
  }, [items, today]);
  useEffect(() => {
    if (!loaded) return;
    AsyncStorage.setItem(planNextKey(uid), JSON.stringify(nextDay)).catch(() => {});
  }, [loaded, uid, nextDay?.date, nextDay?.kind, nextDay?.subject]); // eslint-disable-line react-hooks/exhaustive-deps

  // Bac blanc days are done once a session starts on or after them (no "Marquer fait").
  const [bbStarts, setBbStarts] = useState<number[]>([]);
  useEffect(() => {
    let live = true;
    readLocalSessions(uid).then((list) => { if (live) setBbStarts(list.map((x) => x.createdAtMs)); }).catch(() => {});
    const off = subscribeBacBlanc((owner, list) => { if ((owner ?? null) === (uid ?? null)) setBbStarts(list.map((x) => x.createdAtMs)); });
    return () => { live = false; off(); };
  }, [uid]);
  const bbDates = useMemo(() => new Set(items.filter((c) => c.kind === 'bacBlanc').map((c) => c.date)), [items]);
  const isDone = useCallback(
    (date: string) => !!saved.done[date] || (date === today && !!daily.done) || (bbDates.has(date) && date <= today && bacBlancDayDone(date, bbStarts)),
    [saved.done, today, daily.done, bbDates, bbStarts],
  );

  // Today's practice finished in the take flow → keep the mark (it outlives
  // the daily flag, so the week strip still shows it later).
  useEffect(() => {
    if (loaded && daily.done && !saved.done[today]) persist({ ...saved, done: { ...saved.done, [today]: true } });
  }, [loaded, daily.done, saved, today, persist]);

  /**
   * "Marquer fait" for a mock / Bac blanc day (sat on paper), or undo. Practice
   * days are done only by finishing the day's questions (daily.done). A mock
   * day also records the subject's last mock.
   */
  const toggleDone = useCallback((item: CalendarItem) => {
    if (item.date > today || (item.kind !== 'mock' && item.kind !== 'bacBlanc')) return;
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
  useEffect(() => {
    if (!loaded || !items.length) return;
    if (saved.start?.for === planFor && saved.start.date <= today) return;
    persist({ ...saved, start: { date: today, for: planFor } });
  }, [loaded, items.length, saved, planFor, today, persist]);
  const weekNo = saved.start?.for === planFor ? planWeekNumber(saved.start.date, today) : null;

  const weekDays = useMemo(() => weekStrip(items, today, isDone), [items, today, isDone]);
  const progress = useMemo(() => weekProgress(weekDays), [weekDays]);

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
    // The notification ask happens on Home focus (DashboardScreen), never over a results screen.
  }, [daily.done]);

  // Today's 10 questions are built around today's planned subject, so the
  // label ("Physique · 10 questions") is what opens. Every entry point that
  // starts the daily through this hook (Home, Examens, Mon plan) gets it.
  const todayItem = items[0] ?? null;
  const todaySubject = todayItem?.kind === 'practice' ? todayItem.subject ?? null : null;
  const dailyStart = daily.start;
  const start = useCallback(
    (open: (examId: string, level: any) => void) => dailyStart(open, { subject: todaySubject }),
    [dailyStart, todaySubject],
  );
  const dailyForPlan = useMemo(() => ({ ...daily, start }), [daily, start]);

  /** Where an item opens: today's 10 questions, a subject's papers, or the série papers. */
  const targetFor = useCallback(async (item: CalendarItem | null, paperName: string): Promise<ExamsTarget | null> => {
    if (item?.kind === 'mock' && item.subject) return { screen: 'ExamBrowser', params: { level: daily.level, subject: item.subject, explicit: true } };
    if (item?.kind === 'bacBlanc') return { screen: 'BacBlanc', params: undefined };
    let target: ExamsTarget | null = null;
    await start((examId, lvl) => {
      target = { screen: 'ExamTake', params: { level: lvl, examId, autostart: true, feedbackMode: 'immediate', paperName } };
    });
    return target;
  }, [daily.level, start]);

  return {
    exam, anchor, daysLeft, items, todayItem, isDone, toggleDone, week: weekDays, weekNo, progress, daily: dailyForPlan,
    readiness: prep.overall ?? null, targetFor,
    // Home's Monday recap (components/home/weekRecap): the done marks and the current plan's start.
    doneDates: saved.done, planStart: saved.start?.for === planFor ? saved.start.date : null,
  };
}
