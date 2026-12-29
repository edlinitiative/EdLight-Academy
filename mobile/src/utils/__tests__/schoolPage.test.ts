import { buildSchoolPage, schoolStatus, schoolStatusText, schoolPlaceShort, schoolUnlockText, schoolSeats, schoolSeatsGoal, schoolGoalTarget, schoolTotalIn, schoolPagePreviewOn, previewSchoolInput, schoolCandidates, monogramOf, type SchoolPageInput } from '../schoolPage';
import { SCHOOL_PAGE_MIN_ACTIVE } from '../../config/schoolPage';
import { aggregateBy, type GroupRanking, type LeaderboardEntry } from '../../../../shared/leaderboardAgg';

const member = (uid: string, xp: number) => ({ uid, displayName: `${uid.toUpperCase()} X.`, xp });
const group = (label: string, members: number, top: { uid: string; displayName: string; xp: number }[], totalXp?: number): GroupRanking => ({
  key: label.toLowerCase(), label, members, totalXp: totalXp ?? top.reduce((n, m) => n + m.xp, 0), avgXp: 0, rank: 0, topMembers: top,
});

describe('gate', () => {
  it('threshold lives in one config constant (10)', () => {
    expect(SCHOOL_PAGE_MIN_ACTIVE).toBe(10);
  });

  it('no school → none', () => {
    expect(buildSchoolPage({ school: '  ', groups: [] }).state).toBe('none');
  });

  it('below the gate: count + how many are missing + the real place, no stats', () => {
    const page = buildSchoolPage({ school: 'lycee test', groups: [group('lycee test', 7, [member('a', 100)])] });
    expect(page).toMatchObject({ state: 'locked', active: 7, need: 3, min: 10, name: 'Lycee Test' });
    expect(Object.keys(page).sort()).toEqual(['active', 'city', 'min', 'monogram', 'name', 'need', 'of', 'rank', 'state', 'status']);
  });

  it('locked but past the Arène rule (5–9 active): the place is the real rank, not "pas encore classée" (R4 bug)', () => {
    const page = buildSchoolPage({ school: 'lycee test', groups: [group('lycee test', 7, [member('a', 100)]), group('autre', 6, [member('z', 900)])] });
    expect(page.state).toBe('locked');
    if (page.state === 'none') throw new Error();
    expect(page).toMatchObject({ rank: 2, of: 2 });
    expect(page.status).toMatchObject({ ranked: true, rank: 2, of: 2, playersNeeded: 0, members: 7 });
  });

  it('school absent from this week → 0 active, locked', () => {
    expect(buildSchoolPage({ school: 'lycee test', groups: [] })).toMatchObject({ state: 'locked', active: 0, need: 10 });
  });

  it('minActive override opens it', () => {
    expect(buildSchoolPage({ school: 'lycee test', groups: [group('lycee test', 7, [member('a', 100)])], minActive: 5 }).state).toBe('open');
  });
});

describe('open page', () => {
  const top = [member('a', 900), member('b', 700), member('c', 500), member('d', 300), member('e', 200)];
  const base = (over: Partial<SchoolPageInput> = {}): SchoolPageInput => ({
    school: 'Lycée Test',
    groups: [group('lycee test', 12, top), group('autre', 6, top.map((m) => ({ ...m, uid: `z${m.uid}`, xp: m.xp * 2 })))],
    visible: Object.fromEntries(top.map((m) => [m.uid, { alias: m.displayName }])),
    lastWeekXp: { a: 800, b: 100, c: 450, d: 300, e: 200 },
    lastWeekTotal: 2400,
    ...over,
  });

  it('rank among qualified schools, active, week XP', () => {
    const page = buildSchoolPage(base());
    expect(page).toMatchObject({ state: 'open', rank: 2, of: 2, active: 12, weekXp: 2600 });
  });

  it('champion = most XP; progression = biggest gain; regular hidden without day data', () => {
    const page: any = buildSchoolPage(base());
    expect(page.honours.map((h: any) => [h.kind, h.uid, h.value])).toEqual([['champion', 'a', 900], ['progress', 'b', 600]]);
  });

  it('a hidden or unread student is never named', () => {
    const page: any = buildSchoolPage(base({ visible: { a: null, b: { alias: 'B X.' }, c: { alias: 'C X.' } } }));
    expect(page.honours.find((h: any) => h.kind === 'champion').uid).toBe('b');
    expect(page.honours.every((h: any) => h.uid !== 'a')).toBe(true);
  });

  it('progression is left out when an unchecked student could have gained more', () => {
    const page: any = buildSchoolPage(base({ lastWeekXp: { c: 450 } }));
    expect(page.honours.map((h: any) => h.kind)).toEqual(['champion']);
  });

  it('regular shows only when proven (all checked or 7 days)', () => {
    const visible = Object.fromEntries(top.map((m, i) => [m.uid, { alias: m.displayName, activeDays: [3, 5, 4, 2, 1][i] }]));
    expect((buildSchoolPage(base({ visible })) as any).honours.map((h: any) => h.kind)).toEqual(['champion', 'progress']);
    const seven = { ...visible, d: { alias: 'D X.', activeDays: 7 } };
    const page: any = buildSchoolPage(base({ visible: seven }));
    expect(page.honours.find((h: any) => h.kind === 'regular')).toMatchObject({ uid: 'd', value: 7 });
    const all: any = buildSchoolPage(base({ visible, groups: [group('lycee test', 5, top)], minActive: 5 }));
    expect(all.honours.find((h: any) => h.kind === 'regular')).toMatchObject({ uid: 'b', value: 5 });
  });

  it('goal: last week\'s whole-school total + 10 %, rounded up to 100; progress = this week\'s whole-school total', () => {
    expect((buildSchoolPage(base()) as any).goal).toEqual({ target: 2700, done: 2600 });
  });

  it('target and progress share one scope: reading fewer students never moves the goal (R2 bug)', () => {
    // R2: target = last week of the few checked students, done = everyone → met on day one.
    const few: any = buildSchoolPage(base({ lastWeekXp: { c: 450 } }));
    const all: any = buildSchoolPage(base());
    expect(few.goal).toEqual(all.goal);
  });

  it('goal never derives from this week (R1: a target that ran away with the XP)', () => {
    const a: any = buildSchoolPage(base());
    const more = base();
    more.groups = (more.groups ?? []).map((g) => ({ ...g, totalXp: g.totalXp + 5000 }));
    const b: any = buildSchoolPage(more);
    expect(b.goal.target).toBe(a.goal.target);
    expect(b.goal.done).toBeGreaterThan(a.goal.done);
  });

  it('no base (school absent last week, unread, 0) → goal hidden', () => {
    for (const lastWeekTotal of [null, undefined, 0, NaN]) {
      expect((buildSchoolPage(base({ lastWeekTotal })) as any).goal).toBeNull();
    }
  });

  it('same inputs → same goal: nothing per device decides it', () => {
    expect((buildSchoolPage(base()) as any).goal).toEqual((buildSchoolPage(base()) as any).goal);
  });
});

describe('schoolTotalIn: target and progress read one source, one scope', () => {
  // What the collectives endpoint does to a week's entries (aggregate-snapshot / live scan).
  const e = (uid: string, school: string, xp: number, displayName = 'Ana B.') => ({ uid, school, xp, displayName }) as LeaderboardEntry;
  const endpoint = (rows: LeaderboardEntry[]) => aggregateBy(rows.filter((r) => /\p{L}/u.test(String(r.displayName ?? ''))), 'school', 50);

  it('every spelling of the school counts, by the board\'s key', () => {
    const groups = endpoint([e('a', 'Lycée Test', 500), e('b', 'LYCEE TEST', 300), e('c', 'Lycée-Test', 200), e('d', 'Autre', 900)]);
    expect(schoolTotalIn(groups, 'lycée test')).toBe(1000);
  });

  it('same entries in both weeks → target base equals progress (same scope, nothing dropped)', () => {
    // R3 bug: the base came from the national top 500 while progress came from the
    // endpoint's top 5000, so a school's students ranked 501+ counted only in progress.
    const rows = [e('a', 'Lycée Test', 900), ...Array.from({ length: 40 }, (_, k) => e(`m${k}`, 'Lycée Test', 10)), e('z', 'Autre', 5000)];
    const lastWeek = endpoint(rows);
    const thisWeek = endpoint(rows);
    const page: any = buildSchoolPage({ school: 'Lycée Test', groups: thisWeek, lastWeekTotal: schoolTotalIn(lastWeek, 'Lycée Test'), minActive: 1 });
    expect(schoolTotalIn(lastWeek, 'Lycée Test')).toBe(1300);
    expect(page.goal.done).toBe(schoolTotalIn(thisWeek, 'Lycée Test'));
    expect(page.goal.target).toBe(schoolGoalTarget(page.goal.done));
  });

  it('progress shown = the school\'s total in this week\'s payload', () => {
    const groups = endpoint([e('a', 'Lycée Test', 700), e('b', 'Lycée Test', 300)]);
    const page: any = buildSchoolPage({ school: 'Lycée Test', groups, lastWeekTotal: 100, minActive: 1 });
    expect(page.weekXp).toBe(schoolTotalIn(groups, 'Lycée Test'));
    expect(page.goal.done).toBe(1000);
  });

  it('0 when the school is not in the payload, no payload, or no school (goal then hidden)', () => {
    expect(schoolTotalIn(endpoint([e('a', 'Autre', 500)]), 'Lycée Test')).toBe(0);
    expect(schoolTotalIn(null, 'Lycée Test')).toBe(0);
    expect(schoolTotalIn(endpoint([e('a', 'Autre', 500)]), '')).toBe(0);
  });

  it('order of the groups does not change the total (every phone agrees)', () => {
    const groups = endpoint([e('a', 'Lycée Test', 500), e('b', 'Lycée Test', 300), e('c', 'X', 1)]);
    expect(schoolTotalIn([...groups].reverse(), 'Lycée Test')).toBe(schoolTotalIn(groups, 'Lycée Test'));
  });
});

describe('helpers', () => {
  it('schoolGoalTarget: min 100, rounded up to 100', () => {
    expect(schoolGoalTarget(0)).toBe(100);
    expect(schoolGoalTarget(NaN)).toBe(100);
    expect(schoolGoalTarget(910)).toBe(1100);
    expect(schoolGoalTarget(1000)).toBe(1100);
  });
  it('candidates = top students by XP', () => {
    const g = [group('x', 3, [member('a', 1), member('b', 5), member('c', 3)])];
    expect(schoolCandidates(g, 'X', 2)).toEqual(['b', 'c']);
  });
  it('monogram from initials', () => {
    expect(monogramOf('Collège Saint-Pierre')).toBe('CS');
    expect(monogramOf('Lycée de Jacmel')).toBe('LJ');
  });
});

describe('dev preview', () => {
  it('is impossible when __DEV__ is false, whatever the flag', () => {
    for (const flag of [true, 1, '1', 'true', 'yes', undefined]) expect(schoolPagePreviewOn(false, flag)).toBe(false);
  });
  it('only an explicit flag turns it on in dev', () => {
    expect(schoolPagePreviewOn(true, '1')).toBe(true);
    expect(schoolPagePreviewOn(true, undefined)).toBe(false);
    expect(schoolPagePreviewOn(true, '0')).toBe(false);
  });
  it('the sample is obviously fake and fills every section', () => {
    const page: any = buildSchoolPage(previewSchoolInput());
    expect(page.state).toBe('open');
    expect(page.name).toBe('École Exemple');
    expect(page.honours.map((h: any) => h.kind)).toEqual(['champion', 'progress', 'regular']);
    expect(page.honours.every((h: any) => h.alias.startsWith('Exemple'))).toBe(true);
    expect(page.rank).toBe(3);
    expect(page.goal.done).toBeLessThan(page.goal.target);
  });
});

describe('ONE ranking rule (schoolStatus): Mon école, Arène row and Accueil row agree', () => {
  const fr = (a: string) => a;
  const groups = [group('lycee a', 7, [member('a', 300)]), group('lycee b', 12, [member('b', 900)]), group('lycee c', 3, [member('c', 50)])];

  it('ranked at TEAM_SIZE (5) active students, whatever the page gate (10)', () => {
    expect(schoolStatus(groups, 'Lycée A')).toEqual({ members: 7, ranked: true, rank: 2, of: 2, playersNeeded: 0, teamSize: 5 });
    expect(schoolStatus(groups, 'Lycée B')).toMatchObject({ ranked: true, rank: 1 });
  });

  it('below 5: not ranked, how many are missing; absent school: 0 active, 5 missing; no school: null', () => {
    expect(schoolStatus(groups, 'lycee c')).toEqual({ members: 3, ranked: false, rank: null, of: 2, playersNeeded: 2, teamSize: 5 });
    expect(schoolStatus(groups, 'Lycée Z')).toMatchObject({ members: 0, ranked: false, playersNeeded: 5 });
    expect(schoolStatus(groups, '  ')).toBeNull();
  });

  it('the page model reads the same status (header == Arène row)', () => {
    for (const name of ['lycee a', 'lycee b', 'lycee c']) {
      const page = buildSchoolPage({ school: name, groups });
      if (page.state === 'none') throw new Error();
      expect(page.status).toEqual(schoolStatus(groups, name));
    }
  });

  it('one wording: rank, or "Encore N élèves actifs pour être classée"; the gate says "ouvrir la page", never "classement"', () => {
    expect(schoolStatusText(schoolStatus(groups, 'lycee a')!, fr)).toBe('2e sur 2');
    expect(schoolStatusText(schoolStatus(groups, 'lycee b')!, fr)).toBe('1re sur 2');
    expect(schoolStatusText(schoolStatus(groups, 'lycee c')!, fr)).toBe('Encore 2 élèves actifs pour être classée');
    expect(schoolStatusText({ ...schoolStatus(groups, 'lycee c')!, playersNeeded: 1 }, fr)).toBe('Encore 1 élève actif pour être classée');
    expect(schoolPlaceShort(schoolStatus(groups, 'lycee c')!, fr)).toBe('Pas encore classée');
    expect(schoolPlaceShort(schoolStatus(groups, 'lycee a')!, fr)).toBe('2e sur 2');
    expect(schoolUnlockText(3, fr)).toBe('Encore 3 élèves actifs pour ouvrir la page de l’école');
    expect(schoolUnlockText(3, fr)).not.toMatch(/classement/);
  });
});

describe('R5: one threshold story on the locked page (seats)', () => {
  const fr = (a: string) => a;
  const groups = [group('lycee a', 7, [member('a', 300)]), group('lycee b', 12, [member('b', 900)]), group('lycee c', 3, [member('c', 50)])];

  it('not ranked: the seats count down to the Arène rule, the same "encore N" as the Arène row', () => {
    const page = buildSchoolPage({ school: 'lycee c', groups });
    if (page.state !== 'locked') throw new Error('expected locked');
    const seats = schoolSeats(page.status, page.active, page.min);
    expect(seats).toEqual({ stage: 'rank', count: 3, target: 5, need: 2 });
    expect(schoolStatusText(page.status, fr)).toBe('Encore 2 élèves actifs pour être classée');
    expect(seats.need).toBe(page.status.playersNeeded);
    expect(schoolSeatsGoal(seats.stage, fr)).toBe('pour classer l’école dans l’Arène');
  });

  it('absent school: 0 / 5', () => {
    const page = buildSchoolPage({ school: 'Lycée Z', groups });
    if (page.state !== 'locked') throw new Error('expected locked');
    expect(schoolSeats(page.status, page.active, page.min)).toEqual({ stage: 'rank', count: 0, target: 5, need: 5 });
  });

  it('ranked but under the page gate: the seats target becomes the page (10)', () => {
    const page = buildSchoolPage({ school: 'lycee a', groups });
    if (page.state !== 'locked') throw new Error('expected locked');
    const seats = schoolSeats(page.status, page.active, page.min);
    expect(seats).toEqual({ stage: 'page', count: 7, target: SCHOOL_PAGE_MIN_ACTIVE, need: 3 });
    expect(schoolSeatsGoal(seats.stage, fr)).toBe('pour ouvrir la page de l’école');
  });
});
