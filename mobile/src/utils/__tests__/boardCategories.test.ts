/** Classements categories (R6 item 5): real data only, hidden when empty. */
import { buildBoardCategories, progressRows, localRows, recordRows, departmentRows, newcomerRows, CATEGORY_TIER } from '../boardCategories';

const e = (id: string, xp: number, extra: Record<string, unknown> = {}) => ({ id, displayName: `Élève ${id}`, xp, ...extra });

describe('progressRows', () => {
  it('ranks gains against last week, skipping students whose last week is unknown', () => {
    const thisWeek = [e('a', 500), e('b', 400), e('c', 300)];
    const lastWeek = [e('a', 450), e('b', 100)];
    // last week list is full (fetchSize 2): c is unknown, not counted as a +300 gain.
    const rows = progressRows({ thisWeek, lastWeek, fetchSize: 2, myUid: 'a' });
    expect(rows.map((r) => [r.key, r.value])).toEqual([['b', 300], ['a', 50]]);
    expect(rows[1].isMe).toBe(true);
  });
  it('treats absence as 0 when last week list is complete', () => {
    const rows = progressRows({ thisWeek: [e('c', 300)], lastWeek: [e('a', 10)], fetchSize: 100, myUid: null });
    expect(rows[0]).toEqual(expect.objectContaining({ key: 'c', value: 300, signed: true }));
  });
  it('never shows hidden or alias-less entries', () => {
    const rows = progressRows({ thisWeek: [e('h', 300, { hidden: true }), { id: 'x', displayName: '.', xp: 200 }], lastWeek: [], fetchSize: 100, myUid: null });
    expect(rows).toEqual([]);
  });
});

it('localRows filters by normalized school', () => {
  const rows = localRows([e('a', 50, { school: 'Collège Dominique-Savio' }), e('b', 90, { school: 'college dominique savio' }), e('c', 99, { school: 'Autre' })], 'school', 'Collège Dominique Savio', 'a');
  expect(rows.map((r) => r.key)).toEqual(['b', 'a']);
  expect(rows[1]).toEqual(expect.objectContaining({ place: 2, isMe: true }));
});

it('recordRows follows the games order and skips empty records', () => {
  const rows = recordRows({ memoire: { score: 44, displayName: 'Ana P.', uid: 'u1' }, calcul: { score: 0, displayName: 'X', uid: 'u2' }, suites: { score: 12, displayName: 'Ted J.', uid: 'me' } }, ['calcul', 'memoire', 'suites'], 'me');
  expect(rows.map((r) => r.gameId)).toEqual(['memoire', 'suites']);
  expect(rows[1].isMe).toBe(true);
});

it('newcomerRows lists only players absent from a COMPLETE last week', () => {
  const thisWeek = [e('a', 90), e('b', 70), e('c', 40)];
  expect(newcomerRows({ thisWeek, lastWeek: [e('a', 10)], fetchSize: 100, myUid: 'c' }).map((r) => [r.key, r.place, r.isMe])).toEqual([['b', 1, false], ['c', 2, true]]);
  // A full (possibly truncated) last-week list proves nothing: none.
  expect(newcomerRows({ thisWeek, lastWeek: [e('a', 10)], fetchSize: 1, myUid: null })).toEqual([]);
  // No last week at all: nothing to compare against.
  expect(newcomerRows({ thisWeek, lastWeek: [], fetchSize: 100, myUid: null })).toEqual([]);
});

it('departmentRows ranks by total XP and marks mine', () => {
  const g = (key: string, label: string, totalXp: number) => ({ key, label, totalXp, members: 1, avgXp: totalXp, rank: 0, topMembers: [] });
  const rows = departmentRows([g('ouest', 'Ouest', 100), g('sud est', 'Sud-Est', 300)], 'Ouest');
  expect(rows.map((r) => [r.name, r.place, r.isMe])).toEqual([['Sud-Est', 1, false], ['Ouest', 2, true]]);
});

describe('buildBoardCategories', () => {
  it('leaves out categories without data, and a local board with only me', () => {
    const cats = buildBoardCategories({ myUid: 'a', thisWeek: [e('a', 10, { school: 'S', city: 'Jacmel' })], lastWeek: [], fetchSize: 100, records: {}, gameIds: [], departments: [], mySchool: 'S', myCity: 'Jacmel' });
    expect(cats.map((c) => c.key)).toEqual(['progress']);
  });
  it('gives a short progress board my own +0 row and a nudge when I am not on it', () => {
    const cats = buildBoardCategories({ myUid: 'me', thisWeek: [e('a', 50), e('me', 0)], lastWeek: [], fetchSize: 100, records: null, gameIds: [], departments: null });
    const p = cats.find((c) => c.key === 'progress')!;
    expect(p.nudge).toBe(true);
    expect(p.meRow).toEqual(expect.objectContaining({ isMe: true, value: 0, place: 0 }));
  });
  it('adds cities from the collectives when two or more have XP', () => {
    const g = (key: string, label: string, totalXp: number) => ({ key, label, totalXp, members: 1, avgXp: totalXp, rank: 0, topMembers: [] });
    const cats = buildBoardCategories({ myUid: null, thisWeek: [], lastWeek: [], fetchSize: 100, records: null, gameIds: [], departments: null, cities: [g('jacmel', 'Jacmel', 10), g('cap', 'Cap-Haïtien', 30)], myCity: 'Jacmel' });
    expect(cats.find((c) => c.key === 'cities')?.rows.map((r) => [r.name, r.isMe])).toEqual([['Cap-Haïtien', false], ['Jacmel', true]]);
  });
  it('keeps my place and my row when I am below the cut', () => {
    const thisWeek = Array.from({ length: 8 }, (_, i) => e(`p${i}`, 800 - i * 10, { school: 'S' }));
    const cats = buildBoardCategories({ myUid: 'p7', thisWeek, lastWeek: [], fetchSize: 100, records: null, gameIds: [], departments: null, mySchool: 'S', top: 5 });
    const school = cats.find((c) => c.key === 'school')!;
    expect(school.rows).toHaveLength(5);
    expect(school.myPlace).toBe(8);
    expect(school.meRow?.key).toBe('p7');
    expect(school.tier).toBe(CATEGORY_TIER.school);
  });
});
