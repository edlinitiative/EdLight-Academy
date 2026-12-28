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
import { chaptersOfQuestion } from '../data/questionChapters';
import { useDailyPractice } from './useDailyPractice';

type T = (fr: string, ht: string) => string;

/** Subjects of a built daily (its `subject` "A, B, C"), lead first; [] when not a daily. */
export function builtDailySubjects(paper: any): string[] {
  if (!paper || !paper.daily) return [];
  const list = String(paper.subject ?? '').split(',').map((s) => normalizeSubject(s.trim())).filter(Boolean);
  const lead = paper.lead ? normalizeSubject(String(paper.lead)) : list[0];
  return Array.from(new Set([lead, ...list].filter(Boolean)));
}

/** MB4 (2): the chapters a built daily's questions are tagged with (first tag of each), in order; [] when not a daily. */
export function builtDailyChapters(paper: any): string[] {
  if (!paper || !paper.daily) return [];
  const out: string[] = [];
  for (const sec of paper.sections ?? []) {
    for (const q of sec?.questions ?? []) {
      const src = q?._source?.exam_id;
      for (const id of chaptersOfQuestion(q, src ? { examId: String(src) } : undefined).slice(0, 1)) if (id && !out.includes(id)) out.push(id);
    }
  }
  return out;
}

/**
 * `leadIn`: today's plan subject (null when today is not a practice day).
 * `daily`: the screen's useDailyPractice() result when it has one (else read here).
 */
export function useDailyMix(leadIn: string | null | undefined, daily?: { examId: string; core: string[]; todayCount?: number }):
  { subjects: string[]; chapterIds: string[]; built: boolean; label: (t: T, nameOf?: (s: string) => string) => string } {
  const own = useDailyPractice();
  const d = daily ?? own;
  const input = { lead: leadIn, examId: d.examId, available: d.core, count: d.todayCount };
  const uid = useStore((s) => s.user?.uid ?? null);
  const skills = useSkills(uid);
  const [built, setBuilt] = useState<string[]>([]);
  const [builtChapters, setBuiltChapters] = useState<string[]>([]);
  const read = useCallback(() => {
    let live = true;
    fetchSingleExam(input.examId)
      .then((p) => { if (live) { setBuilt(builtDailySubjects(p)); setBuiltChapters(builtDailyChapters(p)); } })
      .catch(() => { if (live) { setBuilt([]); setBuiltChapters([]); } });
    return () => { live = false; };
  }, [input.examId]);
  useEffect(read, [read]);
  useFocusEffect(useCallback(() => read(), [read]));

  const lead = input.lead ? normalizeSubject(input.lead) : null;
  const availableKey = input.available.join('|');
  const planned = useMemo(() => {
    if (!lead) return { subjects: [] as string[], chapterIds: [] as string[] };
    const plan = dailySkillPlan({ skills, lead, available: input.available, normalize: (s) => normalizeSubject(s), count: input.count });
    const targets = [...plan.check, ...plan.weak, ...plan.near, ...plan.maintenance];
    return {
      subjects: Array.from(new Set([lead, ...targets.map((t) => t.subject)])),
      chapterIds: Array.from(new Set(targets.map((t) => t.chapterId).filter((x): x is string => !!x))),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lead, skills, availableKey, input.count]);
  // A built paper for another lead (the plan changed) is not today's mix.
  const useBuilt = built.length > 0 && (!lead || built[0] === lead);
  const subjects = useBuilt ? built : planned.subjects;
  const chapterIds = useBuilt ? builtChapters : planned.chapterIds;
  const label = useCallback((t: T, nameOf?: (s: string) => string) => dailyMixLabel(lead ?? subjects[0], subjects, t, nameOf), [lead, subjects]);
  return { subjects, chapterIds, built: useBuilt, label };
}
