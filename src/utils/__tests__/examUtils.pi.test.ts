import { gradeSingleQuestion } from '../examUtils';
import { unicodeMathToLatex } from '../../../shared/mathCAS';

const MATH = { subject: 'Mathématiques' };
const calc = (correct: string) => ({ type: 'calculation', question: 'Argument ?', correct, points: 1 });
const status = (correct: string, answer: string) => gradeSingleQuestion(calc(correct), answer, null, MATH)?.status;

describe('"pi" typed out reads as π (R22)', () => {
  it('accepts pi / Pi / PI as a whole token', () => {
    expect(status('-\\frac{2\\pi}{3}', '-2pi/3')).toBe('correct');
    expect(status('\\frac{\\pi}{4}', 'pi/4')).toBe('correct');
    expect(status('2\\pi', '2pi')).toBe('correct');
    expect(status('2\\pi', '2Pi')).toBe('correct');
    expect(status('\\frac{\\pi}{4}', 'PI/4')).toBe('correct');
    expect(status('−2π/3', '-2pi/3')).toBe('correct');
  });
  it('a wrong value stays wrong', () => {
    expect(status('-\\frac{2\\pi}{3}', '2pi/3')).toBe('incorrect');
  });
  it('never inside a word or an existing \\pi', () => {
    expect(unicodeMathToLatex('pin')).toBe('pin');
    expect(unicodeMathToLatex('épice')).toBe('épice');
    expect(unicodeMathToLatex('\\pi/2')).toBe('\\pi/2');
    expect(unicodeMathToLatex('2pi')).toBe('2\\pi');
  });
});
