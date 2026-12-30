/**
 * A question's section context, carried with the question when it leaves its
 * paper.
 *
 * In a past paper the consigne ("Complete with the correct form of the
 * verb", "Choose the right word") and any reading text sit on the SECTION,
 * not on each question. A practice set (daily, chapter sets, Au Bac, re-asks,
 * Mes erreurs, À revoir, Créer un examen) copies single questions into its own
 * sections, so without this the student only saw "3. She ___ (go) …".
 *
 * withSectionContext bakes `context: { instruction, passage, sectionTitle }`
 * onto the copied question where candidates are made (as bakedChapters does
 * for chapter tags); the take screen shows it above the prompt.
 *
 * Pure.
 */
import { parseConsignes, stripExamHallBoilerplate } from './examUtils';
import { splitEnumerations } from '../../../shared/question/layout';
import { sharedStemOf } from '../../../shared/question/sharedStem';

export type QuestionContext = {
  /** The section's task, exam-hall rules and generic lines removed (practiceTask). */
  instruction?: string;
  /** The section's reading text. */
  passage?: string;
  /** The source section's own title ("Grammar 2"). */
  sectionTitle?: string;
  /** The statement the question shares with its group's first one. */
  stem?: string;
  stemFigure?: string;
};

/**
 * A section's instructions minus the exam-hall rules, the web's way
 * (parseConsignes line by line). Whole-field stripping threw away the task in
 * "1. calculatrice interdite… 2. téléphone… Recopier et compléter judicieusement
 * les phrases suivantes :", so the student never saw what to do.
 */
export function sectionTask(raw: unknown): string {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text) return '';
  const { rules, cleanedText } = parseConsignes(text) as { rules: string[]; cleanedText: string };
  return rules.length ? String(cleanedText ?? '').trim() : stripExamHallBoilerplate(text).trim();
}

// Sentences of a consigne that say nothing to a student practising one
// question: scoring, paper logistics, part headings, and the generic "answer
// the questions" / "choose the right answer" / "read the text" lines that the
// screen itself already makes plain (choices, blank, text block).
const NOISE_SENTENCES: RegExp[] = [
  /\b\d+\s*(?:pts?|points?)\b|\bpoints?\s*:?\s*\d|\d+\s*%|\bcompte\s+pour\b/i,
  /feuille|\bcopie\b|texte d['’]examen|ne rien [ée]crire|sujet est compos|[ée]valuation comporte|obligatoire|candidats?\b|\bN\.\s?B\b|\bnota\b/i,
  /r[ée]daction|ratures?|dur[ée]e\s*:|d[ée]partement\s*:|est divis[ée]e|veuillez|attentivement|\bcomportent?\b|en rapport avec|[ée]valuent votre|consignes? donn/i,
  /^(?:[A-Z0-9]{1,3}\s*[.)\-–]\s*)?(?:relie[rz]?|match)\b/i,
  /^[^.]{0,70}(?:vrai ou faux|true or false)[^.]{0,40}[.:]?$/i,
  /^(?:[A-Z0-9]{1,3}\s*[.)\-–]\s*)?(?:r[ée]pond(?:ez|re|s)?|answer)\b[^.]*\bquestions?\b[^.]*[.:]?$/i,
  /^(?:[A-Z0-9]{1,3}\s*[.)\-–]\s*)?(?:choisi\w*|choose|entour\w*|encercl\w*|soulign\w*|coch\w*|indiqu\w*|circle|underline|tick)\b[^.]*(?:\b(?:bonne|correcte?|right|best)\s+(?:r[ée]ponse|answer|option)s?|r[ée]ponses?\s+(?:correcte|juste|exacte)s?)[^.]*[.:]?$/i,
  /^(?:[A-Z0-9]{1,3}\s*[.)\-–]\s*)?(?:bien\s+)?(?:lis(?:ez)?|lire|read)\b[^.]*(?:texte|text|extrait|passage|[ée]nonc[ée]|document)[^.]*[.:]?$/i,
  /^(?:pri[èe]re de\s+)?(?:recopie[rz]?\s+(?:et\s+)?)?compl[éeè]t\w*\s+(?:judicieusement\s+)?(?:les|ces)\s+phrases(?:\s+suivantes)?(?:\s+judicieusement)?(?:\s*\([^)]*\))?\s*[.:]?$/i,
  /^(?:premi[èe]re|deuxi[èe]me|troisi[èe]me|quatri[èe]me)\s+partie\b[^.]*$/i,
  /^[^\s]+\s*:$/,
];

/**
 * The consigne as a copied question shows it: sectionTask, then without the
 * NOISE_SENTENCES and the "(1 à 10)" ranges. '' when nothing useful is left.
 */
export function practiceTask(raw: unknown): string {
  const task = sectionTask(raw);
  if (!task) return '';
  const kept: string[] = [];
  for (const line of task.split(/\n+/)) {
    for (const part of line.split(/(?<=[.!?;])\s+(?=[A-ZÀ-Ý0-9«"(])/)) {
      const sentence = part
        .replace(/^(?:partie|section|exercice|part)\s+[A-Z0-9]{1,3}\s*[.:)\-–]+\s*/i, '')
        .replace(/^[^:.]{0,25}:\s*(?=(?:bien\s+)?(?:lire|lis|read)\b)/i, '')
        .replace(/\(\s*\d+\s*(?:pts?|points?)\b[^)]*\)/gi, '')
        .replace(/\(\s*(?:questions?\s+)?\d+\s*(?:à|-|–|to)\s*\d+\s*\)|\s*(?:pour|for)\s+(?:les\s+)?questions?\s+\d+\s*(?:à|et|-|–|to|and)\s*\d+/gi, '')
        .replace(/\s+([.;])/g, '$1')
        .replace(/\s{2,}/g, ' ')
        .trim();
      if (!sentence || !/[a-zà-ÿ]/.test(sentence)) continue; // empty, or a shouted heading
      if (NOISE_SENTENCES.some((re) => re.test(sentence))) continue;
      kept.push(sentence);
    }
  }
  return splitEnumerations(kept.join(' ').trim());
}

/** The section's reading text, or '' (none, or exam-hall boilerplate). */
export function sectionPassage(sec: any): string {
  return typeof sec?.passage === 'string' ? stripExamHallBoilerplate(sec.passage.trim()).trim() : '';
}

/**
 * False when the paper flags its reading text as rebuilt, partial or missing
 * (`passage_reconstructed`, `passage_partial`, `passage_missing`): such a text
 * may stop mid-sentence, so its questions don't leave the paper.
 */
export function passageReliable(sec: any): boolean {
  const flag = (v: unknown) => v === true || String(v ?? '').toLowerCase() === 'true';
  return !(flag(sec?.passage_reconstructed) || flag(sec?.passage_partial) || flag(sec?.passage_missing));
}

/** What a question of `sec` needs from its section, or null when nothing. */
export function sectionContextOf(sec: any): QuestionContext | null {
  if (!sec || typeof sec !== 'object') return null;
  const instruction = practiceTask(sec.instructions);
  const passage = sectionPassage(sec);
  if (!instruction && !passage) return null;
  const title = String(sec.section_title ?? sec.title ?? '').trim();
  return {
    ...(instruction ? { instruction } : {}),
    ...(passage ? { passage } : {}),
    ...(title ? { sectionTitle: title } : {}),
  };
}

/**
 * `q` with its section's context baked in (`context`), for a copy that leaves
 * the paper. A question that already carries one, or whose section has
 * nothing to add, comes back as is.
 */
export function withSectionContext<T = any>(q: T, sec: any): T {
  if (!q || typeof q !== 'object' || (q as any).context) return q;
  const own = sharedStemOf(q, sec);
  const base = sectionContextOf(sec);
  const context = own
    ? { ...(base ?? {}), stem: own.stem, ...(own.figure ? { stemFigure: own.figure } : {}) }
    : base;
  return context ? ({ ...(q as any), context } as T) : q;
}

/** The baked context of a question, or null. */
export function contextOf(q: any): QuestionContext | null {
  const c = q?.context;
  if (!c || typeof c !== 'object') return null;
  const instruction = typeof c.instruction === 'string' ? c.instruction.trim() : '';
  const passage = typeof c.passage === 'string' ? c.passage.trim() : '';
  const stem = typeof c.stem === 'string' ? c.stem.trim() : '';
  if (!instruction && !passage && !stem) return null;
  const stemFigure = typeof c.stemFigure === 'string' ? c.stemFigure.trim() : '';
  const sectionTitle = typeof c.sectionTitle === 'string' ? c.sectionTitle.trim() : '';
  return {
    ...(instruction ? { instruction } : {}),
    ...(passage ? { passage } : {}),
    ...(sectionTitle ? { sectionTitle } : {}),
    ...(stem ? { stem } : {}),
    ...(stemFigure ? { stemFigure } : {}),
  };
}

/**
 * A paper's questions in flat order (the index flattenQuestions and the
 * chapter tags use), each with its section's context baked in.
 */
export function bakedQuestionsOf(paper: any): any[] {
  const out: any[] = [];
  for (const sec of paper?.sections || []) {
    for (const q of sec?.questions || []) out.push(withSectionContext(q, sec));
  }
  return out;
}

/** `flat` (flattenQuestions of `paper`) with each question's section context baked in. */
export function withContexts(flat: any[], paper: any): any[] {
  const baked = bakedQuestionsOf(paper);
  return (flat ?? []).map((q, i) => (q && !q.context && baked[i]?.context ? { ...q, context: baked[i].context } : q));
}
