/**
 * P4-R4 lead decisions: ONE level (Accueil = Examens), ONE today (Accueil
 * row + bar, Examens' today line), the week line inside the level card.
 */
import { myLevel } from '../myLevel';
import { todayTaskOf, planDayTitle } from '../accueil';
import { planWeekLine } from '../HomeSections';

const fr = (f: string) => f;
const ht = (_f: string, h: string) => h;
const nameOf = (s: string) => ({ maths: 'Mathématiques', economie: 'Économie' } as Record<string, string>)[s] ?? s;

describe('myLevel: one selector for Accueil and Examens', () => {
  it('prefers the estimate, then readiness, then a done diagnostic', () => {
    expect(myLevel({ standing: { mode: 'estimate', estimate20: 12, excluded: [] }, summary: { estimate20: 9 }, t: fr })).toMatchObject({ source: 'estimate', text: '12/20', value: 12, unit: '/20' });
    expect(myLevel({ standing: { mode: 'readiness', pct: 51.4 }, summary: { estimate20: 9 }, t: fr })).toMatchObject({ source: 'readiness', text: '51 %', unit: '%' });
    expect(myLevel({ standing: { mode: 'countdown' }, summary: { estimate20: 11 }, t: fr })).toMatchObject({ source: 'diagnostic', text: '11/20' });
  });
  it('a completed diagnostic counts: no "pas encore mesuré" once it exists', () => {
    expect(myLevel({ standing: { mode: 'none' }, summary: { estimate20: 11 }, t: fr })).not.toBeNull();
    expect(myLevel({ standing: { mode: 'none' }, summary: null, t: fr })).toBeNull();
    expect(myLevel({ standing: { mode: 'estimate' }, summary: { estimate20: null }, t: fr })).toBeNull();
  });
  it('is labelled just "Niveau" (owner), no ≈ in the value; the nuance is spoken', () => {
    const l = myLevel({ standing: { mode: 'estimate', estimate20: 11, excluded: ['Français'] }, summary: null, t: fr })!;
    expect(l.label).toBe('Niveau');
    expect(l).toMatchObject({ number: '11', unitText: '/20' });
    expect(l.spoken).toMatch(/Niveau estimé/);
    expect(l.spoken).toMatch(/hors français/);
    expect(l.text).not.toMatch(/≈/);
    expect(l.without).toBe('hors français');
    expect(l.spoken).toMatch(/environ 11 sur 20/);
    expect(myLevel({ standing: { mode: 'estimate', estimate20: 11, excluded: ['Français'] }, summary: null, t: ht })!.label).toBe('Nivo');
  });
});

describe('todayTaskOf: the row, the bar and Examens name the same task', () => {
  const mockItem = { kind: 'mock' as const, subject: 'maths', minutes: 120 };
  it('a mock day: "Examen blanc / Mathématiques / 2 h", bar "Passer l’examen blanc"', () => {
    const task = todayTaskOf({ today: { kind: 'daily', variant: 'mock', title: 'Examen blanc', meta: '2 h' }, item: mockItem, t: fr, nameOf })!;
    expect(task.title).toBe(planDayTitle(mockItem, fr, nameOf));
    expect(task.meta).toBe('Mathématiques / 2 h');
    expect(task.minutes).toBe(120);
    expect(task.verb).toBe('Passer l’examen blanc');
    expect(task.verb).not.toBe('Entraînement du jour');
  });
  it('a practice day is titled as Mon plan / Examens title the day (the subject)', () => {
    const item = { kind: 'practice' as const, subject: 'economie', minutes: 15 };
    const task = todayTaskOf({ today: { kind: 'daily', variant: 'practice', title: 'Entraînement du jour', meta: '10 questions / 15 min', questions: 10, minutes: 15, subject: 'economie' }, item, t: fr, nameOf })!;
    expect(task.title).toBe('Économie');
    expect(task.subject).toBe('economie');
    expect(task.title).toBe(planDayTitle(item, fr, nameOf));
    expect(task.meta).toBe('10 questions / 15 min');
    expect(task).toMatchObject({ questions: 10, minutes: 15 });
    expect(task.verb).toBe('S’entraîner');
  });
  it('the diagnostic day: the weak chapter, its set, "S’entraîner"', () => {
    const task = todayTaskOf({ today: { kind: 'weak-set', title: 'Nombres complexes', meta: '10 questions / 15 min' }, item: { kind: 'practice', subject: 'economie', minutes: 15 }, t: fr, nameOf })!;
    expect(task).toMatchObject({ kind: 'weak-set', title: 'Nombres complexes', meta: '10 questions / 15 min', verb: 'S’entraîner', done: false });
  });
  it('a Bac blanc day and the 9e paper', () => {
    const item = { kind: 'bacBlanc' as const, minutes: 180 };
    expect(todayTaskOf({ today: { kind: 'daily', variant: 'bacBlanc', title: 'Bac blanc', meta: '3 h' }, item, t: fr, nameOf })).toMatchObject({ title: 'Bac blanc', verb: 'Passer le Bac blanc', meta: 'Toutes les matières / 3 h' });
    expect(todayTaskOf({ today: { kind: 'daily', variant: 'bacBlanc', title: 'Bac blanc', meta: '3 h' }, item, t: fr, nameOf, is9e: true })!.title).toBe('Examen blanc du 9e');
  });
  it('the diagnostic, its resume, and the done day', () => {
    expect(todayTaskOf({ today: { kind: 'diagnostic', title: 'Mesurer mon niveau', meta: '20 questions / 25 min' }, item: null, t: fr, nameOf })!.verb).toBe('Mesurer mon niveau');
    expect(todayTaskOf({ today: { kind: 'diagnostic-resume', title: 'Mesurer mon niveau', meta: 'Q 7/20 / 18 min' }, item: null, t: fr, nameOf })!.verb).toBe('Reprendre le test');
    const done = todayTaskOf({ today: { kind: 'done', title: 'Entraînement du jour', meta: 'Fait / 8/10' }, item: { kind: 'practice', subject: 'economie', minutes: 15 }, t: fr, nameOf })!;
    expect(done).toMatchObject({ done: true, title: 'Économie', verb: 'Mon plan', meta: 'Fait / 8/10' });
  });
  it('R5: numbers come from the shared today, never parsed out of the meta text', () => {
    // A Kreyòl / reworded meta must not change the numbers.
    const task = todayTaskOf({ today: { kind: 'daily', variant: 'practice', title: 'Antrènman jodi a', meta: 'dis kesyon, yon ti kras tan', questions: 10, minutes: 15 }, item: null, t: fr, nameOf })!;
    expect(task).toMatchObject({ questions: 10, minutes: 15 });
    const bare = todayTaskOf({ today: { kind: 'daily', variant: 'practice', title: 'x', meta: '10 questions / 15 min' }, item: null, t: fr, nameOf })!;
    expect(bare).toMatchObject({ questions: null, minutes: null });
    const done = todayTaskOf({ today: { kind: 'done', title: 'x', meta: 'Fait', questions: 10, minutes: 15 }, item: null, t: fr, nameOf })!;
    expect(done).toMatchObject({ questions: null, minutes: null });
  });
  it('null without a today', () => {
    expect(todayTaskOf({ today: null, item: mockItem, t: fr, nameOf })).toBeNull();
  });
});

describe('planWeekLine: one plain line, no icons', () => {
  it('reads "Semaine 1 / Bac dans 182 j"', () => {
    expect(planWeekLine({ week: 1, daysLeft: 182, examName: 'Bac', t: fr })!.text).toBe('Semaine 1 / Bac dans 182 j');
    expect(planWeekLine({ week: null, daysLeft: 182, examName: 'Bac', t: fr })!.text).toBe('Bac dans 182 j');
    expect(planWeekLine({ week: null, daysLeft: null, t: fr })).toBeNull();
  });
  it('Monday recap: last week once', () => {
    expect(planWeekLine({ week: 2, daysLeft: 175, recap: { week: 1, done: 5, total: 6, mastered: ['Électricité'] }, t: fr })!.text).toBe('Semaine 1 / 5/6 / Maîtrisé : Électricité');
  });
});
