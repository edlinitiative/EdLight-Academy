import { gradeSingleQuestion, gradeScaffoldBlanks } from '../examUtils';
import { checkWithCAS, equationsEquivalent, expressionsWithVariablesEquivalent } from '../mathCAS';

// Free answers that are equations (the "Équation" field, "La droite
// d'équation …"): an equivalent equation written another way is right.
// Found on the phone (R18): "x+y=0" was marked wrong for the key "y = -x".

const MATH = { subject: 'Mathématiques' };
const PHYS = { subject: 'Physique' };
const fill = (correct: string) => ({ type: 'fill_blank', points: 1, correct });
const calc = (correct: string) => ({ type: 'calculation', points: 1, correct });
const status = (q: any, a: string, opts = MATH) => gradeSingleQuestion(q, a, null, opts)?.status;

describe('equivalent equations are accepted', () => {
  it.each([
    ['y=2x+1', 'y=2x+1'],
    ['y=2x+1', '2x+1=y'],
    ['y=2x+1', 'y = 1 + 2x'],
    ['y=2x+1', '2x - y + 1 = 0'],
    ['y=2x+1', '2y = 4x + 2'],
    ['y = -x', 'x+y=0'],
    ['y = -x', 'y=-x'],
    ['y = -x', '-x'],
    ['x + 2y - 3 = 0', 'x = 3 - 2y'],
    ['v = v_0 - g t', 'v = -gt + v_0'],
    ['y = x^2 - 1', 'y = (x-1)(x+1)'],
    ['y=2x+1', 'y=2×x+1'],
  ])('key %s, answer %s', (key, answer) => {
    expect(status(fill(key), answer)).toBe('correct');
    expect(status(calc(key), answer, PHYS)).toBe('correct');
  });
});

describe('non-equivalent equations are still wrong', () => {
  it.each([
    ['y=2x+1', 'y=2x-1'],
    ['y=2x+1', 'y=x+1'],
    ['y = -x', 'y = x'],
    ['y = -x', 'x - y = 0'],
    ['y = x^2 - 1', 'y = (x-1)^2'],
    ['y=2x+1', 'y'],
  ])('key %s, answer %s', (key, answer) => {
    expect(status(fill(key), answer)).toBe('incorrect');
  });
});

describe('mathCAS equation helpers', () => {
  it('equationsEquivalent: same solution set up to a factor', () => {
    expect(equationsEquivalent('y=2x+1', '2x+1=y')).toBe(true);
    expect(equationsEquivalent('y=2x+1', '3y=6x+3')).toBe(true);
    expect(equationsEquivalent('y=2x+1', 'y=2x')).toBe(false);
    expect(equationsEquivalent('y=2x+1', '0=0')).toBe(false);
    expect(equationsEquivalent('y=2x+1', 'y=2x+1=3')).toBe(false);
  });

  it('expressions with variables: an identity, not a guess', () => {
    expect(expressionsWithVariablesEquivalent('2x+1', '1 + 2x')).toBe(true);
    expect(expressionsWithVariablesEquivalent('1+i', 'i+1')).toBe(true);
    expect(expressionsWithVariablesEquivalent('2x+1', '2x+2')).toBe(false);
  });

  it('never matches words by their letters', () => {
    expect(checkWithCAS('niche', 'chien').correct).toBe(false);
    expect(checkWithCAS('ab', 'ba').correct).toBe(false);
    expect(expressionsWithVariablesEquivalent('chien', 'niche')).toBe(false);
  });
});

describe('the "Équation" part of a multi-part answer (answer_parts)', () => {
  const parts = [{ label: 'Équation', answer: 'z = -5t^2 + 10t' }, { label: 'Durée', answer: '2 s' }];
  it('accepts the equation rearranged', () => {
    const r = gradeScaffoldBlanks(['z = 10t - 5t^2', '2 s'], parts, PHYS);
    expect(r.map((b: any) => b.correct)).toEqual([true, true]);
    expect(gradeScaffoldBlanks(['5t^2 - 10t + z = 0', '2 s'], parts, PHYS)[0].correct).toBe(true);
  });
  it('still refuses a different equation', () => {
    expect(gradeScaffoldBlanks(['z = 5t^2 + 10t', '2 s'], parts, PHYS)[0].correct).toBe(false);
  });
});
