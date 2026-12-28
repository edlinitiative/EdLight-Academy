/**
 * Answer options in the prompt's math voice (R20 decision 1). A prompt's
 * formula is typeset by KaTeX (true minus "−", italic variables), while an
 * option such as "-4i" arrived as plain text: hyphen and roman i, next to
 * "−4" and an italic i in the prompt and the explanation. A WebView per option
 * is too heavy for four rows, so a short option that is ONLY a formula (digits,
 * operators, at most single-letter variables i x y z n) is set in Unicode math:
 * hyphen-minus → U+2212, the variables → mathematical italic (U+1D44E…).
 * Anything with a word, a "$", a unit or a sentence is left as written.
 */
const MATH_ITALIC: Record<string, string> = { i: '\u{1D456}', x: '\u{1D465}', y: '\u{1D466}', z: '\u{1D467}', n: '\u{1D45B}' };
const FORMULA = /^[\s\d.,+\-−*/×÷=()√π²³^ixyzn]+$/;

export function mathOptionLabel(label: string): string {
  const raw = String(label ?? '');
  const s = raw.trim();
  if (!s || s.length > 24 || !FORMULA.test(s)) return raw;
  // Variables stand alone (never two letters in a row: no words), and there is a digit, an operator or i.
  if (/[ixyzn]{2,}/.test(s) || !/[\d+\-−=√πi]/.test(s)) return raw;
  return s.replace(/-/g, '−').replace(/[ixyzn]/g, (c) => MATH_ITALIC[c]);
}
