import { summarizeSession, markOfStatus, primarySkillId } from '../sessionSummary';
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
    expect(['correct', 'scaffold-complete', 'incorrect', 'partial', 'unanswered', undefined].map(markOfStatus)).toEqual(['c', 'c', 'w', 'w', '', '']);
  });
});

describe('summarizeSession', () => {
  it('subject fallback: score, marks, moves from before to after, weakest with a miss', () => {
    const rows = [row(0, true, 'Physique'), row(1, false, 'Physique'), row(2, true, 'Physique'), row(3, false, 'Chimie'), row(4, false, 'Chimie')];
    const before = apply({}, [row(90, true, 'Physique'), row(91, true, 'Physique')]);
    const after = apply(before, rows);
    const s = summarizeSession({ statuses: ['correct', 'incorrect', 'correct', 'incorrect', 'partial', 'unanswered'], rows, before, after, labelOf });
    expect(s.correct).toBe(2);
    expect(s.missed).toBe(3);
    expect(s.total).toBe(6);
    expect(s.marks).toEqual(['c', 'w', 'c', 'w', 'w', '']);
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
