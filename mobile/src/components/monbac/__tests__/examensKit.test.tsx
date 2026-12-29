/** P4-R5 Examens kit: the carousels keep every door in ≤ 100pt cards, one plain meta line (no chips), one number per subject, one target. */
import React from 'react';
import { Text } from 'react-native';
import { PrepCarousel, ExamFocalCard, SubjectRingRail, EXAM_CARD } from '../ExamensKit';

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

it('the focal card shows ONE plain meta line (no chips), the level, the objectif and the ring, as ONE tap target', () => {
  const onPress = jest.fn();
  let tree: any;
  act(() => {
    tree = renderer.create(<ExamFocalCard title="Baccalauréat" meta="SES / Session 2027 / Bac dans 181 j"
      levelLabel="Niveau" levelDetail="Objectif 16" ring={{ value: 60, big: '12', unit: '/20' }}
      onPress={onPress} accessibilityLabel="Baccalauréat" />);
  });
  const t = texts(tree.root);
  expect(t).toEqual(expect.arrayContaining(['Baccalauréat', 'SES / Session 2027 / Bac dans 181 j', 'Niveau', 'Objectif 16', '12', '/20']));
  // The countdown is said once, inside the meta line; no chip row, no "hors français" orphan.
  expect(t.filter((x) => /181/.test(x))).toHaveLength(1);
  expect(tree.root.findAll((n: TestNode) => n.props.testID === 'exam-goal-chips')).toHaveLength(0);
  expect(tree.root.findAll((n: TestNode) => n.props.testID === 'exam-level-ring').length).toBeGreaterThan(0);
  const targets = pressables(tree.root, 'exam-goal-card');
  act(() => { targets[0].props.onPress(); });
  expect(onPress).toHaveBeenCalledTimes(1);
});

it('every small card is ≤ 100pt; a subject card says ONE number (the ring, in %) and its name on up to 2 lines', () => {
  expect(EXAM_CARD.h).toBeLessThanOrEqual(100);
  const onPress = jest.fn();
  let tree: any;
  act(() => {
    tree = renderer.create(<SubjectRingRail cards={[{ key: 'hg', subject: 'histoire', name: 'Histoire-Géographie', bar: 62, spoken: 'environ 62 pour cent', status: { tone: 'warn', word: '1 à travailler' }, onPress }]} />);
  });
  const t = texts(tree.root);
  expect(t).toContain('62%');
  expect(t.filter((x) => /62/.test(x))).toHaveLength(1);
  expect(t.some((x) => x.includes('≈'))).toBe(false);
  const name = tree.root.findAllByType(Text).find((n: TestNode) => n.props.children === 'Histoire-Géographie');
  expect(name.props.numberOfLines).toBe(2);
});

it('the progress rail draws nothing without measured subjects', () => {
  let tree: any;
  act(() => { tree = renderer.create(<SubjectRingRail cards={[]} />); });
  expect(tree.toJSON()).toBeNull();
});
