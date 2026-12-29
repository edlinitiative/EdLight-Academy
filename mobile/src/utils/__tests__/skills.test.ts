import {
  applySkillAnswer, recordSkillEvents, skillState, masteryMet, masteryChecks, recentAccuracy,
  weakestSkillsOf, nearMasterySkillsOf, maintenanceSkillsOf, subjectSummaries, mergeSkillRecord, mergeSkills,
  sameSkills, toSkillsWire, skillIdsFor, subjectSkillId, quizBankChapterId, subjectOfCode, skillStateLabel,
  CHAPTER_TEST_SKILL_DELAY_MS, DECAY_MS, RECENT_CAP,
  readinessAnswer, isSubjectLevelRecord, SKIP_WEIGHT, FLASHCARD_WEIGHT, READINESS_ALPHA,
  type SkillRecord, type SkillContext, type SkillMap,
} from '../skills';

const DAY = 24 * 60 * 60 * 1000;
const H = 60 * 60 * 1000;
// Noon local time, so "different days" never depends on the test machine's zone.
const T0 = new Date(2026, 11, 1, 12, 0, 0).getTime();

type Step = { q: string; ok: boolean; at: number; ctx?: SkillContext };
function run(steps: Step[], start?: SkillRecord): SkillRecord {
  let rec = start;
  for (const s of steps) rec = applySkillAnswer(rec, { qid: s.q, correct: s.ok, at: s.at, context: s.ctx ?? 'lesson' });
  return rec!;
}

/** A record that meets every mastery rule: 8 right answers over 2 days, distinct items, one mixed. */
function masteredRecord(): SkillRecord {
  const steps: Step[] = [];
  for (let i = 0; i < 4; i++) steps.push({ q: `a${i}`, ok: true, at: T0 + i * 60_000 });
  for (let i = 0; i < 4; i++) steps.push({ q: `b${i}`, ok: true, at: T0 + DAY + i * 60_000, ctx: i === 0 ? 'daily' : 'lesson' });
  return run(steps);
}

describe('ids', () => {
  it('uses chapters, else the subject', () => {
    expect(skillIdsFor({ chapters: ['PHYS-NSIV:3', 'PHYS-NSIV:3', ''], subject: 'Physique' })).toEqual(['PHYS-NSIV:3']);
    expect(skillIdsFor({ chapters: [], subject: 'Physique' })).toEqual(['subj:Physique']);
    expect(skillIdsFor({ chapters: [], subject: '' })).toEqual([]);
    expect(subjectSkillId('  ')).toBe('');
  });
  it('builds quiz-bank chapter ids from code + unit number', () => {
    expect(quizBankChapterId('CHEM-NSI', 2)).toBe('CHEM-NSI:2');
    expect(quizBankChapterId('CHEM-NSI', 'U02')).toBe('CHEM-NSI:2');
    expect(quizBankChapterId('', 2)).toBe('');
    expect(quizBankChapterId('CHEM-NSI', null)).toBe('');
  });
  it('maps subject codes to display subjects', () => {
    expect(subjectOfCode('PHYS-NSIV')).toBe('Physique');
    expect(subjectOfCode('MATH')).toBe('Mathématiques');
    expect(subjectOfCode('XYZ')).toBe('');
  });
});

describe('applySkillAnswer', () => {
  it('counts answers, moves the estimate, keeps recent attempts in order', () => {
    const r = run([{ q: 'a', ok: true, at: T0 }, { q: 'b', ok: false, at: T0 + 1 }]);
    expect(r.n).toBe(2);
    expect(r.correct).toBe(1);
    expect(r.ewma).toBeCloseTo(0.75 * (0.25 + 0.75 * 0.5), 3);
    expect(r.recent.map((a) => a.q)).toEqual(['a', 'b']);
    expect(r.firstAt).toBe(T0);
    expect(r.lastAt).toBe(T0 + 1);
  });
  it('is idempotent for the same question at the same time', () => {
    const a = run([{ q: 'a', ok: true, at: T0 }]);
    const b = applySkillAnswer(a, { qid: 'a', correct: true, at: T0, context: 'lesson' });
    expect(b).toBe(a);
  });
  it('caps the recent window', () => {
    const steps = Array.from({ length: RECENT_CAP + 5 }, (_, i) => ({ q: `q${i}`, ok: true, at: T0 + i }));
    const r = run(steps);
    expect(r.recent).toHaveLength(RECENT_CAP);
    expect(r.recent[0].q).toBe('q5');
    expect(r.n).toBe(RECENT_CAP + 5);
  });
  it('flags mixed contexts', () => {
    const r = run([{ q: 'a', ok: true, at: T0, ctx: 'exam' }, { q: 'b', ok: true, at: T0 + 1, ctx: 'similar' }]);
    expect(r.recent[0].m).toBe(1);
    expect(r.recent[1].m).toBeUndefined();
  });
});

describe('mastery rules', () => {
  it('a record meeting every rule is Maîtrisé, with masteredAt stamped', () => {
    const r = masteredRecord();
    expect(masteryMet(r)).toBe(true);
    expect(skillState(r, r.lastAt)).toBe('mastered');
    expect(r.masteredAt).toBe(r.lastAt);
  });

  it('needs at least 8 answers', () => {
    const r = run([
      ...[0, 1, 2].map((i) => ({ q: `a${i}`, ok: true, at: T0 + i })),
      ...[0, 1, 2, 3].map((i) => ({ q: `b${i}`, ok: true, at: T0 + DAY + i, ctx: 'daily' as const })),
    ]);
    expect(masteryChecks(r).answers).toBe(false);
    expect(skillState(r, r.lastAt)).not.toBe('mastered');
  });

  it('needs ≥ 80 % over the last 10', () => {
    const steps: Step[] = [];
    // 10 answers, 7 right (70 %), last 3 right, 2 days, mixed.
    for (let i = 0; i < 3; i++) steps.push({ q: `w${i}`, ok: false, at: T0 + i });
    for (let i = 0; i < 7; i++) steps.push({ q: `r${i}`, ok: true, at: T0 + DAY + i, ctx: 'exam' });
    const r = run(steps);
    expect(recentAccuracy(r)).toBeCloseTo(0.7);
    expect(masteryChecks(r).accuracy).toBe(false);
    expect(masteryMet(r)).toBe(false);
  });

  it('needs the last 3 right on 3 different questions', () => {
    const base = masteredRecord();
    // The same item answered right three more times does not satisfy the streak.
    const t = base.lastAt;
    const r = run([{ q: 'x', ok: false, at: t + 1 }, { q: 'z', ok: true, at: t + 2 }, { q: 'z', ok: true, at: t + 3 }, { q: 'z', ok: true, at: t + 4 }], base);
    expect(masteryChecks(r).streak).toBe(false);
    expect(skillState(r, r.lastAt)).not.toBe('mastered');
    // Last answer wrong also breaks it.
    const w = run([{ q: 'x', ok: false, at: t + 1 }], base);
    expect(masteryChecks(w).streak).toBe(false);
  });

  it('needs right answers on 2 different days', () => {
    const steps: Step[] = Array.from({ length: 9 }, (_, i) => ({ q: `q${i}`, ok: true, at: T0 + i * 60_000, ctx: 'daily' as const }));
    const r = run(steps);
    expect(masteryChecks(r).days).toBe(false);
    expect(masteryMet(r)).toBe(false);
    const next = run([{ q: 'q9', ok: true, at: T0 + DAY }], r);
    expect(masteryMet(next)).toBe(true);
  });

  it('needs one right answer in a mixed set', () => {
    const steps: Step[] = [];
    for (let i = 0; i < 4; i++) steps.push({ q: `a${i}`, ok: true, at: T0 + i, ctx: 'lesson' });
    for (let i = 0; i < 4; i++) steps.push({ q: `b${i}`, ok: true, at: T0 + DAY + i, ctx: 'similar' });
    const r = run(steps);
    expect(masteryChecks(r).mixed).toBe(false);
    expect(masteryMet(r)).toBe(false);
    const withMixed = run([{ q: 'c', ok: true, at: T0 + DAY + 10, ctx: 'diagnostic' }], r);
    expect(masteryMet(withMixed)).toBe(true);
  });
});

describe('the 48 h chapter-test rule', () => {
  it('a chapter test within 48 h of the first answer does not count toward mastery', () => {
    // 4 lesson answers today, then 4 chapter-test answers the next day (24 h < 48 h).
    const steps: Step[] = [];
    for (let i = 0; i < 4; i++) steps.push({ q: `a${i}`, ok: true, at: T0 + i });
    for (let i = 0; i < 4; i++) steps.push({ q: `t${i}`, ok: true, at: T0 + DAY + i, ctx: 'chapterTest' });
    const r = run(steps);
    expect(r.recent.filter((a) => a.x === 1)).toHaveLength(4);
    expect(r.n).toBe(8); // still recorded
    expect(masteryChecks(r).answers).toBe(false); // only 4 eligible
    expect(masteryChecks(r).mixed).toBe(false); // the mixed proof was the excluded test
    expect(masteryMet(r)).toBe(false);
  });

  it('a chapter test after 48 h counts (as a mixed set)', () => {
    const steps: Step[] = [];
    for (let i = 0; i < 4; i++) steps.push({ q: `a${i}`, ok: true, at: T0 + i });
    for (let i = 0; i < 4; i++) steps.push({ q: `t${i}`, ok: true, at: T0 + CHAPTER_TEST_SKILL_DELAY_MS + H + i, ctx: 'chapterTest' });
    const r = run(steps);
    expect(r.recent.some((a) => a.x === 1)).toBe(false);
    expect(masteryMet(r)).toBe(true);
  });

  it('the boundary is the skill’s first answer, not the previous one', () => {
    const r = run([{ q: 'a', ok: true, at: T0 }, { q: 't', ok: true, at: T0 + CHAPTER_TEST_SKILL_DELAY_MS - 1, ctx: 'chapterTest' }]);
    expect(r.recent[1].x).toBe(1);
    const s = run([{ q: 'a', ok: true, at: T0 }, { q: 't', ok: true, at: T0 + CHAPTER_TEST_SKILL_DELAY_MS, ctx: 'chapterTest' }]);
    expect(s.recent[1].x).toBeUndefined();
  });
});

describe('states and decay', () => {
  it('new below 3 answers, weak below 50 %, learning otherwise', () => {
    expect(skillState(undefined)).toBe('new');
    expect(skillState(run([{ q: 'a', ok: false, at: T0 }, { q: 'b', ok: false, at: T0 + 1 }]), T0)).toBe('new');
    const weak = run([{ q: 'a', ok: false, at: T0 }, { q: 'b', ok: false, at: T0 + 1 }, { q: 'c', ok: false, at: T0 + 2 }]);
    expect(skillState(weak, T0)).toBe('weak');
    const learning = run([{ q: 'a', ok: true, at: T0 }, { q: 'b', ok: true, at: T0 + 1 }, { q: 'c', ok: false, at: T0 + 2 }]);
    expect(skillState(learning, T0)).toBe('learning');
  });

  it('a mastered skill untouched for 21 days is À rafraîchir', () => {
    const r = masteredRecord();
    expect(skillState(r, r.lastAt + DECAY_MS)).toBe('mastered');
    expect(skillState(r, r.lastAt + DECAY_MS + 1)).toBe('refresh');
  });

  it('one right answer after decay brings it back; a wrong one drops it to learning', () => {
    const r = masteredRecord();
    const later = r.lastAt + DECAY_MS + DAY;
    const back = run([{ q: 'n1', ok: true, at: later }], r);
    expect(skillState(back, later)).toBe('mastered');
    expect(back.masteredAt).toBe(r.masteredAt); // first date kept
    const miss = run([{ q: 'n1', ok: false, at: later }], r);
    expect(skillState(miss, later)).toBe('learning');
  });

  it('a once-mastered skill that is now failing is not shown as mastered', () => {
    const r = masteredRecord();
    const t = r.lastAt;
    const down = run([{ q: 'x1', ok: false, at: t + 1 }, { q: 'x2', ok: false, at: t + 2 }], r);
    expect(skillState(down, t + 3)).toBe('learning');
    // ...and goes stale as "À rafraîchir", never back to mastered by itself.
    expect(skillState(down, t + DECAY_MS + DAY)).toBe('refresh');
  });

  it('labels are paired fr/ht', () => {
    expect(skillStateLabel('refresh')).toBe('À rafraîchir');
    expect(skillStateLabel('weak', true)).toBe('Pou travay');
  });
});

describe('selection helpers', () => {
  const now = T0 + 2 * DAY;
  const weak = run([{ q: 'a', ok: false, at: T0 }, { q: 'b', ok: false, at: T0 + 1 }, { q: 'c', ok: false, at: T0 + 2 }]);
  const weaker = run([{ q: 'a', ok: false, at: T0 }, { q: 'b', ok: false, at: T0 + 1 }, { q: 'c', ok: false, at: T0 + 2 }, { q: 'd', ok: false, at: T0 + 3 }]);
  const learning = run([{ q: 'a', ok: true, at: T0 }, { q: 'b', ok: true, at: T0 + 1 }, { q: 'c', ok: false, at: T0 + 2 }]);
  const learningHigh = run([{ q: 'a', ok: true, at: T0 }, { q: 'b', ok: true, at: T0 + 1 }, { q: 'c', ok: true, at: T0 + 2 }]);
  const mastered = masteredRecord();
  const stale = { ...masteredRecord(), lastAt: T0 - DECAY_MS - DAY };
  const fresh = run([{ q: 'a', ok: false, at: T0 }]);
  const map: SkillMap = {
    'PHYS-NSIV:3': { ...weak, subject: 'Physique', chapterId: 'PHYS-NSIV:3' },
    'MATH-NSIV:1': { ...weaker, subject: 'Mathématiques', chapterId: 'MATH-NSIV:1' },
    'subj:Chimie': { ...learning, subject: 'Chimie' },
    'CHEM-NSIV:2': { ...learningHigh, subject: 'Chimie' },
    'PHYS-NSIV:1': { ...mastered, subject: 'Physique' },
    'PHYS-NSIV:2': { ...stale, subject: 'Physique' },
    'SVT-NSIV:1': { ...fresh, subject: 'SVT' },
  };

  it('weakestSkills: weak (lowest first), then À rafraîchir, then learning; never mastered', () => {
    const w = weakestSkillsOf(map, 10, { now });
    expect(w.map((x) => x.skillId)).toEqual(['MATH-NSIV:1', 'PHYS-NSIV:3', 'PHYS-NSIV:2', 'subj:Chimie', 'CHEM-NSIV:2']);
    expect(w[0]).toMatchObject({ state: 'weak', subject: 'Mathématiques', chapterId: 'MATH-NSIV:1' });
    expect(w.find((x) => x.skillId === 'subj:Chimie')).toMatchObject({ subject: 'Chimie', chapterId: undefined });
  });
  it('weakestSkills: n, subject filter and new skills with a miss', () => {
    expect(weakestSkillsOf(map, 2, { now })).toHaveLength(2);
    expect(weakestSkillsOf(map, 10, { now, subjects: ['Physique'] }).map((x) => x.skillId)).toEqual(['PHYS-NSIV:3', 'PHYS-NSIV:2']);
    expect(weakestSkillsOf(map, 10, { now, includeNew: true }).map((x) => x.skillId)).toContain('SVT-NSIV:1');
    expect(weakestSkillsOf({}, 5)).toEqual([]);
  });
  it('quick wins, maintenance and subject summaries', () => {
    expect(nearMasterySkillsOf(map, 1, now)[0].skillId).toBe('CHEM-NSIV:2');
    expect(maintenanceSkillsOf(map, 5, now).map((x) => x.skillId)).toEqual(['PHYS-NSIV:2', 'PHYS-NSIV:1']);
    const phys = subjectSummaries(map, now).find((s) => s.subject === 'Physique')!;
    expect(phys).toMatchObject({ skills: 3, mastered: 1, weak: 1 });
  });
});

describe('recordSkillEvents', () => {
  it('applies one answer to each skill id and keeps chapter / subject meta', () => {
    const map = recordSkillEvents({}, [
      { skillIds: ['PHYS-NSIV:3', 'PHYS-NSIV:4'], subject: 'Physique', answer: { qid: 'q1', correct: true, at: T0, context: 'exam' } },
      { skillIds: ['subj:Chimie'], subject: 'Chimie', answer: { qid: 'q2', correct: false, at: T0, context: 'exam' } },
    ]);
    expect(Object.keys(map).sort()).toEqual(['PHYS-NSIV:3', 'PHYS-NSIV:4', 'subj:Chimie']);
    expect(map['PHYS-NSIV:3']).toMatchObject({ chapterId: 'PHYS-NSIV:3', subject: 'Physique', n: 1 });
    expect(map['subj:Chimie']!.chapterId).toBeUndefined();
  });
  it('returns the same map when nothing applies', () => {
    const m: SkillMap = {};
    expect(recordSkillEvents(m, [{ skillIds: [], answer: { qid: 'a', correct: true, at: T0, context: 'quiz' } }])).toBe(m);
  });
});

describe('merge', () => {
  it('unions attempts by (question, time), so a double sync counts once', () => {
    const a = run([{ q: 'a', ok: true, at: T0 }, { q: 'b', ok: false, at: T0 + 1 }]);
    const m = mergeSkillRecord(a, a)!;
    expect(m.recent).toHaveLength(2);
    expect(m.n).toBe(2);
  });
  it('joins two devices’ answers and keeps the earliest masteredAt', () => {
    const a = run([{ q: 'a', ok: true, at: T0 }]);
    const b = run([{ q: 'b', ok: true, at: T0 + 5 }]);
    const m = mergeSkillRecord(a, b)!;
    expect(m.recent.map((x) => x.q)).toEqual(['a', 'b']);
    expect(m.lastAt).toBe(T0 + 5);
    expect(m.firstAt).toBe(T0);
    expect(m.ewma).toBe(b.ewma);
    const ma = { ...masteredRecord(), masteredAt: 10 };
    const mb = { ...masteredRecord(), masteredAt: 5 };
    expect(mergeSkillRecord(ma, mb)!.masteredAt).toBe(5);
  });
  it('merges maps and detects equality', () => {
    const a: SkillMap = { x: run([{ q: 'a', ok: true, at: T0 }]) };
    const b: SkillMap = { y: run([{ q: 'b', ok: true, at: T0 }]) };
    const m = mergeSkills(a, b);
    expect(Object.keys(m).sort()).toEqual(['x', 'y']);
    expect(sameSkills(m, mergeSkills(m, m))).toBe(true);
    expect(sameSkills(a, m)).toBe(false);
  });
  it('wire format drops undefined and empty records', () => {
    const w = toSkillsWire({ a: run([{ q: 'a', ok: true, at: T0, ctx: 'exam' }]), b: undefined });
    expect(Object.keys(w)).toEqual(['a']);
    expect(JSON.stringify(w)).not.toContain('undefined');
    expect(w.a.recent[0]).toEqual({ q: 'a', c: 1, t: T0, m: 1 });
  });
});

// ── R6 (2026-12-28): honesty and low-weight signals ─────────────────────────

describe('only chapters reach "Maîtrisé"', () => {
  it('a subject-level skill meeting every rule stays "En progrès", with no masteredAt', () => {
    const steps: Step[] = [];
    for (let i = 0; i < 4; i++) steps.push({ q: `a${i}`, ok: true, at: T0 + i * 60_000, ctx: 'daily' });
    for (let i = 0; i < 4; i++) steps.push({ q: `b${i}`, ok: true, at: T0 + DAY + i * 60_000, ctx: 'daily' });
    let map: SkillMap = {};
    for (const s of steps) map = recordSkillEvents(map, [{ skillIds: ['subj:Physique'], subject: 'Physique', answer: { qid: s.q, correct: s.ok, at: s.at, context: s.ctx! } }]);
    const rec = map['subj:Physique']!;
    expect(masteryMet(rec)).toBe(true);
    expect(rec.masteredAt).toBeUndefined();
    expect(skillState(rec, T0 + DAY + H, 'subj:Physique')).toBe('learning');
    expect(skillState(rec, T0 + DAY + H)).toBe('learning'); // from the record alone (subject, no chapter)
    expect(skillState(rec, T0 + DAY + DECAY_MS * 2, 'subj:Physique')).toBe('learning'); // never "À rafraîchir"
  });
  it('the same answers on a chapter skill do reach "Maîtrisé"', () => {
    let map: SkillMap = {};
    for (let i = 0; i < 8; i++) {
      map = recordSkillEvents(map, [{ skillIds: ['PHYS-NSIV:3'], subject: 'Physique', answer: { qid: `q${i}`, correct: true, at: T0 + (i < 4 ? 0 : DAY) + i * 60_000, context: 'daily' } }]);
    }
    expect(skillState(map['PHYS-NSIV:3'], T0 + DAY + H, 'PHYS-NSIV:3')).toBe('mastered');
    expect(map['PHYS-NSIV:3']!.masteredAt).toBeDefined();
  });
  it('isSubjectLevelRecord: the id decides, else subject without chapter', () => {
    expect(isSubjectLevelRecord(undefined, 'subj:SVT')).toBe(true);
    expect(isSubjectLevelRecord({ subject: 'SVT', chapterId: 'SVT-NSIV:2' } as any)).toBe(false);
    expect(isSubjectLevelRecord({ subject: 'SVT' } as any)).toBe(true);
    expect(isSubjectLevelRecord({} as any)).toBe(false);
  });
  it('weakest skills read subject skills as "En progrès", never mastered', () => {
    const steps: Step[] = [];
    for (let i = 0; i < 8; i++) steps.push({ q: `a${i}`, ok: true, at: T0 + (i < 4 ? 0 : DAY) + i * 60_000, ctx: 'daily' });
    const rec = { ...run(steps), subject: 'Physique' };
    const [w] = weakestSkillsOf({ 'subj:Physique': rec }, 5, { now: T0 + DAY + H });
    expect(w.state).toBe('learning');
  });
});

describe('readiness: drills move both ways, floored at the assessment', () => {
  const mixedOnce = (ok: boolean) => applySkillAnswer(undefined, { qid: 'm', correct: ok, at: T0, context: 'daily' });
  it('a mixed answer sets the anchor ra', () => {
    const r = mixedOnce(true);
    expect(r.ra).toBe(r.rd);
    expect(r.rn).toBe(1);
  });
  it('a wrong drill answer moves rd down a little, never below the anchor', () => {
    let r = mixedOnce(true); // rd 0.625, ra 0.625
    const anchor = r.ra!;
    r = applySkillAnswer(r, { qid: 'd1', correct: true, at: T0 + 1, context: 'review' });
    const up = r.rd!;
    expect(up).toBeGreaterThan(anchor);
    r = applySkillAnswer(r, { qid: 'd2', correct: false, at: T0 + 2, context: 'review' });
    expect(r.rd!).toBeLessThan(up);
    expect(r.rd!).toBeCloseTo(Math.max(anchor, up - READINESS_ALPHA.drillWrong * up), 4);
    for (let i = 0; i < 20; i++) r = applySkillAnswer(r, { qid: `w${i}`, correct: false, at: T0 + 10 + i, context: 'similar' });
    expect(r.rd).toBe(anchor);
    expect(r.rn).toBe(1); // drills add no assessment weight
  });
  it('drills alone cannot inflate readiness: rights and wrongs roughly cancel', () => {
    let r: SkillRecord | undefined;
    for (let i = 0; i < 40; i++) r = applySkillAnswer(r, { qid: `d${i}`, correct: i % 2 === 0, at: T0 + i, context: 'review' });
    expect(r!.rd!).toBeLessThan(0.75);
  });
  it('a wrong drill answer at or under the anchor does not move it', () => {
    const r = mixedOnce(false);
    expect(readinessAnswer(r, { qid: 'x', correct: false, at: T0 + 1, context: 'review' })).toBeNull();
  });
  it('legacy records (rd, rn, no ra) anchor at their current estimate', () => {
    const legacy = { ...mixedOnce(true), rd: 0.7, rn: 3 } as SkillRecord;
    delete (legacy as any).ra;
    expect(readinessAnswer(legacy, { qid: 'x', correct: false, at: T0 + 1, context: 'review' })).toBeNull();
    const up = readinessAnswer(legacy, { qid: 'y', correct: true, at: T0 + 1, context: 'review' })!;
    expect(up.ra).toBe(0.7);
    expect(up.rd).toBeGreaterThan(0.7);
  });
  it('MB4: a record from before rn keeps its mixed answers as weight on its first drill (no reset to 0)', () => {
    const old = {
      n: 12, correct: 8, ewma: 0.7, firstAt: T0 - 1000, lastAt: T0 - 10,
      recent: Array.from({ length: 12 }, (_, i) => ({ q: `m${i}`, c: i % 3 ? 1 : 0, t: T0 - 100 + i, m: 1 as const })),
    } as SkillRecord;
    const r = readinessAnswer(old, { qid: 'd', correct: true, at: T0, context: 'review' })!;
    expect(r.rn).toBe(12);
    expect(applySkillAnswer(old, { qid: 'mx', correct: true, at: T0, context: 'daily' } as any).rn).toBe(13);
  });
  it('ra survives merge and wire', () => {
    const r = mixedOnce(true);
    expect(mergeSkillRecord(r, { ...r, lastAt: T0 - 1, ra: 0.1 })!.ra).toBe(r.ra);
    expect(toSkillsWire({ a: r }).a.ra).toBe(r.ra);
  });
});

describe('low-weight signals', () => {
  it('a skip (SKIP_WEIGHT) moves the estimate less than a wrong answer, and still breaks the streak', () => {
    const base = masteredRecord();
    const wrong = applySkillAnswer(base, { qid: 'z', correct: false, at: T0 + 2 * DAY, context: 'daily' });
    const skip = applySkillAnswer(base, { qid: 'z', correct: false, at: T0 + 2 * DAY, context: 'daily', weight: SKIP_WEIGHT });
    expect(skip.ewma).toBeGreaterThan(wrong.ewma);
    expect(skip.ewma).toBeLessThan(base.ewma);
    expect(masteryChecks(skip).streak).toBe(false);
    expect(skip.rn).toBe(base.rn); // a skip adds no assessment weight
    expect(skip.rd!).toBeLessThan(base.rd!);
  });
  it('a flashcard rating moves the estimate a little, never readiness, never mastery', () => {
    const base = run([{ q: 'a', ok: true, at: T0 }]);
    const knows = applySkillAnswer(base, { qid: 'f', correct: true, at: T0 + 1, context: 'flashcard', weight: FLASHCARD_WEIGHT });
    expect(knows.ewma).toBeGreaterThan(base.ewma);
    expect(knows.ewma - base.ewma).toBeLessThan(0.25 * (1 - base.ewma));
    expect(knows.rd).toBe(base.rd);
    expect(knows.recent[knows.recent.length - 1].x).toBe(1);
    // Eight "Je sais" over two days are not "Maîtrisé".
    let r: SkillRecord | undefined;
    for (let i = 0; i < 8; i++) r = applySkillAnswer(r, { qid: `f${i}`, correct: true, at: T0 + (i < 4 ? 0 : DAY) + i, context: 'flashcard', weight: FLASHCARD_WEIGHT });
    expect(masteryMet(r)).toBe(false);
  });
});

describe('R26: "Passer" is not an answer in "x/y justes"', () => {
  const { applySkillAnswer: apply, answeredOf, mergeSkillRecord: merge, toSkillsWire: wire } = require('../skills');
  it('a skip moves n but not the answered count', () => {
    let r = apply(undefined, { qid: 'a', correct: false, at: 1, context: 'daily', weight: 0.5, skip: true });
    r = apply(r, { qid: 'b', correct: true, at: 2, context: 'daily' });
    expect(r.n).toBe(2);
    expect(r.skipped).toBe(1);
    expect(answeredOf(r)).toBe(1);
    expect(wire({ x: r }).x.skipped).toBe(1);
    expect(merge(r, { ...r, skipped: 0 }).skipped).toBe(1);
  });
  it('records without skips are unchanged', () => {
    const r = apply(undefined, { qid: 'a', correct: false, at: 1, context: 'daily' });
    expect(r.skipped).toBeUndefined();
    expect(answeredOf(r)).toBe(1);
  });
});
