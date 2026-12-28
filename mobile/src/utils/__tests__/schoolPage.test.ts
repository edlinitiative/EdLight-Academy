import { buildSchoolPage, schoolGoalTarget, schoolPagePreviewOn, previewSchoolInput, schoolCandidates, monogramOf, type SchoolPageInput } from '../schoolPage';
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

  it('goal: last week of the checked students + 10 %, rounded up to 100', () => {
    expect((buildSchoolPage(base()) as any).goal).toEqual({ target: 2100, done: 2600 });
    expect((buildSchoolPage(base({ lastWeekXp: {} })) as any).goal).toEqual({ target: 2900, done: 2600 });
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
