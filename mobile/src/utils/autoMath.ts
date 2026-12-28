/**
 * A light, conservative math pass for prompts typed without LaTeX (R22).
 *
 * Some catalogue prompts write their math as plain text: "z = x + iy",
 * "|z - 1| = |z + i|". Next to prompts that ship `$…$` they read as a second
 * voice (upright letters, hyphen for minus). `autoMath` finds those stretches
 * and hands them to KaTeX as `$…$` (italic variables, true minus, the bars);
 * `unicodeMath` is the same detection for surfaces without KaTeX (words
 * flowing around a field, labels): it only swaps the hyphen for U+2212.
 *
 * Conservative on purpose: a stretch is math only when it alternates operands
 * and operators, has at least one relation or + − × between operands, and at
 * least one single-letter variable. French words never qualify (an operand is
 * a single letter, a number, a number with a letter "2x", "iy" / "bi", a call
 * "f(x)", a bracket "(−2 − 3i)" or a modulus "|z − 1|"). A "/" alone does not
 * make math ("m/s" stays a unit). Text that already has `$`, `\(` or a TeX
 * command is left alone.
 */

// An exponent: Unicode, or ASCII "^2" / "^{n}".
const SUP = '(?:[²³⁴⁵⁶⁷⁸⁹⁰¹⁻ⁿ]|\\^(?:\\d|\\{[^{}]{1,6}\\}))*';
const NUM = '\\d+(?:[.,]\\d+)?';
// What may follow an operand: a space, punctuation, an operator or the end;
// never another letter (a word, "kΩ", "µF"), an elision ("l'") or a hyphen
// joining words ("a-t-il", "R-L-C").
const END = "(?=$|[\\s.,;:!?)\\]|=+×<>≤≥≠/^²³⁴⁵⁶⁷⁸⁹⁰¹⁻ⁿ]|[-−–]\\s?[\\d(|]|−\\s?[A-Za-z]|\\s[-−–])";
// A letter may carry a combining bar (conjugate "z̄").
const LETTER = `[A-Za-z]\u0304?${END}`;
const PAIR = `(?:i[xyzb]|[by]i)${END}`;
const NUMVAR = `${NUM}(?:[a-z])?${END}`;
const CALL = `[A-Za-z]\\([A-Za-z0-9 ;,]{1,10}\\)${END}`;
// "–" (en dash) is how much of the catalogue types a minus.
const OP = '\\s?(?:=|\\+|-|−|–|×|<|>|≤|≥|≠|/)\\s?';
const UNARY = '(?:[-−–]\\s?)?';

/** Operand without brackets / bars (the inner grammar of a bracket). */
const BASIC = `(?:${CALL}|${PAIR}|${NUMVAR}|${LETTER})${SUP}`;
const INNER = `${UNARY}${BASIC}(?:${OP}${UNARY}${BASIC}){1,6}`;
// Brackets multiply by juxtaposition: "(x + 3)(2x – 2)", "(−2 − 3i)z".
const ONE_BRACKET = `\\((?:${INNER})\\)${SUP}`;
const BRACKET = `${ONE_BRACKET}(?:\\s?${ONE_BRACKET})*(?:[A-Za-z]${END})?${SUP}`;
const MODULUS = `\\|(?:${INNER}|${BASIC})\\|${SUP}`;
const OPERAND = `(?:${MODULUS}|${BRACKET}|${BASIC})`;
// A stretch may end on its relation when the blank follows: "|z| =" at the end.
const SPAN = new RegExp(`(?<![A-Za-zÀ-ÿ0-9'’$\\\\|-])${UNARY}${OPERAND}(?:(?:${OP}${UNARY}${OPERAND}){1,10}(?:\\s?=(?=\\s*(?:$|[.…_])))?|\\s?=(?=\\s*(?:$|[.…_])))(?![A-Za-zÀ-ÿ0-9])`, 'g');

/** Already marked up (delimiters or a TeX command): never touched. */
const MARKED = /\$|\\\(|\\\[|\\[A-Za-z]/;

function isMathSpan(span: string): boolean {
  // A relation, or + − × between operands (a lone "/" is a unit: "m/s").
  if (!/[=+×<>≤≥≠]|\s[-−–]\s|[\w)|²³][-−–][\w(|]/.test(span)) return false;
  // Letters joined by hyphens are words or names ("a-t", "R-L-C").
  if (/^[A-Za-z](?:[-–][A-Za-z])+$/.test(span)) return false;
  // At least one variable: a letter that is not just a unit after a number.
  if (!/[A-Za-z]/.test(span)) return false;
  // "A - B" between two capitals with spaces reads as a dash in prose.
  if (/^[A-Z] [-−] [A-Z]$/.test(span)) return false;
  return true;
}

function eachSpan(text: string, fn: (span: string) => string): string {
  const s = String(text ?? '');
  if (!s || MARKED.test(s)) return s;
  return s.replace(SPAN, (m) => {
    const lead = m.match(/^\s*/)?.[0] ?? '';
    const trail = m.match(/\s*$/)?.[0] ?? '';
    const body = m.trim();
    return isMathSpan(body) ? `${lead}${fn(body)}${trail}` : m;
  });
}

/** Unmarked math stretches wrapped as `$…$` for KaTeX. */
export function autoMath(text: string): string {
  return eachSpan(text, (span) => `$${span
    .replace(/[−–]/g, '-')
    // A decimal comma stays a decimal comma (KaTeX spaces a bare ",").
    .replace(/(\d),(\d)/g, '$1{,}$2')}$`);
}

/** The same stretches with a true minus, for text drawn without KaTeX. */
export function unicodeMath(text: string): string {
  const s = String(text ?? '');
  if (/\\[A-Za-z]/.test(s.replace(/\$[^$]*\$/g, ''))) return s;
  // Inside `$…$` every hyphen is a minus; outside, only in a math stretch.
  return s.split(/(\$[^$]+\$)/).map((part) => (part.startsWith('$') && part.endsWith('$') && part.length > 1
    ? part.replace(/-/g, '−')
    : eachSpan(part, (span) => span.replace(/[-–]/g, '−')))).join('');
}

/**
 * A format example for a free-text field whose key is an equation or an
 * expression ("Ex. y = 2x + 1"), never the answer itself. Null for a plain
 * number or word (the field keeps "Ta réponse").
 */
export function answerFormatExample(answer: unknown): string | null {
  const a = String(answer ?? '').replace(/\$/g, '').trim();
  if (!a || a.length > 40 || /\\[A-Za-z]/.test(a)) return null;
  // One answer, no words: no "; " lists, no "et / ou", no "a, b" pairs.
  if (/[À-ÿ;≈]|[A-Za-z]{2,}|,(?!\d)/.test(a)) return null;
  const norm = (x: string) => x.replace(/^Ex\.\s*/, '').replace(/[−–]/g, '-').replace(/\s/g, '');
  const pick = (ex: string, alt: string) => (norm(ex) === norm(a) ? alt : ex);
  /** The one variable of an algebraic expression ("2x + 1", "-x"), else null (units: "30 s", "10 m/s"). */
  const variableOf = (expr: string): string | null => {
    const e = expr.replace(/\s*([+\-−*/^=()×])\s*/g, '$1').trim();
    if (/\d\s+[A-Za-z]|[A-Za-z]\s+\d|\s/.test(e)) return null; // juxtaposed with a space: a unit
    const letters = new Set(e.match(/[A-Za-z]/g) ?? []);
    if (letters.size !== 1) return null;
    const v = [...letters][0];
    return /[a-z]/.test(v) && /[+\-−*/^×]|\d[a-z]/.test(e) ? v : null;
  };
  const eq = /^([A-Za-z])(\([a-z]\))?\s*=\s*(.+)$/.exec(a);
  if (eq) {
    const lhs = `${eq[1]}${eq[2] ?? ''}`;
    const v = variableOf(eq[3]);
    return v && v !== eq[1] ? pick(`Ex. ${lhs} = 2${v} + 1`, `Ex. ${lhs} = 3${v} − 2`) : null;
  }
  if (/=/.test(a)) return null;
  // A complex number "a + bi".
  if (/^[-−]?\d*(?:[.,]\d+)?\s*[+\-−]\s*\d*(?:[.,]\d+)?\s*i$/.test(a) || /^[-−]?\d+(?:[.,]\d+)?\s*i$/.test(a)) {
    return pick('Ex. 2 − 3i', 'Ex. 1 + 4i');
  }
  // An expression in one variable "2x + 1".
  const v = variableOf(a);
  return v && v !== 'i' ? pick(`Ex. 3${v} + 1`, `Ex. 2${v} − 5`) : null;
}
