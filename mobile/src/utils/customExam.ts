/**
 * Custom exam ("Créer un examen", direction A, Ted 2026-12-28).
 *
 * Builds a one-off paper from the REAL national papers in the exam catalog:
 * the student picks subjects, optionally themes (the catalog's topic tags),
 * a length and a duration, and we draw standalone, auto-gradable questions
 * from matching papers. The result is a normal exam document (sections →
 * questions), so it runs through the existing ExamTake → ExamResults flow
 * untouched: same grading, drafts, timer and history.
 *
 * Themes are tagged per PAPER in the index (`topics`), not per question, so a
 * theme narrows which papers are drawn from. A question is only taken when it
 * stands on its own: no figure, no "au choix" group, not a lettered
 * sub-exercise, not a multi-part a) b) c) problem, no reference to a
 * table/figure printed elsewhere on the paper. Its section's consigne and
 * reading text travel with it (utils/questionContext), so a question on a
 * section's text may leave the paper, unless the paper flags the text as
 * rebuilt or partial.
 *
 * Pure except `generateCustomExam`, which takes the paper fetcher as an
 * argument (tests pass a stub; the screen passes fetchSingleExam).
 */
import { lostItsStatement } from '../../../shared/question/sharedStem';
import { normalizeSubject, normalizeYear, isListedExam, subjectDisplayName } from './examUtils';
import { contextOf, passageReliable, sectionPassage, withSectionContext } from './questionContext';
import { hashSeed, mulberry32, seededShuffle } from './seededDraw';

export const CUSTOM_EXAM_PREFIX = 'custom-';
export const CUSTOM_COUNTS = [10, 20, 40] as const;
/** Minutes; null = untimed ("Libre"). */
export const CUSTOM_DURATIONS: (number | null)[] = [30, 60, 120, null];

export function isCustomExamId(id: unknown): boolean {
  return String(id ?? '').startsWith(CUSTOM_EXAM_PREFIX);
}

/** Catalog level strings for each landing level id (mirrors ExamLanding). */
const LEVEL_NEEDLES: Record<string, string[]> = {
  terminale: ['baccalaureat', 'bac', 'terminale'],
  '9e': ['9eme', '9ème', '9e', 'neuvieme', 'neuvième'],
  university: ['universite', 'université', 'university'],
};

export function entryMatchesLevel(entry: any, level: string): boolean {
  const lvl = String(entry?.level ?? entry?.niveau ?? '').toLowerCase();
  const needles = LEVEL_NEEDLES[level] ?? [level.toLowerCase()];
  return needles.some((n) => lvl.includes(n));
}

// A topic tag that is really a section heading ("PARTIE A", "Première partie —
// III. Exercices", "Série C : Musique", "1 - Vocabulary") is not a theme.
const SECTIONISH = /partie|pati\b|s[ée]rie|exercice|exercise|question|probl[eè]me|dissertation|[ée]tude de texte|^[a-z]{1,4}\s*[-.)–:]/i;

export function isThemeTag(tag: unknown): boolean {
  const s = String(tag ?? '').trim();
  if (s.length < 3 || s.length > 32) return false;
  if (/\d|[—–:/]/.test(s)) return false;
  if (s === s.toUpperCase()) return false; // ALL-CAPS headings
  return !SECTIONISH.test(s);
}

export type ThemeStat = { theme: string; papers: number };
export type SubjectBank = { subject: string; papers: number; themes: ThemeStat[] };

/**
 * Subjects of a level with their themes, from the slim index. A theme must be
 * tagged on at least `minPapers` papers of that subject (drops one-off tags).
 */
export function subjectBanks(index: any[], level: string, minPapers = 3, minObjectiveShare = 0.08): SubjectBank[] {
  const bySubject = new Map<string, { papers: number; themes: Map<string, number>; objective: number; total: number }>();
  for (const e of index || []) {
    if (!isListedExam(e) || !entryMatchesLevel(e, level)) continue;
    if (!gradableCount(e)) continue;
    const subject = normalizeSubject(e?.subject ?? '');
    if (!subject || subject === 'Autre') continue;
    const cur = bySubject.get(subject) ?? { papers: 0, themes: new Map(), objective: 0, total: 0 };
    cur.papers += 1;
    for (const [type, c] of Object.entries(e?._typeCounts ?? {})) {
      cur.total += Number(c) || 0;
      if (OBJECTIVE_TYPES.has(type)) cur.objective += Number(c) || 0;
    }
    for (const tag of new Set<string>((Array.isArray(e?.topics) ? e.topics : []).map((x: any) => String(x).trim()))) {
      if (isThemeTag(tag)) cur.themes.set(tag, (cur.themes.get(tag) ?? 0) + 1);
    }
    bySubject.set(subject, cur);
  }
  // Essay- and document-led subjects (Philosophie, Histoire-Géo) have almost
  // nothing that stands alone; listing them would only build empty papers.
  return Array.from(bySubject.entries())
    .filter(([, v]) => v.total > 0 && v.objective / v.total >= minObjectiveShare)
    .map(([subject, v]) => ({
      subject,
      papers: v.papers,
      themes: Array.from(v.themes.entries())
        .filter(([, n]) => n >= minPapers)
        .map(([theme, papers]) => ({ theme, papers }))
        .sort((a, b) => b.papers - a.papers || a.theme.localeCompare(b.theme, 'fr')),
    }))
    .sort((a, b) => b.papers - a.papers || a.subject.localeCompare(b.subject, 'fr'));
}

const DRAWABLE_TYPES = new Set(['multiple_choice', 'qcm', 'true_false', 'fill_blank', 'short_answer', 'calculation']);
/** Types with a key the app checks exactly (short answers are often open). */
const OBJECTIVE_TYPES = new Set(['multiple_choice', 'qcm', 'true_false', 'fill_blank', 'calculation']);

/** Questions of a drawable type the index says this paper holds. */
function gradableCount(entry: any): number {
  const counts = entry?._typeCounts;
  if (!counts || typeof counts !== 'object') return 0;
  return Object.entries(counts).reduce((n, [type, c]) => (DRAWABLE_TYPES.has(type) ? n + (Number(c) || 0) : n), 0);
}

// Words that point at something printed elsewhere on the paper.
const OUTSIDE_REF = /ci-dessus|ci-dessous|le texte|du texte|ce texte|l['’]extrait|le document|du document|le tableau|du tableau|la figure|le graphique|le sch[ée]ma|the text|the passage|above|below|tèks la/i;
// The ones that point at the section's reading text, fine once the text travels with the question.
const TEXT_REF = /le texte|du texte|ce texte|l['’]extrait|the text|the passage|tèks la/gi;
const MULTI_PART = /(^|\n)\s*(?:[a-e]\)|[a-e]\.\s|[1-5]\)|[ivx]+\))/i;
const LETTERED_NUMBER = /^[A-Z]+(?:\.[A-Z]+)*(?:[.-]?\d|$)/i;

/** True when the question makes sense on its own, outside its paper. */
export function isStandaloneQuestion(q: any, section?: any): boolean {
  if (!q || typeof q !== 'object') return false;
  if (!DRAWABLE_TYPES.has(String(q.type))) return false;
  const text = String(q.question ?? '').trim();
  if (text.length < 8 || text.length > 700) return false;
  if (q.has_figure || q.figure) return false;
  if (q.choice_group != null) return false;
  // A section's reading text travels with the question (withSectionContext),
  // unless the paper says the text was rebuilt, cut or lost.
  const ownPassage = section ? sectionPassage(section) : '';
  if (ownPassage && !passageReliable(section)) return false;
  const hasPassage = !!(ownPassage || contextOf(q)?.passage);
  // Its data sits in another question and can't be brought along.
  if (lostItsStatement(q, section)) return false;
  if (LETTERED_NUMBER.test(String(q.number ?? '').trim())) return false;
  if (OUTSIDE_REF.test(hasPassage ? text.replace(TEXT_REF, ' ') : text)) return false;
  if (MULTI_PART.test(text)) return false;
  if ((q.type === 'multiple_choice' || q.type === 'qcm')) {
    const opts = q.options;
    const n = Array.isArray(opts) ? opts.length : opts && typeof opts === 'object' ? Object.keys(opts).length : 0;
    if (n < 2) return false;
  }
  if (q.correct == null && q.final_answer == null && q.model_answer == null && !Array.isArray(q.answer_parts)) return false;
  return true;
}

export type CustomExamOptions = {
  level: string;
  subjects: string[];
  /** Theme tags; empty = every paper of the chosen subjects. */
  themes?: string[];
  count: number;
  /** Minutes; null = untimed. */
  durationMin: number | null;
  /** Fixes the draw (tests, reproducibility). Defaults to Date.now(). */
  seed?: number;
  title?: string;
};

/**
 * Papers of the chosen subjects (and themes) that can feed the draw, shuffled.
 * A theme only narrows the subject it belongs to: picking "Fonctions" keeps
 * every Chimie paper when Chimie is chosen too.
 */
export function candidatePapers(index: any[], opts: CustomExamOptions, rng: () => number): any[] {
  const subjects = new Set(opts.subjects);
  const picked = new Set(opts.themes ?? []);
  const tagsOf = (e: any): string[] => (Array.isArray(e?.topics) ? e.topics.map((x: any) => String(x).trim()) : []);
  const pool = (index || []).filter((e) => isListedExam(e) && entryMatchesLevel(e, opts.level) && gradableCount(e)
    && subjects.has(normalizeSubject(e?.subject ?? '')));
  // Which picked themes belong to each subject.
  const active = new Map<string, Set<string>>();
  for (const e of pool) {
    const s = normalizeSubject(e?.subject ?? '');
    const set = active.get(s) ?? new Set<string>();
    for (const tag of tagsOf(e)) if (picked.has(tag)) set.add(tag);
    active.set(s, set);
  }
  const list = pool.filter((e) => {
    const want = active.get(normalizeSubject(e?.subject ?? ''));
    return !want || want.size === 0 || tagsOf(e).some((tag) => want.has(tag));
  });
  return seededShuffle(list, rng);
}

type Drawn = { subject: string; q: any; examId: string; year: number };

/**
 * Assemble the exam document from already-fetched papers. Questions are drawn
 * round-robin across the chosen subjects so a 2-subject paper is balanced,
 * and from as many different papers as possible.
 */
export function buildCustomExam(papers: any[], opts: CustomExamOptions): any {
  const seed = opts.seed ?? Date.now();
  const rng = mulberry32(hashSeed(`custom:${seed}`));
  const pools = new Map<string, Drawn[]>();
  const seen = new Set<string>();
  for (const paper of papers || []) {
    if (!paper) continue;
    const subject = normalizeSubject(paper.subject ?? '');
    if (!opts.subjects.includes(subject)) continue;
    const examId = String(paper.exam_id ?? paper.id ?? '');
    const { year } = normalizeYear(paper.year);
    for (const sec of paper.sections || []) {
      for (const q of sec?.questions || []) {
        if (!isStandaloneQuestion(q, sec)) continue;
        const key = String(q.question).trim().slice(0, 160);
        if (seen.has(key)) continue; // same question reprinted in two sessions
        seen.add(key);
        const pool = pools.get(subject) ?? [];
        pool.push({ subject, q: withSectionContext(q, sec), examId, year: year || 0 });
        pools.set(subject, pool);
      }
    }
  }
  // Interleave each subject's pool by paper so one paper never dominates.
  for (const [subject, pool] of pools) {
    const byPaper = new Map<string, Drawn[]>();
    for (const d of seededShuffle(pool, rng)) {
      const arr = byPaper.get(d.examId) ?? [];
      arr.push(d);
      byPaper.set(d.examId, arr);
    }
    const lanes = Array.from(byPaper.values());
    const mixed: Drawn[] = [];
    for (let i = 0; lanes.some((l) => i < l.length); i++) for (const l of lanes) if (i < l.length) mixed.push(l[i]);
    pools.set(subject, mixed);
  }

  const order = opts.subjects.filter((s) => (pools.get(s)?.length ?? 0) > 0);
  const picked = new Map<string, Drawn[]>();
  let total = 0;
  for (let round = 0; total < opts.count && order.some((s) => (pools.get(s)?.length ?? 0) > round); round++) {
    for (const s of order) {
      if (total >= opts.count) break;
      const d = pools.get(s)![round];
      if (!d) continue;
      picked.set(s, [...(picked.get(s) ?? []), d]);
      total += 1;
    }
  }

  const sections = order
    .filter((s) => picked.get(s)?.length)
    .map((s) => ({
      section_title: subjectDisplayName(s),
      instructions: '',
      questions: picked.get(s)!.map((d, i) => ({
        ...d.q,
        number: i + 1,
        points: Number(d.q.points) > 0 ? Number(d.q.points) : 1,
        _source: { exam_id: d.examId, year: d.year },
      })),
    }));

  const subjects = order.filter((s) => picked.get(s)?.length);
  return {
    exam_id: `${CUSTOM_EXAM_PREFIX}${seed.toString(36)}`,
    exam_title: opts.title ?? 'Examen personnalisé',
    // One subject → that subject (grading routes and readiness credit it);
    // several → the comma list ExamTake already treats as multi-subject,
    // routing each section by its title.
    subject: subjects.join(', '),
    level: opts.level === 'terminale' ? 'baccalaureat' : opts.level === 'university' ? 'universite' : opts.level === '9e' ? '9eme_af' : opts.level,
    year: new Date(typeof seed === 'number' && seed > 1e12 ? seed : Date.now()).getFullYear(),
    duration_minutes: opts.durationMin && opts.durationMin > 0 ? opts.durationMin : null,
    total_points: sections.reduce((n, s) => n + s.questions.reduce((m: number, q: any) => m + (Number(q.points) || 0), 0), 0),
    tracks: ['ALL'],
    topics: opts.themes ?? [],
    custom: true,
    sections,
  };
}

/** Number of questions in a built exam. */
export function customExamSize(exam: any): number {
  return (exam?.sections || []).reduce((n: number, s: any) => n + (s?.questions?.length || 0), 0);
}

/**
 * Fetch enough matching papers and build the exam. Papers are fetched a few
 * at a time until the pool comfortably covers `count` (or `maxPapers` is hit),
 * so a 10-question paper costs a handful of small downloads.
 */
export async function generateCustomExam(
  index: any[],
  opts: CustomExamOptions,
  fetchExam: (examId: string) => Promise<any | null>,
  maxPapers = 18,
): Promise<any> {
  const seed = opts.seed ?? Date.now();
  const rng = mulberry32(hashSeed(`papers:${seed}`));
  // Round-robin the candidates across subjects so each subject gets papers early.
  const bySubject = new Map<string, any[]>();
  for (const e of candidatePapers(index, opts, rng)) {
    const s = normalizeSubject(e?.subject ?? '');
    bySubject.set(s, [...(bySubject.get(s) ?? []), e]);
  }
  const queue: any[] = [];
  const lanes = Array.from(bySubject.values());
  for (let i = 0; lanes.some((l) => i < l.length); i++) for (const l of lanes) if (i < l.length) queue.push(l[i]);

  const papers: any[] = [];
  let built = buildCustomExam([], { ...opts, seed });
  for (let i = 0; i < queue.length && i < maxPapers; i += 4) {
    const batch = queue.slice(i, Math.min(i + 4, maxPapers));
    const got = await Promise.all(batch.map((e) => fetchExam(String(e.exam_id ?? e.id)).catch(() => null)));
    papers.push(...got.filter((p) => p && Array.isArray(p.sections)));
    built = buildCustomExam(papers, { ...opts, seed });
    // Enough for the count AND some spread across papers.
    if (customExamSize(built) >= opts.count && papers.length >= Math.min(3, queue.length)) break;
  }
  return built;
}
