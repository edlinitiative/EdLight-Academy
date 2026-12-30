import type { SchoolStatsDoc } from '../../../shared/schoolStats';

/** Dev preview only (edlight://ecole?preview=1): obviously sample numbers, never shipped data. */
export function previewSchoolStats(): SchoolStatsDoc {
  return {
    // Internally consistent (R7): the classes add up to at most the actives; Bac = the NS IV bar.
    v: 1, key: 'exemple', label: 'École exemple', weekId: 'preview', updatedAt: 0, minN: 5, activeThisWeek: 31, xpWeek: 12_480,
    byClass: { '9e': 5, NS2: 6, NS3: 8, NS4: 11 }, bacPrep: 11,
    topSubjects: [{ subject: 'MATH', students: 14 }, { subject: 'PHYS', students: 9 }, { subject: 'CHEM', students: 6 }],
    topGames: [{ game: 'calcul', players: 12 }, { game: 'memoire', players: 8 }],
    popularTournaments: [{ id: 'demo', title: 'Tournoi exemple', players: 7 }],
    regional: { department: 'Ouest', departmentId: 'ouest', rank: 3, of: 12, activeInDepartment: 140 },
    topStudents: [
      { tag: 'p1', alias: 'Exemple A.', xpWeek: 1240, records: 2, streak: 6 },
      { tag: 'p2', alias: 'Exemple B.', xpWeek: 980, records: 0, streak: 4 },
      { tag: 'p3', alias: 'Exemple C.', xpWeek: 610, records: 1, streak: 0 },
    ],
  };
}

