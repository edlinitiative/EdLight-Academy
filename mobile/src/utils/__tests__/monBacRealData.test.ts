jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

/**
 * MB4 (1) and (6) on the real catalogue (public/exam_catalog_index.json, the
 * file the web deploy serves) and the real chapter tags: the ranking a Bac SES
 * student sees, and the paper kinds.
 */
import { scopeFilter, paperKindOf, resolveMyExam } from '../monBac';
import { frequentChapters } from '../../components/monbac/monBacView';
import { trackCoefficients } from '../../components/courses/subjectOrder';
import { chapterInfo } from '../../data/questionChapters';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const INDEX: any[] = require('../../../../public/exam_catalog_index.json');

describe('real catalogue', () => {
  const ses = resolveMyExam({ grade: 'NS4', track: 'SES', school: null, now: new Date(2026, 11, 28) });
  const inScope = scopeFilter(ses);
  const titleOf = (id: string) => chapterInfo(id)?.title ?? '';

  it('Bac SES: Informatique "Réseaux et Internet" (7 questions) is not in the top 3', () => {
    const rows = frequentChapters(INDEX, inScope, { titleOf, coefficients: trackCoefficients('SES'), min: 5, max: 10 });
    expect(rows.length).toBeGreaterThan(3);
    expect(rows.slice(0, 3).some((r) => r.subject === 'Informatique')).toBe(false);
  });

  it('paper kinds: no Bac paper changes; undated 9e / concours papers are official; "examen blanc" is a model', () => {
    const listed = INDEX.filter((e) => !e.hidden);
    const bac = listed.filter((e) => /bac/i.test(e.level));
    const bacModele = bac.filter((e) => paperKindOf(e) === 'modele');
    expect(bacModele.length).toBe(16);
    // Exam Haiti's nicknames are official 2025 / 2024 papers.
    for (const nick of ['Turing', 'Kurt', 'Euclide', 'Boole', 'Happy', 'State']) {
      const e = bac.find((x) => x.nickname === nick);
      expect(e && paperKindOf(e)).toBe('officiel');
    }
    const nine = listed.filter((e) => /9/.test(e.level));
    expect(nine.filter((e) => paperKindOf(e) === 'modele').length).toBe(0);
    const blanc = listed.filter((e) => /examen blanc/i.test(e.exam_title));
    expect(blanc.length).toBe(3);
    expect(blanc.every((e) => paperKindOf(e) === 'modele')).toBe(true);
  });
});
