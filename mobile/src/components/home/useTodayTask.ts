/**
 * useTodayTask (P4-R4, ONE today): useToday + the task's name and verb
 * (accueil todayTaskOf). Accueil (row + bar) and Examens (Cette semaine's
 * today line) read this, so they name the same task and open it with the
 * same `start` (useToday.start → cal.targetFor for a plan day).
 *
 *   const cal = useStudyCalendar();
 *   const { task, start, busy, today } = useTodayTask(cal, { is9e });
 *   task?.title / task?.meta / task?.verb / task?.done
 *   start(navigation, { inExamsStack })   // Examens: true, Accueil: false
 */
import useStore from '../../contexts/store';
import { useToday } from '../../hooks/useToday';
import type { useStudyCalendar } from '../../hooks/useStudyCalendar';
import { subjectDisplayName } from '../../utils/examUtils';
import { todayTaskOf, type TodayTask } from './accueil';

export function useTodayTask(cal: ReturnType<typeof useStudyCalendar>, opts?: { is9e?: boolean }) {
  const ht = useStore((s) => s.language) === 'ht';
  const t = (fr: string, h: string) => (ht ? h : fr);
  const today = useToday(cal);
  const task: TodayTask | null = todayTaskOf({ today: today.today, item: cal.todayItem, t, nameOf: subjectDisplayName, is9e: opts?.is9e });
  return { ...today, task };
}
