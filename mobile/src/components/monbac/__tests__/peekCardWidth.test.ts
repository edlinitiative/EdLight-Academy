import { peekCardWidth, RAIL_PEEK, EXAM_CARD } from '../ExamensKit';

describe('peekCardWidth (R7: no cut word at rest)', () => {
  it('shows n whole cards and only a sliver (< the 12pt inner padding) of the next', () => {
    for (const W of [375, 393, 402, 430, 768, 1024]) {
      const w = peekCardWidth(W, { gutter: 20 });
      const n = Math.floor((W - 20 - RAIL_PEEK + EXAM_CARD.gap) / (w + EXAM_CARD.gap));
      const sliver = W - 20 - n * (w + EXAM_CARD.gap);
      expect(n).toBeGreaterThanOrEqual(2);
      expect(w).toBeGreaterThanOrEqual(150);
      expect(sliver).toBeGreaterThan(0);
      expect(sliver).toBeLessThan(12 + 1);
    }
  });
});
