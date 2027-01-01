/**
 * The full École board: pure ranking, selection and search.
 *
 * Schools are ranked by `schoolRace` (best five, schools with five players
 * first, every school has a place), the rule the web and the Arène card use.
 */
import { normalizeName, schoolRace, teamStandingFor, type GroupRanking, type RaceStanding } from '../../../shared/leaderboardAgg';
import { displaySchoolName } from '../components/arena/schoolName';

export const SCHOOL_BOARD_TOP = 10;

/**
 * The groups to score. The score needs members' XP, so groups without
 * `topMembers` (the server empties them for closed weeks) can never be ranked
 * from: that would put every school at 0. When the server has nothing
 * scorable, `fallback` (aggregated from the fetched entries) is used and the
 * board is `partial`: it only knows the top students, so player counts and
 * search must not be offered.
 */
export function schoolBoardRace(
  server: GroupRanking[],
  fallback: () => GroupRanking[],
): { race: RaceStanding[]; partial: boolean } {
  const scorable = server.filter((g) => g.topMembers?.length > 0);
  return scorable.length
    ? { race: schoolRace(scorable), partial: false }
    : { race: schoolRace(fallback()), partial: true };
}

/**
 * The top schools, plus the viewer's school with the one just above and just
 * below when it is outside them. `around` never repeats a school from `top`;
 * `gap` says whether places are skipped between the two lists.
 */
export function topWithNeighbours(
  race: RaceStanding[],
  school: string | null | undefined,
  size = SCHOOL_BOARD_TOP,
): { top: RaceStanding[]; around: RaceStanding[]; gap: boolean } {
  const top = race.slice(0, size);
  const mine = teamStandingFor(race, school) as RaceStanding | null;
  if (!mine || mine.place <= size) return { top, around: [], gap: false };
  const at = mine.place - 1;
  const around = race.slice(Math.max(size, at - 1), at + 2);
  return { top, around, gap: around[0].place > size + 1 };
}

/**
 * Schools whose name holds every typed word (accents, case, hyphens and
 * apostrophes ignored), in race order, so each keeps its real place.
 */
export function searchSchools(race: RaceStanding[], query: string): RaceStanding[] {
  const words = normalizeName(query).split(' ').filter(Boolean);
  if (!words.length) return [];
  return race.filter((s) => {
    const name = `${s.key} ${normalizeName(displaySchoolName(s.label))}`;
    return words.every((w) => name.includes(w));
  });
}
