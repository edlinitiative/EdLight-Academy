/** P4-R5 Examens kit: the carousel keeps every door, the ring marks the objectif, the focal card has one target. */
import React from 'react';
import { Text } from 'react-native';
import { PrepCarousel, ExamFocalCard, SubjectRingRail, countdownChip } from '../ExamensKit';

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

const texts = (root: TestNode) => root.findAllByType(Text).map((n) => [].concat(n.props.children).join(''));
const pressables = (root: TestNode, id: string) => root.findAll((n) => n.props.testID === id && typeof n.props.onPress === 'function');

it('the Prépare-toi carousel draws one card per door, each with its real meta, and opens it', () => {
  const ids = ['annales', 'blanc', 'plan', 'revision', 'frequent', 'offline'];
  const fns = ids.map(() => jest.fn());
  let tree: any;
  act(() => {
    tree = renderer.create(<PrepCarousel cards={ids.map((id, i) => ({ key: id, testID: `exam-row-${id}`, art: 'quiz' as const, title: id, meta: `${i + 1} x`, live: id === 'blanc' ? 'En cours' : null, onPress: fns[i] }))} />);
  });
  const t = texts(tree.root);
  for (const id of ids) expect(t).toContain(id);
  expect(t).toContain('En cours');
  ids.forEach((id, i) => {
    act(() => { pressables(tree.root, `exam-row-${id}`)[0].props.onPress(); });
    expect(fns[i]).toHaveBeenCalledTimes(1);
  });
});

it('the focal card shows chips, the level and the ring, as ONE tap target', () => {
  const onPress = jest.fn();
  let tree: any;
  act(() => {
    tree = renderer.create(<ExamFocalCard title="Baccalauréat" chips={[{ key: 'track', label: 'SES' }, countdownChip(181)]}
      levelLabel="Mon niveau estimé" levelDetail="Objectif 16" ring={{ value: 60, target: 80, big: '12', unit: '/20' }}
      onPress={onPress} accessibilityLabel="Baccalauréat" />);
  });
  const t = texts(tree.root);
  expect(t).toEqual(expect.arrayContaining(['SES', '181 j', 'Baccalauréat', '12', '/20']));
  expect(t.some((x) => x.includes('Mon niveau estimé'))).toBe(true);
  expect(tree.root.findAll((n: TestNode) => n.props.testID === 'exam-level-ring').length).toBeGreaterThan(0);
  const targets = pressables(tree.root, 'exam-goal-card');
  act(() => { targets[0].props.onPress(); });
  expect(onPress).toHaveBeenCalledTimes(1);
});

it('the progress rail draws nothing without measured subjects', () => {
  let tree: any;
  act(() => { tree = renderer.create(<SubjectRingRail cards={[]} />); });
  expect(tree.toJSON()).toBeNull();
});
