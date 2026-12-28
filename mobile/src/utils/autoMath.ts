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
// R24: the overline U+0305 too (the bank uses both).
const BAR = '[\\u0304\\u0305]';
const LETTER = `[A-Za-z]${BAR}?${END}`;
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
  // R26: a conjugate bar before the operator counts ("z̄-3i").
  if (!/[=+×<>≤≥≠]|\s[-−–]\s|[\w)|²³\u0304\u0305][-−–][\w(|]/.test(span)) return false;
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

/**
 * R26: a dotted blank ("........", "…", "____") right after a relation, or
 * ending the text, is dropped: the field under the prompt is the blank, and
 * the leader alone wrapped onto its own line ("b =" / "........"). Leaders in
 * the middle of a sentence ("la ........ de") are kept.
 */
export function dropBlankLeaders(text: string): string {
  const s = String(text ?? '');
  if (!/\.{3}|…|_{3}|\\[lc]?dots/.test(s)) return s;
  // TeX leaders: "$b = \\ldots \\ldots$" → "$b =$", a lone "$\\dots$" ending the text goes.
  const TEXDOTS = '(?:\\\\[lc]?dots\\s*)+';
  const tex = s
    .replace(new RegExp(`([=<>]|\\\\(?:le|ge|leq|geq|neq))\\s*${TEXDOTS}(?=\\$)`, 'g'), '$1')
    .replace(new RegExp(`\\s*\\$\\s*${TEXDOTS}\\$\\s*([.?!]?)\\s*$`), (m, p: string) => (p && p !== '.' ? ` ${p}` : ''));
  if (tex !== s) return dropBlankLeaders(tex);
  const LEADER = '(?:\\.{3,}|…+|_{3,})(?:\\s*(?:\\.{3,}|…+|_{3,}))*';
  return s
    // After a relation (or a formula closing on one: "$|z|=$ ....").
    // (Only when the line ends there: "x = ...... cm" keeps its blank.)
    .replace(new RegExp(`([=<>≤≥]\\$?)[ \\t\\u00a0]*${LEADER}(?=[ \\t\\u00a0]*(?:[.,;:?!][ \\t\\u00a0]*)?$)`, 'gm'), '$1')
    // Ending the text (only spaces / closing punctuation after it).
    .replace(new RegExp(`[ \\t\\u00a0]*${LEADER}[ \\t\\u00a0]*([.?!]?)\\s*$`), (m, p: string) => (p === '.' ? '' : p ? ` ${p}` : ''))
    .replace(/[ \t\u00a0]+$/, '');
}

/** Unmarked math stretches wrapped as `$…$` for KaTeX, then the lone variables (loneVariables). */
export function autoMath(text: string): string {
  return loneVariables(eachSpan(dropBlankLeaders(text), (span) => `$${span
    .replace(/[−–]/g, '-')
    // A conjugate bar as KaTeX draws it (a combining mark is not math).
    .replace(new RegExp(`([A-Za-z])${BAR}`, 'g'), '\\overline{$1}')
    // A decimal comma stays a decimal comma (KaTeX spaces a bare ",").
    .replace(/(\d),(\d)/g, '$1{,}$2')}$`));
}

// Lowercase letters that are also French words ("il y a") never count as a lone variable.
const WORD_LETTERS = new Set(['a', 'y']);

/**
 * In a prompt that has math (`$…$`, its own or autoMath's), a single
 * lowercase letter standing alone between words that is also a variable of
 * that math is the same variable: "Un nombre complexe z est tel que $4z = …$"
 * sets that z in math too (R24; R23 review A: "de z est θ"). Letters that
 * are French words (a, y), a unit after a number ("10 m de long") and text
 * with TeX outside its delimiters are left alone.
 */
export function loneVariables(text: string): string {
  const s = String(text ?? '');
  if (!s.includes('$') || /\\\(|\\\[/.test(s)) return s;
  const parts = s.split(/(\$\$[\s\S]*?\$\$|\$[^$]+\$)/);
  if (parts.some((p, i) => i % 2 === 0 && /\\[A-Za-z]/.test(p))) return s;
  const vars = new Set<string>();
  parts.forEach((p, i) => {
    if (i % 2) for (const c of p.replace(/\\[A-Za-z]+/g, '').match(/[a-z]/g) ?? []) vars.add(c);
  });
  for (const w of WORD_LETTERS) vars.delete(w);
  if (!vars.size) return s;
  return parts.map((p, i) => (i % 2 ? p : p.replace(/(^|[\s(«“"])([a-z])(?=$|[\s.,;:!?)»”"])/g, (m, pre: string, c: string, at: number) => {
    if (!vars.has(c)) return m;
    // A unit after a number ("3 m", "10 s").
    if (/\d\s*$/.test(p.slice(0, at + pre.length))) return m;
    return `${pre}$${c}$`;
  }))).join('');
}

/**
 * A short answer value set in the math voice, for the multi-part feedback
 * lines and the options with a radical or ± (R24): "b - 6 = 0" →
 * "$b - 6 = 0$", "± √6" → "$\pm \sqrt{6}$", "\pm \sqrt{2}" →
 * "$\pm \sqrt{2}$". Values already in `$…$`, words and plain numbers come
 * back as they are (a number stays in the sans voice).
 */
export function typesetValue(value: unknown): string {
  const s = String(value ?? '').trim();
  if (!s || s.includes('$')) return s;
  const bare = s.replace(/\\[A-Za-z]+/g, '');
  if (/[A-Za-zÀ-ÿ]{2,}/.test(bare)) return autoMath(s);
  if (/\\[A-Za-z]|[√±π²³^×]/.test(s)) {
    const tex = s
      .replace(/√\s*\(([^()]*)\)/g, '\\sqrt{$1}')
      .replace(/√\s*(\d+(?:[.,]\d+)?|[A-Za-z])/g, '\\sqrt{$1}')
      .replace(/±\s*/g, '\\pm ')
      .replace(/×\s*/g, '\\times ')
      .replace(/π/g, '\\pi ')
      .replace(/²/g, '^{2}')
      .replace(/³/g, '^{3}')
      .replace(/[−–]/g, '-')
      .replace(/(\d),(\d)/g, '$1{,}$2')
      .trim();
    return `$${tex}$`;
  }
  return autoMath(s);
}

/** An option label that needs the typeset voice: a radical or ± (the sans √ reads as a slash). */
export function needsTypesetOption(label: unknown): boolean {
  return /√|±|\\sqrt|\\pm/.test(String(label ?? ''));
}

/**
 * R26: does this option label carry math? A radical or ±, a formula already
 * marked up, a conjugate bar, or a stretch autoMath would typeset ("b − 6 = 0",
 * "3 + 4i", "-4i"). A plain (signed) number does not: it reads the same in
 * either voice, and a group of numbers stays native.
 */
export function optionNeedsMath(label: unknown): boolean {
  const s = String(label ?? '').trim();
  if (!s) return false;
  if (needsTypesetOption(s) || /\$|\\[A-Za-z]/.test(s) || /[A-Za-z][̄̅]/.test(s)) return true;
  if (autoMath(s).includes('$')) return true;
  // A short formula with a variable that autoMath leaves alone ("-4i", "2i").
  return /^[\s\d.,+\-−–×()²³]*[ixyzn][\s\d.,+\-−–×()²³]*$/.test(s) && /\d|[-−–]/.test(s);
}

/**
 * R26: one voice per question. When any option of the question (every part
 * of a multi-part one) needs math, every option of it is typeset.
 */
export function optionGroupTypeset(labels: unknown[]): boolean {
  return (labels ?? []).some(optionNeedsMath);
}

/**
 * An option of a typeset group, as MathText source: the math of `typesetValue`,
 * and also a plain number or a lone letter ("6", "−2", "i") in `$…$`, so the
 * group shares one face. A sentence keeps its words in prose.
 */
export function typesetOption(label: unknown): string {
  const s = String(label ?? '').trim();
  if (!s || s.includes('$')) return s;
  if (/^[-−–]?\s?\d+(?:[.,]\d+)?$/.test(s) || /^[-−–]?[A-Za-z]$/.test(s)) {
    return `$${s.replace(/[−–]/g, '-').replace(/\s/g, '').replace(/(\d),(\d)/g, '$1{,}$2')}$`;
  }
  return typesetValue(s);
}

/**
 * R26: the typeset reading of a typed answer, shown quietly under a math
 * field once it parses: "-2pi/3" → "$= -2\pi /3$", "sqrt(3)/2" →
 * "$= \sqrt{3}/2$". Null while it does not parse (an open bracket, a
 * trailing operator), for a plain number (nothing to add), for words, and for
 * a number with a unit ("12 m").
 */
export function answerReading(input: unknown): string | null {
  let s = String(input ?? '').trim();
  if (!s || s.length > 80) return null;
  s = s.replace(/^\$+|\$+$/g, '').trim();
  if (!s || s.includes('$')) return null;
  const FN = /(?<![A-Za-z\\])(?:sqrt|pi|ln|log|exp|sin|cos|tan|infty)(?![A-Za-z])/g;
  const bare = s.replace(/\\[A-Za-z]+/g, '').replace(FN, '');
  if (/[A-Za-zÀ-ÿ]{2,}/.test(bare)) return null; // a word
  if (/\d\s+[A-Za-z]/.test(bare)) return null; // a unit
  if (/^[-−–+]?\s?\d+(?:[.,]\d+)?$/.test(s)) return null; // a plain number
  // Something worth typesetting: a variable, π, √, ±, a power, a product, a minus, TeX.
  if (!/[A-Za-z√π±^*×−–-]|\\/.test(s)) return null;
  // It parses: brackets balance, no dangling operator at either end.
  let depth = 0;
  for (const ch of s) {
    if ('({['.includes(ch)) depth++;
    else if (')}]'.includes(ch)) { depth--; if (depth < 0) return null; }
  }
  if (depth !== 0) return null;
  if (/[+\-−–×*/^=<>≤≥(,±√_]$/.test(s) || /^[*/^×=<>≤≥)_]/.test(s) || /\\$/.test(s)) return null;
  if (/[+\-−–×*/^]{2,}/.test(s.replace(/\s/g, '').replace(/\*\*/g, '^'))) return null;
  const tex = s
    .replace(/\*\*/g, '^')
    .replace(/[−–]/g, '-')
    .replace(/(?<!\\)sqrt\s*\(([^()]*)\)/g, '\\sqrt{$1}')
    .replace(/√\s*\(([^()]*)\)/g, '\\sqrt{$1}')
    .replace(/√\s*(\d+(?:[.,]\d+)?|[A-Za-z])/g, '\\sqrt{$1}')
    .replace(/(?<![A-Za-z\\])pi(?![A-Za-z])/g, '\\pi ')
    .replace(/π/g, '\\pi ')
    .replace(/(?<![A-Za-z\\])(ln|log|exp|sin|cos|tan)(?![A-Za-z])/g, '\\$1 ')
    .replace(/(?<![A-Za-z\\])infty(?![A-Za-z])/g, '\\infty ')
    .replace(/±\s*/g, '\\pm ')
    .replace(/[*×]\s*/g, '\\times ')
    .replace(/≤/g, '\\le ')
    .replace(/≥/g, '\\ge ')
    .replace(/\^\(([^()]*)\)/g, '^{$1}')
    .replace(new RegExp(`([A-Za-z])${BAR}`, 'g'), '\\overline{$1}')
    .replace(/(\d),(\d)/g, '$1{,}$2')
    .replace(/\s+/g, ' ')
    .trim();
  return /[=<>]|\\le |\\ge /.test(tex) ? `$${tex}$` : `$= ${tex}$`;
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

/** A Latin letter in mathematical italic (U+1D434…; "h" is U+210E). */
function italicLetter(c: string): string {
  if (c === 'h') return 'ℎ';
  const code = c.charCodeAt(0);
  if (code >= 97 && code <= 122) return String.fromCodePoint(0x1d44e + code - 97);
  if (code >= 65 && code <= 90) return String.fromCodePoint(0x1d434 + code - 65);
  return c;
}

/**
 * R26: the native stand-in shown while KaTeX loads (a cold start can take
 * ~10 s) in the math voice too: each simple `$…$` formula as Unicode math,
 * italic letters, a true minus, spaced relations and + − ×, a conjugate bar
 * ("$\overline{z}-3i+2$" → "z̄ − 3𝑖 + 2"). Formulas with other TeX (fractions,
 * powers, roots) are left for the plain renderer.
 */
export function plainMath(text: string): string {
  return String(text ?? '').replace(/\$([^$]+)\$/g, (m, inner: string) => {
    const bars = inner.replace(/\\overline\{([A-Za-z])\}|\\bar\s*\{([A-Za-z])\}|\\bar\s+([A-Za-z])/g, (_x, a, b, c) => `${a || b || c}̄`);
    if (/[\\^_{}]/.test(bars.replace(/\{,\}/g, ','))) return m;
    const s = bars
      .replace(/\{,\}/g, ',')
      .replace(/[-–]/g, '−')
      .replace(/\s*([=+−<>×≤≥≠])\s*/g, ' $1 ')
      .replace(/\s+/g, ' ')
      .trim()
      // A sign, not an operator: at the start, after a relation or "(".
      .replace(/^− /, '−')
      .replace(/([=<>≤≥≠(]) − /g, (_y, r: string) => (r === '(' ? '(−' : `${r} −`))
      .replace(/\( /g, '(')
      .replace(/[A-Za-z]/g, italicLetter);
    return s;
  });
}
