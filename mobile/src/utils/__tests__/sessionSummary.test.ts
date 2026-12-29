import { summarizeSession, markOfStatus, primarySkillId, estimateOn20, tomorrowLine, newlyMastered, planNextKey } from '../sessionSummary';
import { recordSkillEvents, skillIdsFor, subjectSkillId, type SkillMap } from '../skills';

const row = (index: number, correct: boolean, subject: string, chapters: string[] = []) => ({ index, correct, subject, chapters });
const apply = (map: SkillMap, rows: ReturnType<typeof row>[]) => recordSkillEvents(map, rows.map((r, i) => ({
  skillIds: skillIdsFor({ chapters: r.chapters, subject: r.subject }),
  subject: r.subject,
  answer: { qid: `q${r.index}`, correct: r.correct, at: 1000 + i, context: 'daily' as const },
})));
const labelOf = (id: string, r: { subject: string }) => (id.startsWith('subj:') ? r.subject : `ch ${id}`);

describe('markOfStatus', () => {
  it('right / wrong / not checked', () => {
    expect(['correct', 'scaffold-complete', 'incorrect', 'partial', 'unanswered', undefined].map(markOfStatus)).toEqual(['c', 'c', 'w', 'p', '', '']);
  });
});

describe('summarizeSession', () => {
  it('subject fallback: score, marks, moves from before to after, weakest with a miss', () => {
    const rows = [row(0, true, 'Physique'), row(1, false, 'Physique'), row(2, true, 'Physique'), row(3, false, 'Chimie'), row(4, false, 'Chimie')];
    const before = apply({}, [row(90, true, 'Physique'), row(91, true, 'Physique')]);
    const after = apply(before, rows);
    const s = summarizeSession({ statuses: ['correct', 'incorrect', 'correct', 'incorrect', 'partial', 'unanswered'], rows, before, after, labelOf });
    expect(s.correct).toBe(2);
    expect(s.missed).toBe(3); // partly right counts as missed (amber on the track)
    expect(s.total).toBe(6);
    expect(s.marks).toEqual(['c', 'w', 'c', 'w', 'p', '']);
    // Physique (3 answers) first, with a "before"; Chimie new → from null.
    expect(s.moves.map((m) => m.label)).toEqual(['Physique', 'Chimie']);
    expect(s.moves[0].from).not.toBeNull();
    expect(s.moves[1].from).toBeNull();
    expect(s.moves[1].to).toBeLessThan(50);
    // Chimie 0/2 is weaker than Physique 2/3.
    expect(s.weak.map((w) => [w.label, w.correct, w.total])).toEqual([['Chimie', 0, 2], ['Physique', 2, 3]]);
  });

  it('chapter level when tags exist, and no weak rows when all right', () => {
    const rows = [row(0, true, 'Physique', ['PHYS:3']), row(1, true, 'Physique', ['PHYS:3'])];
    const after = apply({}, rows);
    const s = summarizeSession({ statuses: ['correct', 'correct'], rows, before: {}, after, labelOf });
    expect(primarySkillId(rows[0])).toBe('PHYS:3');
    expect(s.moves).toEqual([{ skillId: 'PHYS:3', label: 'ch PHYS:3', from: null, to: expect.any(Number) }]);
    expect(s.weak).toEqual([]);
    expect(primarySkillId(row(0, true, 'Chimie'))).toBe(subjectSkillId('Chimie'));
  });
});


// ── R6 (2026-12-28): reward and continuity data ─────────────────────────────
describe('mastered chapters, ≈ n/20, tomorrow, comeback', () => {
  const DAY = 86_400_000;
  const T = new Date(2026, 11, 28, 12).getTime();
  /** 7 right answers on a chapter over 2 days (one short of "Maîtrisé"). */
  const nearlyMastered = (id: string) => {
    let map: SkillMap = {};
    for (let i = 0; i < 7; i++) {
      map = recordSkillEvents(map, [{ skillIds: [id], subject: 'Physique', answer: { qid: `p${i}`, correct: true, at: T - DAY + (i < 4 ? 0 : DAY / 2) + i, context: 'daily' } }]);
    }
    return map;
  };

  it('lists the chapters that just became "Maîtrisé", never a subject skill', () => {
    const before = nearlyMastered('PHYS:3');
    const rows = [row(0, true, 'Physique', ['PHYS:3'])];
    const after = recordSkillEvents(before, [{ skillIds: ['PHYS:3'], subject: 'Physique', answer: { qid: 'last', correct: true, at: T, context: 'daily' } }]);
    const s = summarizeSession({ statuses: ['correct'], rows, before, after, labelOf, now: T });
    expect(s.mastered).toEqual([{ skillId: 'PHYS:3', label: 'ch PHYS:3' }]);
    // Already mastered before the run: not "just" mastered.
    expect(summarizeSession({ statuses: ['correct'], rows, before: after, after, labelOf, now: T }).mastered).toEqual([]);
    expect(newlyMastered(['subj:Physique'], {}, { 'subj:Physique': after['PHYS:3'] }, T)).toEqual([]);
  });

  it('≈ n/20 only on mixed sets of 10+ questions', () => {
    expect(estimateOn20(7, 10)).toBe(14);
    expect(estimateOn20(13, 20)).toBe(13);
    expect(estimateOn20(5, 9)).toBeNull();
    const statuses = Array.from({ length: 10 }, (_, i) => (i < 6 ? 'correct' : 'incorrect'));
    const rows = statuses.map((st, i) => row(i, st === 'correct', 'Physique'));
    const after = apply({}, rows);
    expect(summarizeSession({ statuses, rows, before: {}, after, labelOf, mixed: true }).estimate20).toBe(12);
    expect(summarizeSession({ statuses, rows, before: {}, after, labelOf }).estimate20).toBeUndefined();
    expect(summarizeSession({ statuses: statuses.slice(0, 5), rows: rows.slice(0, 5), before: {}, after, labelOf, mixed: true }).estimate20).toBeUndefined();
  });

  it('comeback flag passes through', () => {
    expect(summarizeSession({ statuses: [], rows: [], before: {}, after: {}, labelOf, comeback: true }).comeback).toBe(true);
    expect(summarizeSession({ statuses: [], rows: [], before: {}, after: {}, labelOf }).comeback).toBeUndefined();
  });

  it('tomorrowLine: the plan item and the mistakes due by the end of tomorrow', () => {
    const review = {
      a: { missedAt: T - DAY }, // due now
      b: { missedAt: T - 3 * DAY, correctAt: T - 12 * 60 * 60 * 1000, step: 1 }, // back in 1 day: due tomorrow
      c: { missedAt: T - 9 * DAY, correctAt: T - DAY, step: 2 }, // back in 3 days: not by tomorrow
      d: { missedAt: T - DAY, correctAt: T }, // resolved under the old rule
    };
    expect(tomorrowLine({ next: { kind: 'practice', subject: 'Physique' }, review, now: T })).toEqual({ kind: 'practice', subject: 'Physique', reviews: 2 });
    expect(tomorrowLine({ next: { kind: 'rest' }, review: {}, now: T })).toEqual({ kind: 'rest', reviews: 0 });
    expect(tomorrowLine({ next: { kind: 'rest', subject: 'X' }, review: {}, now: T })).toEqual({ kind: 'rest', reviews: 0 });
    expect(tomorrowLine({ next: null, review, now: T })).toEqual({ kind: null, reviews: 2 });
    expect(tomorrowLine({ next: null, review: {}, now: T })).toBeNull();
    expect(tomorrowLine({ next: { kind: 'weird' }, review: {}, now: T })).toBeNull();
    expect(planNextKey(null)).toBe('edlight:plan-next:guest');
  });
});
