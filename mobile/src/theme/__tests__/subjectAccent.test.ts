import { subjectAccent, subjectAccentKey, SUBJECT_ACCENTS } from '../subjectAccent';
import { lightColors, darkColors } from '../theme';

describe('subjectAccentKey', () => {
  it.each([
    ['Mathématiques', 'math'],
    ['Matematik', 'math'],
    ['Physique NS III', 'physics'],
    ['Chimie NS1', 'chemistry'],
    ['SVT', 'svt'],
    ['Histoire-Géo', 'history'],
    ['Français', 'french'],
    ['Kreyòl', 'kreyol'],
    ['Anglais', 'languages'],
    ['Espagnol', 'languages'],
    ['Économie', 'economics'],
    ['Philosophie', 'philosophy'],
    ['Informatique', 'informatics'],
    ['Art & Musique', 'art'],
    ['Mixed', 'general'],
    ['PHYS', 'physics'],
    ['chem', 'chemistry'],
  ])('%s → %s', (raw, key) => {
    expect(subjectAccentKey(raw)).toBe(key);
  });

  it('goes through normalizeSubject for raw exam labels', () => {
    // "kominikasyon kreyòl" is a SUBJECT_MAP alias, not a hint match.
    expect(subjectAccentKey('kominikasyon kreyòl')).toBe('kreyol');
    expect(subjectAccentKey('arts et musique')).toBe('art');
  });

  it('reads a course object by code, then subject, then name', () => {
    expect(subjectAccentKey({ code: 'MATH', name: 'Chimie NS1' })).toBe('math');
    expect(subjectAccentKey({ code: 'X', subject: 'SVT' })).toBe('svt');
    expect(subjectAccentKey({ name: 'Économie NS IV' })).toBe('economics');
  });

  it('returns null for unknown or empty input', () => {
    expect(subjectAccentKey('')).toBeNull();
    expect(subjectAccentKey(null)).toBeNull();
    expect(subjectAccentKey('Astrologie')).toBeNull();
    expect(subjectAccentKey(42)).toBeNull();
  });
});

describe('subjectAccent', () => {
  it('picks the theme value', () => {
    expect(subjectAccent('Chimie', 'light')).toBe(SUBJECT_ACCENTS.chemistry.light);
    expect(subjectAccent('Chimie', 'dark')).toBe(SUBJECT_ACCENTS.chemistry.dark);
  });
  it('falls back to the brand ink blue when unknown', () => {
    expect(subjectAccent('??', 'light')).toBe(lightColors.azure);
    expect(subjectAccent(undefined, 'dark')).toBe(darkColors.azure);
  });
});
