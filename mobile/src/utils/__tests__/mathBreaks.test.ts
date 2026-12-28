import { groupBetweenRelations, groupInlineMath, stepsOnLines, GROUP_MAX } from '../mathBreaks';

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
    expect(groupInlineMath('Donc $a+b = c-d$ et $$x+1 = y-1$$.')).toBe('Donc ${a+b} = {c-d}$ et $$x+1 = y-1$$.');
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
