/**
 * Home's memory of the day (R22 decision 2), pure. Home stores, per owner and
 * per day, where the student stood before today's work:
 *
 *   readiness  the first readiness % Home computed today while the daily was
 *              not yet done (null until one exists). After the daily the done
 *              hero compares it with the live % ("51 → 54 %").
 *   work       every chapter Home listed "à travailler" today (a union, so a
 *              chapter the daily lifted out of the list is still known).
 *
 * After the daily, a chapter that was "à travailler" earlier today, has left
 * the list and was answered today stays listed for the rest of the day as
 * "En progrès" (progressedToday). Tomorrow is a new key, so it drops off.
 *
 * Also here: doneBarChoice, what the bar's primary offers once today is done
 * ("Reprendre la leçon" when a lesson is in progress, else "3 questions de plus").
 */
/** A skill map (utils/skills SkillMap) or the guest's copy; only `lastAt` is read here. */
type SkillLike = Record<string, { lastAt?: number } | undefined> | null | undefined;

export type DayStartItem = { key: string; title: string; subject?: string; chapterId?: string };
export type DayStart = {
  v: 1; date: string; readiness: number | null; work: DayStartItem[];
  /** R26: the latest readiness % seen after the daily was done (the done hero's "to" while the live % reloads). */
  after?: number | null;
  /** R26: the done hero has shown a change today ("56 → 60 %"): it keeps that form for the day. */
  gain?: boolean;
  /**
   * The same three for Mon Bac's /20 estimate (useMonBacCore().standing in
   * estimate mode), so the done hero says "≈ 11 → 12/20" when that is the
   * level the student sees elsewhere.
   */
  start20?: number | null;
  after20?: number | null;
  gain20?: boolean;
};

export const dayStartKey = (owner: string | null | undefined, date: string) => `edlight:dayStart:${owner || 'guest'}:${date}`;

export function parseDayStart(raw: string | null | undefined, date: string): DayStart | null {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw);
    if (!d || d.v !== 1 || d.date !== date) return null;
    return {
      v: 1,
      date,
      readiness: typeof d.readiness === 'number' && Number.isFinite(d.readiness) ? d.readiness : null,
      work: Array.isArray(d.work) ? d.work.filter((w: any) => w && typeof w.key === 'string') : [],
      ...(typeof d.after === 'number' && Number.isFinite(d.after) ? { after: d.after } : {}),
      ...(d.gain === true ? { gain: true } : {}),
      ...(typeof d.start20 === 'number' && Number.isFinite(d.start20) ? { start20: d.start20 } : {}),
      ...(typeof d.after20 === 'number' && Number.isFinite(d.after20) ? { after20: d.after20 } : {}),
      ...(d.gain20 === true ? { gain20: true } : {}),
    };
  } catch {
    return null;
  }
}

/**
 * The day's record after Home's latest look. Readiness is taken once, the
 * first time it exists before the daily is done (a % first seen after the
 * daily is not a "before"). Work items are added, never removed. Returns null
 * when nothing changed (no write needed).
 */
export function nextDayStart(
  prev: DayStart | null,
  input: { date: string; readiness: number | null; dailyDone: boolean; work: DayStartItem[]; estimate20?: number | null },
): DayStart | null {
  const base: DayStart = prev && prev.date === input.date ? prev : { v: 1, date: input.date, readiness: null, work: [] };
  let changed = !prev || prev.date !== input.date;
  let readiness = base.readiness;
  if (readiness == null && input.readiness != null && Number.isFinite(input.readiness) && !input.dailyDone) {
    readiness = input.readiness;
    changed = true;
  }
  const keys = new Set(base.work.map((w) => w.key));
  const work = [...base.work];
  for (const w of input.work) {
    if (!w.key || keys.has(w.key)) continue;
    keys.add(w.key);
    work.push({ key: w.key, title: w.title, subject: w.subject, chapterId: w.chapterId });
    changed = true;
  }
  // R26: after the daily, remember the latest % and whether it ever moved
  // today, so the done hero keeps "56 → 60 %" through extra sets.
  let after = base.after ?? null;
  let gain = !!base.gain;
  if (input.dailyDone && input.readiness != null && Number.isFinite(input.readiness)) {
    if (after !== input.readiness) { after = input.readiness; changed = true; }
    if (!gain && readiness != null && Math.round(readiness) !== Math.round(input.readiness)) { gain = true; changed = true; }
  }
  // The same for the /20 estimate.
  const e20 = input.estimate20 != null && Number.isFinite(input.estimate20) ? input.estimate20 : null;
  let start20 = base.start20 ?? null;
  if (start20 == null && e20 != null && !input.dailyDone) { start20 = e20; changed = true; }
  let after20 = base.after20 ?? null;
  let gain20 = !!base.gain20;
  if (input.dailyDone && e20 != null) {
    if (after20 !== e20) { after20 = e20; changed = true; }
    if (!gain20 && start20 != null && Math.round(start20) !== Math.round(e20)) { gain20 = true; changed = true; }
  }
  return changed ? {
    v: 1, date: input.date, readiness, work, ...(after != null ? { after } : {}), ...(gain ? { gain: true } : {}),
    ...(start20 != null ? { start20 } : {}), ...(after20 != null ? { after20 } : {}), ...(gain20 ? { gain20: true } : {}),
  } : null;
}

/**
 * The done hero's "from → to" (R26): from the day's first %, to the live %
 * (else the latest one seen after the daily, while it reloads). Once a change
 * has been shown today it stays in that form, and extra sets move the "to"
 * only: the student's win is never swapped back for a raw score. Null when
 * nothing moved today. `unit` '20' reads the /20 estimate's record instead.
 */
export function doneDayChange(start: DayStart | null | undefined, live: number | null | undefined, unit: 'pct' | '20' = 'pct'): { from: number; to: number } | null {
  if (!start) return null;
  const first = unit === '20' ? start.start20 : start.readiness;
  const later = unit === '20' ? start.after20 : start.after;
  const gained = unit === '20' ? start.gain20 : start.gain;
  if (first == null) return null;
  const now = live != null && Number.isFinite(live) ? live : later;
  if (now == null || !Number.isFinite(now)) return null;
  const from = Math.round(first);
  const to = Math.round(now);
  if (from === to && !gained) return null;
  return { from, to };
}

/** "51 → 54 %": the rounded readiness moved since the day's start; else null. */
export function levelChange(start: number | null | undefined, now: number | null | undefined): { from: number; to: number } | null {
  if (start == null || now == null || !Number.isFinite(start) || !Number.isFinite(now)) return null;
  const from = Math.round(start);
  const to = Math.round(now);
  return from === to ? null : { from, to };
}

export function startOfDay(now: number): number {
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/**
 * Chapters "à travailler" earlier today that are no longer (`current` = the
 * keys and chapter ids listed now) and were answered today: Home keeps them
 * for the day as "En progrès".
 */
export function progressedToday(
  start: DayStart | null,
  current: Set<string>,
  skills: SkillLike,
  now: number = Date.now(),
): DayStartItem[] {
  if (!start) return [];
  const since = startOfDay(now);
  const map = (skills ?? {}) as Record<string, any>;
  return start.work.filter((w) => {
    if (current.has(w.key) || (w.chapterId && current.has(w.chapterId))) return false;
    const rec = map[w.key] ?? (w.chapterId ? map[w.chapterId] : null);
    return !!rec && Number(rec.lastAt) >= since;
  });
}

/** The done day's bar: what the primary resumes, or "3 questions de plus" (moreLabel). */
export type DoneBarChoice =
  | { kind: 'lesson'; title: string | null }
  | { kind: 'exam'; title: string | null }
  | { kind: 'more' }
  | { kind: 'none' };

/**
 * `step` is utils/nextStep's answer. A lesson the student is in the middle
 * of (reason 'resume', also behind "welcome back") is "Reprendre la leçon";
 * an activity saved without a lesson target resumes by its type. Otherwise
 * nothing is in progress: "3 questions de plus" when there is a chapter to practise.
 */
export function doneBarChoice(step: any, hasChapter: boolean): DoneBarChoice {
  if (step?.kind === 'lesson' && step.reason === 'resume') return { kind: 'lesson', title: step.lessonTitle || null };
  if (step?.kind === 'welcome-back') {
    const target = step.target;
    if (target?.reason === 'resume') return { kind: 'lesson', title: target.lessonTitle || null };
    if (!target && step.resume) return step.resume.type === 'exam'
      ? { kind: 'exam', title: step.resume.title || null }
      : { kind: 'lesson', title: step.resume.title || null };
  }
  return hasChapter ? { kind: 'more' } : { kind: 'none' };
}

/**
 * The student's moment (Ted, 2026-12-29: adaptive Home). Home keeps the same
 * sections and only changes which comes first:
 *
 *   'bac-blanc-day'  the study calendar marks today as a Bac blanc / mock day
 *                    (and it is not done yet): the timed Examen blanc first
 *   'final-week'     0–7 days to the exam: countdown + the most-asked chapters first
 *   'after-daily'    today's daily is done: the gain + "Demain / chapitre",
 *                    then À travailler
 *   'before-daily'   everything else: today's set first (Home's usual order)
 *
 * A scheduled Bac blanc beats the final week (it is today's concrete work).
 */
export type HomeMoment = 'before-daily' | 'after-daily' | 'bac-blanc-day' | 'final-week';

export function homeMoment(input: {
  /** cal.todayItem?.kind ('practice' | 'mock' | 'bacBlanc' | 'rest'). */
  todayKind?: string | null;
  /** Today's plan item is marked done (cal.isDone(today)). */
  todayDone?: boolean;
  /** Today's daily is finished. */
  dailyDone: boolean;
  /** Days to the student's exam; null when unknown. */
  daysLeft: number | null | undefined;
}): HomeMoment {
  const mockDay = input.todayKind === 'mock' || input.todayKind === 'bacBlanc';
  if (mockDay && !input.todayDone) return 'bac-blanc-day';
  const d = input.daysLeft;
  if (d != null && Number.isFinite(d) && d >= 0 && d <= 7) return 'final-week';
  return input.dailyDone ? 'after-daily' : 'before-daily';
}

export type AskedChapter = { chapterId: string; subject: string; title: string; questions: number; lastYear: number | null };

/**
 * The final week's "most asked" chapters across the exam's subjects: each
 * subject's monBac.chapterFrequency rows, titled only, at least `min`
 * practisable questions, most questions first (then the newest year), at
 * most `max`. No invented frequency: the count is the papers' real one.
 */
export function mostAskedChapters(
  bySubject: { subject: string; rows: { chapterId: string; questions: number; lastYear: number | null }[] }[],
  titleOf: (chapterId: string) => string | null | undefined,
  opts: { min?: number; max?: number } = {},
): AskedChapter[] {
  const min = opts.min ?? 1;
  const max = opts.max ?? 3;
  const seen = new Set<string>();
  const out: AskedChapter[] = [];
  for (const s of bySubject) {
    for (const r of s.rows) {
      if (!r.chapterId || seen.has(r.chapterId) || !(r.questions >= min)) continue;
      const title = String(titleOf(r.chapterId) ?? '').trim();
      if (!title) continue;
      seen.add(r.chapterId);
      out.push({ chapterId: r.chapterId, subject: s.subject, title, questions: r.questions, lastYear: r.lastYear ?? null });
    }
  }
  return out
    .sort((a, b) => b.questions - a.questions || (b.lastYear ?? 0) - (a.lastYear ?? 0) || a.chapterId.localeCompare(b.chapterId))
    .slice(0, max);
}

/**
 * Mon école's row (Ted, 2026-12-29): the school's week, shown only with a
 * school set and at least `minActive` students on this week's board.
 * `rank` stays null unless the school is ranked this week.
 */
export const SCHOOL_MIN_ACTIVE = 3;
export function schoolRowFacts(input: {
  school: string | null | undefined;
  members: number | null | undefined;
  rank: number | null | undefined;
  minActive?: number;
}): { members: number; rank: number | null } | null {
  if (!input.school || !String(input.school).trim()) return null;
  const members = Number(input.members);
  if (!Number.isFinite(members) || members < (input.minActive ?? SCHOOL_MIN_ACTIVE)) return null;
  const rank = input.rank != null && Number(input.rank) > 0 ? Number(input.rank) : null;
  return { members, rank };
}

// ── MB2 (4): the done day leads with what the student did ───────────────────

type T = (fr: string, ht: string) => string;
const FR: T = (fr) => fr;

/** The smallest rise the done hero shows: 1 point on 20, 3 points of %. */
export const SHOWN_RISE = { '20': 1, pct: 3 } as const;

/**
 * The level change the done hero may show (MB2 (4)): only a rise of at least
 * 1 point (/20) or 3 points (%); a flat day or a drop shows nothing (one set
 * moving a rounded estimate is noise, and a drop after work punishes it).
 */
export function shownLevelChange(change: { from: number; to: number } | null | undefined, unit: 'pct' | '20'): { from: number; to: number } | null {
  if (!change || !Number.isFinite(change.from) || !Number.isFinite(change.to)) return null;
  return change.to - change.from >= SHOWN_RISE[unit] ? { from: change.from, to: change.to } : null;
}

/**
 * The done hero's facts: what the student did first ("8/10 justes",
 * answered questions only), then the level change when shownLevelChange
 * allows it ("≈ 11 → 12/20", "59 → 62 %").
 */
export function doneDayFacts(input: {
  done: { correct: number; total: number } | null | undefined;
  change: { from: number; to: number } | null | undefined;
  unit: 'pct' | '20';
  t?: T;
}): { did: string | null; didSpoken: string | null; change: { from: number; to: number; text: string; spoken: string } | null } {
  const t = input.t ?? FR;
  const d = input.done;
  const ok = !!d && Number(d.total) > 0;
  const did = ok ? t(`${d!.correct}/${d!.total} justes`, `${d!.correct}/${d!.total} bon`) : null;
  const didSpoken = ok ? t(`${d!.correct} justes sur ${d!.total}`, `${d!.correct} bon sou ${d!.total}`) : null;
  const c = shownLevelChange(input.change, input.unit);
  if (!c) return { did, didSpoken, change: null };
  return input.unit === '20'
    ? { did, didSpoken, change: { ...c, text: `≈ ${c.from} → ${c.to}/20`, spoken: t(`Mon niveau : d’environ ${c.from} à ${c.to} sur 20`, `Nivo mwen : soti anviwon ${c.from} rive ${c.to} sou 20`) } }
    : { did, didSpoken, change: { ...c, text: `${c.from} → ${c.to} %`, spoken: t(`Mon niveau : de ${c.from} à ${c.to} pour cent`, `Nivo mwen : soti ${c.from} rive ${c.to} pousan`) } };
}

/** MB2 (5): the done bar's "more" says what it adds: "3 questions de plus". */
export const moreLabel = (t: T = FR, n = 3) => t(`${n} questions de plus`, `${n} kesyon anplis`);
