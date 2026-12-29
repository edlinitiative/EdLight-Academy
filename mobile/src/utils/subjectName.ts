/**
 * The name a student READS for a subject. Ted (Dec 2026): "for Mathématiques —
 * change to Maths". Display only: the canonical subject key stays
 * "Mathématiques" everywhere it is stored, matched or graded (normalizeSubject,
 * TRACK_COEFFICIENTS, skill ids, Firestore). Every other subject is unchanged,
 * and so is the Kreyòl "Matematik".
 *
 *   subjectLabel('Mathématiques') → 'Maths'
 *   subjectLabel('MATH')          → 'Maths'
 *   subjectLabel('Physique')      → 'Physique'
 *   displaySubjectText('Mathématiques NS IV') → 'Maths NS IV'
 */

/** Spellings of the maths subject (name or code) that display as "Maths". */
const MATHS_ALIASES = new Set(['mathématiques', 'mathematiques', 'mathematics', 'math', 'maths']);

export const MATHS_LABEL = 'Maths';

/** A single subject name or code → its display label. Unknown input passes through trimmed. */
export function subjectLabel(subject: unknown): string {
  const s = String(subject ?? '').trim();
  return MATHS_ALIASES.has(s.toLowerCase()) ? MATHS_LABEL : s;
}

// Whole word only (a following letter means another word), any case.
const MATHS_WORD = /(^|[^A-Za-zÀ-ÿ])math[ée]matiques(?![A-Za-zÀ-ÿ])/gi;

/** A display string that may NAME the subject ("Mathématiques NS IV", "Mathématiques · 2024"). */
export function displaySubjectText(text: unknown): string {
  return String(text ?? '').replace(MATHS_WORD, (_, pre) => `${pre}${MATHS_LABEL}`);
}

/** Does this text name maths by its short display label ("Maths", "Maths - Partie A")? */
export function namesMathsLabel(text: unknown): boolean {
  return /(^|[^A-Za-zÀ-ÿ])maths(?![A-Za-zÀ-ÿ])/i.test(String(text ?? ''));
}
