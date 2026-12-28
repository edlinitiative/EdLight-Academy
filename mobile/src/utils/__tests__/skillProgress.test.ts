import { applySkillAnswer, type SkillRecord, type SkillMap } from '../skills';
import { chapterIndexOf, chapterIdOfUnit, chapterRows, chapterSkill, masteredChapters, skillTitle } from '../skillProgress';
import { loadQuestionChapters } from '../../data/questionChapters';

const DAY = 24 * 60 * 60 * 1000;
const T0 = new Date(2026, 11, 1, 12, 0, 0).getTime();
const NOW = T0 + 2 * DAY;

function rec(answers: boolean[], extra: Partial<SkillRecord> = {}, start = T0): SkillRecord {
  let r: SkillRecord | undefined;
  answers.forEach((ok, i) => {
    r = applySkillAnswer(r, { qid: `q${i}`, correct: ok, at: start + (i < 4 ? 0 : DAY) + i * 60_000, context: i === 4 ? 'daily' : 'lesson' });
  });
  return { ...r!, ...extra };
}

const courses = [
  { id: 'phys4', code: 'PHYS-NSIV', name: 'Physique NS IV', level: 'NSIV', modules: [
    { title: 'Électrostatique', lessons: [{ id: 'l1', unit_no: 1 }] },
    { title: 'Électricité', lessons: [{ id: 'l2', unit_no: 'U2' }] },
  ] },
  { id: 'math4', code: 'MATH-NSIV', name: 'Mathématiques NS IV', level: 'NSIV', modules: [{ title: 'Suites', unit_no: 1, lessons: [] }] },
  { id: 'soon', code: 'CHEM-NSIV', comingSoon: true, modules: [{ title: 'X', unit_no: 1 }] },
];

describe('skillProgress', () => {
  afterEach(() => loadQuestionChapters({ version: 0, chapters: {}, taxonomy: {} }));

  it('indexes course chapters by quiz-bank id', () => {
    const idx = chapterIndexOf(courses);
    expect(Object.keys(idx).sort()).toEqual(['MATH-NSIV:1', 'PHYS-NSIV:1', 'PHYS-NSIV:2']);
    expect(idx['PHYS-NSIV:2']).toMatchObject({ title: 'Électricité', subject: 'Physique', courseId: 'phys4', chapterIndex: 1, level: 'NSIV' });
    expect(chapterIdOfUnit(courses[0], courses[0].modules[1], 1)).toBe('PHYS-NSIV:2');
  });

  it('titles a skill: taxonomy, then course, then subject', () => {
    const idx = chapterIndexOf(courses);
    expect(skillTitle({ skillId: 'PHYS-NSIV:2' }, idx)).toBe('Électricité');
    expect(skillTitle({ skillId: 'subj:Physique' }, idx)).toBe('Physique');
    loadQuestionChapters({ chapters: { a: 'PHYS-NSIV:2' }, taxonomy: { 'PHYS-NSIV:2': { title: 'Courant', titleHt: 'Kouran' } } });
    expect(skillTitle({ skillId: 'PHYS-NSIV:2' }, idx, true)).toBe('Kouran');
  });

  it('lists chapter skills weakest first, never subject skills, one subject when asked', () => {
    const idx = chapterIndexOf(courses);
    const map: SkillMap = {
      'PHYS-NSIV:1': rec([true, true, true, true, true, true, true, true], { subject: 'Physique', chapterId: 'PHYS-NSIV:1' }),
      'PHYS-NSIV:2': rec([false, false, false, true], { subject: 'Physique', chapterId: 'PHYS-NSIV:2' }),
      'MATH-NSIV:1': rec([true], { subject: 'Mathématiques', chapterId: 'MATH-NSIV:1' }),
      'subj:Physique': rec([false, false, false]),
    };
    const rows = chapterRows(map, idx, { now: NOW });
    expect(rows.map((r) => [r.chapterId, r.state])).toEqual([
      ['PHYS-NSIV:2', 'weak'], ['PHYS-NSIV:1', 'mastered'], ['MATH-NSIV:1', 'new'],
    ]);
    expect(rows[2].pct).toBeNull();
    expect(chapterRows(map, idx, { subject: 'Physique', now: NOW })).toHaveLength(2);
    expect(chapterSkill(map, 'PHYS-NSIV:2', NOW)?.state).toBe('weak');
    expect(chapterSkill(map, 'PHYS-NSIV:9', NOW)).toBeNull();
    expect(masteredChapters(map, idx, 'NSIV', NOW)).toEqual({ mastered: 1, total: 3 });
    expect(masteredChapters({}, idx, null, NOW)).toEqual({ mastered: 0, total: 0 });
  });
});
