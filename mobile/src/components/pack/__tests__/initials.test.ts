import { initialsOf } from '../initials';

describe('initialsOf (podium / À l’honneur circles)', () => {
  it('takes the first letters of the first two words', () => {
    expect(initialsOf('Exemple A.')).toBe('EA');
    expect(initialsOf('MathStar')).toBe('M');
    expect(initialsOf('élodie_k')).toBe('ÉK');
  });
  it('never renders empty', () => {
    expect(initialsOf('')).toBe('·');
    expect(initialsOf('...')).toBe('·');
  });
});
