/** SchoolSeatsPanel + SchoolLockedPreview (R5): the locked Mon école state. */
import React from 'react';
import { Text } from 'react-native';
import SchoolSeatsPanel from '../SchoolSeatsPanel';
import SchoolLockedPreview, { lockedSections } from '../SchoolLockedPreview';

interface TestNode { props: Record<string, any>; findAllByType(type: unknown): TestNode[]; findAll(p: (n: TestNode) => boolean): TestNode[] }
const renderer: { create(el: React.ReactElement): { root: TestNode } } = require('react-test-renderer');
const { act }: { act(cb: () => unknown): any } = require('react-test-renderer');

jest.mock('../../../theme/theme', () => ({ ...jest.requireActual('../../../theme/theme'), useTheme: () => ({ isDark: false, colors: { border: '#ddd', muted: '#777' } }) }));
jest.mock('../../ui/ScreenHeader', () => ({ AvatarButton: () => null }));
jest.mock('../../ui/PopIn', () => ({ __esModule: true, default: ({ children }: any) => children }));
jest.mock('../../illustrations', () => ({ IllustrationTile: () => null, artFor: (k: string) => k }));

const flat = (c: any): string => (Array.isArray(c) ? c.map(flat).join('') : c == null || typeof c === 'boolean' ? '' : typeof c === 'object' ? flat(c.props?.children) : String(c));
const render = (el: React.ReactElement) => { let tree: any; act(() => { tree = renderer.create(el); }); return tree.root as TestNode; };
/** Host nodes only (a composite and its host share a testID). */
const ids = (root: TestNode, id: string) => root.findAll((n) => n.props.testID === id && typeof (n as any).type === 'string');

it('one headline, the goal line, seats filled by the count, a cream Inviter', () => {
  const onInvite = jest.fn();
  const root = render(<SchoolSeatsPanel headline="2 / 5 élèves actifs" count={2} target={5} goal="pour classer l’école dans l’Arène"
    accessibilityLabel="2 sur 5" inviteLabel="Inviter mes camarades" inviteA11y="Inviter mes camarades" onInvite={onInvite} />);
  const texts = root.findAllByType(Text).map((n) => flat(n.props.children));
  expect(texts).toEqual(['2 / 5 élèves actifs', 'pour classer l’école dans l’Arène', 'Inviter mes camarades']);
  const headline = root.findAllByType(Text)[0];
  expect(headline.props.style).toEqual(expect.objectContaining({ fontSize: 22, color: '#F4EAD5' }));
  expect(ids(root, 'school-seat-on').length).toBe(2);
  expect(ids(root, 'school-seat').length).toBe(3);
  const invite = root.findAll((n) => n.props.testID === 'school-invite' && typeof n.props.onPress === 'function')[0];
  act(() => { invite.props.onPress(); });
  expect(onInvite).toHaveBeenCalledTimes(1);
});

it('never more filled seats than the target', () => {
  const root = render(<SchoolSeatsPanel headline="7 / 5" count={7} target={5} goal="g" accessibilityLabel="a" inviteLabel="i" inviteA11y="i" onInvite={() => {}} />);
  expect(ids(root, 'school-seat-on').length).toBe(5);
  expect(ids(root, 'school-seat').length).toBe(0);
});

it('the locked preview: three titled rows, no numbers, not pressable', () => {
  const sections = lockedSections((fr) => fr);
  const root = render(<SchoolLockedPreview sections={sections} lockedLabel="verrouillé" />);
  expect(root.findAllByType(Text).map((n) => flat(n.props.children))).toEqual(['Objectif collectif', 'À l’honneur', 'Stats de l’école']);
  expect(root.findAll((n) => typeof n.props.onPress === 'function').length).toBe(0);
  expect(root.findAll((n) => n.props.accessibilityLabel === 'Objectif collectif, verrouillé').length).toBeGreaterThan(0);
});
