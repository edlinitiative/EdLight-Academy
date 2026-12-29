/** Options in the prompt's math voice (R20): utils/optionMath. */
import { mathOptionLabel } from '../optionMath';

describe('mathOptionLabel', () => {
  it('true minus and italic variables for a formula-only option', () => {
    expect(mathOptionLabel('-4')).toBe('−4');
    expect(mathOptionLabel('-4i')).toBe('−4\u{1D456}');
    expect(mathOptionLabel('1 - i')).toBe('1 − \u{1D456}');
    expect(mathOptionLabel('2x + 1')).toBe('2\u{1D465} + 1');
    expect(mathOptionLabel('4')).toBe('4');
  });
  it('leaves words, units, LaTeX and long text alone', () => {
    for (const s of ['oui', 'Vrai', '12 cm', '$\\frac{1}{2}$', 'x est positif', 'in', 'Port-au-Prince', 'n', '3 - 2 - 1 - 0 - 1 - 2 - 3 - 4 - 5 - 6']) {
      expect(mathOptionLabel(s)).toBe(s);
    }
  });
});
