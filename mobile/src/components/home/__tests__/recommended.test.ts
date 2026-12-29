import { recommendedLessons } from '../recommended';

const course = (id: string, units = 2) => ({
  id, name: `Cours ${id}`,
  modules: Array.from({ length: units }, (_, u) => ({ title: `U${u}`, lessons: [{ id: `${id}-${u}-1` }, { id: `${id}-${u}-2` }] })),
});
const courses = [course('math'), course('phys'), course('chim')];
const base = {
  courses, weakChapterIds: [] as string[], chapterIndex: {} as any, railCourseIds: [] as string[],
  completedByCourse: new Map<string, Set<string>>(), mastery: {} as any,
};

describe('recommendedLessons', () => {
  it('weak chapters first: the first unfinished lesson of that unit', () => {
    const out = recommendedLessons({
      ...base,
      weakChapterIds: ['ch-phys-1'],
      chapterIndex: { 'ch-phys-1': { courseId: 'phys', chapterIndex: 1 } },
      completedByCourse: new Map([['phys', new Set(['phys-1-1'])]]),
      railCourseIds: ['math'],
    });
    expect(out.map((r) => [r.ref.lesson.id, r.reason])).toEqual([['phys-1-2', 'weak'], ['math-0-1', 'next']]);
  });
  it('falls back to the rail courses, one per course, at most two', () => {
    const out = recommendedLessons({ ...base, railCourseIds: ['math', 'phys', 'chim'] });
    expect(out.map((r) => r.ref.lesson.id)).toEqual(['math-0-1', 'phys-0-1']);
  });
  it('never repeats the hero lesson: takes the one after it', () => {
    const out = recommendedLessons({ ...base, railCourseIds: ['math'], skipLessonId: 'math-0-1' });
    expect(out.map((r) => r.ref.lesson.id)).toEqual(['math-0-2']);
  });
  it('no catalogue: nothing (the section hides)', () => {
    expect(recommendedLessons({ ...base, courses: undefined, railCourseIds: ['math'] })).toEqual([]);
  });
  it('ignores unknown chapters and coming-soon courses', () => {
    const out = recommendedLessons({
      ...base,
      courses: [...courses, { ...course('soon'), comingSoon: true }],
      weakChapterIds: ['nope', 'ch-soon'],
      chapterIndex: { 'ch-soon': { courseId: 'soon', chapterIndex: 0 } },
    });
    expect(out).toEqual([]);
  });
});
