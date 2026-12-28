import { autoMath, unicodeMath, answerFormatExample, loneVariables, typesetValue, needsTypesetOption } from '../autoMath';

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
    // R24: the bar as \\overline (KaTeX), the lone z of the same prompt in math too.
    expect(autoMath('Un nombre complexe z est tel que 4z=9/z\u0304. Son module est donc |z|='))
      .toBe('Un nombre complexe $z$ est tel que $4z=9/\\overline{z}$. Son module est donc $|z|=$');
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

describe('R24: unspaced prompts, the U+0305 overline, lone variables', () => {
  it('takes the combining overline U+0305 like the macron', () => {
    expect(autoMath('Un nombre complexe z est tel que 4z=9/z\u0305. Son module est donc |z|='))
      .toBe('Un nombre complexe $z$ est tel que $4z=9/\\overline{z}$. Son module est donc $|z|=$');
  });
  it('sets a lone variable of a prompt that already has math', () => {
    expect(autoMath('Soit $z=-3\\left(\\cos\\frac{\\pi}{7}\\right)$. L’argument principal de z est $\\theta=$ ....'))
      .toBe('Soit $z=-3\\left(\\cos\\frac{\\pi}{7}\\right)$. L’argument principal de $z$ est $\\theta=$ ....');
    expect(loneVariables('Pour tout x réel, $f(x) = 2x$.')).toBe('Pour tout $x$ réel, $f(x) = 2x$.');
  });
  it('never takes French words, units after a number, letters absent from the math, or text without math', () => {
    expect(loneVariables('Il y a deux solutions et $y = 2a$ a une valeur.')).toBe('Il y a deux solutions et $y = 2a$ a une valeur.');
    expect(loneVariables('Pour $m = 2$ kg, il parcourt 10 m de plus que m.')).toBe('Pour $m = 2$ kg, il parcourt 10 m de plus que $m$.');
    expect(loneVariables('Le point z est loin de $x = 2$.')).toBe('Le point z est loin de $x = 2$.');
    expect(loneVariables('Un nombre z quelconque.')).toBe('Un nombre z quelconque.');
    expect(loneVariables('Calcule \\frac{1}{2} pour z et $z$')).toBe('Calcule \\frac{1}{2} pour z et $z$');
  });
});

describe('typesetValue (R24): answer values in the math voice', () => {
  it('equations, radicals and ±', () => {
    expect(typesetValue('b - 6 = 0')).toBe('$b - 6 = 0$');
    expect(typesetValue('± √6')).toBe('$\\pm \\sqrt{6}$');
    expect(typesetValue('\\pm \\sqrt{2}')).toBe('$\\pm \\sqrt{2}$');
    expect(typesetValue('√(x+1)')).toBe('$\\sqrt{x+1}$');
    expect(typesetValue('-2π/3')).toBe('$-2\\pi /3$');
  });
  it('marked values, numbers and words stay', () => {
    for (const v of ['$b^2 - 6 = 0$', '13', '3,5', 'parallèle', '']) expect(typesetValue(v)).toBe(v);
  });
  it('options that need the typeset voice', () => {
    expect(['± √6', '\\pm 6', '\\sqrt{10}'].every(needsTypesetOption)).toBe(true);
    expect(['b^2 + 6 = 0', '12', 'Newton'].some(needsTypesetOption)).toBe(false);
  });
});
