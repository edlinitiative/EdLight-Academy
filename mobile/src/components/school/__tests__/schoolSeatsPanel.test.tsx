/** SchoolSeatsPanel + the unlock block (R7): the locked Mon école state. */
import React from 'react';
import { Text } from 'react-native';
import SchoolSeatsPanel, { SeatFigure, SEAT_FREE_OPACITY } from '../SchoolSeatsPanel';
import SchoolUnlockBlock from '../SchoolLockedPreview';

interface TestNode { props: Record<string, any>; findAllByType(type: unknown): TestNode[]; findAll(p: (n: TestNode) => boolean): TestNode[] }
const renderer: { create(el: React.ReactElement): { root: TestNode } } = require('react-test-renderer');
const { act }: { act(cb: () => unknown): any } = require('react-test-renderer');

jest.mock('../../../theme/theme', () => ({ ...jest.requireActual('../../../theme/theme'), useTheme: () => ({ isDark: false, colors: { border: '#ddd', muted: '#777' } }) }));
jest.mock('../../ui/ScreenHeader', () => ({ AvatarButton: () => null }));
jest.mock('../../ui/PopIn', () => ({ __esModule: true, default: ({ children }: any) => children }));
jest.mock('../../illustrations', () => ({ IllustrationTile: () => null, artFor: (k: string) => k }));
jest.mock('../../../utils/haptics', () => ({ tapLight: () => {} }));
jest.mock('../../../utils/motion', () => ({ useReduceMotion: () => true }));

const flat = (c: any): string => (Array.isArray(c) ? c.map(flat).join('') : c == null || typeof c === 'boolean' ? '' : typeof c === 'object' ? flat(c.props?.children) : String(c));
const render = (el: React.ReactElement) => { let tree: any; act(() => { tree = renderer.create(el); }); return tree.root as TestNode; };
/** Host nodes only (a composite and its host share a testID). */
const ids = (root: TestNode, id: string) => root.findAll((n) => n.props.testID === id && typeof (n as any).type === 'string');

it('one headline, the goal line, seats filled by the count, no button (the unlock block holds the action)', () => {
  const root = render(<SchoolSeatsPanel headline="2 / 5 élèves actifs" count={2} target={5} goal="pour classer l’école dans l’Arène" accessibilityLabel="2 sur 5" />);
  const texts = root.findAllByType(Text).map((n) => flat(n.props.children));
  expect(texts).toEqual(['2 / 5 élèves actifs', 'pour classer l’école dans l’Arène']);
  const headline = root.findAllByType(Text)[0];
  expect(headline.props.style).toEqual(expect.objectContaining({ fontSize: 22, color: '#F4EAD5' }));
  expect(ids(root, 'school-seat-on').length).toBe(2);
  expect(ids(root, 'school-seat').length).toBe(3);
  expect(root.findAll((n) => typeof n.props.onPress === 'function').length).toBe(0);
});

it('never more filled seats than the target', () => {
  const root = render(<SchoolSeatsPanel headline="7 / 5" count={7} target={5} goal="g" accessibilityLabel="a" />);
  expect(ids(root, 'school-seat-on').length).toBe(5);
  expect(ids(root, 'school-seat').length).toBe(0);
});

it('seats are filled glyphs, never outlines (free seats: cream at 30 %)', () => {
  const free = render(<SeatFigure on={false} />);
  const Svg = require('react-native-svg');
  const shapes = free.findAll((n) => (n as any).type === Svg.Circle || (n as any).type === Svg.Path);
  for (const sh of shapes) {
    expect(sh.props.fill).toBe('#F4EAD5');
    expect(sh.props.fillOpacity).toBe(SEAT_FREE_OPACITY);
    expect(sh.props.stroke).toBeUndefined();
  }
  expect(shapes.length).toBeGreaterThan(0);
});

it('the unlock block: one title, one line, ONE action', () => {
  const onAction = jest.fn();
  const root = render(<SchoolUnlockBlock title="Débloque la page de l’école" line="Objectif, meilleurs, stats" actionLabel="Inviter mes camarades" onAction={onAction} />);
  const all = root.findAllByType(Text).map((n) => flat(n.props.children));
  expect(all).toEqual(expect.arrayContaining(['Débloque la page de l’école', 'Objectif, meilleurs, stats', 'Inviter mes camarades']));
  const actions = root.findAll((n) => n.props.testID === 'school-unlock-action' && typeof n.props.onPress === 'function');
  expect(actions.length).toBeGreaterThan(0);
  act(() => { actions[0].props.onPress(); });
  expect(onAction).toHaveBeenCalledTimes(1);
});
