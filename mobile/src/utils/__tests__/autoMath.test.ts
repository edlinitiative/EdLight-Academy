import { autoMath, unicodeMath, answerFormatExample } from '../autoMath';

describe('autoMath: unmarked prompt math goes to KaTeX', () => {
  it('typesets the R21 prompts', () => {
    expect(autoMath("Dans le plan complexe, l'ensemble des points d'affixe z = x + iy vérifiant |z - 1| = |z + i| est la droite d'équation"))
      .toBe("Dans le plan complexe, l'ensemble des points d'affixe $z = x + iy$ vérifiant $|z - 1| = |z + i|$ est la droite d'équation");
  });
  it('reads the en dash as a minus and keeps products of brackets whole', () => {
    expect(autoMath('Factorise : A = (x + 3) (2x – 2) – (x + 3)²')).toBe('Factorise : $A = (x + 3) (2x - 2) - (x + 3)²$');
    expect(autoMath('g(x) = –3x + 5')).toBe('$g(x) = -3x + 5$');
  });
  it('takes a conjugate bar and a relation that ends on the blank', () => {
    expect(autoMath('Un nombre complexe z est tel que 4z=9/z\u0304. Son module est donc |z|='))
      .toBe('Un nombre complexe z est tel que $4z=9/z\u0304$. Son module est donc $|z|=$');
  });
  it('keeps a decimal comma', () => {
    expect(autoMath('Prendre g = 9,8 m/s².')).toBe('Prendre $g = 9{,}8$ m/s².');
  });
  it('leaves prose, names, units and marked text alone', () => {
    for (const s of [
      'Quelle énergie a-t-il emmagasinée ?',
      'Dans un circuit R-L-C série',
      "Il y a deux solutions et l'ensemble est vide.",
      'La vitesse vaut 3 m/s.',
      'Un condensateur de C = 2µF',
      'Exercice 2 - 4 points',
      'Partie A - B',
      'Si $x = 2$ alors y = 3',
      'Calcule \\frac{1}{2} + x',
    ]) expect(autoMath(s)).toBe(s);
  });
  it('does not take a unit stuck to a number for a variable', () => {
    expect(autoMath('si I = 2A et N = 100')).toBe('si I = 2A et $N = 100$');
  });
});

describe('unicodeMath: the same stretches, true minus only', () => {
  it('swaps hyphen and en dash in math, not in words', () => {
    expect(unicodeMath('Produit (-2-3i)z')).toBe('Produit (−2−3i)z');
    expect(unicodeMath('|z - 1| = 2 a-t-il')).toBe('|z − 1| = 2 a-t-il');
    expect(unicodeMath('Annulation : b - 6 = 0 → $b^2 - 6 = 0$')).toBe('Annulation : b − 6 = 0 → $b^2 − 6 = 0$');
    expect(unicodeMath('b^2 + 6 = 0')).toBe('b^2 + 6 = 0');
    expect(unicodeMath('b^2 - 6 = 0')).toBe('b^2 − 6 = 0');
  });
});

describe('answerFormatExample: a format, never the answer', () => {
  it('equations of a line', () => {
    expect(answerFormatExample('y = -x')).toBe('Ex. y = 2x + 1');
    expect(answerFormatExample('y = 2x + 1')).toBe('Ex. y = 3x − 2');
    expect(answerFormatExample('f(x) = 3x - 4')).toBe('Ex. f(x) = 2x + 1');
  });
  it('complex numbers and one-variable expressions', () => {
    expect(answerFormatExample('3 + 4i')).toBe('Ex. 2 − 3i');
    expect(answerFormatExample('2x + 3')).toBe('Ex. 3x + 1');
  });
  it('nothing for numbers, words or solutions', () => {
    for (const a of ['13', '3,5', 'x = 3', 'parallèle', 'Newton', '', null]) expect(answerFormatExample(a)).toBeNull();
  });
});
