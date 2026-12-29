import { soleTrailingBlank, isTrailingPunctuation, isNumericHint, blankPlaceholder } from '../blankLayout';

const text = (content: string) => ({ type: 'text', content });
const hole = (id = 'b1') => ({ type: 'widget', id });

describe('blankLayout', () => {
  it('one blank ending the sentence goes on its own line', () => {
    expect(soleTrailingBlank([text('Alors la valeur de x est'), hole()])).toBe(true);
    expect(soleTrailingBlank([text('Alors x ='), hole(), text(' .')])).toBe(true);
    expect(soleTrailingBlank([text('x ='), hole(), text(' ) »')])).toBe(true);
  });

  it('keeps inline: words after the blank, several blanks, a figure after, no blank', () => {
    expect(soleTrailingBlank([text('La'), hole(), text(' liaison est forte.')])).toBe(false);
    expect(soleTrailingBlank([text('x ='), hole(), text(' cm')])).toBe(false);
    expect(soleTrailingBlank([text('une'), hole('a'), text(' et une'), hole('b')])).toBe(false);
    expect(soleTrailingBlank([text('x ='), hole(), { type: 'figure' }])).toBe(false);
    expect(soleTrailingBlank([text('Pas de blanc.')])).toBe(false);
    expect(soleTrailingBlank(null)).toBe(false);
  });

  it('trailing punctuation only', () => {
    expect(isTrailingPunctuation(' . ')).toBe(true);
    expect(isTrailingPunctuation('')).toBe(true);
    expect(isTrailingPunctuation(' m/s')).toBe(false);
  });

  it('a number is never a placeholder; word hints stay', () => {
    expect(isNumericHint('0')).toBe(true);
    expect(isNumericHint(' 12,5 ')).toBe(true);
    expect(isNumericHint('-3')).toBe(true);
    expect(isNumericHint('...')).toBe(true);
    expect(isNumericHint('')).toBe(true);
    expect(isNumericHint('verbe')).toBe(false);
    expect(blankPlaceholder('0', 'Ta réponse')).toBe('Ta réponse');
    expect(blankPlaceholder('', 'Repons ou')).toBe('Repons ou');
    expect(blankPlaceholder(' participe passé ', 'Ta réponse')).toBe('participe passé');
  });
});
