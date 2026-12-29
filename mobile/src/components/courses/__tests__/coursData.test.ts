import {
  chapterCount, chapterProgress, heroLesson, expressLessons, isOriginalSeries, lessonRowMeta, durationBadge, videoCount, EXPRESS_MAX_MIN,
  EXPRESS_MIN_MIN, nearDuplicateTitles, chapterCrumb, curatedCoverUris, lessonArt,
} from '../coursData';

const SEP = '  /  ';
const v = (id: string, duration: number | null) => ({ id, title: id, type: 'video', videoUrl: `https://youtu.be/${id}`, duration });
const q = (id: string, n: number) => ({ id, title: id, type: 'quiz', videoUrl: null, duration: 30, questionCount: n });

const course = {
  id: 'math-ns4',
  modules: [
    { id: 'u1', title: 'Les fonctions', lessons: [v('a', 8), v('b', 4), q('c', 12)] },
    { id: 'u2', title: 'Vide', lessons: [] },
    { id: 'u3', title: 'Suites', lessons: [v('d', 3), v('e', null)] },
  ],
};

describe('coursData', () => {
  it('counts only chapters that hold lessons, and video lessons', () => {
    expect(chapterCount(course)).toBe(2);
    expect(videoCount(course)).toBe(4);
  });

  it('chapter progress counts watched or better lessons', () => {
    const progress: any = { a: { completed: true } };
    const p = chapterProgress(course.modules[0], progress);
    expect(p.total).toBe(3);
    expect(p.done).toBeGreaterThanOrEqual(0);
    expect(p.pct).toBe(Math.round((p.done / 3) * 100));
    expect(chapterProgress(course.modules[1], {} as any)).toEqual({ done: 0, total: 0, pct: 0 });
  });

  it('the hero is the first unfinished video, never a quiz', () => {
    expect(heroLesson(course.modules[0], {} as any)?.id).toBe('a');
    expect(heroLesson(course.modules[1], {} as any)).toBeNull();
  });

  it('express = short videos only, shortest first', () => {
    const list = expressLessons([course]);
    expect(list.map((x) => x.lesson.id)).toEqual(['d', 'b']);
    expect(list.every((x) => x.minutes <= EXPRESS_MAX_MIN)).toBe(true);
    expect(list[0].unitIndex).toBe(2);
    expect(expressLessons([course], 1)).toHaveLength(1);
  });

  it('original series = story series from the catalogue, not class courses', () => {
    expect(isOriginalSeries({ id: 'hist-ns1', subject: 'HISTORY' })).toBe(true);
    expect(isOriginalSeries({ id: 'phys-ns3', subject: 'PHYS' })).toBe(false);
    expect(isOriginalSeries({ id: 'math-ns4', subject: 'MATH' })).toBe(false);
    // An explicit catalogue flag wins either way.
    expect(isOriginalSeries({ id: 'math-x', subject: 'MATH', series: true })).toBe(true);
    expect(isOriginalSeries({ id: 'hist-ns2', subject: 'HISTORY', series: false })).toBe(false);
  });

  it('express: 2-min floor, one entry per topic', () => {
    const c = { id: 'm', modules: [{ id: 'u', lessons: [
      { ...v('s1', 1), title: 'Statistiques à deux variables (partie 1)' },
      { ...v('t1', 3), title: 'Dérivée et équation de la tangente' },
      { ...v('t2', 4), title: 'Dérivée de la Tangente' },
      { ...v('p1', 4), title: 'Nombres complexes (partie 1)' },
      { ...v('p2', 4), title: 'Nombres complexes (partie 2)' },
    ] }] };
    const ids = expressLessons([c]).map((x) => x.lesson.id);
    expect(ids).toEqual(['t1', 'p1', 'p2']);
    expect(expressLessons([c]).every((x) => x.minutes >= EXPRESS_MIN_MIN)).toBe(true);
    expect(nearDuplicateTitles('Dérivée de la Tangente', 'Dérivée et Équation de la Tangente')).toBe(true);
    expect(nearDuplicateTitles('Limites (partie 1)', 'Limites (partie 2)')).toBe(false);
  });

  it('crumb always joins subject and level with "/"', () => {
    expect(chapterCrumb('Mathématiques NS IV', 'NSIV', SEP)).toBe('Mathématiques  /  NS IV');
    expect(chapterCrumb('Mathématiques NS4', undefined, SEP)).toBe('Mathématiques  /  NS IV');
    expect(chapterCrumb('Physique', 'NS3', SEP)).toBe('Physique  /  NS III');
    expect(chapterCrumb('Histoire', '', SEP)).toBe('Histoire');
  });

  it('covers: only a designed catalogue cover, never a recording frame', () => {
    expect(curatedCoverUris({ id: 'math-ns4' })).toEqual([]);
    expect(curatedCoverUris({ cover: 'https://cdn/x.png' })).toEqual(['https://cdn/x.png']);
  });

  it('row art varies by lesson type and state', () => {
    expect(lessonArt(v('a', 8), {} as any)).toBe('series');
    expect(lessonArt(q('c', 12), {} as any)).toBe('bac');
    expect(lessonArt({ id: 'z', type: 'activity' }, {} as any)).toBe('progress');
  });

  it('row meta uses "/" and sentence case', () => {
    expect(lessonRowMeta(v('x', 8), {} as any, false, SEP)).toBe('Vidéo  /  8 min');
    expect(lessonRowMeta(q('y', 12), {} as any, false, SEP)).toBe('12 questions');
    expect(lessonRowMeta(v('z', null), {} as any, true, SEP)).toBe('Videyo');
  });

  it('duration badge only for a known duration', () => {
    expect(durationBadge(8)).toBe('8 min');
    expect(durationBadge(null)).toBeUndefined();
    expect(durationBadge(0)).toBeUndefined();
  });
});
