jest.mock('react-native-webview', () => ({ WebView: () => null }));
import { dedupeParagraphs, calmTitle } from '../ExamSectionContext';

describe('exam section text', () => {
  it('drops a paragraph that repeats the start of an earlier one', () => {
    const raw = 'Recopier et compléter les phrases suivantes (1 à 10). Chaque question vaut 4 points.\n\nRecopier et compléter les phrases suivantes';
    expect(dedupeParagraphs(raw)).toBe('Recopier et compléter les phrases suivantes (1 à 10). Chaque question vaut 4 points.');
    expect(dedupeParagraphs('A.\n\nB.')).toBe('A.\n\nB.');
  });
  it('writes shouted titles in sentence case, keeping numerals and letters', () => {
    expect(calmTitle('PARTIE A. Complétion de phrases')).toBe('Partie A. Complétion de phrases');
    expect(calmTitle('II- COMPÉTENCE LINGUISTIQUE')).toBe('II- Compétence Linguistique');
  });
});
