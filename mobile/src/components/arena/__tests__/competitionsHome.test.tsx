/** Compétitions landing: empty sections hidden, one empty state, no school-code form up front. */
import React from 'react';
import { Text, TextInput } from 'react-native';

const renderer: any = require('react-test-renderer');
const { act } = renderer;

jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('@react-navigation/native', () => ({
  useFocusEffect: () => undefined,
  NavigationContext: require('react').createContext(undefined),
}));

import CompetitionsHome from '../CompetitionsHome';

const panels: any = [
  { title: ['Mon activité', 'Aktivite mwen'], paragraphs: [], links: [] },
  { title: ['Mes équipes', 'Ekip mwen yo'], links: [], tasks: [] },
  { title: ['Découvrir une compétition', 'Dekouvri yon konpetisyon'], paragraphs: [['Explication', 'Eksplikasyon']], links: [], rows: [['Aucun événement disponible dans cette page.', 'Pa gen']] },
];

function render(failed: boolean) {
  let tree: any;
  act(() => {
    tree = renderer.create(
      <CompetitionsHome panels={panels} ht={false} schools={[]} failed={failed} onRetry={jest.fn()} onOpen={jest.fn()} renderTask={() => null} department="" onDepartment={jest.fn()} />,
    );
  });
  return tree;
}
const textOf = (tree: any) => tree.root.findAllByType(Text).map((n: any) => [n.props.children].flat().join('')).join(' | ');

it('hides empty sections and shows one empty state', () => {
  const tree = render(false);
  const text = textOf(tree);
  expect(text).toContain('Pas d’événement pour le moment');
  expect(text).not.toContain('Mes équipes');
  expect(text).not.toContain('Mon activité');
  expect(text).not.toContain('Explication');
  expect(text).not.toContain('Réessayer');
  expect(tree.root.findAllByType(TextInput)).toHaveLength(0);
});

it('offers a retry, not a banner, when part of the list did not load', () => {
  expect(textOf(render(true))).toContain('Réessayer');
});
