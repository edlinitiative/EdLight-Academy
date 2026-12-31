/** The shared one-question layout: question, free space, answers, pinned footer, all scrollable. */
import React from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import PlayLayout from '../PlayLayout';

const renderer: any = require('react-test-renderer');
const { act } = renderer;

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 34, left: 0, right: 0 }) }));

it('pushes the answers to the bottom and keeps long content scrollable', () => {
  let tree: any;
  act(() => {
    tree = renderer.create(<PlayLayout question={<Text>Q</Text>} answers={<Text>A</Text>} reserveFooter />);
  });
  const scroll = tree.root.findByType(ScrollView);
  expect(scroll.props.contentContainerStyle.flexGrow).toBe(1);
  const spacer = tree.root.findAll((n: any) => n.props?.testID === 'play-spacer')[0];
  expect(StyleSheet.flatten(spacer.props.style).flexGrow).toBe(1);
  const footer = tree.root.findAll((n: any) => n.props?.testID === 'play-footer')[0];
  // Held even before the button exists, so answers do not move once picked.
  expect(StyleSheet.flatten(footer.props.style).minHeight).toBe(52 + 12 + 34);
});
