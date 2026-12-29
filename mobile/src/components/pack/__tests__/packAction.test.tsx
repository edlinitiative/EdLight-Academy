/** PackAction: the inline 48pt action that replaced the floating bars (Examens, Arène, Mon école). */
import React from 'react';
import { Text } from 'react-native';
import { PackAction } from '../PackKit';

interface TestNode { props: Record<string, any>; findAllByType(type: unknown): TestNode[]; findAll(p: (n: TestNode) => boolean): TestNode[] }
const renderer: { create(el: React.ReactElement): { root: TestNode } } = require('react-test-renderer');
const { act }: { act(cb: () => unknown): any } = require('react-test-renderer');

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

jest.mock('../../ui/ScreenHeader', () => () => null);

it('renders its label and fires once per tap', () => {
  const onPress = jest.fn();
  let tree: any;
  act(() => { tree = renderer.create(<PackAction label="Se connecter" onPress={onPress} testID="a" />); });
  const texts = tree.root.findAllByType(Text).map((n: TestNode) => n.props.children);
  expect(texts).toContain('Se connecter');
  const btn = tree.root.findAll((n: TestNode) => n.props.testID === 'a' && typeof n.props.onPress === 'function')[0];
  act(() => { btn.props.onPress(); });
  expect(onPress).toHaveBeenCalledTimes(1);
});
