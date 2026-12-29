import { formatPercent, formatPercentChange, normalizePercentUnit, PERCENT_UNIT } from '../percent';

describe('percent format (R24)', () => {
  it('puts a narrow no-break space before the sign', () => {
    expect(formatPercent(56)).toBe('56 %');
    expect(PERCENT_UNIT).toBe(' %');
  });
  it('rounds and falls back', () => {
    expect(formatPercent(55.6)).toBe('56 %');
    expect(formatPercent(null)).toBe('—');
    expect(formatPercent(undefined, '')).toBe('');
    expect(formatPercent(NaN)).toBe('—');
    expect(formatPercent(0)).toBe('0 %');
  });
  it('formats a change with one sign', () => {
    expect(formatPercentChange(56, 60)).toBe('56 → 60 %');
  });
  it('normalizes every percent unit spelling', () => {
    expect(normalizePercentUnit('%')).toBe(' %');
    expect(normalizePercentUnit(' %')).toBe(' %');
    expect(normalizePercentUnit(' %')).toBe(' %');
    expect(normalizePercentUnit('/20')).toBe('/20');
    expect(normalizePercentUnit(undefined)).toBeUndefined();
  });
});
