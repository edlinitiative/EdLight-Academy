import { resolveTodayFocus, isTodayChapter } from '../todayFocus';
import { tomorrowPreview } from '../today';

const today = (o: any) => ({ title: 'Entraînement du jour', start: { action: 'daily', item: null }, ...o });
const titles: Record<string, string> = { 'MATH-NSIV:1': 'Nombres complexes', 'MATH-NSIV:4': 'Suites numériques', 'eco.1': 'Croissance' };
const titleOf = (id: string) => titles[id] ?? null;

describe('resolveTodayFocus (MB4 one today)', () => {
  it('diagnostic day: the weak set\'s chapter is the focus, label and tag', () => {
    const f = resolveTodayFocus({
      today: today({ kind: 'weak-set', title: 'Nombres complexes', start: { action: 'weak-set', chapterId: 'MATH-NSIV:1', subject: 'Mathématiques', title: 'Nombres complexes', count: 10, check: false } }) as any,
      mix: { lead: 'Économie', subjects: ['Économie', 'Anglais', 'Philosophie'], chapterIds: ['eco.1'], built: false }, titleOf,
    });
    expect(f).toMatchObject({ kind: 'chapter', chapterId: 'MATH-NSIV:1', label: 'Nombres complexes', subject: 'Mathématiques' });
    expect(isTodayChapter(f, { chapterId: 'MATH-NSIV:1' })).toBe(true);
    expect(isTodayChapter(f, { chapterId: 'eco.1' })).toBe(false);
  });
  it('a mixed daily: "Économie + 2 matières", tags only the chapters in the set', () => {
    const f = resolveTodayFocus({
      today: today({ kind: 'daily', variant: 'practice' }) as any,
      mix: { lead: 'Économie', subjects: ['Économie', 'Anglais', 'Philosophie'], chapterIds: ['eco.1', 'MATH-NSIV:4'], built: true }, titleOf,
    });
    expect(f).toMatchObject({ kind: 'mix', label: 'Économie + 2 matières', built: true });
    expect(isTodayChapter(f, { chapterId: 'MATH-NSIV:4' })).toBe(true);
    expect(isTodayChapter(f, { chapterId: 'MATH-NSIV:1' })).toBe(false);
  });
  it('a daily on one chapter is a chapter focus', () => {
    const f = resolveTodayFocus({ today: today({ kind: 'daily', variant: 'practice' }) as any, mix: { lead: 'Mathématiques', subjects: ['Mathématiques'], chapterIds: ['MATH-NSIV:4'], built: true }, titleOf });
    expect(f).toMatchObject({ kind: 'chapter', label: 'Suites numériques' });
  });
  it('done after the diagnostic day keeps that chapter; done on a mixed day keeps the mix', () => {
    const done = today({ kind: 'done', start: { action: 'plan' } }) as any;
    expect(resolveTodayFocus({ today: done, diagnosticTarget: { chapterId: 'MATH-NSIV:1', subject: 'Mathématiques', title: 'Nombres complexes' } }))
      .toMatchObject({ kind: 'done', chapterId: 'MATH-NSIV:1', label: 'Nombres complexes' });
    const f = resolveTodayFocus({ today: done, mix: { lead: 'Économie', subjects: ['Économie', 'Anglais'], chapterIds: ['eco.1', 'x'], built: true } });
    expect(f).toMatchObject({ kind: 'done', label: 'Économie + 1 matière' });
    expect(isTodayChapter(f, { chapterId: 'eco.1' })).toBe(false); // the day is over: no "Aujourd'hui" tag
  });
  it('diagnostic, exam days and nothing', () => {
    expect(resolveTodayFocus({ today: today({ kind: 'diagnostic', title: 'Mesurer mon niveau', start: { action: 'diagnostic' } }) as any })).toMatchObject({ kind: 'diagnostic', label: 'Mesurer mon niveau' });
    expect(resolveTodayFocus({ today: today({ kind: 'daily', variant: 'mock', title: 'Examen blanc' }) as any })).toMatchObject({ kind: 'exam', label: 'Examen blanc' });
    expect(resolveTodayFocus({ today: null }).kind).toBe('none');
  });
});

describe('tomorrowPreview avoid (MB4: "Demain" moves on)', () => {
  const now = new Date(2026, 11, 28, 15).getTime();
  const items = [{ date: '2026-12-29', kind: 'practice', subject: 'Mathématiques', questions: 10, minutes: 15 }] as any;
  const rec = (correct: number, n: number) => ({ n, correct, ewma: correct / n, rd: correct / n, rn: n, firstAt: now - 864e5, lastAt: now - 3600e3, recent: [], subject: 'Mathématiques' });
  const skills: any = { 'MATH-NSIV:1': { ...rec(0, 3), chapterId: 'MATH-NSIV:1' }, 'MATH-NSIV:4': { ...rec(1, 4), chapterId: 'MATH-NSIV:4' } };
  const titleOfInfo = undefined;
  it('passes over today\'s chapter when the subject has another weak one, else keeps it', () => {
    const a = tomorrowPreview({ items }, { skills, now })!;
    const b = tomorrowPreview({ items }, { skills, now, avoid: [Object.keys(skills).find((k) => skills[k].correct === 0)!] })!;
    expect(a.isChapter && b.isChapter).toBe(true);
    expect(b.chapterTitle).not.toBe(a.chapterTitle);
    const only = { 'MATH-NSIV:1': skills['MATH-NSIV:1'] };
    expect(tomorrowPreview({ items }, { skills: only, now, avoid: ['MATH-NSIV:1'] })!.chapterTitle).toBe(tomorrowPreview({ items }, { skills: only, now })!.chapterTitle);
    void titleOfInfo;
  });
});
