import {
  toggleIn, removeIn, mergeSaved, capSaved, liveItems, groupBySubject, snippetOf, sameSaved, isRealPaperId,
  SAVED_CAP, TOMBSTONE_DAYS, type SavedMap,
} from '../savedQuestions';

const item = (n: number, subject = 'Mathématiques') => ({ key: `p:${n}`, examId: 'p', qid: String(n), subject, snippet: `Q${n}` });

describe('savedQuestions model', () => {
  it('toggles a question on and off (a removal is a tombstone)', () => {
    let m: SavedMap = {};
    m = toggleIn(m, item(1), 1000);
    expect(liveItems(m).map((e) => e.key)).toEqual(['p:1']);
    expect(m['p:1']).toMatchObject({ savedAt: 1000, at: 1000 });
    m = toggleIn(m, item(1), 2000);
    expect(liveItems(m)).toEqual([]);
    expect(m['p:1']).toMatchObject({ removed: true, at: 2000 });
    m = toggleIn(m, item(1), 3000);
    expect(m['p:1']).toMatchObject({ savedAt: 3000, at: 3000 });
    expect(m['p:1'].removed).toBeUndefined();
  });

  it('remove is a no-op on a missing or removed key', () => {
    const m = toggleIn({}, item(1), 1000);
    expect(removeIn(m, 'nope', 2000)).toBe(m);
    const r = removeIn(m, 'p:1', 2000);
    expect(removeIn(r, 'p:1', 3000)).toBe(r);
  });

  it('merges by key, keeping the latest change; a removal on another phone wins', () => {
    const a = toggleIn({}, item(1), 1000);
    const b = removeIn(a, 'p:1', 2000);
    expect(liveItems(mergeSaved(a, b, 3000))).toEqual([]);
    expect(liveItems(mergeSaved(b, a, 3000))).toEqual([]);
    // Saved again later on phone A beats the older removal.
    const a2 = toggleIn(b, item(1), 2500);
    expect(liveItems(mergeSaved(b, a2, 3000)).map((e) => e.key)).toEqual(['p:1']);
    // Union of different keys.
    const c = toggleIn({}, item(2), 1500);
    expect(liveItems(mergeSaved(a, c, 3000)).map((e) => e.key).sort()).toEqual(['p:1', 'p:2']);
    expect(sameSaved(mergeSaved(a, c, 3000), mergeSaved(c, a, 3000))).toBe(true);
  });

  it(`caps at ${SAVED_CAP}: the oldest saves drop first`, () => {
    let m: SavedMap = {};
    for (let i = 0; i < SAVED_CAP + 3; i++) m = toggleIn(m, item(i), 1000 + i);
    const live = liveItems(m);
    expect(live).toHaveLength(SAVED_CAP);
    expect(live.find((e) => e.key === 'p:0')).toBeUndefined();
    expect(m['p:0'].removed).toBe(true);
    expect(live.find((e) => e.key === `p:${SAVED_CAP + 2}`)).toBeDefined();
  });

  it('prunes old tombstones', () => {
    const now = 100 * 86_400_000;
    const m = removeIn(toggleIn({}, item(1), 1), 'p:1', 2);
    expect(capSaved(m, now)['p:1']).toBeUndefined();
    expect(capSaved(m, 2 + (TOMBSTONE_DAYS - 1) * 86_400_000)['p:1']).toBeDefined();
  });

  it('groups by subject, newest first', () => {
    let m: SavedMap = {};
    m = toggleIn(m, item(1, 'Physique'), 1);
    m = toggleIn(m, item(2, 'Mathématiques'), 2);
    m = toggleIn(m, item(3, 'Physique'), 3);
    expect(groupBySubject(m).map((g) => [g.subject, g.items.map((e) => e.qid)])).toEqual([
      ['Physique', ['3', '1']],
      ['Mathématiques', ['2']],
    ]);
  });

  it('snippets cut at a word and never inside a formula', () => {
    expect(snippetOf('Court')).toBe('Court');
    const s = snippetOf(`${'mot '.repeat(30)}calculer $\\frac{1}{2} + \\sqrt{3}$ fin`, 130);
    expect((s.match(/\$/g) || []).length % 2).toBe(0);
    expect(s.endsWith('…')).toBe(true);
    expect(s.length).toBeLessThanOrEqual(131);
  });

  it('tells a real paper from a practice set', () => {
    expect(isRealPaperId('bac-2019-math')).toBe(true);
    expect(isRealPaperId('custom-daily-2026')).toBe(false);
    expect(isRealPaperId('')).toBe(false);
  });
});
