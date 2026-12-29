/**
 * Similar questions: "practise this again" without re-asking the same item.
 *
 * Re-asking the exact question a student missed tests whether they remember
 * that answer, not whether they can do the thing. So after a miss (and in the
 * later rungs of the review ladder) the app serves SIBLINGS: other real exam
 * questions that test the same chapter, at about the same difficulty.
 *
 *   tier 1  same chapter (utils/../data/questionChapters tags), any paper
 *   tier 2  same subject and level (the fallback while tags are missing)
 *
 * Auto-gradable questions come first (utils/gradable); a written one only
 * tops up a short list, at most WRITTEN_TOP_UP. Within a tier: closest difficulty first (crowd difficulty from
 * questionStats once a question has enough answers, else the authored 1–5),
 * then a different paper than the missed one, then a seeded shuffle so two
 * sessions don't serve the same three. Never the identical question (same
 * stem hash), never one the caller excludes (already in the session, seen
 * recently), and only questions that stand on their own outside their paper.
 *
 * The paper builders turn a list of picks into a normal exam document so the
 * practice runs through ExamTake → ExamResults unchanged (as the daily does).
 *
 * Pure: the caller fetches papers and stats.
 */
import { isStandaloneQuestion, CUSTOM_EXAM_PREFIX } from './customExam';
import { hashSeed, mulberry32, seededShuffle } from './seededDraw';
import { subjectDisplayName } from './examUtils';
import { questionIdFromStem, crowdDifficulty } from '../services/adaptiveEngine';
import { chaptersOfQuestion } from '../data/questionChapters';
import { gradableFirst, isAutoGradable, WRITTEN_TOP_UP } from './gradable';
import { withSectionContext } from './questionContext';

/** A question with where it came from. `index` = flat index in its paper. */
export type QuestionCandidate = {
  q: any;
  examId: string;
  subject: string;
  level?: string;
  index?: number;
  year?: number;
  /** Review id this question answers for (a sibling standing in for a missed item). */
  reviewFor?: string;
};

export type CrowdStats = Record<string, { seen?: number; correct?: number }>;

/** Stable id of a question: the stem content hash (as answerEvents / questionStats). */
export function questionKey(q: any): string {
  return String(q?._qid || questionIdFromStem(String(q?.question ?? q?.q ?? '')));
}

/** 1 (easy) – 5 (hard): crowd difficulty when known, else authored, else 3. */
export function questionDifficulty(q: any, stats?: CrowdStats): number {
  const authored = Number(q?.difficulty);
  const fallback = authored >= 1 && authored <= 5 ? authored : 3;
  return crowdDifficulty(stats?.[questionKey(q)], fallback);
}

export type SimilarOptions = {
  n: number;
  /** Chapter ids of a candidate (defaults to the tags map). */
  chaptersOf?: (c: QuestionCandidate) => string[];
  stats?: CrowdStats;
  /** Question keys to leave out (already in the session, seen recently). */
  exclude?: Set<string>;
  seed?: string;
  /** Written (not auto-gradable) picks allowed to top up a short list (default WRITTEN_TOP_UP). */
  writtenCap?: number;
};

const sameLevel = (a?: string, b?: string) => !a || !b || a === b;
const defaultChapters = (c: QuestionCandidate) => chaptersOfQuestion(c.q, { examId: c.examId, index: c.index });

/**
 * Pick up to `n` questions like `target` from `pool` (see header for the
 * order). Returns fewer when the pool has fewer; never the target itself.
 */
export function selectSimilar(target: QuestionCandidate, pool: QuestionCandidate[], opts: SimilarOptions): QuestionCandidate[] {
  const n = Math.max(0, opts.n | 0);
  if (!n || !target?.q) return [];
  const chaptersOf = opts.chaptersOf ?? defaultChapters;
  const targetKey = questionKey(target.q);
  const targetChapters = new Set(chaptersOf(target));
  const targetDiff = questionDifficulty(target.q, opts.stats);
  const rng = mulberry32(hashSeed(`similar:${opts.seed ?? ''}:${targetKey}`));

  const seen = new Set<string>([targetKey, ...(opts.exclude ?? [])]);
  const ranked: Array<{ c: QuestionCandidate; tier: number; gap: number; samePaper: number; r: number }> = [];
  for (const c of pool ?? []) {
    if (!c?.q || !isStandaloneQuestion(c.q)) continue;
    const key = questionKey(c.q);
    if (!key || seen.has(key)) continue;
    let tier = -1;
    if (targetChapters.size && chaptersOf(c).some((ch) => targetChapters.has(ch))) tier = 0;
    else if (c.subject && c.subject === target.subject && sameLevel(c.level, target.level)) tier = 1;
    if (tier < 0) continue;
    seen.add(key);
    ranked.push({
      c,
      tier,
      gap: Math.abs(questionDifficulty(c.q, opts.stats) - targetDiff),
      samePaper: c.examId && c.examId === target.examId ? 1 : 0,
      r: rng(),
    });
  }
  ranked.sort((a, b) => a.tier - b.tier || a.gap - b.gap || a.samePaper - b.samePaper || a.r - b.r);
  // Auto-gradable first; written ones only to top up, at most writtenCap.
  return gradableFirst(ranked.map((x) => x.c), n, (c) => c.q, opts.writtenCap ?? WRITTEN_TOP_UP);
}

/**
 * The re-test after "Revoir la leçon": one auto-gradable question of the same
 * chapter as `target` (never a written one, never only the same subject),
 * closest difficulty first, or null.
 */
export function retestPick(target: QuestionCandidate, pool: QuestionCandidate[], opts: { seed?: string; exclude?: Set<string>; chaptersOf?: (c: QuestionCandidate) => string[]; stats?: CrowdStats } = {}): QuestionCandidate | null {
  const chaptersOf = opts.chaptersOf ?? defaultChapters;
  const chapters = new Set(chaptersOf(target));
  if (!chapters.size) return null;
  const same = (pool ?? []).filter((c) => c?.q && isAutoGradable(c.q) && chaptersOf(c).some((ch) => chapters.has(ch)));
  const [pick] = selectSimilar(target, same, { n: 1, seed: opts.seed, exclude: opts.exclude, chaptersOf, stats: opts.stats, writtenCap: 0 });
  return pick ?? null;
}

/**
 * A one-chapter set (the result day's weakest-chapter set, Home's "À
 * travailler"): up to `n` questions of `chapterId`, auto-gradable first. When
 * the pool holds any question of that chapter, ONLY those are served (a
 * shorter set rather than another chapter's questions under the chapter's
 * name, R20: a probability item sat in a "Nombres complexes" set). Only a
 * chapter with no tagged question in the pool (or no chapter) falls back to
 * the whole pool (its subject). Deduplicated by stem, seeded order.
 */
export function chapterSet(pool: QuestionCandidate[], chapterId: string | null | undefined, n: number, opts: { seed?: string; chaptersOf?: (c: QuestionCandidate) => string[] } = {}): QuestionCandidate[] {
  const chaptersOf = opts.chaptersOf ?? defaultChapters;
  const valid = (pool ?? []).filter((c) => c?.q);
  const inChapter = chapterId ? valid.filter((c) => chaptersOf(c).includes(chapterId)) : [];
  const source = inChapter.length ? inChapter : valid;
  const rng = mulberry32(hashSeed(`chapterset:${opts.seed ?? ''}:${chapterId ?? ''}`));
  const seen = new Set<string>();
  const unique: QuestionCandidate[] = [];
  for (const c of seededShuffle(source, rng)) {
    const k = questionKey(c.q);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    unique.push(c);
  }
  return gradableFirst(unique, n, (c) => c.q);
}

// ── Sessions ─────────────────────────────────────────────────────────────────

export type PracticeKind = 'similar' | 'mistakes' | 'review' | 'diagnostic';

/** Paper id of a practice set: `custom-<kind>-<hash>` (deterministic in the seed). */
export function practiceExamId(kind: PracticeKind, seed: string): string {
  return `${CUSTOM_EXAM_PREFIX}${kind}-${hashSeed(seed).toString(36)}`;
}

/** The practice kind of a paper id, or null for real / other papers. */
export function practiceKindOf(examId: unknown): PracticeKind | null {
  const m = String(examId ?? '').match(new RegExp(`^${CUSTOM_EXAM_PREFIX}(similar|mistakes|review|diagnostic)-`));
  return m ? (m[1] as PracticeKind) : null;
}

/**
 * A list of picks as an exam document (sections per subject, in first-seen
 * order). Each question keeps its source paper (`_source`), its key (`_qid`)
 * and, for a sibling standing in for a missed item, `_reviewFor`.
 */
/**
 * The candidate's chapter tags, baked into the copied question (`chapters`) so
 * the take screen's subject line ("Mathématiques / Nombres complexes") and the
 * lesson link find them without the source paper's position. An inline tag
 * already on the question wins (nothing added).
 */
export function bakedChapters(c: QuestionCandidate): { chapters?: string[] } {
  if (c.q?.chapter || c.q?.chapters) return {};
  const chapters = defaultChapters(c);
  return chapters.length ? { chapters } : {};
}

export function buildPracticePaper({ items, kind, seed, title, level }: {
  items: QuestionCandidate[];
  kind: PracticeKind;
  seed: string;
  title: string;
  level: string;
}): any {
  const order: string[] = [];
  for (const c of items) if (!order.includes(c.subject)) order.push(c.subject);
  const sections = order.map((s) => ({
    section_title: subjectDisplayName(s),
    instructions: '',
    questions: items.filter((c) => c.subject === s).map((c, i) => ({
      ...c.q,
      number: i + 1,
      points: Number(c.q?.points) > 0 ? Number(c.q.points) : 1,
      _qid: questionKey(c.q),
      _source: { exam_id: c.q?._source?.exam_id ?? c.examId, ...(c.year ? { year: c.year } : {}) },
      ...(c.reviewFor ? { _reviewFor: c.reviewFor } : {}),
      ...bakedChapters(c),
    })),
  }));
  return {
    exam_id: practiceExamId(kind, seed),
    exam_title: title,
    subject: order.join(', '),
    level: level === 'terminale' ? 'baccalaureat' : level === 'university' ? 'universite' : level === '9e' ? '9eme_af' : level,
    duration_minutes: null,
    total_points: sections.reduce((n, s) => n + s.questions.reduce((m: number, q: any) => m + q.points, 0), 0),
    tracks: ['ALL'],
    custom: true,
    practice: kind,
    ...(kind === 'diagnostic' ? { diagnostic: true } : {}),
    sections,
  };
}

/**
 * "S'entraîner sur mes erreurs": the paper's missed questions that stand on
 * their own, then `perMissed` siblings of EVERY missed question (also those
 * that can't leave their paper), interleaved across the misses so one chapter
 * never fills the set. At most `max` questions, auto-gradable first and at
 * most WRITTEN_TOP_UP written ones (a written miss included).
 */
export function buildMistakesSet({ missed, pool, perMissed = 2, max = 12, stats, seed, chaptersOf }: {
  missed: QuestionCandidate[];
  pool: QuestionCandidate[];
  perMissed?: number;
  max?: number;
  stats?: CrowdStats;
  seed: string;
  chaptersOf?: (c: QuestionCandidate) => string[];
}): QuestionCandidate[] {
  const out: QuestionCandidate[] = [];
  const used = new Set<string>();
  for (const m of missed) {
    const k = questionKey(m.q);
    if (!isStandaloneQuestion(m.q) || used.has(k)) continue;
    used.add(k);
    out.push(m);
  }
  const lanes = missed.map((m) => {
    const sims = selectSimilar(m, pool, { n: perMissed, stats, seed, exclude: used, chaptersOf });
    for (const s of sims) used.add(questionKey(s.q));
    return sims;
  });
  for (let i = 0; i < perMissed; i++) {
    for (const lane of lanes) if (lane[i]) out.push(lane[i]);
  }
  // One rule for every set: auto-gradable first, at most 2 written to top up.
  return gradableFirst(out, max, (c) => c.q);
}

/**
 * The 20-question "Mesurer mon niveau" set: spread across `subjects` (in
 * priority order, e.g. by coefficient) round-robin, preferring mid difficulty
 * (2–3.5) and a new chapter / a new paper each time within a subject, so the
 * first answers seed as many skills as possible.
 */
export function buildDiagnosticSet({ pools, subjects, count = 20, stats, seed, chaptersOf }: {
  pools: Record<string, QuestionCandidate[]>;
  subjects: string[];
  count?: number;
  stats?: CrowdStats;
  seed: string;
  chaptersOf?: (c: QuestionCandidate) => string[];
}): QuestionCandidate[] {
  const ch = chaptersOf ?? defaultChapters;
  const rng = mulberry32(hashSeed(`diagnostic:${seed}`));
  const used = new Set<string>();
  const queues: Record<string, QuestionCandidate[]> = {};
  for (const s of subjects) {
    // Auto-gradable only: a written answer seeds no skill on the spot.
    const list = seededShuffle((pools[s] ?? []).filter((c) => c?.q && isStandaloneQuestion(c.q) && isAutoGradable(c.q)), rng);
    // Mid-band first, then the rest by closeness to 2.75.
    queues[s] = list
      .map((c, i) => ({ c, i, gap: Math.abs(questionDifficulty(c.q, stats) - 2.75) }))
      .sort((a, b) => Number(a.gap > 0.75) - Number(b.gap > 0.75) || a.i - b.i)
      .map((x) => x.c);
  }
  const chaptersUsed: Record<string, Set<string>> = {};
  const papersUsed: Record<string, Set<string>> = {};
  const take = (s: string): QuestionCandidate | null => {
    const q = queues[s] ?? [];
    const cu = (chaptersUsed[s] ??= new Set());
    const pu = (papersUsed[s] ??= new Set());
    const fresh = (c: QuestionCandidate) => {
      const cs = ch(c);
      return (cs.length === 0 || cs.some((x) => !cu.has(x))) && !pu.has(c.examId);
    };
    let idx = q.findIndex((c) => !used.has(questionKey(c.q)) && fresh(c));
    if (idx < 0) idx = q.findIndex((c) => !used.has(questionKey(c.q)));
    if (idx < 0) return null;
    const [c] = q.splice(idx, 1);
    used.add(questionKey(c.q));
    for (const x of ch(c)) cu.add(x);
    pu.add(c.examId);
    return c;
  };
  const out: QuestionCandidate[] = [];
  let progressed = true;
  while (out.length < count && progressed) {
    progressed = false;
    for (const s of subjects) {
      if (out.length >= count) break;
      const c = take(s);
      if (c) { out.push(c); progressed = true; }
    }
  }
  return out;
}

/** Standalone questions of a fetched paper as candidates (with flat index), section context baked in. */
export function candidatesOfPaper(paper: any, subject: string, level?: string): QuestionCandidate[] {
  const examId = String(paper?.exam_id ?? paper?.id ?? '');
  const out: QuestionCandidate[] = [];
  let index = 0;
  for (const sec of paper?.sections || []) {
    for (const q of sec?.questions || []) {
      // The section's consigne / reading text travel with the copy.
      if (isStandaloneQuestion(q, sec)) out.push({ q: withSectionContext(q, sec), examId, subject, level, index });
      index += 1;
    }
  }
  return out;
}

// ── Quiz-bank siblings (Révision) ────────────────────────────────────────────

const unitOfRow = (r: any): number | null => {
  const m = String(r?.unit_no ?? r?.Chapter_Number ?? '').match(/\d+/);
  return m ? parseInt(m[0], 10) : null;
};
const codeOfRow = (r: any): string => String(r?.subject_code ?? r?.course_code ?? '').trim().toUpperCase();

/**
 * A quiz-bank question from the same chapter (subject code + unit) as `row`,
 * other than `row` and anything in `exclude`, that `usable` accepts (e.g. it
 * builds a gradable card). Seeded: the same day picks the same sibling.
 */
export function pickQuizSibling(row: any, raw: any[], opts: { exclude?: Set<string>; seed?: string; usable?: (r: any) => boolean } = {}): any | null {
  const code = codeOfRow(row);
  const unit = unitOfRow(row);
  if (!code || unit == null) return null;
  const id = String(row?.id ?? '');
  const list = (raw ?? []).filter((r) => r?.id && String(r.id) !== id && !opts.exclude?.has(String(r.id))
    && codeOfRow(r) === code && unitOfRow(r) === unit && (!opts.usable || opts.usable(r)));
  if (!list.length) return null;
  const rng = mulberry32(hashSeed(`sibling:${opts.seed ?? ''}:${id}`));
  return list[Math.floor(rng() * list.length)];
}

/** Up to `n` distinct quiz-bank siblings of `row` (same chapter), seeded like pickQuizSibling. */
export function pickQuizSiblings(row: any, raw: any[], n: number, opts: { exclude?: Set<string>; seed?: string; usable?: (r: any) => boolean } = {}): any[] {
  const exclude = new Set(opts.exclude ?? []);
  const out: any[] = [];
  while (out.length < n) {
    const sib = pickQuizSibling(row, raw, { ...opts, exclude });
    if (!sib) break;
    exclude.add(String(sib.id));
    out.push(sib);
  }
  return out;
}
