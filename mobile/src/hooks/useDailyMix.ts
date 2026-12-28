/**
 * MB2 (5): what today's daily really mixes ("Économie + 2 matières"), for the
 * Home hero and Mon Bac's today line. Today's built paper when it exists (its
 * real subjects, utils/dailyPractice buildDailyExam `subject`), else the
 * subjects the day's plan targets (dailySkillPlan: the lead's weak chapters,
 * near-mastery and maintenance chapters of other subjects).
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import useStore from '../contexts/store';
import { useSkills } from '../services/skillStore';
import { fetchSingleExam } from '../utils/examCatalog';
import { normalizeSubject } from '../utils/examUtils';
import { dailySkillPlan } from '../utils/dailyPractice';
import { dailyMixLabel } from '../utils/today';
import { useDailyPractice } from './useDailyPractice';

type T = (fr: string, ht: string) => string;

/** Subjects of a built daily (its `subject` "A, B, C"), lead first; [] when not a daily. */
export function builtDailySubjects(paper: any): string[] {
  if (!paper || !paper.daily) return [];
  const list = String(paper.subject ?? '').split(',').map((s) => normalizeSubject(s.trim())).filter(Boolean);
  const lead = paper.lead ? normalizeSubject(String(paper.lead)) : list[0];
  return Array.from(new Set([lead, ...list].filter(Boolean)));
}

/**
 * `leadIn`: today's plan subject (null when today is not a practice day).
 * `daily`: the screen's useDailyPractice() result when it has one (else read here).
 */
export function useDailyMix(leadIn: string | null | undefined, daily?: { examId: string; core: string[]; todayCount?: number }):
  { subjects: string[]; built: boolean; label: (t: T, nameOf?: (s: string) => string) => string } {
  const own = useDailyPractice();
  const d = daily ?? own;
  const input = { lead: leadIn, examId: d.examId, available: d.core, count: d.todayCount };
  const uid = useStore((s) => s.user?.uid ?? null);
  const skills = useSkills(uid);
  const [built, setBuilt] = useState<string[]>([]);
  const read = useCallback(() => {
    let live = true;
    fetchSingleExam(input.examId).then((p) => { if (live) setBuilt(builtDailySubjects(p)); }).catch(() => { if (live) setBuilt([]); });
    return () => { live = false; };
  }, [input.examId]);
  useEffect(read, [read]);
  useFocusEffect(useCallback(() => read(), [read]));

  const lead = input.lead ? normalizeSubject(input.lead) : null;
  const availableKey = input.available.join('|');
  const planned = useMemo(() => {
    if (!lead) return [];
    const plan = dailySkillPlan({ skills, lead, available: input.available, normalize: (s) => normalizeSubject(s), count: input.count });
    return Array.from(new Set([lead, ...[...plan.check, ...plan.weak, ...plan.near, ...plan.maintenance].map((t) => t.subject)]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lead, skills, availableKey, input.count]);
  // A built paper for another lead (the plan changed) is not today's mix.
  const useBuilt = built.length > 0 && (!lead || built[0] === lead);
  const subjects = useBuilt ? built : planned;
  const label = useCallback((t: T, nameOf?: (s: string) => string) => dailyMixLabel(lead ?? subjects[0], subjects, t, nameOf), [lead, subjects]);
  return { subjects, built: useBuilt, label };
}
