import { compareSubjects, trackCoefficients, bankQuestionCount, chapterTestCount } from '../subjectOrder';

describe('compareSubjects (R18: one subject order)', () => {
  it('coefficient first, then the name (French collation)', () => {
    const co = trackCoefficients('SMP');
    const list = ['Philosophie', 'Économie', 'Chimie', 'Mathématiques', 'Physique', 'Anglais'];
    expect([...list].sort((a, b) => compareSubjects(a, b, co)))
      .toEqual(['Mathématiques', 'Physique', 'Chimie', 'Anglais', 'Philosophie', 'Économie']);
  });
  it('no filière: alphabetical, É with E', () => {
    expect(['Physique', 'Économie', 'Anglais', 'Espagnol'].sort((a, b) => compareSubjects(a, b, trackCoefficients(null))))
      .toEqual(['Anglais', 'Économie', 'Espagnol', 'Physique']);
  });
});

describe('bankQuestionCount', () => {
  const q = (id: string) => ({ id, question: `Q${id}`, options: ['a', 'b'], answer: 'a' });
  it('counts distinct parsable questions of the class only', () => {
    const quizzes = [
      { subject: 'CHEM-NSI', questions: [q('1'), q('2'), { id: 'bad', question: '', options: [] }] },
      { subject: 'chem_ns1', questions: [q('2'), q('3')] },
      { subject: 'MATH-NSII', questions: [q('9')] },
      { subject: 'phys', title: 'Physique NS I', questions: [q('4')] },
    ];
    expect(bankQuestionCount(quizzes, 'NSI')).toBe(4);
    expect(bankQuestionCount(quizzes, 'NSII')).toBe(1);
    expect(bankQuestionCount(quizzes, 'NSIV')).toBe(0);
    expect(bankQuestionCount(null, 'NSI')).toBe(0);
  });
});

describe('chapterTestCount', () => {
  it('counts chapters with lessons, and the open ones', () => {
    const courses = [
      { level: 'NSI', modules: [{ lessons: [{ id: 'a' }] }, { lessons: [] }, { lessons: [{ id: 'b' }, { id: 'c' }] }] },
      { level: 'NSI', modules: [{ lessons: [{ id: 'd' }] }] },
    ];
    expect(chapterTestCount(courses, (ids) => ids.includes('b'))).toEqual({ total: 3, open: 1 });
    expect(chapterTestCount([], () => true)).toEqual({ total: 0, open: 0 });
  });
});
