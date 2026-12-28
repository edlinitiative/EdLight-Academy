/**
 * "C'était au hasard" under a right answer (R10): one quiet optional link;
 * tapping it calls back once, then a muted line replaces it. Absent when not
 * offered.
 */
import React from 'react';
import { Text } from 'react-native';
import ImmediateFeedback from '../ImmediateFeedback';
import useStore from '../../contexts/store';

interface TestNode { props: Record<string, any>; findAll(p: (n: TestNode) => boolean): TestNode[] }
const renderer: { create(e: React.ReactElement): { root: TestNode; update(e: React.ReactElement): void } } = require('react-test-renderer');
const { act }: { act(cb: () => unknown): any } = require('react-test-renderer');

jest.mock('../MathText', () => {
  const { Text: T } = require('react-native');
  const Mock = ({ text }: { text: string }) => <T>{text}</T>;
  return { __esModule: true, default: Mock, MathText: Mock, HAS_MATH: /\$/ };
});

const q = { type: 'multiple_choice', question: '2 + 2 ?', options: { a: '3', b: '4', c: '5' }, correct: 'b' };
const result = { status: 'correct', result: { awarded: 1, maxPoints: 1 } };
const links = (root: TestNode) => root.findAll((n) => n.props?.accessibilityRole === 'link' && String(n.props?.accessibilityLabel ?? '').startsWith('C’était au hasard'));
const texts = (root: TestNode) => root.findAll((n) => (n as any).type === Text).map((n) => [].concat(n.props.children).join(''));

beforeEach(() => { useStore.setState({ language: 'fr' } as any); });

describe('ImmediateFeedback guess link', () => {
  it('offered: one link, tap calls back', () => {
    const onPress = jest.fn();
    let tree: any;
    act(() => { tree = renderer.create(<ImmediateFeedback result={result} question={q} guess={{ marked: false, onPress }} />); });
    const found = links(tree.root);
    expect(found.length).toBeGreaterThan(0); // the link (host + composite nodes)
    act(() => { found[0].props.onPress(); });
    expect(onPress).toHaveBeenCalledTimes(1);
    act(() => { tree.update(<ImmediateFeedback result={result} question={q} guess={{ marked: true, onPress }} />); });
    expect(links(tree.root)).toHaveLength(0);
    expect(texts(tree.root)).toContain('On la revoit demain');
  });

  it('not offered: nothing; Kreyòl copy', () => {
    let tree: any;
    act(() => { tree = renderer.create(<ImmediateFeedback result={result} question={q} />); });
    expect(links(tree.root)).toHaveLength(0);
    act(() => { useStore.setState({ language: 'ht' } as any); });
    act(() => { tree = renderer.create(<ImmediateFeedback result={result} question={q} guess={{ marked: false, onPress: () => {} }} />); });
    expect(texts(tree.root)).toContain('Se te o aza');
  });
});
