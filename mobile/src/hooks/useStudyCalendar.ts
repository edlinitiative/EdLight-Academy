/**
 * The student's calendar (utils/studyCalendar) from today to their exam, with
 * the days they marked or completed. Built from today on every open, so
 * missed days shift the plan forward instead of piling up. The done days and
 * the last real mock per subject are kept per account in AsyncStorage
 * (edlight:calendar:<uid|guest>), so mock spacing survives a re-plan.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import useStore from '../contexts/store';
import { EXAM_START_DATES, readinessExamForGrade } from '../utils/examReadiness';
import { generateCalendar, type CalendarItem } from '../utils/studyCalendar';
import { localDateKey } from '../utils/dailyPractice';
import { useDailyPractice } from './useDailyPractice';

type Saved = { done: Record<string, true>; lastMock: Record<string, string> };
const keyOf = (uid: string | null) => `edlight:calendar:${uid || 'guest'}`;

export function useStudyCalendar() {
  const uid = useStore((s) => s.user?.uid ?? null);
  const grade = useStore((s) => s.grade);
  const exam = readinessExamForGrade(grade);
  const daily = useDailyPractice();
  const today = localDateKey();
  const [saved, setSaved] = useState<Saved>({ done: {}, lastMock: {} });

  useEffect(() => {
    AsyncStorage.getItem(keyOf(uid)).then((raw) => { if (raw) setSaved({ done: {}, lastMock: {}, ...JSON.parse(raw) }); }).catch(() => {});
  }, [uid]);

  const persist = useCallback((next: Saved) => {
    setSaved(next);
    AsyncStorage.setItem(keyOf(uid), JSON.stringify(next)).catch(() => {});
  }, [uid]);

  // Subjects to rotate: the day's weak focus first, then the série core.
  const subjects = useMemo(
    () => [...daily.focus.weak, ...daily.core].filter((s, i, a) => a.indexOf(s) === i).slice(0, 6),
    [daily.focus.weak, daily.core],
  );
  const readySubjects = useMemo(() => Object.entries(daily.mockReady).filter(([, r]) => r.ready).map(([s]) => s), [daily.mockReady]);

  const items: CalendarItem[] = useMemo(() => generateCalendar({
    today,
    examDate: exam ? EXAM_START_DATES[exam] : null,
    subjects,
    readySubjects,
    lastMock: saved.lastMock,
  }), [today, exam, subjects, readySubjects, saved.lastMock]);

  const isDone = useCallback((date: string) => !!saved.done[date] || (date === today && !!daily.done), [saved.done, today, daily.done]);

  /** Mark a day "Fait" (or undo). A mock day also records the subject's last mock. */
  const toggleDone = useCallback((item: CalendarItem) => {
    const done = { ...saved.done };
    const lastMock = { ...saved.lastMock };
    if (done[item.date]) delete done[item.date];
    else {
      done[item.date] = true;
      if (item.kind === 'mock' && item.subject) lastMock[item.subject] = item.date;
    }
    persist({ done, lastMock });
  }, [saved, persist]);

  return { exam, items, todayItem: items[0] ?? null, isDone, toggleDone, daily };
}
