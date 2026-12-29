import { subjectLabel, displaySubjectText, namesMathsLabel } from '../subjectName';
import {
  subjectDisplayName, normalizeSubject, subjectFromText, normalizeExamTitle, examDisplayTitle, displayStoredExamTitle,
} from '../examUtils';
import { displayCourseName } from '../courseName';

describe('subjectLabel', () => {
  it.each([
    ['Mathématiques', 'Maths'],
    ['Mathematiques', 'Maths'],
    ['MATH', 'Maths'],
    ['Math', 'Maths'],
    ['  mathématiques ', 'Maths'],
  ])('%s → %s', (input, out) => expect(subjectLabel(input)).toBe(out));

  it('leaves every other subject (and the Kreyòl name) as it is', () => {
    for (const s of ['Physique', 'Chimie', 'SVT', 'Français', 'Histoire-Géo', 'Matematik', 'Mathématiques NS4']) {
      expect(subjectLabel(s)).toBe(s);
    }
    expect(subjectLabel(null)).toBe('');
  });
});

describe('displaySubjectText', () => {
  it('renames the whole word only', () => {
    expect(displaySubjectText('Mathématiques NS IV')).toBe('Maths NS IV');
    expect(displaySubjectText('Mathématiques · 2024')).toBe('Maths · 2024');
    expect(displaySubjectText('Bac SMP / Mathématiques')).toBe('Bac SMP / Maths');
    expect(displaySubjectText('Chimie NS1')).toBe('Chimie NS1');
    expect(displaySubjectText('Mathématiquesx')).toBe('Mathématiquesx');
  });
});

describe('mobile examUtils display layer', () => {
  it('shows Maths but keeps the canonical key', () => {
    expect(subjectDisplayName('Mathématiques')).toBe('Maths');
    expect(subjectDisplayName('Mixed')).toBe('Toutes matières');
    expect(subjectDisplayName('Physique')).toBe('Physique');
    expect(normalizeSubject('mathématiques')).toBe('Mathématiques');
    expect(normalizeSubject('Maths')).toBe('Mathématiques');
  });

  it('a section titled with the label still resolves to the canonical subject', () => {
    expect(namesMathsLabel('Maths - Partie A')).toBe(true);
    expect(subjectFromText('Maths')).toBe('Mathématiques');
    expect(subjectFromText('Mathématiques - Partie A')).toBe('Mathématiques');
    expect(subjectFromText('Chimie')).toBe('Chimie');
    expect(subjectFromText('Mathsy')).toBe('');
  });

  it('exam titles lead with Maths', () => {
    const exam = { subject: 'Mathématiques', exam_title: 'Mathématiques', year: 2024 };
    expect(normalizeExamTitle(exam).startsWith('Maths')).toBe(true);
    expect(examDisplayTitle(exam)).not.toMatch(/Mathématiques/);
    expect(displayStoredExamTitle('Mathématiques · 2024')).toBe('Maths · 2024');
  });

  it('course names', () => {
    expect(displayCourseName('Mathématiques NS4')).toBe('Maths NS IV');
  });
});
