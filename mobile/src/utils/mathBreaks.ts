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
  if (!found) return s;
  parts.push(s.slice(start));
  return parts.map((p, k) => {
    if (k % 2 === 1) return p; // a relation
    const body = p.trim();
    if (!body || body.length > GROUP_MAX || !hasTopLevelBinop(body)) return p;
    const lead = p.slice(0, p.length - p.trimStart().length);
    const trail = p.slice(p.trimEnd().length);
    return `${lead}{${body}}${trail}`;
  }).join('');
}

/** Every inline `$…$` formula of a text grouped (groupBetweenRelations); `$$…$$` untouched. */
export function groupInlineMath(text: string): string {
  return String(text ?? '').replace(/(\$\$[\s\S]*?\$\$)|(\\\$)|\$([^$]+?)\$/g, (m, display, escaped, inner) => {
    if (display || escaped) return m;
    return `$${groupBetweenRelations(inner)}$`;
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
