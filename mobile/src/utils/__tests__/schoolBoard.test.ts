import { schoolBoardRace, topWithNeighbours, searchSchools } from '../schoolBoard';
import type { GroupRanking } from '../../../../shared/leaderboardAgg';

/** A school with `n` players of `xp` each (topMembers as the server sends them). */
const school = (label: string, n: number, xp: number): GroupRanking => ({
  key: label.toLowerCase(), label, totalXp: n * xp, members: n, avgXp: xp, rank: 0,
  topMembers: Array.from({ length: Math.min(n, 50) }, (_, i) => ({ uid: `${label}-${i}`, displayName: 'x', xp })),
});
/** s1 … sN, five players each, s1 best. */
const many = (n: number) => Array.from({ length: n }, (_, i) => school(`s${i + 1}`, 5, 1000 - i * 10));
const keys = (r: { key: string }[]) => r.map((s) => s.key);
const none = () => [] as GroupRanking[];

describe('schoolBoardRace', () => {
  it('ranks on the best five, schools with five players first', () => {
    const { race, partial } = schoolBoardRace([school('big', 20, 100), school('solo', 1, 9000), school('strong', 5, 200)], none);
    expect(partial).toBe(false);
    expect(keys(race)).toEqual(['strong', 'big', 'solo']);
    expect(race.map((s) => [s.place, s.teamXp])).toEqual([[1, 1000], [2, 500], [3, 9000]]);
  });

  it('never ranks from totals-only groups (closed week): uses the fallback', () => {
    const emptied = many(3).map((g) => ({ ...g, topMembers: [] }));
    const { race, partial } = schoolBoardRace(emptied, () => [school('local', 2, 50)]);
    expect(partial).toBe(true);
    expect(keys(race)).toEqual(['local']);
    expect(race[0].teamXp).toBe(100);
  });
});

describe('topWithNeighbours', () => {
  const { race } = schoolBoardRace(many(20), none);

  it('is only the top ten when the viewer is inside it or has no school', () => {
    for (const mine of ['s1', 's10', null, 'unknown']) {
      const r = topWithNeighbours(race, mine);
      expect(r.top).toHaveLength(10);
      expect(r.around).toEqual([]);
      expect(r.gap).toBe(false);
    }
  });

  it('adds the viewer with the school above and below', () => {
    const r = topWithNeighbours(race, 'S15');
    expect(keys(r.around)).toEqual(['s14', 's15', 's16']);
    expect(r.gap).toBe(true);
  });

  it('does not repeat a top-ten school for places 11 and 12', () => {
    expect(keys(topWithNeighbours(race, 's11').around)).toEqual(['s11', 's12']);
    const twelve = topWithNeighbours(race, 's12');
    expect(keys(twelve.around)).toEqual(['s11', 's12', 's13']);
    expect(twelve.gap).toBe(false);
  });

  it('stops at the last school', () => {
    expect(keys(topWithNeighbours(race, 's20').around)).toEqual(['s19', 's20']);
  });
});

describe('searchSchools', () => {
  const { race } = schoolBoardRace(
    [...many(12), { ...school('lycée saint louis', 1, 5), key: 'lycee saint louis', label: 'Lycée Saint-Louis' }],
    none,
  );

  it('ignores accents, case and hyphens, and keeps the real place', () => {
    for (const q of ['lycee', 'LYCÉE saint-louis', 'louis lyc']) {
      expect(searchSchools(race, q).map((s) => [s.label, s.place])).toEqual([['Lycée Saint-Louis', 13]]);
    }
  });

  it('returns nothing for a blank or unknown query', () => {
    expect(searchSchools(race, '  ')).toEqual([]);
    expect(searchSchools(race, 'zzz')).toEqual([]);
  });
});
