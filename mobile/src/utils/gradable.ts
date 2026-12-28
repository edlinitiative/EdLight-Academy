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

export function isAutoGradable(q: any): boolean {
  if (!q || typeof q !== 'object') return false;
  const type = String(q.type ?? '');
  const key = q.correct ?? q.final_answer;
  if (CHOICE_TYPES.has(type)) return key != null && String(key).trim() !== '';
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
  for (const x of items ?? []) (isAutoGradable(questionOf(x)) ? auto : written).push(x);
  const out = auto.slice(0, max);
  const room = Math.min(Math.max(0, writtenCap), max - out.length);
  return room > 0 ? [...out, ...written.slice(0, room)] : out;
}
