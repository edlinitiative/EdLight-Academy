import { buildRevisionHub, todayQuestionsOf, laterTodayCount, nextReturnLabel, type RevisionHubInput } from '../revisionHub';
import type { ReviewMap } from '../review';

const H = 3_600_000;
const DAY = 24 * H;
const NOW = new Date(2026, 11, 28, 15).getTime();
const EOD = new Date(2026, 11, 29, 0).getTime();

const missed = (at = NOW - H) => ({ missedAt: at, step: 0 });
/** Answered right once (step 1): back 1 day after `correctAt`. */
const climbing = (correctAt: number) => ({ missedAt: correctAt - H, correctAt, step: 1 });

const base = (over: Partial<RevisionHubInput> = {}): RevisionHubInput => ({
  review: {},
  now: NOW,
  endOfDay: EOD,
  dueSubjects: [],
  savedCount: 0,
  savedSubjects: [],
  mastered: 2,
  masteryTotal: 21,
  today: { kind: 'daily', label: 'Entraînement du jour', meta: '10 questions  /  15 min', variant: 'practice' },
  dailyCount: 10,
  deck: { lessonTitle: 'Nombres complexes (Partie 2)', cards: 5 },
  ...over,
});

const stat = (h: ReturnType<typeof buildRevisionHub>, k: string) => h.stats.find((s) => s.key === k)!.value;
const meta = (h: ReturnType<typeof buildRevisionHub>, k: string) => h.rows.find((r) => r.key === k)!.meta;

describe('todayQuestionsOf', () => {
  it('is null while today is loading', () => expect(todayQuestionsOf(null, 10)).toBeNull());
  it('counts the daily at its real size, 0 once done', () => {
    expect(todayQuestionsOf({ kind: 'daily', label: '', meta: null, variant: 'practice' }, 12)).toBe(12);
    expect(todayQuestionsOf({ kind: 'done', label: '', meta: 'Fait / 8/10' }, 10)).toBe(0);
  });
  it('counts an Examen blanc day as one sitting', () => {
    expect(todayQuestionsOf({ kind: 'daily', label: '', meta: '2 h', variant: 'mock' }, 10)).toBe(1);
  });
  it('uses the weak set count and the diagnostic size', () => {
    expect(todayQuestionsOf({ kind: 'weak-set', label: '', meta: null, setCount: 5 }, 10)).toBe(5);
    expect(todayQuestionsOf({ kind: 'diagnostic', label: '', meta: null }, 10)).toBe(20);
  });
  it('counts what is left of a diagnostic in progress', () => {
    expect(todayQuestionsOf({ kind: 'diagnostic-resume', label: 'Reprendre', meta: 'Q 7/20  /  18 min' }, 10)).toBe(14);
  });
});

describe('laterTodayCount', () => {
  it('counts only returns that fall between now and midnight', () => {
    const review: ReviewMap = {
      a: missed(), // due now: not "later"
      b: climbing(NOW - DAY + 3 * H), // back at 18:00 today
      c: climbing(NOW), // back tomorrow 15:00
      d: { missedAt: NOW - 2 * DAY, correctAt: NOW - DAY }, // resolved under the old rule
    };
    expect(laterTodayCount(review, NOW, EOD)).toBe(1);
  });
});

describe('nextReturnLabel', () => {
  it('names today, tomorrow, then days', () => {
    expect(nextReturnLabel(NOW + H, NOW, EOD)).toBe("aujourd'hui");
    expect(nextReturnLabel(EOD + 10 * H, NOW, EOD)).toBe('demain');
    expect(nextReturnLabel(EOD + 2 * DAY + H, NOW, EOD)).toBe('dans 3 j');
    expect(nextReturnLabel(EOD + 10 * H, NOW, EOD, true)).toBe('demen');
  });
});

describe('buildRevisionHub', () => {
  it('À revoir = due mistakes + saved questions', () => {
    const h = buildRevisionHub(base({ review: { a: missed(), b: missed(), c: climbing(NOW) }, savedCount: 3 }));
    expect(stat(h, 'toReview')).toBe(5);
    expect(h.dueCount).toBe(2);
  });

  it("Aujourd'hui adds the returns due later today to today's set", () => {
    const h = buildRevisionHub(base({ review: { b: climbing(NOW - DAY + 3 * H) } }));
    expect(stat(h, 'today')).toBe(11);
  });

  it('keeps loading values null (shown as •••), never a premature 0', () => {
    const h = buildRevisionHub(base({ mastered: null, masteryTotal: null, today: null, deck: 'loading' }));
    expect(stat(h, 'mastered')).toBeNull();
    expect(stat(h, 'today')).toBeNull();
    expect(meta(h, 'smart')).toBeNull();
    expect(meta(h, 'flashcards')).toBeNull();
  });

  it('row metas carry real data joined by " / "', () => {
    const h = buildRevisionHub(base({
      review: { a: missed(), b: missed() }, dueSubjects: ['Mathématiques', 'Mathématiques'],
      savedCount: 2, savedSubjects: ['Physique', 'Chimie'],
    }));
    expect(meta(h, 'mistakes')).toBe('2 à revoir  /  Mathématiques');
    expect(meta(h, 'flashcards')).toBe('5 cartes  /  Nombres complexes (Partie 2)');
    expect(meta(h, 'saved')).toBe('2 questions  /  2 matières');
    expect(meta(h, 'smart')).toBe('10 questions  /  15 min');
    // today.meta's single-spaced " / " is rejoined with the screen's separator
    const h2 = buildRevisionHub(base({ today: { kind: 'done', label: 'Mon plan', meta: 'Fait / 8/10' } }));
    expect(meta(h2, 'smart')).toBe('Fait  /  8/10');
  });

  it('empty piles say so in one line', () => {
    const h = buildRevisionHub(base({ deck: null }));
    expect(meta(h, 'mistakes')).toBe('Rien à revoir');
    expect(meta(h, 'saved')).toBe('Aucune question enregistrée');
    expect(meta(h, 'flashcards')).toBe('Choisir une leçon');
  });

  it('names the next spaced return when nothing is due', () => {
    const h = buildRevisionHub(base({ review: { c: climbing(NOW) } }));
    expect(meta(h, 'mistakes')).toBe('Prochaine demain');
  });

  it('primary: due mistakes first', () => {
    const h = buildRevisionHub(base({ review: { a: missed() }, savedCount: 4 }));
    expect(h.primary).toMatchObject({ kind: 'mistakes', label: 'Réviser maintenant' });
  });

  it("primary: else today's set", () => {
    expect(buildRevisionHub(base()).primary).toMatchObject({ kind: 'today', label: 'Réviser maintenant' });
  });

  it("primary: a guest's diagnostic keeps its own name", () => {
    const h = buildRevisionHub(base({ today: { kind: 'diagnostic', label: 'Mesurer mon niveau', meta: '20 questions  /  25 min' } }));
    expect(h.primary).toMatchObject({ kind: 'today', label: 'Mesurer mon niveau' });
    expect(meta(h, 'smart')).toBe('Mesurer mon niveau  /  20 questions');
    expect(stat(h, 'today')).toBe(20);
  });

  it('primary: saved questions once today is done; none when nothing is left', () => {
    const done = { kind: 'done' as const, label: 'Mon plan', meta: 'Fait  /  8/10' };
    expect(buildRevisionHub(base({ today: done, savedCount: 2 })).primary).toMatchObject({ kind: 'saved' });
    const h = buildRevisionHub(base({ today: done }));
    expect(h.primary).toBeNull();
    expect(h.empty).toBe(true);
  });

  it('speaks Kreyòl', () => {
    const h = buildRevisionHub(base({ ht: true, review: { a: missed() }, dueSubjects: ['Matematik'] }));
    expect(h.stats.map((s) => s.label)).toEqual(['Pou revize', 'Metrize', 'Jodi a']);
    expect(h.rows.map((r) => r.title)).toEqual(['Erè mwen yo', 'Fich revizyon', 'Pou revize', 'Revizyon entelijan']);
    expect(meta(h, 'mistakes')).toBe('1 pou revize  /  Matematik');
    expect(h.primary?.label).toBe('Revize kounye a');
  });
});
