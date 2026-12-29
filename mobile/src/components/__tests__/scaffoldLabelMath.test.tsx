jest.mock('react-native-webview', () => ({ WebView: () => null }));

import { inlineLabel, labelMath, promptEndsOnLabel } from '../ScaffoldAnswer';

describe('answer-field labels in the math voice (R26)', () => {
  it('sets a symbol label as math, "=" included', () => {
    expect(labelMath('a')).toBe('$a =$');
    expect(labelMath('a =')).toBe('$a =$');
    expect(labelMath('z⁶')).toBe('$z⁶ =$');
    expect(labelMath('$\\Delta$')).toBe('$\\Delta =$');
  });
  it('merges a dotted blank into the field', () => {
    expect(inlineLabel('b = ........')).toBe('b =');
    expect(labelMath('b = ........')).toBe('$b =$');
  });
  it('leaves sentence labels to the label row', () => {
    expect(inlineLabel('Annulation de la partie imaginaire')).toBeNull();
  });
});

describe('a lone field does not repeat the label its prompt ends on (R26)', () => {
  it('drops "z⁶ =" after "… on a alors $z^6 = \\dots$"', () => {
    expect(promptEndsOnLabel('Soit $z$ un nombre complexe. Si $z = 2$, on a alors $z^6 = \\dots$', '$z^6$')).toBe(true);
    expect(promptEndsOnLabel('Son module est donc $|z|=$............', '|z|')).toBe(true);
  });
  it('keeps it when the prompt asks something else', () => {
    expect(promptEndsOnLabel('Calcule le module de $z$.', '|z|')).toBe(false);
    expect(promptEndsOnLabel('Calcule a.', 'Annulation de la partie imaginaire')).toBe(false);
  });
});
