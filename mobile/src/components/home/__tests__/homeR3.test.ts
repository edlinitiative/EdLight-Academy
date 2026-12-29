import { homeLevelLabel, homeLevelShown } from '../accueil';
import { barHiddenAfter, HIDE_THRESHOLD, HIDE_TOP_ZONE } from '../useHideOnScroll';
import { EXPLORE_ART } from '../HomeSections';
import { ART_SLOTS } from '../../illustrations/slots';

const fr = (f: string) => f;
const ht = (_f: string, h: string) => h;
const nameOf = (s: string) => (s === 'Français' ? 'Français' : s);

describe('homeLevelLabel: Examens’ words, one rule for guest and signed-in', () => {
  it('says "Mon niveau estimé" with no note when nothing is left out', () => {
    expect(homeLevelLabel({ mode: 'readiness', excluded: [] }, fr, nameOf)).toEqual({ label: 'Mon niveau estimé', without: null });
    expect(homeLevelLabel({ mode: 'estimate', excluded: [] }, fr, nameOf)).toEqual({ label: 'Mon niveau estimé', without: null });
  });
  it('adds the muted "hors français" only when the /20 leaves French out', () => {
    expect(homeLevelLabel({ mode: 'estimate', excluded: ['Français'] }, fr, nameOf).without).toBe('hors français');
    expect(homeLevelLabel({ mode: 'estimate', excluded: ['Français'] }, ht, nameOf)).toEqual({ label: 'Nivo mwen estime', without: 'san fransè' });
  });
  it('never says "sans" and never notes a % (readiness) level', () => {
    const r = homeLevelLabel({ mode: 'readiness', excluded: ['Français'] }, fr, nameOf);
    expect(r.without).toBeNull();
    expect(JSON.stringify(r)).not.toMatch(/sans/);
  });
});

describe('homeLevelShown: the level shows only when Examens has a number', () => {
  it('estimate needs the /20, readiness the %', () => {
    expect(homeLevelShown({ mode: 'estimate', estimate20: 11 })).toBe(true);
    expect(homeLevelShown({ mode: 'estimate' })).toBe(false);
    expect(homeLevelShown({ mode: 'readiness', pct: 0 })).toBe(true);
    expect(homeLevelShown({ mode: 'countdown' })).toBe(false);
    expect(homeLevelShown({ mode: 'none' })).toBe(false);
    expect(homeLevelShown(null)).toBe(false);
  });
});

describe('barHiddenAfter: the bar hides on a scroll down, returns on a scroll up', () => {
  const start = { hidden: false, anchor: 0 };
  it('stays near the top', () => {
    expect(barHiddenAfter(start, HIDE_TOP_ZONE).hidden).toBe(false);
  });
  it('hides once the scroll down passes the threshold, not on jitter', () => {
    let s = barHiddenAfter(start, 100);
    expect(s.hidden).toBe(true); // 100 from anchor 0, past the top zone
    s = barHiddenAfter({ hidden: false, anchor: 200 }, 200 + HIDE_THRESHOLD - 1);
    expect(s.hidden).toBe(false);
    s = barHiddenAfter(s, 200 + HIDE_THRESHOLD);
    expect(s.hidden).toBe(true);
  });
  it('returns on a scroll up of the threshold, counted from the lowest point', () => {
    let s = { hidden: true, anchor: 400 };
    s = barHiddenAfter(s, 600); // further down: anchor follows
    expect(s).toEqual({ hidden: true, anchor: 600 });
    s = barHiddenAfter(s, 600 - HIDE_THRESHOLD + 1);
    expect(s.hidden).toBe(true);
    s = barHiddenAfter(s, 600 - HIDE_THRESHOLD);
    expect(s.hidden).toBe(false);
  });
  it('ignores the bounce past the end', () => {
    const s = barHiddenAfter({ hidden: true, anchor: 900 }, 880, 850);
    expect(s.hidden).toBe(true);
  });
  it('always shows back at the top', () => {
    expect(barHiddenAfter({ hidden: true, anchor: 500 }, 10).hidden).toBe(false);
  });
});

describe('Explorer: no tab repeats, art from the slot table', () => {
  it('has no tile for a tab (Cours / Examens / Arène) nor the Jeux rail', () => {
    expect(Object.keys(EXPLORE_ART).sort()).toEqual(['horsLigne', 'plan', 'questions', 'revision']);
  });
  it('wires each tile through its explorer.* slot', () => {
    expect(EXPLORE_ART.questions).toBe(ART_SLOTS['explorer.questions'].art);
    expect(EXPLORE_ART.revision).toBe(ART_SLOTS['explorer.revision'].art);
    expect(EXPLORE_ART.plan).toBe(ART_SLOTS['explorer.plan'].art);
    expect(EXPLORE_ART.horsLigne).toBe(ART_SLOTS['explorer.horsLigne'].art);
  });
});
