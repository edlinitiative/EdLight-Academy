import { homeMoment, mostAskedChapters, schoolRowFacts } from '../homeDay';

describe('homeMoment (adaptive Home, Ted 2026-12-29)', () => {
  it('before the daily: today’s set first', () => {
    expect(homeMoment({ todayKind: 'practice', dailyDone: false, daysLeft: 180 })).toBe('before-daily');
    expect(homeMoment({ todayKind: null, dailyDone: false, daysLeft: null })).toBe('before-daily');
  });
  it('after the daily: the gain first', () => {
    expect(homeMoment({ todayKind: 'practice', dailyDone: true, daysLeft: 180 })).toBe('after-daily');
    expect(homeMoment({ todayKind: 'rest', dailyDone: true, daysLeft: null })).toBe('after-daily');
  });
  it('a Bac blanc or mock day puts the timed paper first, until it is done', () => {
    expect(homeMoment({ todayKind: 'bacBlanc', dailyDone: false, daysLeft: 40 })).toBe('bac-blanc-day');
    expect(homeMoment({ todayKind: 'mock', dailyDone: true, daysLeft: 40 })).toBe('bac-blanc-day');
    expect(homeMoment({ todayKind: 'mock', todayDone: true, dailyDone: true, daysLeft: 40 })).toBe('after-daily');
  });
  it('the final week: 0 to 7 days left', () => {
    expect(homeMoment({ todayKind: 'practice', dailyDone: false, daysLeft: 7 })).toBe('final-week');
    expect(homeMoment({ todayKind: 'practice', dailyDone: true, daysLeft: 0 })).toBe('final-week');
    expect(homeMoment({ todayKind: 'practice', dailyDone: false, daysLeft: 8 })).toBe('before-daily');
    // An exam already behind us is not a final week.
    expect(homeMoment({ todayKind: 'practice', dailyDone: false, daysLeft: -1 })).toBe('before-daily');
  });
  it('a Bac blanc scheduled in the final week still leads', () => {
    expect(homeMoment({ todayKind: 'bacBlanc', dailyDone: false, daysLeft: 3 })).toBe('bac-blanc-day');
    expect(homeMoment({ todayKind: 'bacBlanc', todayDone: true, dailyDone: false, daysLeft: 3 })).toBe('final-week');
  });
});

describe('mostAskedChapters (final week)', () => {
  const titles: Record<string, string> = { 'MATH-NSIV:1': 'Nombres complexes', 'PHYS-NSIV:12': 'Champ magnétique', 'MATH-NSIV:4': 'Suites', 'CHEM-NSIV:2': 'Acides et bases' };
  const titleOf = (id: string) => titles[id] ?? null;
  const input = [
    { subject: 'Mathématiques', rows: [{ chapterId: 'MATH-NSIV:1', questions: 40, lastYear: 2024 }, { chapterId: 'MATH-NSIV:4', questions: 12, lastYear: 2025 }, { chapterId: 'MATH-NSIV:99', questions: 90, lastYear: 2025 }] },
    { subject: 'Physique', rows: [{ chapterId: 'PHYS-NSIV:12', questions: 25, lastYear: 2025 }] },
    { subject: 'Chimie', rows: [{ chapterId: 'CHEM-NSIV:2', questions: 12, lastYear: 2023 }] },
  ];
  it('ranks across subjects by real question counts, titled only, newest year breaks ties', () => {
    const out = mostAskedChapters(input, titleOf, { max: 3 });
    expect(out.map((c) => c.title)).toEqual(['Nombres complexes', 'Champ magnétique', 'Suites']);
    expect(out[0]).toEqual({ chapterId: 'MATH-NSIV:1', subject: 'Mathématiques', title: 'Nombres complexes', questions: 40, lastYear: 2024 });
  });
  it('drops chapters under the minimum and returns nothing when nothing qualifies', () => {
    expect(mostAskedChapters(input, titleOf, { min: 30 }).map((c) => c.chapterId)).toEqual(['MATH-NSIV:1']);
    expect(mostAskedChapters([], titleOf)).toEqual([]);
  });
});

describe('schoolRowFacts (Mon école row)', () => {
  it('needs a school and at least 3 active students this week', () => {
    expect(schoolRowFacts({ school: null, members: 10, rank: 2 })).toBeNull();
    expect(schoolRowFacts({ school: 'Lycée Pétion', members: 2, rank: 2 })).toBeNull();
    expect(schoolRowFacts({ school: 'Lycée Pétion', members: null, rank: null })).toBeNull();
    expect(schoolRowFacts({ school: 'Lycée Pétion', members: 3, rank: null })).toEqual({ members: 3, rank: null });
    expect(schoolRowFacts({ school: 'Lycée Pétion', members: 12, rank: 4 })).toEqual({ members: 12, rank: 4 });
    expect(schoolRowFacts({ school: 'Lycée Pétion', members: 12, rank: 0 })).toEqual({ members: 12, rank: null });
  });
});
