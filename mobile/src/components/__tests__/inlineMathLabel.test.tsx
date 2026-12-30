import React from 'react';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { create, act }: { create(el: React.ReactElement): any; act(cb: () => unknown): any } = require('react-test-renderer');
import { Text } from 'react-native';
import { InlineMathLabel } from '../ExamAnswerInput';

jest.mock('../MathText', () => {
  const { Text: T } = require('react-native');
  const M = ({ text }: { text: string }) => <T testID="katex">{text}</T>;
  return { __esModule: true, default: M, MathText: M };
});

function render(math: string) {
  let r: any;
  act(() => { r = create(<InlineMathLabel math={math} />); });
  return r;
}

describe('InlineMathLabel (R6 alignment)', () => {
  it('sets a simple symbol label natively, centred in the 52pt field band', () => {
    const r = render('$p(A) =$');
    expect(r.root.findAllByProps({ testID: 'katex' })).toHaveLength(0);
    const text = r.root.findByType(Text).props.children as string;
    expect(text).toContain('=');
    expect(text).not.toContain('$');
    const band = r.root.findAll((n: any) => n.props?.style?.minHeight === 52);
    expect(band.length).toBeGreaterThan(0);
  });
  it('keeps the typeset path for real TeX (a fraction)', () => {
    const r = render('$\\frac{1}{2} =$');
    expect(r.root.findAllByProps({ testID: 'katex' }).length).toBeGreaterThan(0);
  });
});
