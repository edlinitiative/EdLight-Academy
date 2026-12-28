/**
 * Pré-fac: the first day of each school's entrance concours, keyed by the
 * canonical school key of utils/examSchools (the Profil "Université visée",
 * users.target_school). ISO local date, or null while the school has not
 * published its 2027 date: the plan then runs a rolling 8 weeks.
 *
 * Real dates only: fill a line from the school's official notice, never an
 * estimate. A date already past is ignored (rolling 8 weeks again).
 */
export const SCHOOL_EXAM_DATES: Record<string, string | null> = {
  FMP: null,
  FO: null,
  INAGHEI: null,
  FE: null,
  FDSE: null,
  FASCH: null,
  FLA: null,
  FDS: null,
  CHCL: null,
  CTPEA: null,
  ENST: null,
  ESIH: null,
  UNIQ: null,
  ENS: null,
  MSPP: null,
  PREFAC: null,
  UEH: null,
};

/** The school's concours date when known and still ahead of `today` ("2026-12-28"). */
export function schoolExamDate(
  key: string | null | undefined,
  today: string,
  table: Record<string, string | null> = SCHOOL_EXAM_DATES,
): string | null {
  if (!key) return null;
  const iso = table[key];
  return iso && iso > today ? iso : null;
}
