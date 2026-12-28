/**
 * After « Vérifier »: the verdict sits in the pinned bar (where the thumb
 * is), and the options that carry no outcome step back.
 */
import React from 'react';
import { item } from './fixtures';

jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('../../../MathText', () => ({ MathText: () => null }));
jest.mock('../../../sandra/ExplainButton', () => ({ __esModule: true, default: () => null }));

const renderer: { create(el: React.ReactElement): any } = require('react-test-renderer');
const { act }: { act(cb: () => unknown): any } = require('react-test-renderer');
const { VerdictStrip, AnswerOption } = require('../Answer');

const t = (fr: string) => fr;
const q = item('v1', 1, { correctIndex: 1 });

function labelOf(tree: any): string {
  return tree.root.findAll((n: any) => typeof n.props?.accessibilityLabel === 'string')[0].props.accessibilityLabel;
}

test('a wrong answer names the right letter in the bar', () => {
  let tree: any;
  act(() => { tree = renderer.create(<VerdictStrip item={q} entry={{ selected: 0 }} t={t} />); });
  expect(labelOf(tree)).toBe('Pas tout à fait. La bonne réponse est B.');
});

test('a right answer says so', () => {
  let tree: any;
  act(() => { tree = renderer.create(<VerdictStrip item={q} entry={{ selected: 1 }} t={t} />); });
  expect(labelOf(tree)).toMatch(/^Bonne réponse/);
});

test('once checked, only the untouched options fade (words only, the fill stays)', () => {
  const opacityOf = (index: number) => {
    let tree: any;
    act(() => {
      tree = renderer.create(
        <AnswerOption item={q} index={index} entry={{ selected: 0 }} selected={false} checked onPress={() => {}} t={t} />,
      );
    });
    // The lowest opacity set anywhere inside the option; undefined when none.
    const opacities = tree.root
      .findAll((n: any) => typeof n.type === 'string')
      .map((n: any) => [].concat(n.props.style).flat(Infinity).filter(Boolean)
        .reduce((o: number | undefined, s: any) => (s && s.opacity != null ? s.opacity : o), undefined))
      .filter((o: number | undefined) => o != null && o < 1);
    return opacities.length ? Math.min(...opacities) : undefined;
  };
  expect(opacityOf(0)).toBeUndefined(); // the pick
  expect(opacityOf(1)).toBeUndefined(); // the key
  expect(opacityOf(2)).toBe(0.4); // neither
});

test('the explanation drops an authored "Vrai." / "Faux :" lead (the verdict line says it)', () => {
  const { stripVerdictLead } = require('../Answer');
  expect(stripVerdictLead('Faux. La corrosion est un processus indésirable.')).toBe('La corrosion est un processus indésirable.');
  expect(stripVerdictLead('Vrai : le fer rouille.')).toBe('Le fer rouille.');
  expect(stripVerdictLead('Faux positif : un cas rare.')).toBe('Faux positif : un cas rare.');
  expect(stripVerdictLead('Vrai.')).toBe('Vrai.');
  expect(stripVerdictLead(undefined)).toBe('');
});
