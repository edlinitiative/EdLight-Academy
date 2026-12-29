import { groupBetweenRelations, groupInlineMath, stepsOnLines, bindRelations, GROUP_MAX } from '../mathBreaks';

describe('groupBetweenRelations', () => {
  it('keeps each stretch of a chain together, breaking only after "="', () => {
    expect(groupBetweenRelations('S_{100} = \\frac{100}{2}(2(3) + (100-1)2) = 50(6 + 99 \\times 2) = 10200'))
      .toBe('S_{100} = {\\frac{100}{2}(2(3) + (100-1)2)} = {50(6 + 99 \\times 2)} = 10200');
  });

  it('leaves single terms and formulas with no relation alone', () => {
    expect(groupBetweenRelations('a + b')).toBe('a + b');
    expect(groupBetweenRelations('x = 3')).toBe('x = 3');
  });

  it('wraps the left side too, and handles \\le without eating \\left', () => {
    expect(groupBetweenRelations('2a+b \\le 4')).toBe('{2a+b} \\le 4');
    expect(groupBetweenRelations('\\left(a+b\\right) = c-d')).toBe('\\left(a+b\\right) = {c-d}');
  });

  it('does not split inside braces or \\left…\\right', () => {
    expect(groupBetweenRelations('f\\left(x = 1 + y\\right)')).toBe('f\\left(x = 1 + y\\right)');
    expect(groupBetweenRelations('\\text{a = b + c}')).toBe('\\text{a = b + c}');
  });

  it('keeps a leading minus out of the binop test', () => {
    expect(groupBetweenRelations('-3 = y')).toBe('-3 = y');
    expect(groupBetweenRelations('-3+4i = a(2+i)+b(1+i)')).toBe('{-3+4i} = {a(2+i)+b(1+i)}');
  });

  it('leaves very long stretches breakable', () => {
    const long = Array.from({ length: 20 }, (_, i) => `x_${i}`).join('+');
    expect(long.length).toBeGreaterThan(GROUP_MAX);
    expect(groupBetweenRelations(`y = ${long}`)).toBe(`y = ${long}`);
  });

  it('skips alignment environments', () => {
    const s = '\\begin{cases} a+b = 1 \\\\ a-b = 2 \\end{cases}';
    expect(groupBetweenRelations(s)).toBe(s);
  });
});

describe('groupInlineMath', () => {
  it('groups inline formulas only', () => {
    expect(groupInlineMath('Donc $a+b = c-d$ et $$x+1 = y-1$$.')).toBe('Donc ${a+b} =\\nobreak {c-d}$ et $$x+1 = y-1$$.');
  });
  it('is a no-op on prose', () => {
    expect(groupInlineMath('Pas de formule ici = rien.')).toBe('Pas de formule ici = rien.');
  });
});

describe('stepsOnLines', () => {
  it('puts numbered steps on their own lines', () => {
    expect(stepsOnLines("le système d'équations: 1) $2a+b=-3$ 2) $a+b=4$ De l'équation (2), b = 4-a."))
      .toBe("le système d'équations:\n1) $2a+b=-3$\n2) $a+b=4$ De l'équation (2), b = 4-a.");
  });
  it('leaves an equation number "(2)" and a lone "1)" alone', () => {
    expect(stepsOnLines("De l'équation (2) on tire b.")).toBe("De l'équation (2) on tire b.");
    expect(stepsOnLines('Voir 1) seulement.')).toBe('Voir 1) seulement.');
  });
});

describe('groupParens (R22): never break inside a bracket', () => {
  const { groupParens, groupInlineMath: gim } = require('../mathBreaks');
  it('keeps a bracket with its factor together', () => {
    expect(groupParens('(-2-3i)z')).toBe('{(-2-3i)z}');
    expect(groupParens('(a-bi)(a+bi)')).toBe('{(a-bi)}{(a+bi)}');
    expect(groupParens('(x+1)^{2}+3')).toBe('{(x+1)^{2}}+3');
  });
  it('leaves brackets without an operator, \\left…\\right and long brackets', () => {
    expect(groupParens('f(x)')).toBe('f(x)');
    expect(groupParens('\\left(x+1\\right)')).toBe('\\left(x+1\\right)');
    const long = `(${'a+'.repeat(30)}b)`;
    expect(groupParens(long)).toBe(long);
  });
  it('runs inside explanations without relations and in long stretches', () => {
    expect(gim('Le produit $(-2-3i)z$ est')).toBe('Le produit ${(-2-3i)z}$ est');
    const longRhs = `x = ${'1+'.repeat(30)}(2-3i)z`;
    expect(gim(`$${longRhs}$`)).toContain('{(2-3i)z}');
  });
});

describe('scriptFracs (R22): a fraction in an exponent stays script size', () => {
  const { scriptFracs, groupInlineMath: gim } = require('../mathBreaks');
  it('uses \\tfrac inside ^{…} and _{…} only', () => {
    expect(scriptFracs('e^{i\\frac{\\pi}{3}}')).toBe('e^{i\\tfrac{\\pi}{3}}');
    expect(scriptFracs('\\frac{1}{2}x^{2}')).toBe('\\frac{1}{2}x^{2}');
    expect(gim('$z=\\frac{-\\sqrt{2}e^{i\\frac{\\pi}{3}}}{1+i}$')).toContain('e^{i\\tfrac{\\pi}{3}}');
  });
});

describe('bindRelations (R26): a relation keeps its right side', () => {
  it('forbids the break after a lone relation', () => {
    expect(bindRelations('a < 0')).toBe('a <\\nobreak 0');
    expect(bindRelations('z = x + iy')).toBe('z =\\nobreak x + iy');
    expect(bindRelations('x \\le 3')).toBe('x \\le\\nobreak 3');
  });
  it('lets a chain wrap before its second relation, never after one', () => {
    expect(bindRelations('S = {a+b} = {c+d} = 10'))
      .toBe('S =\\nobreak {a+b} \\allowbreak =\\nobreak {c+d} \\allowbreak =\\nobreak 10');
  });
  it('leaves a relation that ends the formula, braces, \\left…\\right and environments', () => {
    expect(bindRelations('|z|=')).toBe('|z|=');
    expect(bindRelations('\\text{a = b}')).toBe('\\text{a = b}');
    expect(bindRelations('f\\left(x = 1\\right)')).toBe('f\\left(x = 1\\right)');
    const env = '\\begin{cases} a = 1 \\\\ b = 2 \\end{cases}';
    expect(bindRelations(env)).toBe(env);
    expect(bindRelations('\\left(a+b\\right) \\leq 2')).toBe('\\left(a+b\\right) \\leq\\nobreak 2');
  });
  it('runs inside groupInlineMath', () => {
    expect(groupInlineMath('Si $a < 0$ alors')).toBe('Si $a <\\nobreak 0$ alors');
  });
});
