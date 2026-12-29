// Thin re-export of the unified, cross-platform exam grading logic.
// Canonical implementation lives in /shared so web + mobile never drift.
import * as shared from '../../../shared/examUtils';
import { subjectLabel, displaySubjectText, namesMathsLabel } from './subjectName';

export * from '../../../shared/examUtils';

// ── Mobile display layer ────────────────────────────────────────────────────
// The app shows "Maths" where the website says "Mathématiques" (Ted, Dec 2026).
// These named exports shadow the star re-export above; /shared (which the
// website also uses) is untouched, and the canonical key stays "Mathématiques".

/** Display name of a canonical subject: "Mathématiques" → "Maths", "Mixed" → "Toutes matières". */
export function subjectDisplayName(subject: any): string {
  return subjectLabel(shared.subjectDisplayName(subject));
}

/** shared.normalizeSubject, plus the app's own label: "Maths" → "Mathématiques". */
export function normalizeSubject(raw: string): string {
  if (raw && raw.trim().toLowerCase() === 'maths') return 'Mathématiques';
  return shared.normalizeSubject(raw);
}

/** shared.subjectFromText, plus the app's own label, so a section titled "Maths" still resolves. */
export function subjectFromText(text: any): string {
  return shared.subjectFromText(text) || (namesMathsLabel(text) ? 'Mathématiques' : '');
}

export function composeExamTitle(parts: any): string {
  return displaySubjectText(shared.composeExamTitle(parts));
}

export function normalizeExamTitle(exam: any): string {
  return displaySubjectText(shared.normalizeExamTitle(exam));
}

export function examDisplayTitle(exam: any, fallback = 'Examen'): string {
  return displaySubjectText(shared.examDisplayTitle(exam, fallback));
}

export function displayStoredExamTitle(stored: any, exam?: any, fallback = 'Examen'): string {
  return displaySubjectText(shared.displayStoredExamTitle(stored, exam, fallback));
}
