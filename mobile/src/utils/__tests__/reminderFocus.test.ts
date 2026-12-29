import { weakestChapterTitle } from '../reminderFocus';
import { applySkillAnswer, type SkillMap, type SkillRecord } from '../skills';

const T0 = new Date(2026, 11, 20, 10).getTime();
const rec = (subject: string, chapterId: string | undefined, results: boolean[]): SkillRecord => {
  let r: SkillRecord | undefined;
  results.forEach((c, i) => { r = applySkillAnswer(r, { qid: `${chapterId}-${i}`, correct: c, at: T0 + i, context: 'daily' }, { subject, chapterId }); });
  return r!;
};
const titles: Record<string, { title: string; titleHt?: string }> = {
  'MATH:3': { title: 'Nombres complexes', titleHt: 'Nonm konplèks' },
  'MATH:1': { title: 'Suites' },
};
const titleOf = (id: string) => titles[id];

describe('weakestChapterTitle', () => {
  const skills: SkillMap = {
    'MATH:1': rec('Mathématiques', 'MATH:1', [true, true, false, true]),
    'MATH:3': rec('Mathématiques', 'MATH:3', [false, false, true, false]),
    'MATH:9': rec('Mathématiques', 'MATH:9', [false, false, false, false]), // no title in the taxonomy
    'subj:Mathématiques': rec('Mathématiques', undefined, [false, false, false]),
    'PHYS:2': rec('Physique', 'PHYS:2', [false, false, false]),
  };
  it('the weakest titled chapter of that subject', () => {
    expect(weakestChapterTitle(skills, 'Mathématiques', { titleOf, now: T0 + 100 })).toBe('Nombres complexes');
    expect(weakestChapterTitle(skills, 'Mathématiques', { titleOf, ht: true, now: T0 + 100 })).toBe('Nonm konplèks');
  });
  it('null without tagged chapters (the reminder keeps the subject)', () => {
    expect(weakestChapterTitle({ 'subj:Chimie': rec('Chimie', undefined, [false, false, false]) }, 'Chimie', { titleOf })).toBeNull();
    expect(weakestChapterTitle(skills, 'Physique', { titleOf })).toBeNull();
    expect(weakestChapterTitle({}, 'Mathématiques', { titleOf })).toBeNull();
    expect(weakestChapterTitle(skills, '', { titleOf })).toBeNull();
  });
});
