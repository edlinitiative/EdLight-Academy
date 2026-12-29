import { classLevelOf, studentSubjects, courseSubjectKey } from '../studentSubjects';

const course = (id: string, name: string, level: string, lessons = 3, extra: any = {}) => ({
  id, name, level, modules: [{ lessons: Array.from({ length: lessons }, (_, i) => ({ id: `${id}-${i}` })) }], ...extra,
});

const catalog = [
  course('eco4', 'Économie NS IV', 'NSIV'),
  course('math4', 'Mathématiques NS IV', 'NSIV'),
  course('phys4', 'Physique NS IV', 'NSIV', 0), // empty shell
  course('chem4', 'Chimie NS IV', 'NSIV', 4, { comingSoon: true }),
  course('math1', 'Mathématiques NS I', 'NSI'),
  course('chem1', 'Chimie NS1', 'NSI'),
];

describe('classLevelOf', () => {
  it("the grade's class when it has open courses", () => {
    expect(classLevelOf('NS4', catalog)).toBe('NSIV');
    expect(classLevelOf('POSTBAC', catalog)).toBe('NSIV');
  });
  it('else the first class with courses (9e, guests)', () => {
    expect(classLevelOf('9AF', catalog)).toBe('NSI');
    expect(classLevelOf(null, catalog)).toBe('NSI');
    expect(classLevelOf('NS2', catalog)).toBe('NSI');
  });
  it('null with no open course', () => {
    expect(classLevelOf('NS4', [])).toBeNull();
    expect(classLevelOf('NS4', null)).toBeNull();
  });
});

describe('studentSubjects (one subject source)', () => {
  it('class courses only, open and non-empty, no filière: alphabetical', () => {
    const out = studentSubjects({ courses: catalog, classLevel: 'NSIV' });
    expect(out.map((s) => s.subject)).toEqual(['Économie', 'Mathématiques']);
    expect(out[0].course.id).toBe('eco4');
    expect(out.every((s) => s.bacCount === 0)).toBe(true);
  });

  it('Bac filière: union of class courses and practisable Bac subjects of the série, coefficient order', () => {
    const out = studentSubjects({
      courses: catalog, classLevel: 'NSIV', track: 'SMP',
      bacCounts: { 'Mathématiques': 120, 'Physique': 40, 'Chimie': 30, 'Anglais': 22, 'Histoire-Géo': 18, 'Santé': 50, 'Philosophie': 3 },
    });
    // Santé is not an SMP subject; Philosophie has < 5 practisable questions.
    expect(out.map((s) => s.subject)).toEqual(['Mathématiques', 'Physique', 'Chimie', 'Anglais', 'Histoire-Géo', 'Économie']);
    const math = out[0];
    expect(math.course.id).toBe('math4');
    expect(math.bacCount).toBe(120);
    expect(math.coef).toBe(5);
    expect(out.find((s) => s.subject === 'Physique')!.course).toBeNull();
    expect(out.find((s) => s.subject === 'Économie')!.bacCount).toBe(0);
  });

  it('weakest first: subjects with chapters to work on lead, then the coefficient order', () => {
    const out = studentSubjects({
      courses: catalog, classLevel: 'NSIV', track: 'SMP',
      bacCounts: { 'Mathématiques': 120, 'Chimie': 30, 'Anglais': 22 },
      weakBySubject: new Map([['Anglais', 2], ['Chimie', 1]]),
    });
    expect(out.map((s) => s.subject)).toEqual(['Chimie', 'Anglais', 'Mathématiques', 'Économie']);
    expect(out[1].weak).toBe(2);
  });

  it('accepts a plain record for weak counts', () => {
    const out = studentSubjects({ courses: catalog, classLevel: 'NSI', weakBySubject: { 'Mathématiques': 1 } });
    expect(out.map((s) => s.subject)).toEqual(['Mathématiques', 'Chimie']);
  });

  it('Bac counts are ignored without a filière; nothing without a class', () => {
    expect(studentSubjects({ courses: catalog, classLevel: 'NSI', bacCounts: { 'Physique': 99 } }).map((s) => s.subject))
      .toEqual(['Chimie', 'Mathématiques']);
    expect(studentSubjects({ courses: catalog, classLevel: null })).toEqual([]);
  });

  it('two courses of one subject: the bigger one is kept', () => {
    const out = studentSubjects({ courses: [course('a', 'Maths NS I', 'NSI', 2), course('b', 'Mathématiques NS I', 'NSI', 9)], classLevel: 'NSI' });
    expect(out).toHaveLength(1);
    expect(out[0].course.id).toBe('b');
  });

  it('a course outside the Bac names keeps its own name as key', () => {
    expect(courseSubjectKey({ name: 'Géologie NS IV' })).toBe('Histoire-Géo');
    expect(courseSubjectKey({ name: 'Astronomie - NS IV' })).toBe('Astronomie');
  });
});
