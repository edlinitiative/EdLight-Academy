/**
 * mathCAS.js — Lightweight CAS for EdLight Academy exam grading.
 *
 * Converts LaTeX math expressions to evaluable JavaScript, then numerically
 * compares results to check equivalence.  This lets the grading engine accept
 * answers like "√2/2" when the expected answer is "1/√2".
 *
 * NOT a full symbolic CAS — it evaluates both sides to a float and compares
 * within a tolerance.  This covers ~95 % of exam answers (numeric results,
 * simplified radicals, fractions, trig values, etc.).
 */

// ─── LaTeX → computable JS expression ───────────────────────────────────────

/**
 * Convert a LaTeX math string to a JavaScript expression that uses `Math.*`.
 *
 * Examples:
 *   "\\frac{17\\sqrt{14}}{7}"  →  "((17*Math.sqrt(14))/(7))"
 *   "2^{10}"                   →  "Math.pow(2,10)"
 *   "\\sqrt[3]{8}"             →  "Math.pow(8,1/(3))"
 *   "3\\pi"                    →  "3*Math.PI"
 */
export function latexToJs(raw: any): string | null {
  if (!raw || typeof raw !== 'string') return null;

  let s = raw.trim();

  // Strip display-math delimiters ($, $$)
  s = s.replace(/^\$\$?|\$\$?$/g, '').trim();

  // Remove \left, \right, \big etc. — just keep the bracket
  s = s.replace(/\\(?:left|right|big|Big|bigg|Bigg)\s*/g, '');

  // \dfrac / \tfrac are \frac; "3{,}08" is the French decimal comma in LaTeX.
  s = s.replace(/\\[dt]frac/g, '\\frac');
  s = s.replace(/\{,\}/g, '.');

  // ── Multi-pass replacements ──────────────────────────────────────────────
  //
  // ORDER MATTERS: process inner constructs (\sqrt, ^{}) BEFORE \frac so
  // that by the time the \frac regex runs, the nested braces from \sqrt{14}
  // and 2^{10} are already consumed and the \frac {…}{…} groups have no
  // inner braces left.  (The regex uses [^{}]* which requires flat content.)
  //

  // \text{...} → strip (sometimes wraps units like "cm")
  s = s.replace(/\\text\{([^}]*)\}/g, '($1)');

  // ① Inner constructs first ─────────────────────────────────────────────

  // \sqrt[n]{x} → Math.pow(x, 1/(n))  — nth root, BEFORE \sqrt{x}
  for (let i = 0; i < 10; i++) {
    const before = s;
    s = s.replace(/\\sqrt\s*\[([^\]]+)\]\s*\{([^{}]*)\}/g, 'Math.pow($2,1/($1))');
    if (s === before) break;
  }

  // \sqrt{x} → Math.sqrt(x)
  for (let i = 0; i < 10; i++) {
    const before = s;
    s = s.replace(/\\sqrt\s*\{([^{}]*)\}/g, 'Math.sqrt($1)');
    if (s === before) break;
  }

  // \sqrt(x) (typed "sqrt(x)") → Math.sqrt(x)
  for (let i = 0; i < 10; i++) {
    const before = s;
    s = s.replace(/\\sqrt\s*\(([^()]*)\)/g, 'Math.sqrt($1)');
    if (s === before) break;
  }

  // x^{n} → Math.pow(x, n)  — braced exponent
  for (let i = 0; i < 10; i++) {
    const before = s;
    s = s.replace(/([0-9a-zA-Z.)]+)\s*\^\s*\{([^{}]*)\}/g, 'Math.pow($1,$2)');
    if (s === before) break;
  }

  // x^n  (single char/digit exponent, no braces)
  s = s.replace(/([0-9a-zA-Z.)]+)\s*\^\s*([0-9a-zA-Z])/g, 'Math.pow($1,$2)');

  // ② \frac AFTER inner braces are gone ──────────────────────────────────

  // \frac{a}{b} → ((a)/(b))  — multi-pass for nested fracs
  for (let i = 0; i < 10; i++) {
    const before = s;
    s = s.replace(/\\frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '(($1)/($2))');
    if (s === before) break;
  }

  // Named constants
  s = s.replace(/\\pi\b/g, 'Math.PI');

  // Trig / log functions
  const fns = ['sin', 'cos', 'tan', 'ln', 'log', 'exp', 'abs'];
  for (const fn of fns) {
    const jsFn = fn === 'ln' ? 'Math.log' : fn === 'abs' ? 'Math.abs' : `Math.${fn}`;
    s = s.replace(new RegExp(`\\\\${fn}\\s*\\{([^{}]*)\\}`, 'g'), `${jsFn}($1)`);
    s = s.replace(new RegExp(`\\\\${fn}\\s*\\(([^)]*)\\)`, 'g'), `${jsFn}($1)`);
    s = s.replace(new RegExp(`\\\\${fn}\\s*([0-9.]+|[a-zA-Z](?![a-zA-Z]))`, 'g'), `${jsFn}($1)`);
  }

  // Operators
  s = s.replace(/\\times/g, '*');
  s = s.replace(/\\cdot/g, '*');
  s = s.replace(/\\div/g, '/');
  s = s.replace(/\\pm/g, '+');          // treat ± as + for evaluation

  // Formatting commands carry no value: drop them. Any other command left
  // (\in, \infty, \cup, an unhandled function…) makes the expression
  // unreadable rather than silently dropping it: "\ln2" must never read as 2.
  s = s.replace(/\\(?:displaystyle|textstyle|mathrm|mathbf|mathit|mathsf|operatorname|quad|qquad)\b/g, '');
  s = s.replace(/\\[,;:! ]/g, '');
  if (/\\[a-zA-Z]+/.test(s)) return null;

  // Curly braces → parens
  s = s.replace(/\{/g, '(');
  s = s.replace(/\}/g, ')');

  // ── Implicit multiplication ─────────────────────────────────────────────
  s = s.replace(/([0-9])(\()/g, '$1*$2');          // 3( → 3*(
  s = s.replace(/(\))(\()/g, '$1*$2');              // )( → )*(
  s = s.replace(/(\))(Math\.)/g, '$1*$2');          // )Math. → )*Math.
  s = s.replace(/(\))([0-9a-zA-Z])/g, '$1*$2');    // )x → )*x
  s = s.replace(/([0-9])(Math\.)/g, '$1*$2');       // 3Math. → 3*Math.
  s = s.replace(/([0-9])([a-zA-Z])/g, '$1*$2');     // 3x → 3*x

  // Clean up
  s = s.replace(/\s+/g, '');
  s = s.replace(/\+-/g, '-');
  s = s.replace(/-\+/g, '-');

  // Euler's number: a lone "e" (e^{2}, 3e) — never the "e" inside Math.exp.
  s = s.replace(/(^|[^A-Za-z.])e(?![A-Za-z])/g, '$1Math.E');

  return s || null;
}

// ─── Safe numeric evaluator ─────────────────────────────────────────────────

/**
 * Safely evaluate a JS math expression string to a number.
 * Returns NaN on failure.
 */
export function safeEvaluate(expr: any): number {
  if (!expr || typeof expr !== 'string') return NaN;

  // Whitelist: only allow digits, operators, parens, dots, commas, and Math.*
  const sanitized = expr.replace(/Math\.\w+/g, '');
  if (/[^0-9+\-*/().,%e ]/.test(sanitized)) return NaN;

  try {
     
    const fn = new Function('Math', `"use strict"; return (${expr});`);
    const result = fn(Math);
    return typeof result === 'number' ? result : NaN;
  } catch {
    return NaN;
  }
}

// ─── Typed maths → LaTeX ────────────────────────────────────────────────────

const SUPERSCRIPTS: Record<string, string> = {
  '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-', '⁺': '+',
};

/**
 * What students type on a phone (and what the papers print) as LaTeX the
 * evaluator reads: √2 / √(x+1), π, x², 10⁻³, ×, ·, ÷, the minus sign "−",
 * a decimal comma between digits, and plain function names (ln 2, sqrt(3)).
 */
export function unicodeMathToLatex(raw: string): string {
  let s = String(raw ?? '');
  s = s.replace(/[−–]/g, '-').replace(/[×·∙]/g, '*').replace(/÷/g, '/');
  s = s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]+/g, (m) => `^{${[...m].map((c) => SUPERSCRIPTS[c]).join('')}}`);
  s = s.replace(/π/g, '\\pi ');
  // "pi" typed out ("-2pi/3", "Pi/4", "2PI"), only as a whole token: never
  // inside a word ("pin", "épice") or an existing \pi.
  s = s.replace(/(^|[^A-Za-zÀ-ÿ\\])pi(?![A-Za-zÀ-ÿ])/gi, '$1\\pi ');
  // √(…) and √12 / √x
  for (let i = 0; i < 5; i++) {
    const before = s;
    s = s.replace(/√\s*\(([^()]*)\)/g, '\\sqrt{$1}');
    if (s === before) break;
  }
  s = s.replace(/√\s*([0-9.]+|[a-zA-Z])/g, '\\sqrt{$1}');
  // Decimal comma between digits (French): 12,5 → 12.5 (lists use "; ").
  s = s.replace(/\{,\}/g, '.').replace(/(\d),(\d)/g, '$1.$2');
  // Plain function names → LaTeX commands.
  s = s.replace(/(^|[^\\a-zA-Z])(sqrt|ln|log|sin|cos|tan|exp)(?![a-zA-Z])/g, '$1\\$2');
  return s.trim();
}

// ─── Evaluate any expression (LaTeX or plain) ──────────────────────────────

/**
 * Evaluate an expression that might be plain text, a number, or LaTeX.
 * Tries: 1) direct parseFloat  2) LaTeX→JS→eval  3) plain expression eval
 */
export function evaluateExpression(raw: any): number {
  if (raw == null) return NaN;
  const s = unicodeMathToLatex(String(raw).trim());
  if (!s) return NaN;

  // 1.  Simple number (possibly with comma as decimal separator), or 1.5e-3
  const plain = parseFloat(s.replace(/,/g, '.'));
  if (!isNaN(plain) && /^[0-9,.\-+]+$/.test(s)) return plain;
  if (/^[-+]?\d+(?:[.,]\d+)?e[-+]?\d+$/i.test(s)) return Number(s.replace(',', '.'));
  // A comma left after the decimal commas is a list ("5, 3", "(1, 2)"): no
  // single value (JS would read it as the comma operator and keep the last).
  if (s.includes(',')) return NaN;

  // 2.  LaTeX → JS → eval
  const js = latexToJs(s);
  if (js) {
    const val = safeEvaluate(js);
    if (!isNaN(val)) return val;
  }

  // 3.  Try evaluating as-is (e.g. "17*sqrt(14)/7")
  const asIs = s
    .replace(/sqrt/gi, 'Math.sqrt')
    .replace(/pi/gi, 'Math.PI')
    .replace(/\^/g, '**');
  const val2 = safeEvaluate(asIs);
  if (!isNaN(val2)) return val2;

  return NaN;
}

// ─── Expression equivalence ────────────────────────────────────────────────

/**
 * Check whether two math expressions are numerically equivalent.
 *
 * @param {string} a - First expression (LaTeX or plain number)
 * @param {string} b - Second expression (LaTeX or plain number)
 * @param {number} [tolerance=0.001] - Absolute tolerance
 * @returns {{ equivalent: boolean, valueA: number|null, valueB: number|null }}
 */
export function areExpressionsEquivalent(a: any, b: any, tolerance = 0.001) {
  const result: { equivalent: boolean; valueA: number | null; valueB: number | null } = { equivalent: false, valueA: null, valueB: null };

  const valA = evaluateExpression(a);
  const valB = evaluateExpression(b);

  result.valueA = isNaN(valA) ? null : valA;
  result.valueB = isNaN(valB) ? null : valB;

  if (result.valueA !== null && result.valueB !== null) {
    if (Math.abs(valA) < tolerance && Math.abs(valB) < tolerance) {
      result.equivalent = true;
    } else if (Math.abs(valA) > 1) {
      // Relative comparison for larger numbers
      result.equivalent = Math.abs(valA - valB) / Math.abs(valA) < tolerance;
    } else {
      result.equivalent = Math.abs(valA - valB) < tolerance;
    }
  }

  return result;
}

// ─── Normalize answer text ─────────────────────────────────────────────────

/**
 * Normalize an answer string for comparison: strip $ delimiters, trim,
 * normalize whitespace, replace comma decimals with dots.
 */
export function normalizeAnswer(text: any): string {
  if (!text) return '';
  return String(text)
    .replace(/^\$\$?|\$\$?$/g, '')   // strip $ / $$
    .replace(/\\,/g, '')             // LaTeX thin spaces
    .replace(/\s+/g, ' ')
    .replace(/,/g, '.')              // comma → dot for decimals
    .trim()
    .toLowerCase();
}

// ─── Rounded decimals ───────────────────────────────────────────────────────

const PLAIN_DECIMAL = /^[-+]?\d+(?:[.,](\d+))?$/;

/**
 * True when `user` is a plain decimal (two significant digits or more) and
 * `expected` is an exact expression (a fraction, a root, π…), not itself a
 * plain decimal, whose value rounds to `user` at the student's own number of
 * decimals. "0,33" for 1/3 and "6,28" for 2π pass; "0,3" (one digit) and
 * "0,34" do not. A plain-decimal key keeps the caller's own tolerance.
 */
export function roundedDecimalMatches(user: any, expected: any): boolean {
  const u = String(user ?? '').trim().replace(/[−–]/g, '-');
  const e = String(expected ?? '').trim().replace(/^\$+|\$+$/g, '');
  const m = u.match(PLAIN_DECIMAL);
  if (!m || !e || PLAIN_DECIMAL.test(e)) return false;
  const digits = u.replace(/^[-+]?0*[.,]?0*/, '').replace(/[.,]/g, '');
  if (digits.length < 2) return false;
  const value = evaluateExpression(e);
  if (!Number.isFinite(value)) return false;
  const decimals = m[1]?.length ?? 0;
  if (decimals === 0) return false; // "13" is not a rounding of 12,5
  const userValue = Number(u.replace(',', '.'));
  const f = 10 ** decimals;
  return Math.abs(Math.round(value * f) / f - userValue) < 0.5 / f / 10;
}

// ─── Expressions and equations with variables ──────────────────────────────

// Points the variables are evaluated at: irrational-ish values, so a wrong
// expression agreeing with the key at every one of them is out of reach.
const SAMPLE_POINTS = [0.618, 1.732, -2.236, 3.141, -0.577, 2.718];
const MAX_IDENT = 3;

/**
 * An expression with variables as a function of them, or null when it is not
 * maths: x, y, t, v_0, "gt" (g·t), i (a formal variable: an identity that
 * holds for every value also holds for i). Words never pass: an identifier of
 * more than MAX_IDENT letters, or no digit / operator at all, is not maths.
 */
function compileWithVariables(raw: any, opts: { bareName?: boolean } = {}): { vars: string[]; at: (values: Record<string, number>) => number } | null {
  let s = unicodeMathToLatex(String(raw ?? '').trim().replace(/^\$+|\$+$/g, '')).toLowerCase();
  if (!s || /[=,;<>≤≥]/.test(s)) return null;
  // A lone name ("y") is maths only as a side of an equation.
  const bare = opts.bareName && /^[a-z](?:_\{?[a-z0-9]+\}?)?$/.test(s);
  if (!bare && !/[0-9+\-*/^()\\]/.test(s)) return null;
  // Subscripted names (v_0, x_{1}) become one placeholder letter each.
  const subs = new Map<string, string>();
  s = s.replace(/([a-z])_\{?([a-z0-9]+)\}?/g, (m) => {
    if (!subs.has(m)) subs.set(m, String.fromCharCode(65 + subs.size));
    return subs.get(m)!;
  });
  if (subs.size > 20) return null;
  const js = latexToJs(s);
  if (!js) return null;
  const vars = new Set<string>();
  let bad = false;
  const body = js.replace(/Math\.[A-Za-z]+|[A-Za-z]+/g, (id) => {
    if (id.startsWith('Math.')) return id;
    if (id.length > MAX_IDENT) { bad = true; return id; }
    for (const ch of id) vars.add(ch);
    return `(${[...id].map((ch) => `V.${ch}`).join('*')})`;
  })
    .replace(/\)\(/g, ')*(')
    .replace(/\)(\d|Math\.)/g, ')*$1');
  if (bad || !vars.size) return null;
  // Same whitelist as safeEvaluate once the variables are taken out.
  if (/[^0-9+\-*/().,%e ]/.test(body.replace(/Math\.\w+|V\.[A-Za-z]/g, ''))) return null;
  let fn: (Math: Math, V: Record<string, number>) => unknown;
  try {
    fn = new Function('Math', 'V', `"use strict"; return (${body});`) as any;
  } catch { return null; }
  return {
    vars: [...vars].sort(),
    at: (values) => {
      try { const r = fn(Math, values); return typeof r === 'number' ? r : NaN; } catch { return NaN; }
    },
  };
}

/** The variable values of sample point k for a set of names (each name its own value). */
function pointFor(names: string[], k: number): Record<string, number> {
  const out: Record<string, number> = {};
  names.forEach((n, j) => { out[n] = SAMPLE_POINTS[(k + 2 * j) % SAMPLE_POINTS.length] * (1 + 0.37 * j); });
  return out;
}

const close = (a: number, b: number) => Math.abs(a - b) <= 1e-7 * Math.max(1, Math.abs(a), Math.abs(b));

/**
 * Two expressions with variables that are the same function: equal at every
 * sample point ("2x+1" and "1 + 2x", "(x-1)(x+1)" and "x^2-1"). False when
 * either is not maths or has no variable (plain numbers go through
 * areExpressionsEquivalent).
 */
export function expressionsWithVariablesEquivalent(a: any, b: any): boolean {
  const fa = compileWithVariables(a);
  const fb = compileWithVariables(b);
  if (!fa || !fb) return false;
  const names = [...new Set([...fa.vars, ...fb.vars])];
  let seen = 0;
  for (let k = 0; k < SAMPLE_POINTS.length; k++) {
    const p = pointFor(names, k);
    const x = fa.at(p);
    const y = fb.at(p);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    if (!close(x, y)) return false;
    seen++;
  }
  return seen >= 3;
}

/** "L = R" as L − R, or null when it is not exactly one equation of maths. */
function equationSides(raw: any): { f: (p: Record<string, number>) => number; vars: string[] } | null {
  const s = String(raw ?? '').trim().replace(/^\$+|\$+$/g, '');
  const parts = s.split('=');
  if (parts.length !== 2 || !parts[0].trim() || !parts[1].trim()) return null;
  const numericOrVar = (side: string) => {
    const c = compileWithVariables(side, { bareName: true });
    if (c) return c;
    const v = evaluateExpression(side);
    return Number.isFinite(v) ? { vars: [] as string[], at: () => v } : null;
  };
  const l = numericOrVar(parts[0]);
  const r = numericOrVar(parts[1]);
  if (!l || !r) return null;
  const vars = [...new Set([...l.vars, ...r.vars])];
  if (!vars.length) return null;
  return { vars, f: (p) => l.at(p) - r.at(p) };
}

/**
 * Two equations with the same solutions: L₁ − R₁ = k·(L₂ − R₂) for one
 * constant k ≠ 0 at every sample point. "y=2x+1", "2x+1=y", "2x−y+1=0" and
 * "2y=4x+2" are one line; "y=2x" is another.
 */
export function equationsEquivalent(a: any, b: any): boolean {
  const ea = equationSides(a);
  const eb = equationSides(b);
  if (!ea || !eb) return false;
  const names = [...new Set([...ea.vars, ...eb.vars])];
  let ratio: number | null = null;
  let seen = 0;
  for (let k = 0; k < SAMPLE_POINTS.length; k++) {
    const p = pointFor(names, k);
    const x = ea.f(p);
    const y = eb.f(p);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    if (Math.abs(y) < 1e-9) { if (Math.abs(x) > 1e-7) return false; continue; }
    const q = x / y;
    if (Math.abs(q) < 1e-9) return false;
    if (ratio == null) ratio = q;
    else if (!close(q, ratio)) return false;
    seen++;
  }
  return seen >= 3;
}

// ─── Public API for grading ────────────────────────────────────────────────

/**
 * Enhanced answer checking: tries text matching first, then CAS equivalence.
 * Returns { correct: boolean, method: string, details: object }
 */
export function checkWithCAS(userAnswer: any, correctAnswer: any) {
  const user = normalizeAnswer(userAnswer);
  const correct = normalizeAnswer(correctAnswer);

  if (!user || !correct) return { correct: false, method: 'empty', details: {} };

  // 1.  Exact text match
  if (user === correct) return { correct: true, method: 'exact', details: {} };

  // 2.  Accent-normalized text match
  const norm = (s: string) =>
    s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
  if (norm(user) === norm(correct))
    return { correct: true, method: 'normalized', details: {} };

  // 3.  CAS numeric equivalence
  const cas = areExpressionsEquivalent(userAnswer, correctAnswer);
  if (cas.equivalent) {
    return { correct: true, method: 'cas', details: cas };
  }

  // 3b. A decimal rounding of an exact value: 0,33 for 1/3, 6,28 for 2π,
  //     1,41 for √2 (at least two significant digits, rounded at the
  //     student's own number of decimals).
  if (roundedDecimalMatches(userAnswer, correctAnswer)) {
    return { correct: true, method: 'rounded', details: cas };
  }

  // 3c. Equations and expressions with variables, compared as functions:
  //     "2x+1=y" for "y=2x+1", "1 + 2x" for "2x+1".
  if (equationsEquivalent(userAnswer, correctAnswer)) {
    return { correct: true, method: 'equation', details: cas };
  }
  if (expressionsWithVariablesEquivalent(userAnswer, correctAnswer)) {
    return { correct: true, method: 'identity', details: cas };
  }

  // 4.  Not equivalent
  return { correct: false, method: 'cas', details: cas };
}
