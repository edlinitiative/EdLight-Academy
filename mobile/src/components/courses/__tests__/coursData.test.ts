import {
  chapterCount, chapterProgress, heroLesson, expressLessons, isOriginalSeries, lessonRowMeta, durationBadge, videoCount, EXPRESS_MAX_MIN,
  EXPRESS_MIN_MIN, nearDuplicateTitles, chapterCrumb, curatedCoverUris, lessonArt, chapterLessonsLabel, isBadStill, courseStills, lessonStills, lessonShortTitle, heroStills,
} from '../coursData';
import { isBlankStill, usableStills } from '../../../utils/blankStill';
import { BLANK_STILL_IDS } from '../../../data/lessonStillBlank';
import { LESSON_STILL_FRAME } from '../../../data/lessonStillFrames';

const SEP = ' / ';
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
    expect(chapterCrumb('Mathématiques NS IV', 'NSIV', SEP)).toBe('Mathématiques / NS IV');
    expect(chapterCrumb('Mathématiques NS4', undefined, SEP)).toBe('Mathématiques / NS IV');
    expect(chapterCrumb('Physique', 'NS3', SEP)).toBe('Physique / NS III');
    expect(chapterCrumb('Histoire', '', SEP)).toBe('Histoire');
  });

  it('covers: only a designed catalogue cover, never a recording frame', () => {
    expect(curatedCoverUris({ id: 'math-ns4' })).toEqual([]);
    expect(curatedCoverUris({ cover: 'https://cdn/x.png' })).toEqual(['https://cdn/x.png']);
  });

  it('row art varies by lesson type and state', () => {
    expect(lessonArt(v('a', 8), {} as any)).toBe('subject');
    expect(lessonArt(q('c', 12), {} as any)).toBe('progress');
    expect(lessonArt({ id: 'z', type: 'activity' }, {} as any)).toBe('subject');
  });

  it('chapter lesson count says how far once begun or in progress', () => {
    expect(chapterLessonsLabel({ done: 3, total: 7, pct: 43 }, false, false)).toBe('3/7 leçons');
    expect(chapterLessonsLabel({ done: 0, total: 6, pct: 0 }, true, false)).toBe('0/6 leçons');
    expect(chapterLessonsLabel({ done: 0, total: 6, pct: 0 }, false, false)).toBe('6 leçons');
    expect(chapterLessonsLabel({ done: 0, total: 1, pct: 0 }, false, false)).toBe('1 leçon');
    expect(chapterLessonsLabel({ done: 2, total: 6, pct: 33 }, false, true)).toBe('2/6 leson');
  });

  it('row meta can leave "Terminé" to the StatusTag', () => {
    const done = { x: { completed: true } } as any;
    expect(lessonRowMeta(v('x', 8), done, false, SEP, false)).toBe('Vidéo / 8 min');
  });

  it('row meta uses "/" and sentence case', () => {
    expect(lessonRowMeta(v('x', 8), {} as any, false, SEP)).toBe('Vidéo / 8 min');
    expect(lessonRowMeta(q('y', 12), {} as any, false, SEP)).toBe('12 questions');
    expect(lessonRowMeta(v('z', null), {} as any, true, SEP)).toBe('Videyo');
  });

  it('duration badge only for a known duration', () => {
    expect(durationBadge(8)).toBe('8 min');
    expect(durationBadge(null)).toBeUndefined();
    expect(durationBadge(0)).toBeUndefined();
  });
});

describe('real stills (owner direction: thumbnails as main showed them)', () => {
  const bad = { id: 'l1', type: 'video', videoUrl: 'https://www.youtube-nocookie.com/embed/4IDBpPt0DMQ' };
  const good = { id: 'l2', type: 'video', videoUrl: 'https://www.youtube-nocookie.com/embed/abcDEF12345' };
  const mathNs1 = { id: 'math-ns1', modules: [{ lessons: [bad, good] }] };

  it('denylists every frame of a known-bad video', () => {
    expect(isBadStill('https://i.ytimg.com/vi/4IDBpPt0DMQ/sd2.jpg')).toBe(true);
    expect(isBadStill('https://i.ytimg.com/vi/4IDBpPt0DMQ/hq720.jpg')).toBe(true);
    expect(isBadStill('https://i.ytimg.com/vi/abcDEF12345/hq720.jpg')).toBe(false);
    expect(isBadStill(null)).toBe(false);
  });

  it('a good lesson keeps its own frames, mid-video first', () => {
    const s = lessonStills(good, mathNs1);
    expect(s[0]).toBe('https://i.ytimg.com/vi/abcDEF12345/sd2.jpg');
    expect(s.every((u) => !isBadStill(u))).toBe(true);
  });

  it('a bad lesson falls back to the course cover, never its own frames', () => {
    const s = lessonStills(bad, mathNs1);
    expect(s[0]).toBe('https://i.ytimg.com/vi/eLmxna326QM/maxresdefault.jpg');
    expect(s.some((u) => u.includes('4IDBpPt0DMQ'))).toBe(false);
  });

  it('a scanned video shows only its chosen frame; one with none gives way to the course', () => {
    const entries = Object.entries(LESSON_STILL_FRAME);
    const chosen = entries.find(([, f]) => !!f);
    const none = entries.find(([, f]) => f === null);
    if (chosen) {
      const [id, f] = chosen;
      const l = { id: 'c', type: 'video', videoUrl: `https://www.youtube-nocookie.com/embed/${id}` };
      expect(lessonStills(l)[0]).toBe(`https://i.ytimg.com/vi/${id}/${f}.jpg`);
      const other = f === 'sd2' ? 'sd1' : 'sd2';
      expect(isBadStill(`https://i.ytimg.com/vi/${id}/${other}.jpg`)).toBe(true);
    }
    if (none) {
      const l = { id: 'n', type: 'video', videoUrl: `https://www.youtube-nocookie.com/embed/${none[0]}` };
      expect(lessonStills(l, mathNs1)[0]).toBe('https://i.ytimg.com/vi/eLmxna326QM/maxresdefault.jpg');
    }
  });

  it('a course without a picked cover skips a bad first lesson; no video → no still', () => {
    const c = { id: 'x-ns9', modules: [{ lessons: [bad, good] }] };
    expect(courseStills(c)[0]).toBe('https://i.ytimg.com/vi/abcDEF12345/sd2.jpg');
    expect(lessonStills({ id: 'q', type: 'quiz' }, c)).toEqual([]);
  });
});

describe('lessonShortTitle (R3: no chapter name repeated on every row)', () => {
  const parts = [1, 2, 3].map((n) => ({ id: `p${n}`, title: `Nombres complexes (partie ${n})` }));
  it('says "Partie n" when the title is the chapter name plus a part number', () => {
    expect(lessonShortTitle(parts[1], parts, 'Les nombres complexes')).toBe('Partie 2');
    expect(lessonShortTitle(parts[1], parts, 'Les nombres complexes', true)).toBe('Pati 2');
  });
  it('keeps the real title when the stem is not literally the chapter (R4)', () => {
    expect(lessonShortTitle(parts[2], parts, 'Chapitre 4')).toBe('Nombres complexes (partie 3)');
    const vec = [1, 2].map((n) => ({ id: `v${n}`, title: `Produit de Vecteurs (Partie ${n})` }));
    expect(lessonShortTitle(vec[1], vec, 'Vecteurs et Produit Scalaire')).toBe('Produit de Vecteurs (Partie 2)');
    expect(lessonShortTitle({ title: 'Limites (Partie 2)' }, [], 'Les Limites')).toBe('Partie 2');
  });
  it('keeps a lone part of another topic, and every ordinary title', () => {
    const mixed = [{ id: 'x', title: 'Dérivées - partie 1' }, { id: 'y', title: 'Les approches' }];
    expect(lessonShortTitle(mixed[0], mixed, 'Suites')).toBe('Dérivées - partie 1');
    expect(lessonShortTitle(mixed[1], mixed, 'Suites')).toBe('Les approches');
  });
});

describe('blank stills (R3: near-blank boards fall back to the pastel cover)', () => {
  const blank = [...BLANK_STILL_IDS][0];
  it('flags a scanned blank board, never a hand-picked maxres cover or a non-YouTube URL', () => {
    expect(BLANK_STILL_IDS.size).toBeGreaterThan(0);
    expect(isBlankStill(`https://i.ytimg.com/vi/${blank}/sd2.jpg`)).toBe(true);
    expect(isBlankStill(`https://i.ytimg.com/vi/${blank}/maxresdefault.jpg`)).toBe(false);
    expect(isBlankStill('https://example.com/a.jpg')).toBe(false);
    expect(isBlankStill(null)).toBe(false);
  });
  it('drops blank boards from the candidates', () => {
    expect(usableStills([`https://i.ytimg.com/vi/${blank}/sd2.jpg`, 'https://i.ytimg.com/vi/ok/sd2.jpg', null])).toEqual(['https://i.ytimg.com/vi/ok/sd2.jpg']);
  });
  it('never picks a blank lesson board as a course still', () => {
    const c = { id: 'econ-ns4', modules: [{ lessons: [{ id: 'l1', videoUrl: `https://youtu.be/${blank}` }] }] };
    expect(courseStills(c).some((u) => u.includes(blank) && !/maxres/.test(u))).toBe(false);
  });
});

describe('heroStills (R4: the chapter hero takes the calmest frame)', () => {
  const { LESSON_HERO_FRAME } = require('../../../data/lessonHeroFrames');
  const [id, f] = Object.entries(LESSON_HERO_FRAME)[0] as [string, string];
  it('leads with the scanned hero frame, then the row stills', () => {
    const lesson = { id: 'h', videoUrl: `https://www.youtube-nocookie.com/embed/${id}` };
    const out = heroStills(lesson);
    expect(out[0]).toBe(`https://i.ytimg.com/vi/${id}/${f}.jpg`);
    expect(out.slice(1)).toEqual(lessonStills(lesson).filter((u) => u !== out[0]));
  });
  it('a near-blank lesson keeps the row rule (pastel cover everywhere)', () => {
    const blank = [...BLANK_STILL_IDS][0];
    const lesson = { id: 'b', videoUrl: `https://www.youtube-nocookie.com/embed/${blank}` };
    expect(heroStills(lesson)).toEqual(lessonStills(lesson));
  });
});
