import { buildSchoolPage, schoolGoalTarget, schoolLastWeekTotal, schoolPagePreviewOn, previewSchoolInput, schoolCandidates, monogramOf, type SchoolPageInput } from '../schoolPage';
import { SCHOOL_PAGE_MIN_ACTIVE } from '../../config/schoolPage';
import type { GroupRanking } from '../../../../shared/leaderboardAgg';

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

  it('below the gate: count + how many are missing, nothing else', () => {
    const page = buildSchoolPage({ school: 'lycee test', groups: [group('lycee test', 7, [member('a', 100)])] });
    expect(page).toMatchObject({ state: 'locked', active: 7, need: 3, min: 10, name: 'Lycee Test' });
    expect(Object.keys(page).sort()).toEqual(['active', 'city', 'min', 'monogram', 'name', 'need', 'state']);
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

describe('schoolLastWeekTotal (same aggregation as the board)', () => {
  const e = (uid: string, school: string, xp: number, displayName = 'Ana B.') => ({ uid, school, xp, displayName });
  it('sums every spelling of the school, by the board\'s key', () => {
    const rows = [e('a', 'Lycée Test', 500), e('b', 'LYCEE TEST', 300), e('c', 'Lycée-Test', 200), e('d', 'Autre', 900)];
    expect(schoolLastWeekTotal(rows, 'lycée test')).toBe(1000);
  });
  it('entries without an alias do not count (as on the board)', () => {
    expect(schoolLastWeekTotal([e('a', 'Lycée Test', 500, ''), e('b', 'Lycée Test', 300)], 'Lycée Test')).toBe(300);
  });
  it('0 when the school was not on last week\'s board or no school', () => {
    expect(schoolLastWeekTotal([e('a', 'Autre', 500)], 'Lycée Test')).toBe(0);
    expect(schoolLastWeekTotal(null, 'Lycée Test')).toBe(0);
    expect(schoolLastWeekTotal([e('a', 'Autre', 500)], '')).toBe(0);
  });
  it('order of the rows does not change the total (every phone agrees)', () => {
    const rows = [e('a', 'Lycée Test', 500), e('b', 'Lycée Test', 300), e('c', 'X', 1)];
    expect(schoolLastWeekTotal([...rows].reverse(), 'Lycée Test')).toBe(schoolLastWeekTotal(rows, 'Lycée Test'));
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
