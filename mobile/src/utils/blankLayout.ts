/**
 * Where an answer blank sits and what it shows before it is filled (R10).
 *
 *   soleTrailingBlank   one blank that ends its sentence ("… la valeur de x
 *                       est ____.") gets a full-width field on its own line
 *                       under the sentence: a big touch target, not a small
 *                       box squeezed into the last line. Sentences with
 *                       several blanks keep their fields inline.
 *   blankPlaceholder    a source hint like "(0)" or "(12,5)" must never be
 *                       the placeholder: it reads as a pre-filled answer, or
 *                       as a hint that the answer is that number. Word hints
 *                       ("(verbe)") stay; numbers fall back to "Ta réponse".
 *
 * Pure.
 */

type BlockLike = { type: string; content?: string };

/** Text that carries no words: whitespace and closing punctuation only. */
export function isTrailingPunctuation(text: string | null | undefined): boolean {
  return /^[\s.,;:!?…)\]»"'’]*$/.test(String(text ?? ''));
}

/**
 * True when the prompt has exactly one blank and nothing but punctuation
 * after it (no words, no figure).
 */
export function soleTrailingBlank(blocks: BlockLike[] | null | undefined): boolean {
  const list = blocks ?? [];
  const holes = list.map((b, i) => (b?.type === 'widget' ? i : -1)).filter((i) => i >= 0);
  if (holes.length !== 1) return false;
  return list.slice(holes[0] + 1).every((b) => b?.type === 'text' && isTrailingPunctuation(b.content));
}

/** A hint made only of a number (or a placeholder of dots / dashes / "x"). */
export function isNumericHint(hint: string | null | undefined): boolean {
  const h = String(hint ?? '').trim();
  if (!h) return true;
  return /^[\s\d.,+\-−–/×x*…_]*$/i.test(h);
}

/** The placeholder of a blank: its word hint, else the fallback ("Ta réponse"). */
export function blankPlaceholder(hint: string | null | undefined, fallback: string): string {
  return isNumericHint(hint) ? fallback : String(hint).trim();
}
