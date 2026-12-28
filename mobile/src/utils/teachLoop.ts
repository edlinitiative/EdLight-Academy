/**
 * Teach on a mistake (R6, 2026-12-28): in practice sets and "Résultat
 * immédiat", a first wrong answer is not the end of the question.
 *
 *   first try wrong     the verdict, the hint, "Réessayer"; the key and the
 *                       explanation stay hidden ("pending")
 *   Réessayer           the answer opens again ("retrying")
 *   second try          right or wrong, the correction now shows in full, key
 *                       included ("final"); "Voir la réponse" gets there too
 *   after the reveal    "Revoir la leçon / N min" when the question's chapter
 *                       maps to a course lesson (lessonForChapter: the
 *                       chapter's lesson that best matches the question),
 *                       opened in a sheet over the take screen
 *   back from it        "Revenir à la question"; in a practice paper, one
 *                       question of the same chapter comes next as a
 *                       re-test (retestAllowed / insertAfterInPaper); its
 *                       first try is graded like any other
 *
 * Only the FIRST try is graded: it alone reaches the skill model, the review
 * pile and the score. The second try is for learning; it would otherwise let
 * a guess-then-fix count as knowing.
 *
 * No second try where it is a giveaway: true/false and any choice question
 * with two options (the second try can't be wrong), written answers graded by
 * the AI (a retry would be a second AI call on a rewrite).
 *
 * Pure; ExamTake keeps the state.
 */
import { chapterIndexOf } from './skillProgress';
import { chapterInfo } from '../data/questionChapters';

export type TeachPhase = 'none' | 'pending' | 'retrying' | 'final';

const MISS = new Set(['incorrect', 'partial']);

/** Number of options of a choice question (object or array), 0 when none. */
function optionCount(q: any): number {
  const o = q?.options;
  if (Array.isArray(o)) return o.filter((x) => String(x ?? '').trim()).length;
  if (o && typeof o === 'object') return Object.values(o).filter((x) => String(x ?? '').trim()).length;
  return 0;
}

/**
 * True when a checked answer earns a second try: it was missed, and a second
 * try is not a giveaway (see header). `aiGraded`: a written answer sent to the
 * AI grader.
 */
export function canRetry(q: any, result: { status?: string } | null | undefined, opts: { aiGraded?: boolean } = {}): boolean {
  if (!q || !result || !MISS.has(String(result.status))) return false;
  if (opts.aiGraded) return false;
  const type = String(q.type ?? '');
  if (type === 'essay' || type === 'true_false') return false;
  const n = optionCount(q);
  if (n > 0 && n <= 2) return false;
  return true;
}

/** Choice questions with at least this many options can be marked a guess. */
export const GUESS_MIN_OPTIONS = 3;
const CHOICE_TYPES = new Set(['mcq', 'multiple_choice', 'qcm']);

/**
 * "C'était au hasard" (R10): offered once, as a small text link, after a
 * RIGHT FIRST try on a choice question of GUESS_MIN_OPTIONS+ options — where
 * a lucky pick is a real chance (1 in 3 or 4). Never on a second try, never
 * once marked, never on two-option or written questions.
 */
export function canMarkGuess({ q, first, retried, second, marked }: {
  q: any;
  first: { status?: string } | null | undefined;
  retried?: boolean;
  second?: unknown;
  marked?: boolean;
}): boolean {
  if (!q || first?.status !== 'correct' || retried || second || marked) return false;
  if (!CHOICE_TYPES.has(String(q.type ?? '').toLowerCase())) return false;
  const n = optionCount(q) || optionCount({ options: q?.choices });
  return n >= GUESS_MIN_OPTIONS;
}

/**
 * Where a question stands in the loop. `retried` = Réessayer was tapped;
 * `second` = the second try's result; `revealed` = "Voir la réponse".
 */
export function teachPhase({ first, eligible, retried, second, revealed }: {
  first: { status?: string } | null | undefined;
  eligible: boolean;
  retried?: boolean;
  second?: { status?: string } | null;
  revealed?: boolean;
}): TeachPhase {
  if (!first) return 'none';
  if (!eligible || revealed || second) return 'final';
  return retried ? 'retrying' : 'pending';
}

/** The answers to grade at submission: the first try wherever a second one replaced it. */
export function answersForGrading<A>(answers: Record<number, A>, firstTry: Record<number, A>): Record<number, A> {
  return { ...answers, ...firstTry };
}

export type LessonLink = {
  courseId: string;
  courseName?: string;
  lessonId: string;
  minutes: number | null;
  /** What the revisit sheet plays and shows over the take screen. */
  title?: string;
  videoUrl?: string | null;
  thumbnail?: string | null;
  objectives?: string;
};

const STOP = new Set([
  'avec', 'dans', 'pour', 'sont', 'cette', 'entre', 'leur', 'leurs', 'elle', 'elles', 'nous', 'vous', 'plus', 'moins', 'tout', 'tous',
  'toute', 'toutes', 'quel', 'quelle', 'quels', 'quelles', 'donner', 'donne', 'calculer', 'calcule', 'determiner', 'trouver', 'valeur',
  'question', 'suivante', 'suivantes', 'reponse', 'partir', 'alors', 'ainsi', 'faire', 'etre', 'avoir', 'lecon', 'introduction', 'chapitre',
]);

/** Content words of a text: accent-free, lower case, 4+ letters, no filler. */
export function contentWords(text: unknown): Set<string> {
  const out = new Set<string>();
  const norm = String(text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  for (const w of norm.split(/[^a-z0-9]+/)) {
    if (w.length < 4 || STOP.has(w) || /^\d+$/.test(w)) continue;
    // Light stemming: plural "s"/"x" so "condensateurs" meets "condensateur".
    out.add(w.length > 5 ? w.replace(/[sx]$/, '') : w);
  }
  return out;
}

/**
 * The lesson of a chapter that best matches a question: most content words
 * shared with the lesson's title (counted twice) and objectives. Ties and no
 * overlap at all go to the earliest lesson (the chapter's first). Lessons
 * with no id are skipped. Null for an empty list.
 */
export function bestLessonFor(lessons: any[] | null | undefined, questionText: unknown): any | null {
  const list = (lessons ?? []).filter((l) => l?.id);
  if (!list.length) return null;
  const words = contentWords(questionText);
  let best = list[0];
  let bestScore = 0;
  for (const l of list) {
    const title = contentWords(l.title);
    const obj = contentWords(l.objectives);
    let score = 0;
    for (const w of words) score += (title.has(w) ? 2 : 0) + (obj.has(w) ? 1 : 0);
    if (score > bestScore) { best = l; bestScore = score; }
  }
  return best;
}

// ── Does the tag's chapter really match the course unit? ─────────────────────

/*
 * Exam tags are TOPIC chapters (chapter-taxonomy.json, e.g. "math9.fonctions"
 * "Fonctions affines et linéaires"). scripts/build-question-chapters.js renames
 * each topic to ONE course unit id ("MATH-NSI:2") so exam answers and lesson
 * exercises share a skill. That pick (taxonomy courseUnits links, greedy, one
 * unit per topic) is sometimes a neighbouring unit: "Trigonométrie" on
 * "Droites et Angles", "Étude de fonctions" on "Inéquations et Bijection". The
 * skill id stays (renaming it would orphan saved progress), but "Revoir la
 * leçon" only opens a unit whose title says the same thing as the tag's.
 */
const TITLE_STOP = new Set([
  'les', 'des', 'une', 'aux', 'par', 'sur', 'pour', 'dans', 'avec', 'entre', 'leur', 'leurs', 'son', 'ses',
  'partie', 'chapitre', 'unite', 'notion', 'notions', 'introduction', 'exercice', 'exercices', 'generalite', 'generalites',
  // Subject words: every unit of the course has them, they say nothing.
  'economie', 'economique', 'economiques', 'physique', 'chimie', 'chimique', 'chimiques', 'mathematique', 'mathematiques', 'histoire',
]);

/** Comparable words of a chapter / unit title: accent-free, 3+ letters, stemmed to 6 letters. */
export function titleStems(text: unknown): Set<string> {
  const out = new Set<string>();
  const norm = String(text ?? '').replace(/œ/gi, 'oe').replace(/æ/gi, 'ae')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  for (const w of norm.split(/[^a-z0-9]+/)) {
    if (w.length < 3 || TITLE_STOP.has(w) || /^\d+$/.test(w)) continue;
    out.add((w.length > 4 ? w.replace(/[sx]$/, '') : w).slice(0, 6));
  }
  return out;
}

/**
 * Hand-checked pairs with no shared word that still mean one thing: chapter id
 * → the unit title it was checked against (another unit at that id fails).
 */
const CHECKED_CHAPTER_UNITS: Record<string, string> = {
  // "Courants de pensée économique": the NS IV course opens on mercantilism.
  'ECON-NSIV:1': 'Le Mercantilisme',
  // Checked against the units' lesson titles (Dec 28): same topic, other words.
  'MATH-NSI:2': 'Applications et Vecteurs', // lessons "Applications Affines / Linéaires"
  'MATH-NSII:3': 'Droites et Angles', // lessons "Angles ou Arcs Associés", "Arcs Remarquables"
  'CHEM-NSI:2': "L'Atome", // structure de la matière
  'HIST-NSI:2': 'Les trois mouvements de Saint-Domingue (1788-1792)', // période coloniale et révolution
};

/**
 * True when a tag's chapter title and a course unit title name the same topic:
 * at least one shared title word (titleStems), or a hand-checked pair. A tag
 * with no taxonomy title is a course chapter already, so it matches.
 */
export function chapterMatchesUnit(chapterId: string, tagTitle: string | null | undefined, unitTitle: string | null | undefined): boolean {
  const tag = String(tagTitle ?? '').trim();
  if (!tag) return true;
  const unit = String(unitTitle ?? '').trim();
  if (!unit) return false;
  if (CHECKED_CHAPTER_UNITS[chapterId] === unit) return true;
  const a = titleStems(tag);
  for (const w of titleStems(unit)) if (a.has(w)) return true;
  return false;
}

/**
 * The lesson to revise for a question's chapter: the chapter's course module
 * (shared chapter id "<course code>:<unit no>", utils/skillProgress), the
 * lesson whose title / objectives best match the question (bestLessonFor),
 * else the module's first lesson. `minutes` only when the lesson's length is
 * known (a video's duration), never a made-up figure. Null when the chapter
 * has no course, or when its course unit is another topic than the tag's
 * (chapterMatchesUnit): no link beats an off-topic lesson.
 */
export function lessonForChapter(chapterId: string | null | undefined, courses: any[] | null | undefined, question?: any): LessonLink | null {
  const id = String(chapterId ?? '').trim();
  if (!id || !Array.isArray(courses)) return null;
  const ref = chapterIndexOf(courses)[id];
  if (!ref?.courseId || ref.chapterIndex == null) return null;
  const course = courses.find((c) => c?.id === ref.courseId);
  const unit = course?.modules?.[ref.chapterIndex];
  if (!chapterMatchesUnit(id, chapterInfo(id)?.title, unit?.title)) return null;
  const lessons = unit?.lessons;
  const lesson = question ? bestLessonFor(lessons, String(question?.question ?? question?.q ?? '')) : lessons?.[0];
  if (!lesson?.id) return null;
  const d = Number(lesson.duration);
  const minutes = lesson.type === 'video' && Number.isFinite(d) && d > 0 ? Math.max(1, Math.round(d)) : null;
  return {
    courseId: String(course.id),
    ...(course?.name ? { courseName: String(course.name) } : {}),
    lessonId: String(lesson.id),
    minutes,
    ...(lesson.title ? { title: String(lesson.title) } : {}),
    videoUrl: lesson.videoUrl || null,
    thumbnail: lesson.thumbnail || null,
    ...(lesson.objectives ? { objectives: String(lesson.objectives) } : {}),
  };
}

// ── Re-test after the lesson ─────────────────────────────────────────────────

/**
 * Back from "Revoir la leçon", one question of the same chapter comes next,
 * so the lesson is checked at once. Only in a practice paper the app built
 * (a real paper is never changed), only for a missed question that is not
 * itself a re-test, and once per question.
 */
export function retestAllowed({ paper, question, status, done }: {
  paper: any;
  question: any;
  status: string | null | undefined;
  /** Question keys already re-tested in this run. */
  done?: Set<string>;
}): boolean {
  if (!paper?.custom) return false;
  if (!question || question._retestFor) return false;
  if (status !== 'incorrect' && status !== 'partial') return false;
  const key = String(question._qid ?? question.question ?? '');
  return !!key && !done?.has(key);
}

/**
 * The paper with `q` inserted right after flat index `after` (same section),
 * section questions renumbered 1..n. The input is not changed. Returns the
 * paper unchanged when `after` is out of range.
 */
export function insertAfterInPaper(paper: any, after: number, q: any): any {
  let flat = 0;
  let done = false;
  const sections = (paper?.sections ?? []).map((sec: any) => {
    const qs = [...(sec?.questions ?? [])];
    if (!done && after >= flat && after < flat + qs.length) {
      qs.splice(after - flat + 1, 0, q);
      done = true;
      flat += qs.length - 1;
      return { ...sec, questions: qs.map((x: any, i: number) => ({ ...x, number: i + 1 })) };
    }
    flat += qs.length;
    return sec;
  });
  if (!done) return paper;
  const total = sections.reduce((n: number, s: any) => n + (s.questions ?? []).reduce((m: number, x: any) => m + (Number(x.points) || 0), 0), 0);
  return { ...paper, sections, total_points: total };
}

/** An index-keyed record with every key at or after `at` moved up by one. */
export function shiftIndexed<V>(rec: Record<number, V>, at: number): Record<number, V> {
  const out: Record<number, V> = {};
  for (const [k, v] of Object.entries(rec ?? {})) {
    const i = Number(k);
    out[i >= at ? i + 1 : i] = v;
  }
  return out;
}

/** Index list / set with every index at or after `at` moved up by one. */
export const shiftIndices = (list: Iterable<number>, at: number): number[] => Array.from(list, (i) => (i >= at ? i + 1 : i));

/** The app's one meta separator (components/bd META_SEP), kept here so this file stays pure. */
const SEP = '  /  ';

/** "Revoir la leçon  /  6 min" (minutes only when known). */
export function lessonLinkLabel(minutes: number | null | undefined, isCreole?: boolean): string {
  const base = isCreole ? 'Revize leson an' : 'Revoir la leçon';
  return minutes && minutes > 0 ? `${base}${SEP}${minutes} min` : base;
}

// ── Same-session re-ask ──────────────────────────────────────────────────────

/** Questions between a miss and its re-ask (R18: "3–4 questions later"). */
export const REASK_GAP = 3;

/**
 * A missed question earns one re-ask later in the same set: a different
 * question of the same chapter (pickRetest), REASK_GAP questions on, so the
 * student retrieves the idea again after a short delay instead of right after
 * the correction. Only in a practice paper the app built, only on a first-try
 * miss, never for a re-ask or a lesson re-test, once per question (`done`
 * also holds the questions given a lesson re-test: one sibling per miss).
 */
export function reaskAllowed({ paper, question, status, done }: {
  paper: any;
  question: any;
  status: string | null | undefined;
  done?: Set<string>;
}): boolean {
  if (!paper?.custom) return false;
  if (!question || question._retestFor || question._reaskFor) return false;
  if (status !== 'incorrect' && status !== 'partial') return false;
  const key = String(question._qid ?? question.question ?? '');
  return !!key && !done?.has(key);
}

/**
 * Flat index after which the re-ask of the question missed at `missedAt` goes:
 * REASK_GAP questions on, at the latest the last question, never at or before
 * the one on screen (`current`), so it is never served out of order.
 */
export function reaskInsertAfter({ missedAt, current, total, gap = REASK_GAP }: {
  missedAt: number;
  current: number;
  total: number;
  gap?: number;
}): number {
  const last = Math.max(0, total - 1);
  return Math.max(Math.min(missedAt + gap, last), current);
}

/**
 * Whether a re-ask's first try may reach the skill model: only when it was
 * answered without a hint (a hinted answer says little about what is known).
 */
export function reaskCounts(question: any, hintsShown: number | undefined): boolean {
  return !question?._reaskFor || !(Number(hintsShown) > 0);
}

/**
 * The practice counter ("6/10", R20): an inserted question (a same-session
 * re-ask `_reaskFor`, a re-test after the lesson `_retestFor`) does not raise
 * the visible total; N stays the planned length. n = planned questions up to
 * and including `current`, so an inserted one keeps the number of the
 * question before it (never above N).
 */
/** A question of the planned set (not a re-ask or re-test inserted during the session). */
export function isPlannedQuestion(q: any): boolean {
  return !q?._reaskFor && !q?._retestFor;
}

/**
 * The planned set's score (R26), for the day's done record: right first tries
 * over ANSWERED planned questions. A re-ask or re-test is not an extra
 * question, and a skipped or unreached one is not a wrong one.
 */
export function plannedScore({ questions, statuses, answered }: {
  questions: any[];
  statuses: Array<string | null | undefined>;
  answered: ReadonlySet<number>;
}): { correct: number; answered: number; size: number } {
  let correct = 0;
  let n = 0;
  let size = 0;
  (questions ?? []).forEach((q, i) => {
    if (!isPlannedQuestion(q)) return;
    size++;
    if (!answered.has(i)) return;
    n++;
    if (statuses[i] === 'correct') correct++;
  });
  return { correct, answered: n, size };
}

export function plannedProgress(questions: any[], current: number): { n: number; total: number } {
  const list = questions ?? [];
  const planned = isPlannedQuestion;
  const total = list.filter(planned).length || list.length;
  let n = 0;
  for (let i = 0; i <= Math.min(current, list.length - 1); i++) if (planned(list[i])) n++;
  return { n: Math.min(Math.max(n, 1), Math.max(total, 1)), total };
}

/**
 * The segment track of a practice set (R22): one segment per PLANNED question,
 * so it always has the counter's N. An inserted question (re-ask / re-test) adds
 * no segment; solving it turns its original's segment green ("fixed it").
 * `current` maps an inserted question to its original's segment (else the
 * planned question before it).
 */
export function plannedTrack<M extends string>(questions: any[], marks: M[], current: number, keyOf: (q: any) => string): { marks: M[]; current: number } {
  const list = questions ?? [];
  const slot: number[] = [];
  const keyToSlot = new Map<string, number>();
  const out: M[] = [];
  list.forEach((q, i) => {
    if (!isPlannedQuestion(q)) return;
    const k = keyOf(q);
    if (k && !keyToSlot.has(k)) keyToSlot.set(k, out.length);
    slot[i] = out.length;
    out.push(marks[i] ?? ('' as M));
  });
  if (!out.length) return { marks: list.map((_, i) => marks[i] ?? ('' as M)), current };
  // R24: a re-test of a re-ask (or any inserted question pointing at another
  // inserted one) traces back through the chain to its planned original.
  const insertedByKey = new Map<string, any>();
  list.forEach((q) => { if (!isPlannedQuestion(q)) { const k = keyOf(q); if (k && !insertedByKey.has(k)) insertedByKey.set(k, q); } });
  const rootSlot = (q: any): number | undefined => {
    let parent = String(q?._reaskFor ?? q?._retestFor ?? '');
    for (let hops = 0; parent && hops < 8; hops++) {
      const at = keyToSlot.get(parent);
      if (at != null) return at;
      const up = insertedByKey.get(parent);
      if (!up) return undefined;
      parent = String(up?._reaskFor ?? up?._retestFor ?? '');
    }
    return undefined;
  };
  let cur = 0;
  list.forEach((q, i) => {
    if (isPlannedQuestion(q)) { if (i <= current) cur = slot[i]; return; }
    const orig = rootSlot(q);
    if (i === current) cur = orig ?? cur;
    // Solved: the original's segment turns green, a wrong or a partly right one alike.
    if (orig != null && marks[i] === 'c' && (out[orig] === 'w' || out[orig] === 'p')) out[orig] = 'c' as M;
  });
  return { marks: out, current: cur };
}

/**
 * Submitting a practice set: with no question answered there is nothing to
 * grade, so the take screen offers "Reprendre" / "Quitter" instead (nothing
 * recorded, the plan day stays open). Real papers keep their own flow.
 */
export function practiceSubmitBlocked({ practice, answered }: { practice: boolean; answered: number }): boolean {
  return practice && answered <= 0;
}

export type SubmitPrompt = {
  kind: 'empty' | 'unanswered';
  /** The line above the footer. */
  line: string;
  primary: string;
  secondary: string;
};

/**
 * The in-screen confirmation of a practice set (no native alert): null when
 * every question is answered (submit at once). Nothing answered → "Quitter"
 * (nothing recorded); some left → "Rendre ma copie quand même ?".
 */
export function practiceSubmitPrompt({ answered, total, isCreole }: { answered: number; total: number; isCreole?: boolean }): SubmitPrompt | null {
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  if (answered <= 0) {
    return { kind: 'empty', line: t('Réponds au moins à une question pour voir ton score.', 'Reponn omwen yon kesyon pou w wè nòt ou.'), primary: t('Quitter', 'Kite'), secondary: t('Reprendre', 'Kontinye') };
  }
  const left = Math.max(0, total - answered);
  if (!left) return null;
  return {
    kind: 'unanswered',
    line: t(`${left} question${left > 1 ? 's' : ''} sans réponse. Rendre ma copie quand même ?`, `${left} kesyon san repons. Remèt kopi mwen kanmèm ?`),
    primary: t('Rendre ma copie', 'Remèt kopi mwen'),
    secondary: t('Continuer', 'Kontinye'),
  };
}

