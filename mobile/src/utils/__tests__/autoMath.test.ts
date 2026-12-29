import { autoMath, unicodeMath, answerFormatExample, loneVariables, typesetValue, needsTypesetOption, dropBlankLeaders, optionNeedsMath, optionGroupTypeset, typesetOption, answerReading, plainMath } from '../autoMath';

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
      // R26: the dotted blank after the relation is dropped (the field is the blank).
      .toBe('Soit $z=-3\\left(\\cos\\frac{\\pi}{7}\\right)$. L’argument principal de $z$ est $\\theta=$');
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

describe('R26: the unspaced conjugate item, in one voice', () => {
  it('typesets the prompt and every option of the conjugate question', () => {
    expect(autoMath('Si z est un nombre complexe, quel est alors le conjugué de z+3i+2 ?'))
      .toBe('Si $z$ est un nombre complexe, quel est alors le conjugué de $z+3i+2$ ?');
    expect(autoMath('z\u0304-3i+2')).toBe('$\\overline{z}-3i+2$');
    expect(autoMath('z\u0304+3i+2')).toBe('$\\overline{z}+3i+2$');
    expect(autoMath('-z\u0304-3i+2')).toBe('$-\\overline{z}-3i+2$');
  });
  it('takes a bar letter right before the only operator', () => {
    expect(autoMath('z\u0304-3i')).toBe('$\\overline{z}-3i$');
    expect(autoMath('z\u0305-1')).toBe('$\\overline{z}-1$');
  });
});

describe('dropBlankLeaders (R26): the dotted blank never sits alone on a line', () => {
  it('drops a leader after a relation and at the end', () => {
    expect(dropBlankLeaders('b = ........')).toBe('b =');
    expect(dropBlankLeaders('Déduis-en b = ........ ')).toBe('Déduis-en b =');
    expect(dropBlankLeaders('Le module vaut …')).toBe('Le module vaut');
    expect(dropBlankLeaders('$\\theta=$ ....')).toBe('$\\theta=$');
    expect(dropBlankLeaders('z = ____ ?')).toBe('z = ?');
    expect(dropBlankLeaders('a) x = ......\nb) y = ......')).toBe('a) x =\nb) y =');
  });
  it('keeps a leader inside a sentence, and an ordinary sentence', () => {
    expect(dropBlankLeaders('La ........ de la droite est 2.')).toBe('La ........ de la droite est 2.');
    expect(dropBlankLeaders('x = ...... cm de long')).toBe('x = ...... cm de long');
    expect(dropBlankLeaders('Calcule x.')).toBe('Calcule x.');
  });
  it('runs inside autoMath', () => {
    expect(autoMath('Déduis-en b = ........')).toBe('Déduis-en $b =$');
  });
});

describe('option voice per question (R26)', () => {
  it('knows which options carry math', () => {
    for (const o of ['b² + 6 = 0', 'b − 6 = 0', '2a − 4 = 0', '±√6', 'z\u0304-3i+2', '$z$', '3 + 4i', '-4i', '\\frac{1}{2}']) {
      expect([o, optionNeedsMath(o)]).toEqual([o, true]);
    }
    for (const o of ['6', '-2', '3,5', 'Newton', 'Aucune de ces réponses', '']) {
      expect([o, optionNeedsMath(o)]).toEqual([o, false]);
    }
  });
  it('typesets the whole group when one option needs it (p0s: part 1 equations, part 2 radicals)', () => {
    expect(optionGroupTypeset(['b² + 6 = 0', 'b − 6 = 0', '2a − 4 = 0', '±6', '±√6'])).toBe(true);
    expect(optionGroupTypeset(['±6', '6'])).toBe(true);
    expect(optionGroupTypeset(['6', '8'])).toBe(false);
    expect(optionGroupTypeset(['12', '-4', '7,5'])).toBe(false);
    expect(optionGroupTypeset(['Newton', 'Joule'])).toBe(false);
  });
  it('sets every option of a typeset group in the math face, numbers included', () => {
    expect(typesetOption('6')).toBe('$6$');
    expect(typesetOption('−2')).toBe('$-2$');
    expect(typesetOption('3,5')).toBe('$3{,}5$');
    expect(typesetOption('i')).toBe('$i$');
    expect(typesetOption('±6')).toBe('$\\pm 6$');
    expect(typesetOption('b − 6 = 0')).toBe('$b - 6 = 0$');
    expect(typesetOption('b² + 6 = 0')).toBe('$b^{2} + 6 = 0$');
    expect(typesetOption('z\u0304-3i+2')).toBe('$\\overline{z}-3i+2$');
    expect(typesetOption('Aucune')).toBe('Aucune');
  });
});

describe('answerReading (R26): the typeset reading of a typed answer', () => {
  it('reads expressions once they parse', () => {
    expect(answerReading('-2pi/3')).toBe('$= -2\\pi /3$');
    expect(answerReading('−2π/3')).toBe('$= -2\\pi /3$');
    expect(answerReading('sqrt(3)/2')).toBe('$= \\sqrt{3}/2$');
    expect(answerReading('2x+1')).toBe('$= 2x+1$');
    expect(answerReading('x^(n+1)')).toBe('$= x^{n+1}$');
    expect(answerReading('3*x')).toBe('$= 3\\times x$');
    expect(answerReading('y = 2x + 1')).toBe('$y = 2x + 1$');
    expect(answerReading('\\frac{1}{2}')).toBe('$= \\frac{1}{2}$');
    expect(answerReading('-3')).toBeNull();
  });
  it('says nothing while it does not parse', () => {
    for (const v of ['2x+', '(x+1', 'x)', '2**', '*3', 'sqrt(', '2+-3']) expect([v, answerReading(v)]).toEqual([v, null]);
  });
  it('says nothing for numbers, words and units', () => {
    for (const v of ['', '12', '3,5', 'parallèle', '12 m', 'Newton', '2/3']) expect([v, answerReading(v)]).toEqual([v, null]);
  });
});

describe('plainMath (R26): the loading stand-in in the math voice', () => {
  it('sets simple formulas as Unicode math', () => {
    expect(plainMath('conjugué de $z+3i+2$ ?')).toBe('conjugué de \u{1D467} + 3\u{1D456} + 2 ?');
    expect(plainMath('$\\overline{z}-3i+2$')).toBe('\u{1D467}̄ − 3\u{1D456} + 2');
    expect(plainMath('$-2 = b$')).toBe('−2 = \u{1D44F}');
    expect(plainMath('$x = -1$')).toBe('\u{1D465} = −1');
  });
  it('leaves formulas with other TeX to the plain renderer', () => {
    expect(plainMath('$\\frac{1}{2}$ et $b^2$')).toBe('$\\frac{1}{2}$ et $b^2$');
    expect(plainMath('sans formule')).toBe('sans formule');
  });
});

describe('dropBlankLeaders (R26): TeX leaders', () => {
  it('drops \\ldots / \\dots after a relation and a lone one at the end', () => {
    expect(dropBlankLeaders('Si $z$ est réel, on a alors $b = \\ldots \\ldots \\ldots$')).toBe('Si $z$ est réel, on a alors $b =$');
    expect(dropBlankLeaders('le produit $(-2-3i)z$ est égal à $\\dots$')).toBe('le produit $(-2-3i)z$ est égal à');
    expect(dropBlankLeaders('on a alors $z^6 = \\dots$')).toBe('on a alors $z^6 =$');
    expect(dropBlankLeaders('$1 + 2 + \\dots + n$')).toBe('$1 + 2 + \\dots + n$');
  });
});
