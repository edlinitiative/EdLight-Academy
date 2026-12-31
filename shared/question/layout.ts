/**
 * How exam text is laid out: lettered and numbered items on their own lines,
 * and measured values set the French way. Display only: stored text and
 * grading are never changed.
 *
 * Pure.
 */

/** Math segments blanked (same length), so nothing inside them is a marker. */
function maskMath(text: string): string {
  return text.replace(/\$\$[\s\S]*?\$\$|\$[^$\n]*\$|\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]/g, (m) => 'M'.repeat(m.length));
}

type Marker = { at: number; end: number; rank: number; style: string };

const ROMAN = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii'];
// "a)", "(a)", "a-", "A-", "1)", "1-", "ii)": the label is glued to its mark
// ("x - y" is arithmetic) and starts a word.
const MARKER = /(^|[\s:;.!?…,])(\()?([A-Ja-j]|[1-9]|i{1,3}|iv|vi{0,3})(\)|[-–](?=\s)|(?<=[A-H])\.(?=\s+[\p{Lu}(]))/gu;

function markersOf(masked: string): Marker[] {
  const out: Marker[] = [];
  MARKER.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = MARKER.exec(masked)) !== null) {
    const [, lead, open = '', label, close] = m;
    const at = m.index + lead.length;
    const end = at + open.length + label.length + close.length;
    const before = masked.slice(0, at);
    const after = masked.slice(end);
    // "(1) des deux (2) questions" writes a number out, it lists nothing.
    if (open && /\d/.test(label)) continue;
    // "… a) et b)", "… du couple b)." point back at items.
    if (/^\s*(?:(?:et|ou|and)\b|[.;,:]|$)/i.test(after)) continue;
    if (/\b(?:couple|cas)\s+$/i.test(before)) continue;
    // "A." opens a part only after a sentence, never inside one (initials).
    if (close === '.' && !/(?:^|[.:;!?)\n])\s*$/.test(before)) continue;
    if (close === ')' && !open) {
      // "(cas a)": the ")" closes a parenthesis, it marks nothing.
      const paren = before.lastIndexOf('(');
      if (paren >= 0 && at - paren < 60 && !before.slice(paren).includes(')')) continue;
    }
    // "Utiliser les résultats de a) et b)" points at items, it doesn't list them.
    if (/(?:\bquestions?|\bparties?|\bde|\bdes|\ben|\bau|\bet|\bou|\bsoit)\s+$/i.test(before) && !/[.:;!?]\s*$/.test(before)) continue;
    const dash = close !== ')';
    // "1- 2-" inside a sentence is a range or a key, not a list.
    if (dash && /\d/.test(label) && !/(?:^|[:;.!?…\n])\s*$/.test(before)) continue;
    const roman = ROMAN.indexOf(label);
    const kind = close === '.' ? '.' : dash ? '-' : ')';
    const style = `${kind}${/\d/.test(label) ? '1' : label === label.toUpperCase() ? 'A' : 'a'}`;
    if (roman >= 0) out.push({ at, end, rank: roman, style: `${kind}i` });
    if (label.length === 1) {
      const rank = /\d/.test(label) ? Number(label) - 1 : label.toLowerCase().charCodeAt(0) - 97;
      out.push({ at, end, rank, style });
    }
  }
  return out;
}

/**
 * Put each item of an inline list on its own line: "A- … (10%). B- Choose a
 * OR b" and "a) … b) …". Only a real sequence (a then b, 1 then 2…) with
 * words between the marks is split, never a lone mark.
 */
export function splitEnumerations(text: string): string {
  const src = String(text ?? '');
  if (src.length < 8) return src;
  const all = markersOf(maskMath(src));
  if (all.length < 2) return src;
  const breaks = new Set<number>();
  for (const style of new Set(all.map((x) => x.style))) {
    const list = all.filter((x) => x.style === style);
    let run: Marker[] = [];
    const flush = () => {
      if (run.length >= 2) run.forEach((x) => breaks.add(x.at));
      run = [];
    };
    for (const x of list) {
      if (x.rank === run.length) {
        const prev = run[run.length - 1];
        if (prev) {
          const between = src.slice(prev.end, x.at).trim();
          if (between.length < 4 || /^(?:et|ou|and|or|y|o|ak)$/i.test(between)) { run = []; continue; }
        }
        run.push(x);
      } else if (x.rank === 0) {
        flush();
        run = [x];
      }
    }
    flush();
  }
  if (!breaks.size) return src;
  let out = '';
  let last = 0;
  for (const at of [...breaks].sort((a, b) => a - b)) {
    const head = src.slice(last, at);
    out += head;
    if (out.trim() && !/\n[ \t]*$/.test(out)) out = `${out.replace(/[ \t]+$/, '')}\n`;
    last = at;
  }
  return out + src.slice(last);
}

// ── Measured values ─────────────────────────────────────────────────────────

const NNBSP = '\u202F';
// Units that cannot be mistaken for algebra, and the one-letter ones that can.
const CLEAR_UNIT = '(?:[kMmµμn]?(?:Ω|Hz|Wb|Pa|mol)|k[gmVAWJN]|[cdm]m|[mµμn][AVFHCTJsgLW]|MW|MV|eV|°C|Ω|min)';
const LOOSE_UNIT = '(?:[AVWJNCFHTKLmgsh])';
const UNIT = `(?:${CLEAR_UNIT}|${LOOSE_UNIT})(?:[²³]|\\^\\{?-?[123]\\}?)?`;
const COMPOUND = `${UNIT}(?:\\s*[/.·]\\s*${UNIT})?`;
const NUMBER = '[-−+]?\\d+(?:[.,]\\d+)?';
const QUANTITY = new RegExp(`^(${NUMBER})(\\s*|\\\\[,; ]\\s*|~)(\\\\(?:text|mathrm)\\{\\s*)?(${COMPOUND}|\\\\Omega|\\\\mu\\s*F)\\s*(\\})?$`);

const plainUnit = (u: string) => u.replace(/\\Omega/, 'Ω').replace(/\\mu\s*/, 'µ')
  .replace(/\^\{?-?([123])\}?/, (m, d) => (m.includes('-') ? '⁻' : '') + ({ 1: '¹', 2: '²', 3: '³' } as Record<string, string>)[d]);

/**
 * A label that is ONLY a number and a unit ("$2,83 A$", "82 Ω") as plain
 * text: decimal comma, upright unit, thin space. null for anything else.
 * A single letter glued to the number ("2m") stays algebra unless `science`.
 */
export function quantityLabel(label: string, science = false): string | null {
  const raw = String(label ?? '').trim();
  const math = /^\$[^$]+\$$/.test(raw);
  const inner = (math ? raw.slice(1, -1) : raw).trim()
    .replace(/\\mu\s*(?=[A-Za-z])/, 'µ').replace(/\{,\}/g, ',');
  const m = inner.match(QUANTITY);
  if (!m) return null;
  const [, number, gap, wrap, unit] = m;
  const loose = new RegExp(`^${LOOSE_UNIT}(?:[²³]|\\^.*)?$`).test(unit);
  if (loose && !gap && !wrap && !science) return null;
  return `${number.replace(/(\d)\.(\d)/, '$1,$2')}${NNBSP}${plainUnit(unit)}`;
}

/**
 * Inside formulas: "2,83" without KaTeX's space after the comma, and a unit
 * typed as letters after a number set upright with a thin space.
 */
export function frenchMath(text: string): string {
  return String(text ?? '').replace(/\$\$[\s\S]*?\$\$|\$[^$\n]*\$/g, (seg) => seg
    .replace(/(\d),(?=\d)/g, '$1{,}')
    .replace(/(\d)(?:\s+|\\[ ,;]|~)\\mu\s*F\b/g, '$1\\,\\mu\\mathrm{F}')
    .replace(new RegExp(`(\\d)(?:\\s+|\\\\ |~)(${CLEAR_UNIT}|[AVWJN])(?=\\s*(?:\\$|[,;.)]\\s))`, 'g'), (_m, d, u) => `${d}\\,\\mathrm{${u}}`));
}
