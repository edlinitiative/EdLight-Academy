/**
 * Where inline math may wrap (R18). KaTeX lets an inline formula break after
 * any top-level relation AND any binary operator, so a correction could read
 * "= 50(6 +" / "99 × 2)": the student rebuilds the equation across lines.
 *
 * Here each stretch between two relations ("=", "≈", "≤", "⇒"…) is wrapped in
 * braces, which KaTeX sets as one unbreakable group: a chain now breaks only
 * after a relation, and a stretch that does not fit moves to the next line
 * whole. Stretches longer than GROUP_MAX source characters are left as they
 * were (they may still need to wrap inside). Display math ($$…$$) and
 * alignment environments are not touched.
 */

/** Longest stretch (LaTeX source characters) kept on one line. */
export const GROUP_MAX = 48;

const REL_CMDS = ['approx', 'neq', 'ne', 'leq', 'geq', 'le', 'ge', 'Rightarrow', 'Leftrightarrow', 'iff', 'implies', 'equiv', 'simeq'];
const BINOP_CMDS = new Set(['times', 'cdot', 'pm', 'mp', 'div']);

/** Length of the relation token at `i` (0 when there is none). */
function relationAt(s: string, i: number): number {
  const ch = s[i];
  if (ch === '=' || ch === '<' || ch === '>') return 1;
  if (ch !== '\\') return 0;
  for (const c of REL_CMDS) {
    if (s.startsWith(c, i + 1) && !/[A-Za-z]/.test(s[i + 1 + c.length] ?? '')) return c.length + 1;
  }
  return 0;
}

/** True when `piece` has a binary operator at its top level (where KaTeX could break it). */
function hasTopLevelBinop(piece: string): boolean {
  let depth = 0;
  for (let i = 0; i < piece.length; i++) {
    const ch = piece[i];
    if (ch === '\\') {
      const m = /^[A-Za-z]+/.exec(piece.slice(i + 1));
      const name = m?.[0] ?? '';
      if (name === 'left') depth++;
      else if (name === 'right') depth = Math.max(0, depth - 1);
      else if (depth === 0 && BINOP_CMDS.has(name)) return true;
      i += Math.max(1, name.length);
      continue;
    }
    if (ch === '{') depth++;
    else if (ch === '}') depth = Math.max(0, depth - 1);
    else if (depth === 0 && (ch === '+' || ch === '-') && i > 0) return true;
  }
  return false;
}

/**
 * Every top-level bracket "(…)" holding an operator, with what is stuck to it
 * (a script, a letter factor: "(-2-3i)z", "(x+1)^2"), wrapped in braces so
 * KaTeX never breaks inside it (R22: "(−2 −" / "3i)z" split a factor across
 * lines). Brackets longer than GROUP_MAX are left free to wrap.
 */
export function groupParens(tex: string): string {
  const s = String(tex ?? '');
  if (!s.includes('(')) return s;
  let out = '';
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '\\') {
      const name = /^[A-Za-z]+/.exec(s.slice(i + 1))?.[0] ?? '';
      if (name === 'left') depth++;
      else if (name === 'right') depth = Math.max(0, depth - 1);
      const len = 1 + Math.max(1, name.length);
      out += s.slice(i, i + len);
      i += len - 1;
      continue;
    }
    if (ch === '{') depth++;
    else if (ch === '}') depth = Math.max(0, depth - 1);
    if (ch !== '(' || depth > 0) { out += ch; continue; }
    // The matching ")" (nested brackets and braces inside are skipped).
    let level = 0;
    let j = i;
    for (; j < s.length; j++) {
      if (s[j] === '(' || s[j] === '{') level++;
      else if (s[j] === ')' || s[j] === '}') { level--; if (level === 0) break; }
    }
    if (j >= s.length || s[j] !== ')') { out += ch; continue; }
    let end = j + 1;
    // A script ("^2", "^{2}", "_n") and a letter factor ("z", "x") stay with it.
    for (;;) {
      const rest = s.slice(end);
      const m = /^[\^_](?:\{[^{}]*\}|[A-Za-z0-9])/.exec(rest) ?? /^[A-Za-z](?![A-Za-z])/.exec(rest);
      if (!m) break;
      end += m[0].length;
    }
    const group = s.slice(i, end);
    const inner = s.slice(i + 1, j);
    if (group.length <= GROUP_MAX && /[+\-]|\\(?:times|cdot|pm|mp|div)(?![A-Za-z])/.test(inner.replace(/^\s*-/, ''))) {
      out += `{${group}}`;
      i = end - 1;
    } else {
      out += ch;
    }
  }
  return out;
}

/**
 * One inline formula (no delimiters) with every top-level stretch between
 * relations that could break inside wrapped in braces.
 */
export function groupBetweenRelations(tex: string): string {
  const s = String(tex ?? '');
  if (!s || /\\begin|&|\\\\/.test(s)) return s;
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  let found = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '\\') {
      const m = /^[A-Za-z]+/.exec(s.slice(i + 1));
      const name = m?.[0] ?? '';
      if (depth === 0) {
        const rel = relationAt(s, i);
        if (rel) { parts.push(s.slice(start, i), s.slice(i, i + rel)); start = i + rel; i += rel - 1; found = true; continue; }
      }
      if (name === 'left') depth++;
      else if (name === 'right') depth = Math.max(0, depth - 1);
      i += Math.max(1, name.length);
      continue;
    }
    if (ch === '{') { depth++; continue; }
    if (ch === '}') { depth = Math.max(0, depth - 1); continue; }
    if (depth === 0) {
      const rel = relationAt(s, i);
      if (rel) { parts.push(s.slice(start, i), s.slice(i, i + rel)); start = i + rel; found = true; }
    }
  }
  if (!found) return groupParens(s);
  parts.push(s.slice(start));
  return parts.map((p, k) => {
    if (k % 2 === 1) return p; // a relation
    const body = p.trim();
    if (!body || !hasTopLevelBinop(body)) return p;
    // Too long to keep on one line: it may wrap, but never inside a bracket.
    if (body.length > GROUP_MAX) return groupParens(p);
    const lead = p.slice(0, p.length - p.trimStart().length);
    const trail = p.slice(p.trimEnd().length);
    return `${lead}{${body}}${trail}`;
  }).join('');
}

/**
 * A fraction inside an exponent or index ("e^{i\frac{\pi}{3}}") set at
 * script size: the take screen maps \frac to \dfrac (legible inline
 * fractions), which inside a script drew a full-size fraction above the line
 * (R22). \tfrac is not remapped.
 */
export function scriptFracs(tex: string): string {
  const s = String(tex ?? '');
  if (!/[\^_]\{/.test(s) || !s.includes('\\frac')) return s;
  let out = '';
  for (let i = 0; i < s.length; i++) {
    if ((s[i] === '^' || s[i] === '_') && s[i + 1] === '{' && s[i - 1] !== '\\') {
      let level = 0;
      let j = i + 1;
      for (; j < s.length; j++) {
        if (s[j] === '{') level++;
        else if (s[j] === '}') { level--; if (level === 0) break; }
      }
      out += s.slice(i, j + 1).replace(/\\d?frac(?![A-Za-z])/g, '\\tfrac');
      i = j;
      continue;
    }
    out += s[i];
  }
  return out;
}

/**
 * R26: a relation keeps its right side. KaTeX may break after any top-level
 * relation, which left "a <" / "0" and "z =" / "x + iy" on two lines. A
 * \nobreak after each relation forbids that; from the second relation on, an
 * \allowbreak BEFORE it lets a long chain still wrap ("S = {…}" / "= {…}").
 * A short "a < 0" never breaks. Alignment environments are left alone.
 */
export function bindRelations(tex: string): string {
  const s = String(tex ?? '');
  if (!s || /\\begin|&|\\\\/.test(s)) return s;
  let out = '';
  let depth = 0;
  let seen = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    let rel = 0;
    if (ch === '\\') {
      const name = /^[A-Za-z]+/.exec(s.slice(i + 1))?.[0] ?? '';
      if (name === 'left') depth++;
      else if (name === 'right') depth = Math.max(0, depth - 1);
      if (depth === 0) rel = relationAt(s, i);
      if (!rel) {
        const len = 1 + Math.max(1, name.length);
        out += s.slice(i, i + len);
        i += len - 1;
        continue;
      }
    } else if (ch === '{') { depth++; out += ch; continue; }
    else if (ch === '}') { depth = Math.max(0, depth - 1); out += ch; continue; }
    else if (depth === 0) rel = relationAt(s, i);
    if (!rel) { out += ch; continue; }
    const token = s.slice(i, i + rel);
    const before = out.trim().length > 0;
    const after = s.slice(i + rel).trim().length > 0;
    if (seen > 0 && before) out += '\\allowbreak ';
    out += token;
    // (A space after \nobreak ends the command name; reuse the source's own.)
    if (after) out += /\s/.test(s[i + rel] ?? '') ? '\\nobreak' : '\\nobreak ';
    seen++;
    i += rel - 1;
  }
  return out;
}

/** Every inline `$…$` formula of a text grouped (groupBetweenRelations); `$$…$$` only gets scriptFracs. */
export function groupInlineMath(text: string): string {
  return String(text ?? '').replace(/(\$\$[\s\S]*?\$\$)|(\\\$)|\$([^$]+?)\$/g, (m, display, escaped, inner) => {
    if (escaped) return m;
    if (display) return scriptFracs(m);
    return `$${bindRelations(groupBetweenRelations(scriptFracs(inner)))}$`;
  });
}

/**
 * A worked explanation with its numbered steps on their own lines:
 * "système : 1) 2a+b=−3 2) a+b=4" → "système :\n1) 2a+b=−3\n2) a+b=4".
 * Only when "1)" and "2)" are both there; "(2)" (an equation's number) is left.
 */
export function stepsOnLines(text: string): string {
  const s = String(text ?? '');
  if (!/(^|\s)1\)\s/.test(s) || !/\s2\)\s/.test(s)) return s;
  return s.replace(/[ \t]+(\d{1,2}\)\s)/g, '\n$1');
}
