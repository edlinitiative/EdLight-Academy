import React from 'react';
import useStore from '../../contexts/store';
import TaskAnswer from '../question/TaskAnswer';
import type { ReorderTask } from '../../../../shared/question/task';

const renderer = require('react-test-renderer');
const { act } = renderer;

jest.mock('react-native-webview', () => ({ WebView: () => null }));
jest.mock('../../services/firebase', () => ({ auth: { currentUser: null }, db: {} }));

const task: ReorderTask = {
  kind: 'reorder', unit: 'sentences', prompt: 'Reorder.', order: [1, 0, 2],
  items: ['Second.', 'First.', 'Third.'],
};

const button = (r: any, label: string) =>
  r.root.findAll((n: any) => n.props.accessibilityLabel === label && n.props.onPress)[0];

beforeAll(() => { useStore.setState({ language: 'fr' } as any); });

it('moves a row with the arrows', () => {
  const onChange = jest.fn();
  let r: any;
  act(() => { r = renderer.create(<TaskAnswer task={task} value="" onChange={onChange} />); });
  act(() => { button(r, 'Descendre : Second.').props.onPress(); });
  expect(onChange).toHaveBeenLastCalledWith('First.\nSecond.\nThird.');
  act(() => { r.unmount(); });
});

it('offers the same move to VoiceOver on the row itself', () => {
  const onChange = jest.fn();
  let r: any;
  act(() => { r = renderer.create(<TaskAnswer task={task} value="" onChange={onChange} />); });
  const row = r.root.findAll((n: any) => n.props.accessibilityLabel === '1. Second.' && n.props.onAccessibilityAction)[0];
  act(() => { row.props.onAccessibilityAction({ nativeEvent: { actionName: 'decrement' } }); });
  expect(onChange).toHaveBeenLastCalledWith('First.\nSecond.\nThird.');
  act(() => { r.unmount(); });
});
