/* The live figures the public pages quote (Home, À propos): one source, so
   the two pages never disagree. */
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { normalizeExamCatalog } from '../utils/examCatalog';

export function useStudentsTotal(): number {
  const { data } = useQuery({
    queryKey: ['home', 'studentsTotal'],
    staleTime: 30 * 60 * 1000,
    queryFn: async () => {
      const [{ doc, getDoc }, { db }] = await Promise.all([import('firebase/firestore'), import('../services/firebase')]);
      const snap = await getDoc(doc(db, 'siteStats', 'public'));
      const n = Number(snap.exists() ? snap.data().students_total : 0);
      return Number.isFinite(n) && n > 0 ? n : 0;
    },
  });
  return data || 0;
}

export function useExamTotals() {
  const q = useQuery({
    queryKey: ['exam-catalog-index'],
    queryFn: async () => {
      const res = await fetch('/exam_catalog_index.json');
      if (!res.ok) throw new Error('catalog index unavailable');
      return normalizeExamCatalog(await res.json());
    },
    staleTime: Infinity,
  });
  return useMemo(() => {
    if (!q.data) return { papers: 0, questions: 0 };
    // The marketing counts: every visible paper of the index, and the sum of
    // their questions — computed at runtime, never written into the page.
    const visible = (q.data as any[]).filter((e) => e && !e.hidden);
    const questions = visible.reduce((n, e) => n + (Number(e._questionCount) || 0), 0);
    return { papers: visible.length, questions };
  }, [q.data]);
}
