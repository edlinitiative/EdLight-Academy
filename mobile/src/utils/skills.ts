/**
 * Skills: what the student knows, per CHAPTER (or per subject when a question
 * has no chapter tag), learned from every graded answer in the app — course
 * exercises, chapter tests, Révision, Quiz, past papers, the Entraînement du
 * jour, the diagnostic and "3 de plus comme celle-ci".
 *
 * Lesson mastery (shared/mastery) says how far a LESSON has come in the
 * course flow. This says whether the student can still answer that chapter's
 * questions when they turn up mixed in with everything else, which is what
 * the Bac asks. It drives the daily selection (weakestSkills), the similar
 * questions and the plan.
 *
 * A skill is "Maîtrisé" only when ALL of these hold over its recent answers:
 *
 *   ≥ 8 answers                     (MASTERY_MIN_ANSWERS)
 *   ≥ 80 % right                    (over the last 10, MASTERY_MIN_ACCURACY)
 *   the last 3 right, on 3 DIFFERENT questions (no re-answering one item)
 *   right answers on ≥ 2 different days (it survived a night)
 *   at least one right answer in a MIXED set (exam, daily, diagnostic,
 *   chapter test) — not only in a drill of that one chapter
 *
 * A chapter test taken within 48 h of the skill's first answer is recorded
 * (it moves the estimate) but does not count toward mastery: mastery has to
 * be shown again later, not right after the lesson.
 *
 * Decay: a mastered skill not practised for 21 days becomes "À rafraîchir".
 * One right answer brings it back (the last 3 are then still right); a wrong
 * one drops it to "En progrès". The UI never paints that red.
 *
 * Only a CHAPTER can be "Maîtrisé". A subject-level skill ("subj:Physique",
 * the fallback for untagged questions) lumps every chapter together, so it
 * stops at "En progrès": "Physique maîtrisée" would be a claim we can't back.
 *
 * Low-weight signals (2026-12-28, R6): "Passer" counts as a miss at
 * SKIP_WEIGHT, a flashcard "À revoir / Je sais" moves the estimate at
 * FLASHCARD_WEIGHT and never counts toward mastery (it is self-rated).
 * "C'était au hasard" (R10, markGuess): a right answer the student calls a
 * guess is re-weighted to GUESS_WEIGHT and never counts toward mastery.
 *
 * Everything here is pure: state in → state out. Persistence and sync live in
 * services/skillStore.
 */

export type SkillContext =
  | 'lesson' // a lesson's exercises
  | 'quiz' // Quiz tab session
  | 'review' // Révision / mistakes session
  | 'similar' // "3 de plus comme celle-ci"
  | 'chapterTest'
  | 'exam' // a real past paper
  | 'mock' // a custom (Créer un examen) paper
  | 'daily' // Entraînement du jour
  | 'diagnostic'
  | 'flashcard'; // a lesson's flashcards, self-rated « À revoir / Je sais »

/** Contexts where the question sat among other chapters' questions. */
export const MIXED_CONTEXTS: ReadonlySet<SkillContext> = new Set<SkillContext>(['chapterTest', 'exam', 'mock', 'daily', 'diagnostic']);

/**
 * One graded answer. `qid` identifies the QUESTION (not the attempt).
 * `weight` (0–1, default 1) scales how far it moves the estimates: a skipped
 * question (SKIP_WEIGHT) or a flashcard rating (FLASHCARD_WEIGHT) is a
 * weaker signal than an answer.
 */
export type SkillAnswer = {
  qid: string; correct: boolean; at: number; context: SkillContext; weight?: number;
  /** "Passer" (R26): moves the estimate as a weak miss but is not an answer, so it is counted in `skipped`, never shown as wrong. */
  skip?: boolean;
};

/** "Passer": a miss, but a weak one (the student may just have run out of time). */
export const SKIP_WEIGHT = 0.5;
/** Flashcard self-ratings: a hint of what the student knows, not proof. */
export const FLASHCARD_WEIGHT = 0.3;
/** "C'était au hasard": a right answer the student says was a guess. */
export const GUESS_WEIGHT = 0.5;
/** Contexts whose answers never count toward mastery (self-rated). */
export const SELF_RATED_CONTEXTS: ReadonlySet<SkillContext> = new Set<SkillContext>(['flashcard']);

/**
 * A stored attempt: q = question id, c = right, t = time, m = mixed,
 * x = excluded from mastery, g = the student said it was a guess.
 */
export type SkillAttempt = { q: string; c: 0 | 1; t: number; m?: 1; x?: 1; g?: 1 };

export type SkillRecord = {
  /** Answers ever recorded. */
  n: number;
  /** Right answers ever recorded. */
  correct: number;
  /**
   * Of `n`, the "Passer" entries (R26): not answers. "x/y justes" counts
   * answered questions only (answeredOf), so a skip never reads as wrong.
   */
  skipped?: number;
  /** Recency-weighted rate of right answers, 0–1 (starts at 0.5). */
  ewma: number;
  firstAt: number;
  lastAt: number;
  /** The newest attempts, oldest first, at most RECENT_CAP. */
  recent: SkillAttempt[];
  /** First time the mastery rules were met (kept through decay). */
  masteredAt?: number;
  /** Display subject ("Physique"), for grouping and copy. */
  subject?: string;
  /** The chapter id, when the skill is a chapter (absent for subject skills). */
  chapterId?: string;
  /**
   * Readiness estimate, 0–1 (see readinessAnswer). Moved by every answer in a
   * mixed set, and in drills (Révision, mistakes, "3 de plus", lessons) half a
   * step up for a right answer and a small step down for a wrong one, never
   * below `ra`. Absent on records written before 2026-12-28.
   */
  rd?: number;
  /** How much assessment stands behind `rd`: mixed-set answers only. */
  rn?: number;
  /**
   * The estimate where the last mixed-set answer left it (the assessment
   * anchor): wrong drill answers can pull `rd` back down to it, not below, so
   * practising errors never makes readiness worse than the last assessment.
   */
  ra?: number;
};

export type SkillMap = Record<string, SkillRecord | undefined>;

export type SkillState = 'new' | 'weak' | 'learning' | 'mastered' | 'refresh';

// ── Rules (one block, so tuning touches one place) ───────────────────────────
const DAY_MS = 24 * 60 * 60 * 1000;
export const RECENT_CAP = 12;
export const EWMA_ALPHA = 0.25;
export const EWMA_PRIOR = 0.5;
export const MASTERY_MIN_ANSWERS = 8;
export const MASTERY_WINDOW = 10;
export const MASTERY_MIN_ACCURACY = 0.8;
export const MASTERY_STREAK = 3;
export const MASTERY_MIN_DAYS = 2;
/** A chapter test counts toward mastery only this long after the skill's first answer. */
export const CHAPTER_TEST_SKILL_DELAY_MS = 48 * 60 * 60 * 1000;
/** A mastered skill untouched this long is "À rafraîchir". */
export const DECAY_MS = 21 * DAY_MS;
/** Fewer answers than this: still "À découvrir", whatever the rate. */
export const MIN_ANSWERS_FOR_STATE = 3;
/** Below this estimate (with enough answers): "À travailler". */
export const WEAK_BELOW = 0.5;

// ── Ids ──────────────────────────────────────────────────────────────────────
export const SUBJECT_SKILL_PREFIX = 'subj:';

/** Skill id for a whole subject (fallback when a question has no chapter tag). */
export function subjectSkillId(subject: string): string {
  const s = String(subject ?? '').trim();
  return s ? `${SUBJECT_SKILL_PREFIX}${s}` : '';
}
export const isSubjectSkillId = (id: string) => String(id ?? '').startsWith(SUBJECT_SKILL_PREFIX);

/** The chapter id of a quiz-bank question: "<subject_code>:<unit_no>". */
export function quizBankChapterId(subjectCode?: string | null, unitNo?: number | string | null): string {
  const code = String(subjectCode ?? '').trim();
  const m = String(unitNo ?? '').match(/\d+/);
  return code && m ? `${code}:${parseInt(m[0], 10)}` : '';
}

const CODE_SUBJECTS: Array<[RegExp, string]> = [
  [/^MATH/i, 'Mathématiques'],
  [/^PHYS/i, 'Physique'],
  [/^CHEM|^CHIM/i, 'Chimie'],
  [/^SVT|^BIO/i, 'SVT'],
  [/^ECON/i, 'Économie'],
  [/^HIST/i, 'Histoire'],
  [/^FR/i, 'Français'],
  [/^EN|^ANG/i, 'Anglais'],
];

/** Display subject of a quiz-bank subject code ("PHYS-NSIV" → "Physique"), or ''. */
export function subjectOfCode(subjectCode?: string | null): string {
  const code = String(subjectCode ?? '').trim();
  for (const [re, name] of CODE_SUBJECTS) if (re.test(code)) return name;
  return '';
}

/**
 * The skill ids an answer counts toward: its chapters, or its subject when it
 * has none. Empty when neither is known (the answer is then not recorded).
 */
export function skillIdsFor({ chapters, subject }: { chapters?: string[] | null; subject?: string | null }): string[] {
  const list = (chapters ?? []).map((c) => String(c ?? '').trim()).filter(Boolean);
  if (list.length) return Array.from(new Set(list));
  const s = subjectSkillId(subject ?? '');
  return s ? [s] : [];
}

/** Local calendar day of an epoch ms ("2026-12-28"). */
export function dayKeyOf(t: number): string {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// ── Transition ───────────────────────────────────────────────────────────────

/**
 * Fold one answer into a skill. Idempotent: the same (question, time) twice is
 * recorded once, so a replayed write can't inflate a skill.
 */
export function applySkillAnswer(
  prev: SkillRecord | undefined,
  answer: SkillAnswer,
  meta?: { subject?: string; chapterId?: string; subjectLevel?: boolean },
): SkillRecord {
  const at = Number(answer.at) || 0;
  if (prev?.recent?.some((a) => a.t === at && a.q === answer.qid)) return prev;
  const firstAt = prev ? Math.min(prev.firstAt, at) : at;
  const attempt: SkillAttempt = { q: String(answer.qid ?? ''), c: answer.correct ? 1 : 0, t: at };
  if (MIXED_CONTEXTS.has(answer.context)) attempt.m = 1;
  // The 48 h rule: a chapter test right after first meeting the chapter is
  // practice, not proof. A self-rating is never proof.
  if (answer.context === 'chapterTest' && at - firstAt < CHAPTER_TEST_SKILL_DELAY_MS) attempt.x = 1;
  if (SELF_RATED_CONTEXTS.has(answer.context)) attempt.x = 1;
  const recent = [...(prev?.recent ?? []), attempt].sort((a, b) => a.t - b.t).slice(-RECENT_CAP);
  const ewma0 = prev ? prev.ewma : EWMA_PRIOR;
  const alpha = EWMA_ALPHA * weightOf(answer);
  const next: SkillRecord = {
    ...prev,
    n: (prev?.n ?? 0) + 1,
    correct: (prev?.correct ?? 0) + (answer.correct ? 1 : 0),
    ...(answer.skip || prev?.skipped ? { skipped: (prev?.skipped ?? 0) + (answer.skip ? 1 : 0) } : {}),
    ewma: round4(alpha * (answer.correct ? 1 : 0) + (1 - alpha) * ewma0),
    firstAt,
    lastAt: Math.max(prev?.lastAt ?? 0, at),
    recent,
  };
  const r = readinessAnswer(prev, answer);
  if (r) {
    next.rd = r.rd; next.rn = r.rn;
    if (typeof r.ra === 'number') next.ra = r.ra;
  }
  if (meta?.subject && !next.subject) next.subject = meta.subject;
  if (meta?.chapterId && !next.chapterId) next.chapterId = meta.chapterId;
  const subjectLevel = meta?.subjectLevel ?? isSubjectLevelRecord(next);
  if (next.masteredAt == null && !subjectLevel && masteryMet(next)) next.masteredAt = at;
  return next;
}

/**
 * Questions really answered for a skill: `n` without the "Passer" entries
 * (R26). The denominator of every "x/y justes".
 */
export function answeredOf(rec: Pick<SkillRecord, 'n' | 'skipped'> | null | undefined): number {
  if (!rec) return 0;
  return Math.max(0, (Number(rec.n) || 0) - (Number(rec.skipped) || 0));
}

/** An answer's weight, clamped to 0–1 (default 1). */
function weightOf(answer: SkillAnswer): number {
  const w = answer.weight;
  return typeof w === 'number' && Number.isFinite(w) ? Math.max(0, Math.min(1, w)) : 1;
}

/**
 * Steps of the readiness estimate: a mixed-set answer, a right drill answer
 * (half a step up) and a wrong drill answer (a quarter step down, floored at
 * the assessment anchor `ra`).
 */
export const READINESS_ALPHA = { mixed: 0.25, drill: 0.125, drillWrong: 0.0625 } as const;

/**
 * The readiness estimate after one answer, or null when it does not move:
 *
 *   mixed set (exam, daily, diagnostic, chapter test, custom paper)
 *     right or wrong, full step; adds 1 to the weight `rn` (a skip, weight
 *     < 1, moves it but adds no weight); the result becomes the anchor `ra`
 *   drill (Révision, mistakes, similar, lesson, quiz)
 *     right: half a step up; wrong: a small step down, never below `ra`.
 *     Weight unchanged either way
 *   flashcard (self-rated): nothing
 *
 * So drills alone can't inflate readiness (the misses pull it back) and
 * practising errors can't push it under where the last assessment put it.
 * Keeping the weight still on drills is what makes a right drill answer
 * always raise a weighted readiness (utils/examReadiness), never dilute it.
 */
export function readinessAnswer(prev: SkillRecord | undefined, answer: SkillAnswer): { rd: number; rn: number; ra?: number } | null {
  if (SELF_RATED_CONTEXTS.has(answer.context)) return null;
  const mixed = MIXED_CONTEXTS.has(answer.context);
  const w = weightOf(answer);
  if (w <= 0) return null;
  const rd0 = prev?.rd ?? prev?.ewma ?? EWMA_PRIOR;
  // MB4 (3): a record written before `rn` existed counts its mixed answers
  // still in `recent` (as examReadiness does), so its first drill answer does
  // not reset the weight behind the estimate to 0 (a ≈/20 → % flip).
  const rn0 = prev?.rn ?? (prev?.recent ?? []).filter((a) => a.m === 1).length;
  const target = answer.correct ? 1 : 0;
  if (mixed) {
    const rd = round4(rd0 + READINESS_ALPHA.mixed * w * (target - rd0));
    return { rd, rn: rn0 + (w >= 1 ? 1 : 0), ra: rd };
  }
  // Records from before the anchor existed: the estimate they carry is the
  // last word of an assessment (drills could only raise it), so it anchors.
  const ra = prev?.ra ?? (rn0 > 0 ? rd0 : undefined);
  const keep = typeof ra === 'number' ? { ra } : {};
  if (answer.correct) return { rd: round4(rd0 + READINESS_ALPHA.drill * w * (1 - rd0)), rn: rn0, ...keep };
  const floor = typeof ra === 'number' ? ra : 0;
  if (rd0 <= floor) return null;
  return { rd: round4(Math.max(floor, rd0 - READINESS_ALPHA.drillWrong * w * rd0)), rn: rn0, ...keep };
}

/**
 * True for a subject-level skill (no chapter): `id` decides when given, else
 * a record that names a subject but no chapter.
 */
export function isSubjectLevelRecord(rec: SkillRecord | null | undefined, id?: string): boolean {
  if (id) return isSubjectSkillId(id);
  return !!rec && !rec.chapterId && !!rec.subject;
}

export type SkillEvent = { skillIds: string[]; answer: SkillAnswer; subject?: string };

/** Fold several answers into a map. Returns the same map when nothing applies. */
export function recordSkillEvents(map: SkillMap, events: SkillEvent[]): SkillMap {
  let out: SkillMap | null = null;
  for (const ev of events ?? []) {
    if (!ev?.answer?.qid) continue;
    for (const id of ev.skillIds ?? []) {
      if (!id) continue;
      const base = (out ?? map)[id];
      const next = applySkillAnswer(base, ev.answer, {
        subject: ev.subject,
        chapterId: isSubjectSkillId(id) ? undefined : id,
        subjectLevel: isSubjectSkillId(id),
      });
      if (next === base) continue;
      out = out ?? { ...map };
      out[id] = next;
    }
  }
  return out ?? map;
}

/**
 * "C'était au hasard" on a right answer already recorded: the newest right
 * attempt at `qid` is flagged a guess (g) and excluded from mastery (x), so it
 * can never help a chapter to "Maîtrisé". When it is still the skill's latest
 * answer, the estimate step it made is redone at GUESS_WEIGHT (the steps are
 * inverted from the stored values; an older answer keeps its step, only the
 * flags change). A mastery date stamped by that answer is withdrawn unless
 * the rules still hold without it. Returns `prev` when nothing applies
 * (unknown question, a wrong answer, already a guess).
 */
export function markGuess(prev: SkillRecord | undefined, qid: string): SkillRecord | undefined {
  if (!prev?.recent?.length || !qid) return prev;
  let idx = -1;
  for (let i = prev.recent.length - 1; i >= 0; i--) {
    if (prev.recent[i].q === qid) { idx = i; break; }
  }
  if (idx < 0) return prev;
  const a = prev.recent[idx];
  if (a.c !== 1 || a.g) return prev;
  const recent = prev.recent.slice();
  recent[idx] = { ...a, x: 1, g: 1 };
  const next: SkillRecord = { ...prev, recent };
  const latest = idx === prev.recent.length - 1 && a.t === prev.lastAt;
  if (latest) {
    // ewma: e1 = α + (1 − α)·e0  →  e0 = (e1 − α)/(1 − α), then redo at α·w.
    const redo = (v1: number, alpha: number) => {
      const v0 = alpha < 1 ? (v1 - alpha) / (1 - alpha) : v1;
      const base = Math.max(0, Math.min(1, v0));
      return round4(base + alpha * GUESS_WEIGHT * (1 - base));
    };
    next.ewma = redo(prev.ewma, EWMA_ALPHA);
    if (typeof prev.rd === 'number') {
      if (a.m) {
        next.rd = redo(prev.rd, READINESS_ALPHA.mixed);
        next.ra = next.rd;
        // A part-weight answer adds no assessment weight (readinessAnswer).
        if (typeof prev.rn === 'number' && prev.rn > 0) next.rn = prev.rn - 1;
      } else {
        const ra = prev.ra;
        const rd = redo(prev.rd, READINESS_ALPHA.drill);
        next.rd = typeof ra === 'number' ? Math.max(ra, rd) : rd;
      }
    }
  }
  if (next.masteredAt != null && next.masteredAt === a.t && !masteryMet(next)) delete next.masteredAt;
  return next;
}

/** markGuess over several skills of a map. Returns the same map when nothing changes. */
export function markGuessInMap(map: SkillMap, skillIds: string[], qid: string): SkillMap {
  let out: SkillMap | null = null;
  for (const id of skillIds ?? []) {
    const base = (out ?? map)[id];
    const next = markGuess(base, qid);
    if (next === base) continue;
    out = out ?? { ...map };
    out[id] = next;
  }
  return out ?? map;
}

// ── Reading a skill ──────────────────────────────────────────────────────────

/** The attempts that count toward mastery (chapter tests inside 48 h excluded). */
function eligible(rec: SkillRecord): SkillAttempt[] {
  return (rec.recent ?? []).filter((a) => !a.x);
}

/** Rate of right answers over the last MASTERY_WINDOW eligible attempts (0–1), null when none. */
export function recentAccuracy(rec?: SkillRecord | null): number | null {
  if (!rec) return null;
  const w = eligible(rec).slice(-MASTERY_WINDOW);
  if (!w.length) return null;
  return w.reduce((n, a) => n + a.c, 0) / w.length;
}

/** Which mastery rules hold, one by one (for tests and "what's missing" copy). */
export function masteryChecks(rec?: SkillRecord | null) {
  const el = rec ? eligible(rec) : [];
  const window = el.slice(-MASTERY_WINDOW);
  const last = el.slice(-MASTERY_STREAK);
  const rightOnes = window.filter((a) => a.c === 1);
  return {
    answers: el.length >= MASTERY_MIN_ANSWERS,
    accuracy: window.length > 0 && rightOnes.length / window.length >= MASTERY_MIN_ACCURACY,
    streak: last.length === MASTERY_STREAK && last.every((a) => a.c === 1) && new Set(last.map((a) => a.q)).size === MASTERY_STREAK,
    days: new Set(rightOnes.map((a) => dayKeyOf(a.t))).size >= MASTERY_MIN_DAYS,
    mixed: rightOnes.some((a) => a.m === 1),
  };
}

/** True when every mastery rule holds (time-independent; decay is applied in skillState). */
export function masteryMet(rec?: SkillRecord | null): boolean {
  const c = masteryChecks(rec);
  return c.answers && c.accuracy && c.streak && c.days && c.mixed;
}

/**
 * The state shown to the student. Pass the skill id when known: a subject-level
 * skill never reads "Maîtrisé" / "À rafraîchir" (see header).
 */
export function skillState(rec: SkillRecord | null | undefined, now: number = Date.now(), id?: string): SkillState {
  if (!rec || !rec.n) return 'new';
  if (isSubjectLevelRecord(rec, id)) {
    if (rec.n < MIN_ANSWERS_FOR_STATE) return 'new';
    return rec.ewma < WEAK_BELOW ? 'weak' : 'learning';
  }
  const met = masteryMet(rec);
  const stale = now - rec.lastAt > DECAY_MS;
  if ((met || rec.masteredAt != null) && stale) return 'refresh';
  if (met) return 'mastered';
  if (rec.n < MIN_ANSWERS_FOR_STATE) return 'new';
  return rec.ewma < WEAK_BELOW ? 'weak' : 'learning';
}

/** 0–100, the number a bar shows. */
export function skillPct(rec?: SkillRecord | null): number {
  return rec ? Math.round(rec.ewma * 100) : 0;
}

const STATE_LABELS: Record<SkillState, { fr: string; ht: string }> = {
  new: { fr: 'À découvrir', ht: 'Pou dekouvri' },
  weak: { fr: 'À travailler', ht: 'Pou travay' },
  learning: { fr: 'En progrès', ht: 'Ap pwogrese' },
  mastered: { fr: 'Maîtrisé', ht: 'Metrize' },
  refresh: { fr: 'À rafraîchir', ht: 'Pou rafrechi' },
};

export function skillStateLabel(state: SkillState, isCreole?: boolean): string {
  return isCreole ? STATE_LABELS[state].ht : STATE_LABELS[state].fr;
}

/** Palette role, like shared/mastery masteryRole. Never red: a weak skill is work, not a failure. */
export function skillStateRole(state: SkillState): 'faint' | 'muted' | 'warning' | 'accent' | 'success' {
  switch (state) {
    case 'new': return 'faint';
    case 'weak': return 'warning';
    case 'learning': return 'accent';
    case 'mastered': return 'success';
    case 'refresh': return 'muted';
  }
}

// ── Selection helpers (for the daily practice and the plan) ──────────────────

export type WeakSkill = {
  skillId: string;
  chapterId?: string;
  subject?: string;
  state: SkillState;
  /** 0–100 */
  pct: number;
  n: number;
  /** Of `n`, the questions really answered (answeredOf): "x/y justes" uses it. */
  answered: number;
  lastAt: number;
};

const PRIORITY: Record<SkillState, number> = { weak: 0, refresh: 1, learning: 2, new: 3, mastered: 4 };

function toWeak(id: string, rec: SkillRecord, now: number): WeakSkill {
  return {
    skillId: id,
    chapterId: rec.chapterId ?? (isSubjectSkillId(id) ? undefined : id),
    subject: rec.subject ?? (isSubjectSkillId(id) ? id.slice(SUBJECT_SKILL_PREFIX.length) : undefined),
    state: skillState(rec, now, id),
    pct: skillPct(rec),
    n: rec.n,
    answered: answeredOf(rec),
    lastAt: rec.lastAt,
  };
}

/**
 * The skills most worth practising now, best first: "À travailler" (lowest
 * estimate first), then "À rafraîchir", then "En progrès". New skills with a
 * miss come last when `includeNew`; mastered skills never.
 *
 * `subjects` limits the result to those display subjects (e.g. the série's).
 * Chapter skills rank before subject-level skills of equal standing, because
 * they say exactly what to practise.
 */
export function weakestSkillsOf(
  map: SkillMap,
  n: number,
  opts: { now?: number; subjects?: string[]; includeNew?: boolean } = {},
): WeakSkill[] {
  const now = opts.now ?? Date.now();
  const allow = opts.subjects?.length ? new Set(opts.subjects) : null;
  const out: WeakSkill[] = [];
  for (const [id, rec] of Object.entries(map ?? {})) {
    if (!rec || !rec.n) continue;
    const w = toWeak(id, rec, now);
    if (allow && (!w.subject || !allow.has(w.subject))) continue;
    if (w.state === 'mastered') continue;
    if (w.state === 'new' && !(opts.includeNew && rec.correct < rec.n)) continue;
    out.push(w);
  }
  out.sort((a, b) => PRIORITY[a.state] - PRIORITY[b.state]
    || a.pct - b.pct
    || Number(isSubjectSkillId(a.skillId)) - Number(isSubjectSkillId(b.skillId))
    || a.lastAt - b.lastAt
    || a.skillId.localeCompare(b.skillId));
  return out.slice(0, Math.max(0, n));
}

/** "En progrès" skills closest to mastery (quick wins), highest estimate first. */
export function nearMasterySkillsOf(map: SkillMap, n: number, now: number = Date.now()): WeakSkill[] {
  return Object.entries(map ?? {})
    .filter(([, r]) => r && r.n)
    .map(([id, r]) => toWeak(id, r as SkillRecord, now))
    .filter((w) => w.state === 'learning')
    .sort((a, b) => b.pct - a.pct || b.n - a.n || a.skillId.localeCompare(b.skillId))
    .slice(0, Math.max(0, n));
}

/** Mastered skills (incl. "À rafraîchir") least recently practised: maintenance checks. */
export function maintenanceSkillsOf(map: SkillMap, n: number, now: number = Date.now()): WeakSkill[] {
  return Object.entries(map ?? {})
    .filter(([, r]) => r && r.n)
    .map(([id, r]) => toWeak(id, r as SkillRecord, now))
    .filter((w) => w.state === 'mastered' || w.state === 'refresh')
    .sort((a, b) => a.lastAt - b.lastAt || a.skillId.localeCompare(b.skillId))
    .slice(0, Math.max(0, n));
}

export type SubjectSkillSummary = {
  subject: string;
  skills: number;
  mastered: number;
  weak: number;
  /** Mean estimate of the subject's skills, 0–100. */
  pct: number;
};

/** Per subject: how many skills, how many mastered / weak, mean estimate. */
export function subjectSummaries(map: SkillMap, now: number = Date.now()): SubjectSkillSummary[] {
  const acc = new Map<string, { skills: number; mastered: number; weak: number; sum: number }>();
  for (const [id, rec] of Object.entries(map ?? {})) {
    if (!rec || !rec.n) continue;
    const w = toWeak(id, rec, now);
    if (!w.subject) continue;
    const a = acc.get(w.subject) ?? { skills: 0, mastered: 0, weak: 0, sum: 0 };
    a.skills += 1;
    a.sum += w.pct;
    if (w.state === 'mastered') a.mastered += 1;
    if (w.state === 'weak') a.weak += 1;
    acc.set(w.subject, a);
  }
  return Array.from(acc.entries())
    .map(([subject, a]) => ({ subject, skills: a.skills, mastered: a.mastered, weak: a.weak, pct: Math.round(a.sum / a.skills) }))
    .sort((a, b) => a.pct - b.pct || a.subject.localeCompare(b.subject, 'fr'));
}

// ── Merge (two devices, same account) ────────────────────────────────────────

/**
 * Join two records of the same skill. Attempts are unioned by (question,
 * time), so the same answer synced twice counts once; counters take the max
 * (each device's count already includes what it synced before); the estimate
 * follows the side that answered last; mastery keeps its first date.
 */
export function mergeSkillRecord(a?: SkillRecord, b?: SkillRecord): SkillRecord | undefined {
  if (!a) return b;
  if (!b) return a;
  const byKey = new Map<string, SkillAttempt>();
  for (const x of [...(a.recent ?? []), ...(b.recent ?? [])]) {
    const k = `${x.t}|${x.q}`;
    const prev = byKey.get(k);
    // The stricter reading wins if two devices disagree on exclusion.
    byKey.set(k, prev ? { ...prev, ...(prev.x || x.x ? { x: 1 as const } : {}), ...(prev.g || x.g ? { g: 1 as const } : {}) } : x);
  }
  const recent = Array.from(byKey.values()).sort((p, q) => p.t - q.t || p.q.localeCompare(q.q)).slice(-RECENT_CAP);
  const lead = b.lastAt > a.lastAt ? b : a;
  const other = lead === a ? b : a;
  const merged: SkillRecord = {
    n: Math.max(a.n, b.n, recent.length),
    correct: Math.max(a.correct, b.correct),
    ...(a.skipped || b.skipped ? { skipped: Math.max(a.skipped ?? 0, b.skipped ?? 0) } : {}),
    ewma: lead.ewma,
    firstAt: Math.min(a.firstAt, b.firstAt),
    lastAt: Math.max(a.lastAt, b.lastAt),
    recent,
  };
  const masteredAt = a.masteredAt != null && b.masteredAt != null ? Math.min(a.masteredAt, b.masteredAt) : (a.masteredAt ?? b.masteredAt);
  if (masteredAt != null) merged.masteredAt = masteredAt;
  const rd = lead.rd ?? other.rd;
  if (typeof rd === 'number') merged.rd = rd;
  const ra = lead.ra ?? other.ra;
  if (typeof ra === 'number') merged.ra = ra;
  const rn = Math.max(a.rn ?? 0, b.rn ?? 0);
  if (rn > 0) merged.rn = rn;
  const subject = a.subject ?? b.subject;
  if (subject) merged.subject = subject;
  const chapterId = a.chapterId ?? b.chapterId;
  if (chapterId) merged.chapterId = chapterId;
  return merged;
}

export function mergeSkills(local: SkillMap, remote: SkillMap): SkillMap {
  const out: SkillMap = {};
  for (const id of new Set([...Object.keys(local ?? {}), ...Object.keys(remote ?? {})])) {
    const m = mergeSkillRecord(local?.[id], remote?.[id]);
    if (m) out[id] = m;
  }
  return out;
}

/** True when both maps carry the same skills — used to skip pointless writes. */
export function sameSkills(a: SkillMap, b: SkillMap): boolean {
  const keys = new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})]);
  for (const id of keys) {
    const x = a?.[id];
    const y = b?.[id];
    if (!x || !y) { if (x || y) return false; continue; }
    if (x.n !== y.n || x.correct !== y.correct || (x.skipped ?? 0) !== (y.skipped ?? 0) || x.lastAt !== y.lastAt || (x.masteredAt ?? 0) !== (y.masteredAt ?? 0)) return false;
    if ((x.recent?.length ?? 0) !== (y.recent?.length ?? 0)) return false;
    // A guess marked after the answer changes no counter, only the flags.
    const flags = (r: SkillRecord) => (r.recent ?? []).reduce((n, a) => n + (a.x ? 1 : 0) + (a.g ? 1 : 0), 0);
    if (flags(x) !== flags(y)) return false;
  }
  return true;
}

/** Firestore-safe copy (no undefined fields, no empty records). */
export function toSkillsWire(map: SkillMap): Record<string, SkillRecord> {
  const out: Record<string, SkillRecord> = {};
  for (const [id, r] of Object.entries(map ?? {})) {
    if (!r || !r.n) continue;
    const clean: SkillRecord = {
      n: r.n,
      correct: r.correct,
      ewma: r.ewma,
      firstAt: r.firstAt,
      lastAt: r.lastAt,
      recent: (r.recent ?? []).map((a) => {
        const x: SkillAttempt = { q: a.q, c: a.c, t: a.t };
        if (a.m) x.m = 1;
        if (a.x) x.x = 1;
        if (a.g) x.g = 1;
        return x;
      }),
    };
    if (typeof r.masteredAt === 'number') clean.masteredAt = r.masteredAt;
    if (typeof r.skipped === 'number' && r.skipped > 0) clean.skipped = r.skipped;
    if (typeof r.rd === 'number') clean.rd = r.rd;
    if (typeof r.rn === 'number' && r.rn > 0) clean.rn = r.rn;
    if (typeof r.ra === 'number') clean.ra = r.ra;
    if (r.subject) clean.subject = r.subject;
    if (r.chapterId) clean.chapterId = r.chapterId;
    out[id] = clean;
  }
  return out;
}

function round4(x: number): number {
  return Math.round(x * 10000) / 10000;
}
