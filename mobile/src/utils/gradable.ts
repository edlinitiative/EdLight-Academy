/**
 * One gradability rule for every practice set the app builds (daily, "3 de
 * plus", Home's À travailler, mistakes, reviews, Au Bac, the diagnostic).
 *
 * isAutoGradable: the app marks the answer on the spot, with no AI grader and
 * no self-assessment: a choice question with a key, a calculation whose key
 * is one value the grader really compares (a number, with or without unit, or
 * a numeric expression such as 1/2, 2√2, π/6, 10⁻³), or a fill-in-the-blank
 * whose key is one short word answer or such a value. Free-text maths with
 * variables, complex numbers, equations, intervals or formulas is NOT: the
 * grader compares values, not expressions (shared/examUtils
 * freeTextKeyGradable).
 *
 * A free-text question is also refused when its PROMPT cannot be answered as
 * written (R20): the extraction cut it (a « or ( never closed). A probability
 * answered as a percent is accepted by the grader (shared/examUtils), so such
 * prompts stay.
 *
 * A question that cannot be answered correctly is never auto-gradable (R22):
 * a choice question whose key is not one of its options ("b,d" on a single
 * choice, a key "e" with options a–d), and any question whose statement or
 * correction says it was voided ("neutralisée", "question annulée", "pas de
 * bonne réponse"). Served, they mark a right student wrong.
 *
 * A fill-in that depended on its section's consigne is not auto-gradable
 * when the consigne could not be carried with it (no baked `context`, see
 * utils/questionContext) and the prompt alone does not say what to write
 * (needsLostInstruction): a complete statement with no blank and no hint (an
 * "identify and correct the error" item), or a numbered English / Spanish
 * exercise item with a bare blank and no word to work from ("3. She ___
 * every day.": which verb, which form?). The app would
 * mark a right answer wrong.
 *
 * gradableFirst: the order a set is filled in: auto-gradable questions first,
 * then at most WRITTEN_TOP_UP written ones, only to top up a short set. The
 * diagnostic takes none (writtenCap 0).
 */
import { freeTextKeyGradable } from './examUtils';
import { contextOf } from './questionContext';

const CHOICE_TYPES = new Set(['multiple_choice', 'qcm', 'true_false']);

/** Written (non auto-gradable) questions allowed to top up a short set. */
export const WRITTEN_TOP_UP = 2;

/** Math segments out ($…$, $$…$$, \\(…\\)): their brackets are not prose. */
function proseOf(text: string): string {
  return String(text ?? '').replace(/\$\$[\s\S]*?\$\$|\$[^$]*\$|\\\([\s\S]*?\\\)/g, ' M ');
}

/**
 * True when a free-text prompt cannot be answered as written: an opening «
 * or ( never closed (the extraction cut the sentence). A sentence ending on
 * "de" is NOT a sign ("La Joconde est une peinture de" is a fine fill-in).
 */
export function promptUnanswerable(question: string): boolean {
  const raw = String(question ?? '').trim();
  if (!raw) return false;
  const prose = proseOf(raw);
  if ((prose.match(/«/g)?.length ?? 0) !== (prose.match(/»/g)?.length ?? 0)) return true;
  return (prose.match(/\(/g)?.length ?? 0) > (prose.match(/\)/g)?.length ?? 0);
}

// "neutralisée" only about the question ("la question est neutralisée"), never
// chemistry's "une solution neutralisée par une base".
const VOIDED = /(?:question|item|exercice)\s+(?:est\s+|a\s+été\s+)?neutralis[ée]e|question\s+annul[ée]e|pas\s+de\s+bonne\s+r[ée]ponse|aucune\s+bonne\s+r[ée]ponse/i;

/** The paper itself says this question has no right answer. */
export function questionVoided(q: any): boolean {
  if (!q || typeof q !== 'object') return false;
  return VOIDED.test([q.question, q.explanation, q.model_answer].map((x) => String(x ?? '')).join(' '));
}

/**
 * A choice question's key is one of its options (the grader compares the
 * picked option's key with it). True/false keys are checked by the grader's
 * own vrai/faux sets; a question without an options map cannot be checked
 * here and is left to the key test.
 */
export function choiceKeyInOptions(q: any): boolean {
  const key = String(q?.correct ?? '').trim().toLowerCase();
  if (!key) return false;
  if (String(q?.type ?? '') === 'true_false') return true;
  const opts = q?.options;
  if (Array.isArray(opts)) {
    const idx = key.length === 1 ? key.charCodeAt(0) - 97 : -1;
    return (idx >= 0 && idx < opts.length) || opts.some((o: any) => String(o ?? '').trim().toLowerCase() === key);
  }
  if (opts && typeof opts === 'object') return Object.keys(opts).some((k) => k.trim().toLowerCase() === key);
  return true;
}

/** Voided, or a choice question whose key is not among its options: never served. */
export function cannotBeAnsweredRight(q: any): boolean {
  if (!q || typeof q !== 'object') return false;
  if (questionVoided(q)) return true;
  const type = String(q.type ?? '');
  const key = String(q.correct ?? '').trim();
  return CHOICE_TYPES.has(type) && key !== '' && !choiceKeyInOptions(q);
}

// A blank in a prompt: "___", "……", ". . .", "-----".
const BLANK_MARK = /_{2,}|\.{3,}|…|(?:\.\s){2,}\.|\(\s*(?:\.\s*){2,}\)|-{3,}/;
// The same inside a formula: "$\ldots$".
const MATH_BLANK = /\\(?:l|c)?dots\b/;
// Something to work from: "(go)", « venir », "quote", or a word list after ":".
const HINT = /\([^)]*[A-Za-zÀ-ÿ][^)]*\)|«[^»]*[A-Za-zÀ-ÿ][^»]*»|"[^"]*[A-Za-zÀ-ÿ][^"]*"|“[^”]*[A-Za-zÀ-ÿ][^”]*”|:\s*[A-Za-zÀ-ÿ]/;
// The prompt carries its own consigne ("Conjugue …", "Donnez …", "Fill in …", "Completa …").
const OWN_TASK = /\b(?:compl[eéè]t|rempli|conjugu|mett|[eé]cri|r[eé][eé]cri|souligne|corrige|accorde|transforme|choisi|donne|nomme|indique|cite|trouve|fill|complete|choose|correct|rewrite|put|supply|give|name|find|conjuga|escrib|elige|rellena|llena|konplete|ekri|ranpli|jwenn|bay)/i;
// Function words that tell an English / Spanish sentence from a French one.
// Word edges that know accented letters (\b does not: "appelées" ends in a word "es").
const words = (list: string) => new RegExp(`(?<![a-zà-ÿ])(?:${list})(?![a-zà-ÿ])`, 'gi');
const EN_WORDS = words('the|is|are|was|were|she|he|they|you|have|has|will|would|to|of|and|my|his|her|it|this|that|in|on|at');
const ES_WORDS = words('el|los|las|está|están|es|son|por|para|con|y|muy|del|yo|tú|usted|uds|ella|nosotros|quiere|tienen|hace');
const FR_WORDS = words("le|les|des|est|sont|une|du|et|au|aux|dans|sur|il|elle|nous|vous|ils|elles|être|avoir|ce|cette|qui|à|où|d['’]|l['’]|qu['’]|j['’]");
const count = (re: RegExp, text: string) => text.match(re)?.length ?? 0;
/** A sentence of a foreign-language exercise (English, Spanish), where a bare blank tests grammar. */
function foreignSentence(text: string): boolean {
  return Math.max(count(EN_WORDS, text), count(ES_WORDS, text)) > count(FR_WORDS, text);
}
// "3. …", "c) …", "B- …": an item of a numbered exercise.
const ITEM_MARK = /^\s*(?:\d{1,2}|[a-z])\s*[.)\-–]\s/i;

/**
 * True when a fill-in cannot be answered without the consigne it lost (see
 * header). Choice questions, a baked consigne, a hint or a task in the prompt
 * itself all make it answerable.
 */
export function needsLostInstruction(q: any): boolean {
  if (!q || typeof q !== 'object' || String(q.type ?? '') !== 'fill_blank') return false;
  if (contextOf(q)?.instruction) return false;
  const opts = q.options;
  if ((Array.isArray(opts) && opts.length) || (opts && typeof opts === 'object' && Object.keys(opts).length)) return false;
  const text = proseOf(String(q.question ?? '')).trim();
  if (!text || HINT.test(text) || OWN_TASK.test(text)) return false;
  // No blank: a statement (not a question) has nothing to fill without its consigne.
  if (!BLANK_MARK.test(text) && !MATH_BLANK.test(String(q.question ?? ''))) return /[.!]["”»]?$/.test(text);
  // A numbered English / Spanish item with a bare blank: which form, which word?
  return ITEM_MARK.test(text) && foreignSentence(text);
}

export function isAutoGradable(q: any): boolean {
  if (!q || typeof q !== 'object') return false;
  const type = String(q.type ?? '');
  const key = q.correct ?? q.final_answer;
  if (questionVoided(q)) return false;
  if (CHOICE_TYPES.has(type)) return key != null && String(key).trim() !== '' && choiceKeyInOptions(q);
  if ((type === 'calculation' || type === 'fill_blank') && promptUnanswerable(String(q.question ?? ''))) return false;
  if (needsLostInstruction(q)) return false;
  if (type === 'calculation') {
    const k = String(q.final_answer ?? q.correct ?? '').trim();
    return k.length > 0 && k.length <= 40 && freeTextKeyGradable(k);
  }
  if (type === 'fill_blank') {
    const k = String(q.correct ?? '').trim();
    // One short item, not a list ("Palabras: …, …, …").
    if (!(k.length > 0 && k.length <= 40 && !/[\n;]/.test(k) && k.split(',').length <= 2)) return false;
    return freeTextKeyGradable(k, { allowText: true });
  }
  return false;
}

/**
 * The first `n` of `items` (already in preference order) under the rule:
 * every auto-gradable item first, in order, then written ones (in order) only
 * while the set is short, at most `writtenCap` of them.
 */
export function gradableFirst<T>(items: T[], n: number, questionOf: (x: T) => any, writtenCap = WRITTEN_TOP_UP): T[] {
  const max = Math.max(0, n | 0);
  const auto: T[] = [];
  const written: T[] = [];
  for (const x of items ?? []) {
    const q = questionOf(x);
    if (cannotBeAnsweredRight(q)) continue; // never served, not even as a top-up
    (isAutoGradable(q) ? auto : written).push(x);
  }
  const out = auto.slice(0, max);
  const room = Math.min(Math.max(0, writtenCap), max - out.length);
  return room > 0 ? [...out, ...written.slice(0, room)] : out;
}

/**
 * A practice paper without the questions that cannot be answered right
 * (R24): the take screen drops them even from sets built before the filter
 * (a daily saved this morning, a chapter set). `keep` lists the old flat
 * indices that stay, in order (null when nothing was dropped), so a draft's
 * per-index records can follow (remapIndexed). A paper with nothing
 * answerable left is returned as is.
 */
export function withoutUnanswerable(paper: any): { paper: any; keep: number[] | null } {
  const sections: any[] = Array.isArray(paper?.sections) ? paper.sections : [];
  const keep: number[] = [];
  let i = 0;
  let dropped = 0;
  const next = sections.map((sec: any) => {
    const qs: any[] = Array.isArray(sec?.questions) ? sec.questions : [];
    return {
      ...sec,
      questions: qs.filter((q) => {
        const at = i++;
        if (cannotBeAnsweredRight(q)) { dropped++; return false; }
        keep.push(at);
        return true;
      }),
    };
  });
  if (!dropped || !keep.length) return { paper, keep: null };
  return { paper: { ...paper, sections: next.filter((s) => s.questions.length > 0) }, keep };
}

/** Per-question records keyed by an old flat index, re-keyed to the new ones (`keep` from withoutUnanswerable); dropped ones go. */
export function remapIndexed<T>(rec: Record<number, T> | null | undefined, keep: number[]): Record<number, T> {
  const out: Record<number, T> = {};
  if (!rec || typeof rec !== 'object') return out;
  keep.forEach((oldIdx, newIdx) => { if (Object.prototype.hasOwnProperty.call(rec, oldIdx)) out[newIdx] = (rec as any)[oldIdx]; });
  return out;
}

/** An old flat position on the new paper: the first kept question at or after it (else the last). */
export function remapPosition(pos: number, keep: number[]): number {
  const i = keep.findIndex((k) => k >= pos);
  return i >= 0 ? i : Math.max(0, keep.length - 1);
}
