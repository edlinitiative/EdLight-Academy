/** Mon école insights (R6 item 13): public board data only. */
import { myPlaceInSchool, schoolPlayerUids, schoolRecords, nearbySchools, schoolStory } from '../schoolInsights';

const t = (fr: string) => fr;
const group = { key: 'college dominique savio', label: 'Collège Dominique Savio', totalXp: 600, members: 3, avgXp: 200, rank: 1,
  topMembers: [{ uid: 'b', displayName: 'B', xp: 100 }, { uid: 'a', displayName: 'A', xp: 400 }, { uid: 'me', displayName: 'Me', xp: 100 }] };

it('myPlaceInSchool: place among the school this week', () => {
  expect(myPlaceInSchool([group], 'Collège Dominique Savio', 'a')).toEqual({ place: 1, of: 3, xp: 400 });
  expect(myPlaceInSchool([group], 'Collège Dominique Savio', 'zzz')).toBeNull();
  expect(myPlaceInSchool([group], null, 'a')).toBeNull();
});

it('schoolRecords: only records held by the school players', () => {
  const players = schoolPlayerUids([group], [{ id: 'c', school: 'College Dominique-Savio', xp: 5 }], 'Collège Dominique Savio');
  expect([...players].sort()).toEqual(['a', 'b', 'c', 'me']);
  const recs = schoolRecords({ memoire: { score: 44, displayName: 'Ana', uid: 'c' }, suites: { score: 9, displayName: 'Zed', uid: 'other' } }, players, ['memoire', 'suites'], 'me');
  expect(recs).toEqual([{ gameId: 'memoire', holder: 'Ana', score: 44, isMe: false }]);
});

it('schoolRecords never names a student hidden from the board (even if a collectives snapshot still lists them)', () => {
  const players = schoolPlayerUids([group], [{ id: 'a', school: 'Collège Dominique Savio', xp: 400, hidden: true }, { id: 'h', school: 'Collège Dominique Savio', xp: 5, hidden: true }], 'Collège Dominique Savio');
  expect([...players].sort()).toEqual(['b', 'me']);
  expect(schoolRecords({ memoire: { score: 44, displayName: 'Secret', uid: 'h' }, suites: { score: 9, displayName: 'Aa', uid: 'a' } }, players, ['memoire', 'suites'], 'me')).toEqual([]);
});

it('nearbySchools: same city, grouped, only when another school exists', () => {
  const entries = [
    { id: '1', city: 'Jacmel', school: 'Lycée Pinchinat', xp: 300 },
    { id: '2', city: 'jacmel', school: 'Lycée Pinchinat', xp: 100 },
    { id: '3', city: 'Jacmel', school: 'Mon École', xp: 50 },
    { id: '4', city: 'Cayes', school: 'Ailleurs', xp: 999 },
    { id: '5', city: 'Jacmel', school: 'Cachée', xp: 999, hidden: true },
  ];
  const near = nearbySchools(entries, 'Jacmel', 'Mon École');
  expect(near.map((s) => [s.name, s.players, s.xp, s.mine])).toEqual([['Lycée Pinchinat', 2, 400, false], ['Mon École', 1, 50, true]]);
  expect(nearbySchools([entries[2]], 'Jacmel', 'Mon École')).toEqual([]);
});

it('schoolStory: headline and captions by state, with the student name and XP', () => {
  const ranked = schoolStory({ school: 'Collège Dominique Savio', short: 'CODOSA', name: 'Ted J.', weekXp: 1200, state: { kind: 'ranked', rank: 3, of: 31 }, url: 'https://x' }, t);
  expect(ranked.headline).toBe('CODOSA est 3e sur 31 cette semaine');
  expect(ranked.mine).toBe('Ted J. / 1 200 XP cette semaine');
  expect(ranked.captions[1]).toContain('J’ai gagné 1 200 XP pour CODOSA');
  expect(ranked.hero).toEqual({ value: '3e', caption: 'sur 31 écoles cette semaine' });
  expect([ranked.name, ranked.xpLine]).toEqual(['Ted J.', '1 200 XP cette semaine']);
  const seats = schoolStory({ school: 'X', name: 'A', weekXp: 0, state: { kind: 'forming', need: 2, count: 3, target: 5 }, url: 'u' }, t);
  expect(seats.hero).toEqual({ value: '3 / 5', caption: 'élèves pour entrer dans l’Arène' });
  expect([seats.name, seats.xpLine]).toEqual(['A', null]);
  const forming = schoolStory({ school: 'Collège Dominique Savio', name: null, state: { kind: 'forming', need: 4 }, url: 'https://x' }, t);
  expect(forming.headline).toBe('Encore 4 élèves et Collège Dominique Savio entre dans l’Arène');
  expect(forming.mine).toBeNull();
  expect(forming.captions[0]).toContain('Il manque 4 élèves');
});
