/**
 * shared/schoolStats: the privacy rules of the public Mon école aggregates
 * (k-anonymity ≥ 5, hidden / opted-out students never named but still
 * counted, aliases + avatar only, no marks or levels), plus the rules file.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { buildSchoolStats, schoolStatsId, memberTag, subjectOfCourseId, lastCompleteWeek, weekPeriodOf, type StudentFacts } from '../../shared/schoolStats';

const NOW = Date.UTC(2026, 11, 29, 4, 40);
const WEEK = '2026-W52';

function student(i: number, over: Partial<StudentFacts> = {}): StudentFacts {
  return {
    uid: `u${i}`, school: 'Lycée Pétion', city: 'Port-au-Prince', department: 'Ouest',
    alias: `Élève ${String.fromCharCode(65 + i)}.`, xpWeek: 100 + i * 10, grade: 'NS4',
    subjects: ['MATH'], games: ['mots'], streak: 3, records: 0, ...over,
  };
}
const many = (n: number, over: (i: number) => Partial<StudentFacts> = () => ({})) =>
  Array.from({ length: n }, (_, i) => student(i, over(i)));

describe('schoolStatsId', () => {
  it('is the collectives key, path-safe', () => {
    expect(schoolStatsId('Lycée  Pétion')).toBe('lycee petion');
    expect(schoolStatsId('Institution Saint-Louis de Gonzague')).toBe('institution saint louis de gonzague');
    expect(schoolStatsId('École A/B')).toBe('ecole a b');
    expect(schoolStatsId(null)).toBe('');
  });
});

describe('buildSchoolStats: k-anonymity', () => {
  it('writes no document for a school under 5 active students', () => {
    const { schools, regions } = buildSchoolStats(many(4), { weekId: WEEK, now: NOW });
    expect(schools).toEqual({});
    expect(regions).toEqual({});
  });

  it('publishes a school of exactly 5, and omits every breakdown under 5', () => {
    const rows = many(5, (i) => ({
      grade: i < 3 ? 'NS4' : 'NS3', // 3 NS4 + 2 NS3: both under 5
      subjects: i < 4 ? ['MATH', 'PHYS'] : ['MATH'], // MATH 5, PHYS 4
      games: i === 0 ? ['mots', 'calcul'] : ['mots'],
      tournaments: i < 4 ? [{ id: 't1', title: 'Coupe' }] : [],
    }));
    const doc = buildSchoolStats(rows, { weekId: WEEK, now: NOW }).schools['lycee petion'];
    expect(doc.activeThisWeek).toBe(5);
    expect(doc.byClass).toBeUndefined();
    expect(doc.bacPrep).toBeUndefined();
    expect(doc.topSubjects).toEqual([{ subject: 'MATH', students: 5 }]);
    expect(doc.topGames).toEqual([{ game: 'mots', players: 5 }]);
    expect(doc.popularTournaments).toBeUndefined();
  });

  it('counts per class, Bac prep, tournaments once they reach 5', () => {
    const rows = many(12, (i) => ({ grade: i < 7 ? 'NS4' : i < 12 ? 'NS1' : '9e', tournaments: [{ id: 't1', title: 'Coupe des écoles' }, { id: 't1', title: 'dup' }] }));
    const doc = buildSchoolStats(rows, { weekId: WEEK, now: NOW }).schools['lycee petion'];
    expect(doc.byClass).toEqual({ NS1: 5, NS4: 7 });
    expect(Object.keys(doc.byClass!)).toEqual(['NS1', 'NS4']); // class order
    expect(doc.bacPrep).toBe(7);
    expect(doc.popularTournaments).toEqual([{ id: 't1', title: 'Coupe des écoles', players: 12 }]);
  });

  it('a student counted once per subject even if listed twice', () => {
    const rows = many(4, () => ({ subjects: ['MATH', 'MATH'] })).concat(student(9, { subjects: ['math'] }));
    const doc = buildSchoolStats(rows, { weekId: WEEK, now: NOW }).schools['lycee petion'];
    expect(doc.topSubjects).toEqual([{ subject: 'MATH', students: 5 }]);
  });
});

describe('buildSchoolStats: top students', () => {
  it('lists the top 5 by weekly XP, aliases + avatar only, with the owner tag', () => {
    const rows = many(8, (i) => ({ avatar: i === 7 ? '1abcdefghijklmnop' : 'not-an-avatar', records: i === 7 ? 2 : 0 }));
    const doc = buildSchoolStats(rows, { weekId: WEEK, now: NOW }).schools['lycee petion'];
    expect(doc.topStudents).toHaveLength(5);
    expect(doc.topStudents![0]).toEqual({ tag: memberTag('u7', WEEK), alias: 'Élève H.', avatar: '1abcdefghijklmnop', xpWeek: 170, records: 2, streak: 3 });
    expect(doc.topStudents![1].avatar).toBeUndefined();
    expect(doc.topStudents!.map((s) => s.xpWeek)).toEqual([170, 160, 150, 140, 130]);
  });

  it('never names a hidden or opted-out student, but still counts them', () => {
    const rows = many(6, (i) => ({ hidden: i === 5, showInSchoolTop: i === 4 ? false : undefined }));
    const doc = buildSchoolStats(rows, { weekId: WEEK, now: NOW }).schools['lycee petion'];
    expect(doc.activeThisWeek).toBe(6);
    expect(doc.topSubjects).toEqual([{ subject: 'MATH', students: 6 }]);
    const names = doc.topStudents!.map((s) => s.alias);
    expect(names).not.toContain('Élève F.'); // hidden (u5)
    expect(names).not.toContain('Élève E.'); // opted out (u4)
    expect(doc.topStudents!.map((s) => s.tag)).not.toContain(memberTag('u5', WEEK));
    expect(names).toHaveLength(4);
  });

  it('skips students without a valid alias or with no XP', () => {
    const rows = many(6, (i) => ({ alias: i === 0 ? '1234' : i === 1 ? null : undefined, xpWeek: i === 2 ? 0 : 100 + i }));
    // alias undefined from override keeps the default alias
    const doc = buildSchoolStats(rows.map((r, i) => (i > 2 ? { ...r, alias: `Nom ${i}` } : r)), { weekId: WEEK, now: NOW }).schools['lycee petion'];
    expect(doc.topStudents!.map((s) => s.alias)).toEqual(['Nom 5', 'Nom 4', 'Nom 3']);
  });

  it('leaks no uid, real name, grade, mark or level', () => {
    const rows = many(10, (i) => ({ grade: 'NS4', ...( { full_name: 'Secret Real', examScore: 37, level: 9 } as any), uid: `secretuid${i}` }));
    const { schools, regions } = buildSchoolStats(rows, { weekId: WEEK, now: NOW });
    const text = JSON.stringify({ schools, regions });
    expect(text).not.toMatch(/secretuid|Secret Real|examScore|"level"|"grade"|pct|score/i);
  });
});

describe('buildSchoolStats: regions', () => {
  it('ranks qualified schools in their department and gates the department count', () => {
    const a = many(6, () => ({ school: 'Lycée A', xpWeek: 50 }));
    const b = many(5, (i) => ({ uid: `b${i}`, school: 'Collège B', xpWeek: 200 }));
    const c = many(3, (i) => ({ uid: `c${i}`, school: 'École C' })); // under k: no doc, still in the department count
    const other = many(5, (i) => ({ uid: `n${i}`, school: 'Nord School', department: 'Nord' }));
    const { schools, regions } = buildSchoolStats([...a, ...b, ...c, ...other], { weekId: WEEK, now: NOW });
    expect(Object.keys(schools).sort()).toEqual(['college b', 'lycee a', 'nord school']);
    expect(regions.ouest.activeThisWeek).toBe(14);
    expect(regions.ouest.schools.map((s) => s.key)).toEqual(['college b', 'lycee a']);
    expect(schools['college b'].regional).toEqual({ department: 'Ouest', departmentId: 'ouest', rank: 1, of: 2, activeInDepartment: 14 });
    expect(schools['lycee a'].regional).toMatchObject({ rank: 2, of: 2 });
    expect(schools['nord school'].regional).toMatchObject({ department: 'Nord', rank: 1, of: 1, activeInDepartment: 5 });
  });

  it('no region document under 5 students', () => {
    const rows = many(5).concat(many(2, (i) => ({ uid: `s${i}`, school: 'X', department: 'Sud' })));
    expect(buildSchoolStats(rows, { weekId: WEEK, now: NOW }).regions.sud).toBeUndefined();
  });
});

it('subjectOfCourseId', () => {
  expect(subjectOfCourseId('math-ns4')).toBe('MATH');
  expect(subjectOfCourseId('chem-ns1')).toBe('CHEM');
  expect(subjectOfCourseId('zzz-ns1')).toBeNull();
  expect(subjectOfCourseId('nodash')).toBeNull();
});

it('memberTag is stable per week and differs across weeks/uids', () => {
  expect(memberTag('u1', WEEK)).toBe(memberTag('u1', WEEK));
  expect(memberTag('u1', WEEK)).not.toBe(memberTag('u1', '2026-W51'));
  expect(memberTag('u1', WEEK)).not.toBe(memberTag('u2', WEEK));
  expect(memberTag('u1', WEEK)).toMatch(/^[0-9a-f]{16}$/);
});

it('firestore.rules: schoolStats / regionStats are public read, never client-written', () => {
  const rules = readFileSync(join(__dirname, '../../firestore.rules'), 'utf8');
  for (const name of ['schoolStats/{schoolId}', 'regionStats/{regionId}']) {
    const i = rules.indexOf(`match /${name}`);
    expect(i).toBeGreaterThan(-1);
    const block = rules.slice(i, rules.indexOf('\n    }', i));
    expect(block).toMatch(/allow read: if true;/);
    expect(block).toMatch(/allow write: if false;/);
  }
});

describe('weekPeriodOf (labels documents written before periodStart existed)', () => {
  it('maps an ISO week id to its Monday and Sunday', () => {
    expect(weekPeriodOf('2026-W52')).toEqual({ periodStart: '2026-12-21', periodEnd: '2026-12-27' });
    expect(weekPeriodOf('2026-W01')).toEqual({ periodStart: '2025-12-29', periodEnd: '2026-01-04' });
    expect(weekPeriodOf('2026-W53')).toEqual({ periodStart: '2026-12-28', periodEnd: '2027-01-03' });
    expect(weekPeriodOf('preview')).toBeNull();
    expect(weekPeriodOf(null)).toBeNull();
  });
  it('agrees with lastCompleteWeek', () => {
    const p = lastCompleteWeek(Date.UTC(2026, 11, 30));
    expect(weekPeriodOf(p.weekId)).toEqual({ periodStart: p.periodStart, periodEnd: p.periodEnd });
  });
});
