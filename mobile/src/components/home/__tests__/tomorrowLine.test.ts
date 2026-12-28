import { tomorrowLine } from '../homeLayout';

describe('tomorrowLine (done hero, R12)', () => {
  it('names the chapter and the size', () => {
    expect(tomorrowLine({ kind: 'practice', chapterTitle: 'Nombres complexes', isChapter: true, subject: 'maths', count: 10, minutes: 15 }, false))
      .toBe('Demain / Nombres complexes / 10 questions');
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
