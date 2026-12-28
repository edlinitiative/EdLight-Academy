import { tomorrowLine, shortChapterTitle } from '../homeLayout';

describe('tomorrowLine (done hero, R12)', () => {
  it('names the chapter only (one line in the done hero)', () => {
    expect(tomorrowLine({ kind: 'practice', chapterTitle: 'Nombres complexes', isChapter: true, subject: 'maths', count: 10, minutes: 15 }, false))
      .toBe('Demain / Nombres complexes');
  });
  it('cuts a long chapter at a word, never mid-word, dropping a trailing connector', () => {
    expect(tomorrowLine({ kind: 'practice', chapterTitle: 'Champ magnétique et force de Laplace', isChapter: true, subject: 'physique', count: 10, minutes: 15 }, false))
      .toBe('Demain / Champ magnétique');
    expect(shortChapterTitle('Acides et bases')).toBe('Acides et bases');
    expect(shortChapterTitle('Fonctions logarithmes et exponentielles')).toBe('Fonctions logarithmes');
    expect(shortChapterTitle('Anticonstitutionnellementissimes')).toBe('Anticonstitutionnellementissimes');
  });
  it('says Examen blanc with the subject, Bac blanc alone', () => {
    expect(tomorrowLine({ kind: 'mock', chapterTitle: 'Physique', isChapter: false, subject: 'physique', count: null, minutes: 120 }, false))
      .toBe('Demain / Examen blanc / Physique');
    expect(tomorrowLine({ kind: 'bacBlanc', chapterTitle: null, isChapter: false, subject: null, count: null, minutes: 240 }, true))
      .toBe('Demen / Bak blan');
  });
  it('is hidden on a rest day', () => {
    expect(tomorrowLine(null, false)).toBeNull();
  });
});
