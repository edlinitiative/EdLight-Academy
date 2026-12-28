import { isoFromFlagEmoji, flagSvgFor } from '..';
import { FLAG_SVGS } from '../flagSvgs';
import { TRIVIA_QUESTIONS } from '../../triviaData';

describe('flag lookup', () => {
  it('maps a flag emoji to its ISO code', () => {
    expect(isoFromFlagEmoji('🇭🇹')).toBe('HT');
    expect(isoFromFlagEmoji('🇯🇵')).toBe('JP');
    expect(isoFromFlagEmoji(' 🇫🇷 ')).toBe('FR');
  });

  it('rejects anything that is not exactly two regional indicators', () => {
    expect(isoFromFlagEmoji('')).toBeNull();
    expect(isoFromFlagEmoji(null)).toBeNull();
    expect(isoFromFlagEmoji('HT')).toBeNull();
    expect(isoFromFlagEmoji('🇭')).toBeNull();
    expect(isoFromFlagEmoji('🏳️')).toBeNull();
  });

  it('finds bundled 3:2 SVG artwork case-insensitively, null when missing', () => {
    expect(flagSvgFor('HT')).toContain('<svg');
    expect(flagSvgFor('ht')).toBe(FLAG_SVGS.HT);
    expect(flagSvgFor('ZZ')).toBeNull();
  });

  it('has artwork for every flag used in the trivia', () => {
    const all = Object.values(TRIVIA_QUESTIONS as Record<string, any[]>).flat();
    const withFlag = all.filter((q) => q.flag);
    expect(withFlag.length).toBeGreaterThan(100);
    const missing = withFlag.filter((q) => !flagSvgFor(isoFromFlagEmoji(q.flag))).map((q) => q.flag);
    expect(missing).toEqual([]);
  });
});
