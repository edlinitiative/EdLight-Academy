/** utils/schoolStatsView: the Mon école sections from a public schoolStats doc. */
import { schoolStatsView, isEmptyView } from '../schoolStatsView';
import { memberTag, type SchoolStatsDoc } from '../../../../shared/schoolStats';

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));

const WEEK = '2026-W53';
const doc = (over: Partial<SchoolStatsDoc> = {}): SchoolStatsDoc => ({
  v: 1, key: 'lycee petion', label: 'Lycée Pétion', weekId: WEEK, updatedAt: 1, minN: 5, activeThisWeek: 12,
  byClass: { NS4: 7, NS1: 5 }, bacPrep: 7,
  topSubjects: [{ subject: 'MATH', students: 9 }, { subject: 'PHYS', students: 3 }, { subject: 'XXX', students: 8 }],
  topGames: [{ game: 'not-a-game', players: 9 }],
  popularTournaments: [{ id: 't1', title: 'Coupe Delmas', players: 6 }, { id: 't2', title: '', players: 9 }],
  regional: { department: 'Ouest', departmentId: 'ouest', rank: 2, of: 9, activeInDepartment: 4 },
  topStudents: [
    { tag: memberTag('me', WEEK), alias: 'Moi M.', xpWeek: 300, records: 1, streak: 4 },
    { tag: memberTag('b', WEEK), alias: 'Bê B.', xpWeek: 200, records: 0, streak: 0 },
    { tag: 'x', alias: '1234', xpWeek: 100, records: 0, streak: 0 },
  ],
  ...over,
});

it('maps subjects, classes in order, Bac, tournaments and region; re-gates under 5', () => {
  const v = schoolStatsView(doc(), { uid: 'me', lang: 'fr' })!;
  expect(v.active).toBe(12);
  expect(v.subjects).toEqual([{ key: 'MATH', label: 'Mathématiques', subjectName: 'Mathématiques', n: 9 }]); // PHYS 3 dropped, unknown dropped
  expect(v.games).toEqual([]); // unknown game id dropped
  expect(v.classes.map((c) => [c.label, c.n])).toEqual([['NS I', 5], ['NS IV', 7]]);
  expect(v.bacPrep).toBe(7);
  expect(v.tournaments).toEqual([{ key: 't1', label: 'Coupe Delmas', n: 6 }]);
  expect(v.region).toEqual({ department: 'Ouest', rank: 2, of: 9, active: null }); // 4 < 5: no count
});

it('top students: valid aliases only, places, and the viewer recognised by tag', () => {
  const v = schoolStatsView(doc(), { uid: 'me', lang: 'fr' })!;
  expect(v.top.map((s) => [s.place, s.alias, s.mine])).toEqual([[1, 'Moi M.', true], [2, 'Bê B.', false]]);
  expect(v.meListed).toBe(true);
  expect(schoolStatsView(doc(), { uid: 'someone', lang: 'fr' })!.meListed).toBe(false);
  expect(schoolStatsView(doc(), { uid: null, lang: 'fr' })!.meListed).toBe(false);
});

it('Kreyòl labels', () => {
  expect(schoolStatsView(doc(), { uid: null, lang: 'ht' })!.subjects[0].label).toBe('Matematik');
});

it('nothing for a missing doc or a school under 5', () => {
  expect(schoolStatsView(null, { uid: null, lang: 'fr' })).toBeNull();
  expect(schoolStatsView(doc({ activeThisWeek: 4 }), { uid: null, lang: 'fr' })).toBeNull();
  expect(isEmptyView(null)).toBe(true);
  const bare = schoolStatsView(doc({ byClass: undefined, bacPrep: undefined, topSubjects: [], popularTournaments: [], topStudents: [], regional: undefined }), { uid: null, lang: 'fr' });
  expect(isEmptyView(bare)).toBe(true);
  expect(isEmptyView(schoolStatsView(doc(), { uid: null, lang: 'fr' }))).toBe(false);
});
