/**
 * The correction's order (R24): verdict → the key only for a written answer
 * → the explanation (folded behind "Voir l'explication" after a right answer)
 * → on a miss, the remedies together at the end: "Revoir la leçon", "3 de plus".
 */
import React from 'react';
import { Text } from 'react-native';
import ImmediateFeedback from '../ImmediateFeedback';
import useStore from '../../contexts/store';

interface TestNode { props: Record<string, any>; findAll(p: (n: TestNode) => boolean): TestNode[] }
const renderer: { create(e: React.ReactElement): { root: TestNode } } = require('react-test-renderer');
const { act }: { act(cb: () => unknown): any } = require('react-test-renderer');

jest.mock('../MathText', () => {
  const { Text: T } = require('react-native');
  const Mock = ({ text }: { text: string }) => <T>{text}</T>;
  return { __esModule: true, default: Mock, MathText: Mock, HAS_MATH: /\$/ };
});

const q = { type: 'multiple_choice', question: '2 + 2 ?', options: { a: '3', b: '4', c: '5' }, correct: 'b', explanation: 'Deux plus deux font quatre.' };
const texts = (root: TestNode) => root.findAll((n) => (n as any).type === Text).map((n) => [].concat(n.props.children).join(''));
const linkLabels = (root: TestNode) => Array.from(new Set(root.findAll((n) => n.props?.accessibilityRole === 'link').map((n) => String(n.props.accessibilityLabel))));
const render = (el: React.ReactElement) => { let tree: any; act(() => { tree = renderer.create(el); }); return tree; };

beforeEach(() => { useStore.setState({ language: 'fr' } as any); });

describe('ImmediateFeedback order', () => {
  it('right answer: explanation folded until "Voir l’explication" is tapped', () => {
    const tree = render(<ImmediateFeedback result={{ status: 'correct' }} question={q} showPoints={false} />);
    expect(texts(tree.root)).not.toContain(q.explanation);
    const open = tree.root.findAll((n: TestNode) => n.props?.accessibilityRole === 'link' && n.props?.accessibilityLabel === 'Voir l’explication');
    expect(open.length).toBeGreaterThan(0);
    act(() => { open[0].props.onPress(); });
    expect(texts(tree.root)).toContain(q.explanation);
  });

  it('miss: explanation open, then the lesson and "3 de plus" together at the end, no "Bonne réponse" when the row is marked', () => {
    const lesson = { label: 'Revoir la leçon  /  4 min', onPress: () => {} };
    const tree = render(<ImmediateFeedback result={{ status: 'incorrect' }} question={q} showPoints={false} lesson={lesson} keyMarked onMoreLikeThis={() => {}} />);
    const all = texts(tree.root);
    expect(all).toContain(q.explanation);
    expect(all).not.toContain('Bonne réponse');
    expect(linkLabels(tree.root)).toEqual([lesson.label, '3 questions de plus comme celle-ci']);
    const order = all.filter((s) => s === 'Pas tout à fait' || s === lesson.label || s === q.explanation || s === '3 de plus comme celle-ci');
    expect(order).toEqual(['Pas tout à fait', q.explanation, lesson.label, '3 de plus comme celle-ci']);
  });

  it('written answer missed: verdict, then the key, then the explanation, then the lesson', () => {
    const free = { type: 'short_answer', question: 'x ?', correct: 'y = 2x + 1', explanation: 'La pente vaut 2.' };
    const lesson = { label: 'Revoir la leçon', onPress: () => {} };
    const all = texts(render(<ImmediateFeedback result={{ status: 'incorrect' }} question={free} showPoints={false} lesson={lesson} />).root);
    const order = all.filter((s) => ['Pas tout à fait', 'Bonne réponse', free.explanation, lesson.label].includes(s));
    expect(order).toEqual(['Pas tout à fait', 'Bonne réponse', free.explanation, lesson.label]);
  });

  it('multi-part: partly right in its own words, the values typeset', () => {
    const blanks = [
      { label: 'Annulation de la partie imaginaire', correct: false, userValue: 'b - 6 = 0', expectedAnswer: '$b^2 - 6 = 0$' },
      { label: 'Calcul de $b$', correct: true, userValue: '\\pm \\sqrt{6}' },
    ];
    const all = texts(render(<ImmediateFeedback result={{ status: 'partial', result: { blankResults: blanks } }} question={{ type: 'fill_blank', question: 'b ?' }} showPoints={false} />).root);
    expect(all).toContain('Partiellement correct');
    expect(all).toContain('Annulation de la partie imaginaire : $b - 6 = 0$ → $b^2 - 6 = 0$');
    expect(all).toContain('Calcul de $b$ : $\\pm \\sqrt{6}$');
  });

  it('written answer missed: the key is still spelled out', () => {
    const free = { type: 'short_answer', question: 'x ?', correct: 'y = 2x + 1' };
    const tree = render(<ImmediateFeedback result={{ status: 'incorrect' }} question={free} showPoints={false} />);
    expect(texts(tree.root)).toEqual(expect.arrayContaining(['Bonne réponse', 'y = 2x + 1']));
  });

  it('no lesson link after a right answer', () => {
    const lesson = { label: 'Revoir la leçon', onPress: () => {} };
    const tree = render(<ImmediateFeedback result={{ status: 'correct' }} question={q} showPoints={false} lesson={lesson} />);
    expect(linkLabels(tree.root)).not.toContain('Revoir la leçon');
  });
});
