import { finishBeats, finishTotalMs, FINISH_BEATS } from '../sessionFinish';

describe('finishBeats', () => {
  it('four short beats in order', () => {
    const b = finishBeats(false);
    expect(b).toHaveLength(FINISH_BEATS);
    for (let i = 1; i < b.length; i++) expect(b[i].delay).toBeGreaterThan(b[i - 1].delay);
  });
  it('the whole entrance lands in under half a second', () => {
    expect(finishTotalMs(finishBeats(false))).toBeLessThan(500);
  });
  it('Reduce Motion: no entrance at all', () => {
    expect(finishBeats(true)).toEqual([]);
    expect(finishTotalMs([])).toBe(0);
  });
});
