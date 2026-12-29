import { homeTodayTask, planDayTitle, weekAccuracy, greetingLine, schoolClassLine, MIN_ANSWERS, durationLabel, weakRowMeta, mySubjectsRail } from '../accueil';
import { resolveTodayFocus } from '../../../utils/todayFocus';
import type { CalendarItem } from '../../../utils/studyCalendar';

const t = (fr: string) => fr;
const nameOf = (s: string) => (s === 'ECON' ? 'Économie' : s);

describe('homeTodayTask: Home reads Mon plan’s selector', () => {
  const eco: CalendarItem = { date: '2026-12-28', kind: 'practice', subject: 'ECON', minutes: 15, questions: 10 };

  it('titles today exactly as Mon plan’s day row (the subject)', () => {
    const task = homeTodayTask({ item: eco, done: false, size: { count: 10, minutes: 15 }, t, nameOf });
    expect(task?.title).toBe(planDayTitle(eco, t, nameOf));
    expect(task?.title).toBe('Économie');
    expect(task?.meta).toBe('Entraînement du jour / 10 questions / 15 min');
  });

  it('agrees with Mon plan even when the day’s focus is another chapter (diagnostic weak set)', () => {
    // The 2026-12-28 bug: Home said "Nombres complexes", Mon plan "Aujourd'hui: Économie".
    const focus = resolveTodayFocus({
      today: { kind: 'weak-set', title: 'Nombres complexes', start: { action: 'weak-set', chapterId: 'MATH-NSIV:1', subject: 'Mathématiques', title: 'Nombres complexes', count: 10, check: false } } as any,
      mix: { lead: 'ECON', subjects: ['ECON'], chapterIds: [], built: false },
    });
    expect(focus.label).toBe('Nombres complexes');
    const task = homeTodayTask({ item: eco, done: false, t, nameOf });
    expect(task?.title).toBe('Économie');
    expect(task?.title).toBe(planDayTitle(eco, t, nameOf));
  });

  it('done: "Fait / 8/10"; other kinds use Mon plan’s names', () => {
    expect(homeTodayTask({ item: eco, done: true, result: { correct: 8, total: 10 }, t, nameOf })?.meta).toBe('Fait / 8/10');
    expect(homeTodayTask({ item: { ...eco, kind: 'mock', minutes: 120 }, done: false, t, nameOf })).toMatchObject({ title: 'Examen blanc', meta: 'Économie / 2 h' });
    expect(homeTodayTask({ item: { date: 'x', kind: 'bacBlanc', minutes: 180 }, done: false, t, nameOf, is9e: true })?.title).toBe('Examen blanc du 9e');
    expect(homeTodayTask({ item: { date: 'x', kind: 'rest', minutes: 0 }, done: false, t, nameOf })).toMatchObject({ title: 'Repos', meta: null });
    expect(homeTodayTask({ item: null, done: false, t, nameOf })).toBeNull();
  });
});

describe('only known values (no invented counts)', () => {
  it('no "10 questions" when neither the daily size nor the plan item has a count', () => {
    const item: CalendarItem = { date: '2026-12-28', kind: 'practice', subject: 'ECON', minutes: 15 };
    expect(homeTodayTask({ item, done: false, t, nameOf })?.meta).toBe('Entraînement du jour / 15 min');
    expect(homeTodayTask({ item: { ...item, minutes: 0 }, done: false, t, nameOf })?.meta).toBe('Entraînement du jour');
  });
  it('the plan item’s own count is used when the daily size is unknown', () => {
    const item: CalendarItem = { date: '2026-12-28', kind: 'practice', subject: 'ECON', minutes: 15, questions: 8 };
    expect(homeTodayTask({ item, done: false, t, nameOf })?.meta).toBe('Entraînement du jour / 8 questions / 15 min');
  });
  it('a mock’s length comes from its minutes, not a hard-coded "2 h"', () => {
    const mock: CalendarItem = { date: 'x', kind: 'mock', subject: 'ECON', minutes: 90 };
    expect(homeTodayTask({ item: mock, done: false, t, nameOf })?.meta).toBe('Économie / 1 h 30');
    expect(homeTodayTask({ item: { ...mock, minutes: 0 }, done: false, t, nameOf })?.meta).toBe('Économie');
  });
  it('durationLabel', () => {
    expect(durationLabel(15)).toBe('15 min');
    expect(durationLabel(120)).toBe('2 h');
    expect(durationLabel(185)).toBe('3 h 05');
  });
  it('weakRowMeta: real success rate, else the subject, never "5 questions ciblées"', () => {
    expect(weakRowMeta({ pct: 40, n: 5, subject: 'ECON' }, t, nameOf)).toBe('40 % de réussite');
    expect(weakRowMeta({ pct: null, n: 0, subject: 'ECON' }, t, nameOf)).toBe('Économie');
    expect(weakRowMeta({ pct: 0, n: 0, subject: null }, t, nameOf)).toBeNull();
  });
});

describe('weekAccuracy', () => {
  const now = Date.UTC(2026, 11, 28, 12);
  const day = 86_400_000;
  const att = (q: string, c: 0 | 1, ago: number) => ({ q, c, t: now - ago * day });

  it('null below the minimum (no fake number)', () => {
    expect(weekAccuracy({ a: { recent: [att('1', 1, 1)] } as any }, now)).toBeNull();
    expect(weekAccuracy(null, now)).toBeNull();
  });

  it('this week’s rate, a question counted once across chapter + subject skills, delta vs last week', () => {
    const thisWeek = [att('1', 1, 1), att('2', 1, 2), att('3', 0, 3), att('4', 1, 4), att('5', 1, 5)];
    const lastWeek = [att('6', 0, 8), att('7', 1, 9), att('8', 0, 10), att('9', 1, 11), att('10', 0, 12)];
    const skills: any = {
      chapter: { recent: [...thisWeek, ...lastWeek] },
      subject: { recent: thisWeek }, // same answers recorded on the subject skill
    };
    expect(weekAccuracy(skills, now)).toEqual({ pct: 80, answers: MIN_ANSWERS, delta: 40 });
  });

  it('no delta without enough answers last week', () => {
    const skills: any = { a: { recent: [att('1', 1, 1), att('2', 1, 1), att('3', 1, 1), att('4', 0, 1), att('5', 1, 1), att('6', 1, 9)] } };
    expect(weekAccuracy(skills, now)?.delta).toBeNull();
  });
});

describe('greeting + school line', () => {
  it('names only a real first name', () => {
    expect(greetingLine('Samuel', t)).toBe('Bonjour, Samuel.');
    expect(greetingLine('', t)).toBe('Bonjour.');
    expect(greetingLine(null, t)).toBe('Bonjour.');
  });
  it('joins the parts that exist with "/"', () => {
    expect(schoolClassLine('Collège Saint-Louis', 'NS IV')).toBe('Collège Saint-Louis / NS IV');
    expect(schoolClassLine(null, 'NS IV')).toBe('NS IV');
    expect(schoolClassLine('', null)).toBeNull();
  });
});

describe('mySubjectsRail: Accueil "Mes cours" from the one subject source', () => {
  const row = (id: string, completed = 0) => ({ course: { id }, summary: { completed } });
  it('keeps only the student\'s subject courses, started first, then the subject order', () => {
    const out = mySubjectsRail([row('econ-ns4'), row('math-ns4'), row('phys-ns1', 3), row('chem-ns4', 2)], ['math-ns4', 'econ-ns4', 'chem-ns4']);
    expect(out.map((r) => r.course.id)).toEqual(['chem-ns4', 'math-ns4', 'econ-ns4']);
  });
  it('no subject list yet: unchanged', () => {
    expect(mySubjectsRail([row('a'), row('b')], []).map((r) => r.course.id)).toEqual(['a', 'b']);
  });
});
