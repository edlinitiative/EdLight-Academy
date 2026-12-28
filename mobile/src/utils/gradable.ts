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
 * gradableFirst: the order a set is filled in: auto-gradable questions first,
 * then at most WRITTEN_TOP_UP written ones, only to top up a short set. The
 * diagnostic takes none (writtenCap 0).
 */
import { freeTextKeyGradable } from './examUtils';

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

export function isAutoGradable(q: any): boolean {
  if (!q || typeof q !== 'object') return false;
  const type = String(q.type ?? '');
  const key = q.correct ?? q.final_answer;
  if (questionVoided(q)) return false;
  if (CHOICE_TYPES.has(type)) return key != null && String(key).trim() !== '' && choiceKeyInOptions(q);
  if ((type === 'calculation' || type === 'fill_blank') && promptUnanswerable(String(q.question ?? ''))) return false;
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
