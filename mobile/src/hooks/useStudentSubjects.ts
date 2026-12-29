/**
 * The student's subjects, live (utils/studentSubjects): the class courses,
 * the filière's Bac bank (NS IV with a Bac série) and the diagnostic's weak
 * chapters, in the one order. Accueil, Cours and Examens all read this, so
 * the same subjects appear in the same order on every tab.
 *
 *   const { subjects, classLevel, bacOn, loading } = useStudentSubjects();
 *
 * `subjects` is [] until the courses load (`loading` true meanwhile); the Bac
 * subjects join as soon as the catalogue index is read.
 */
import { useMemo } from 'react';
import useStore from '../contexts/store';
import { useCourses } from './useData';
import { useSkills } from '../services/skillStore';
import { TRACK_LEVEL } from '../config/trackConfig';
import { normalizeSubject } from '../utils/examUtils';
import { workCountBySubject, useDiagnosticSummary } from '../utils/diagnosticSummary';
import { useBacSubjectCounts } from '../components/courses/auBacSubjects';
import { classLevelOf, studentSubjects, type StudentSubject } from '../utils/studentSubjects';

export type StudentSubjectsState = {
  subjects: StudentSubject[];
  /** The class whose courses are the student's ("NSIV"), null with no open course. */
  classLevel: string | null;
  /** The Bac filière when its bank feeds the list (NS IV + a Bac série), else null. */
  bacTrack: string | null;
  bacOn: boolean;
  loading: boolean;
};

export function useStudentSubjects(): StudentSubjectsState {
  const grade = useStore((s) => s.grade);
  const track = useStore((s) => s.track);
  const uid = useStore((s) => s.user?.uid ?? null);
  const { data: courses, isLoading } = useCourses();
  const classLevel = useMemo(() => classLevelOf(grade, courses as any[]), [grade, courses]);
  const bacTrack = track && (TRACK_LEVEL as Record<string, string>)[track] === 'baccalaureat' ? track : null;
  const bacOn = classLevel === 'NSIV' && !!bacTrack;
  const bacCounts = useBacSubjectCounts(bacTrack, bacOn);
  const skills = useSkills(uid);
  const diag = useDiagnosticSummary();
  const weak = useMemo(() => workCountBySubject(diag.summary, skills, normalizeSubject), [diag.summary, skills]);
  const subjects = useMemo(
    () => studentSubjects({ courses: courses as any[], classLevel, track: bacTrack, bacCounts: bacOn ? bacCounts : null, weakBySubject: weak }),
    [courses, classLevel, bacTrack, bacOn, bacCounts, weak],
  );
  return { subjects, classLevel, bacTrack, bacOn, loading: !courses && isLoading };
}
