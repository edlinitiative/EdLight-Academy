/**
 * The statement several sub-questions share. The catalogue keeps it inside the
 * FIRST one ("2- On considère un courant … \n a) La valeur de l'impédance"),
 * so "2.b L'amplitude du courant est :" arrived with no data at all.
 *
 * Pure.
 */
import { splitEnumerations } from './layout';

export type SharedStem = { stem: string; figure?: string };

/** "2.b" → { group: "2", sub: 1 }; "3" or "B" → null. */
export function subPart(number: unknown): { group: string; sub: number } | null {
  const m = String(number ?? '').trim().match(/^(.*?(?:\d|\b[IVX]+))\s*(?:[.\-)]\s*|\s+)?\(?([a-hA-H])\)?\.?$/);
  if (!m) return null;
  return { group: m[1].toLowerCase(), sub: m[2].toLowerCase().charCodeAt(0) - 97 };
}

/** The text before a first sub-question's own "a)", or ''. */
export function preambleOf(question: unknown): string {
  const text = splitEnumerations(String(question ?? '')).trim();
  const at = text.search(/(?:^|\n|\s)\(?(?:a|A|i)\)\s|\n\s*(?:a|A)\s?[-–.]\s|(?<=[.:]\s)(?:a|A)[-–.]\s/);
  if (at <= 0) return '';
  const head = text.slice(0, at).replace(/^\s*\d{1,2}\s*[-.)]\s+/, '').trim();
  return head.length >= 25 ? head : '';
}

function groupOf(q: any, section: any): any[] {
  const mine = subPart(q?.number);
  if (!mine) return [];
  return (section?.questions ?? []).filter((x: any) => subPart(x?.number)?.group === mine.group);
}

/**
 * What `q` needs from the sub-question that carries the statement: null for
 * the first one itself (it shows it) and for items without one.
 */
export function sharedStemOf(q: any, section: any): SharedStem | null {
  const siblings = groupOf(q, section);
  const first = siblings[0];
  if (!first || siblings.length < 2 || first === q || String(first.number) === String(q?.number)) return null;
  const stem = preambleOf(first.question);
  if (!stem) return null;
  const figure = first.has_figure && !q?.has_figure ? String(first.figure_description ?? '').trim() : '';
  return { stem, ...(figure ? { figure } : {}) };
}

// Words that point at something defined elsewhere.
const POINTS_ELSEWHERE = /ci-contre|\bce (?:circuit|montage)\b|^.{0,90}\bdans ce cas\b|dans ces conditions|(?:question|r[ée]sultat|r[ée]ponse|valeur)s? pr[ée]c[ée]dente?s?|pr[ée]c[ée]demment|\bas shown\b|\bvoir (?:la )?figure/i;
// Definite references a sub-question makes to its group's statement.
const DEFINITE = /\b(?:ce|cet|cette|ces)\s+\p{L}{3,}|(?:\bdu|\ble|\bla|\bles|\bl['’])\s*(?:courant|circuit|montage|condensateur|bobine|sol[ée]no[ïi]de|r[ée]sistance|mobile|solide|syst[èe]me|ressort|pendule|onde|corps|objet|image|lentille|fonction|courbe|suite|s[ée]rie|compos[ée]|solution|m[ée]lange|pile|r[ée]action|gaz|tableau|graphique|triangle|probabilit[ée]|[ée]quation|[ée]v[ée]nement|point)(?![\p{L}])|\(C\)|\b[fg]\s*(?:'|’)?\s*\(\s*x\s*\)/iu;
// Data of its own: a formula, a figure with its unit, or what it lists.
const DEFINES = /=|\bsoit\b|on (?:consid[èe]re|donne|dispose)|\d\s*[\p{L}Ω%]|d[ée]finie? par|[:«]\s*\S|\s[-–—]\s\p{Lu}/iu;

/**
 * True when a question copied out of its paper would be missing what it talks
 * about: it points elsewhere, or it is a later sub-question naming "the …" of
 * a statement that cannot be recovered. Keep those out of practice sets.
 */
export function lostItsStatement(q: any, section: any): boolean {
  const text = String(q?.question ?? '');
  if (POINTS_ELSEWHERE.test(text)) return true;
  const part = subPart(q?.number);
  if (!part || part.sub === 0) return false;
  if (sharedStemOf(q, section) || q?.context?.stem) return false;
  return DEFINITE.test(text) && !DEFINES.test(text);
}
