/**
 * "Chapitres maîtrisés N / M" with the R12 denominator (utils/masteryScope):
 * the filière's tagged Bac chapters plus the class's course chapters in
 * those subjects, the same scope as Examens readiness. For Profil (W2) and
 * Examens (W3).
 *
 *   const { scope, mastered, total, ready } = useMasteryScope();
 *
 * `ready` is false until the catalog index has been read (until then the
 * scope is the class's course chapters, as before R12).
 */
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import useStore from '../contexts/store';
import { fetchCatalogIndex } from '../utils/examCatalog';
import { examLandingLevel } from '../config/trackConfig';
import { chapterIndexOf } from '../utils/skillProgress';
import { masteryScope, masteredInScope } from '../utils/masteryScope';
import { GRADE_TO_LEVEL } from '../components/journey/home/homeJourney';
import { useSkills } from '../services/skillStore';
import { useCourses } from './useData';

const LEVEL_OF_EXAM: Record<string, string> = { baccalaureat: 'terminale', '9eme_af': '9e', universite: 'university' };

export function useMasteryScope() {
  const uid = useStore((s) => s.user?.uid ?? null);
  const grade = useStore((s) => s.grade);
  const track = useStore((s) => s.track);
  const { data: index } = useQuery({ queryKey: ['exam-catalog-index-raw'], queryFn: fetchCatalogIndex, staleTime: Infinity });
  const { data: courses } = useCourses();
  const skills = useSkills(uid);
  const level = LEVEL_OF_EXAM[examLandingLevel(grade) ?? 'baccalaureat'] ?? 'terminale';
  const courseLevel = grade ? GRADE_TO_LEVEL[grade] ?? null : null;
  const chapterIndex = useMemo(() => chapterIndexOf(courses as any[]), [courses]);
  const scope = useMemo(
    () => masteryScope(track, level, { index, chapterIndex, courseLevel }),
    [track, level, index, chapterIndex, courseLevel],
  );
  const counts = useMemo(() => masteredInScope(skills, scope), [skills, scope]);
  return { scope, ...counts, ready: Array.isArray(index) && index.length > 0 };
}
