/** SchoolHero (R4): the forest header of Mon école: name, meta, rank chip, crest. */
import React from 'react';
import { Text } from 'react-native';
import SchoolHero from '../SchoolHero';

interface TestNode { props: Record<string, any>; findAllByType(type: unknown): TestNode[]; findAll(p: (n: TestNode) => boolean): TestNode[] }
const renderer: { create(el: React.ReactElement): { root: TestNode } } = require('react-test-renderer');
const { act }: { act(cb: () => unknown): any } = require('react-test-renderer');

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 59, bottom: 34, left: 0, right: 0 }) }));
jest.mock('../../ui/ScreenHeader', () => ({ AvatarButton: () => null }));

const flat = (c: any): string => (Array.isArray(c) ? c.map(flat).join('') : c == null || typeof c === 'boolean' ? '' : typeof c === 'object' ? flat(c.props?.children) : String(c));
const render = (el: React.ReactElement) => { let tree: any; act(() => { tree = renderer.create(el); }); return tree.root as TestNode; };
const byId = (root: TestNode, id: string) => root.findAll((n) => n.props.testID === id);

it('shows the name, the meta and the rank chip with its place', () => {
  const root = render(<SchoolHero title="École Exemple" meta="Jacmel / NS IV" chip={{ strong: '3e', rest: ' sur 31' }} monogram="ÉE" />);
  const texts = root.findAllByType(Text).map((n) => flat(n.props.children));
  expect(texts).toEqual(expect.arrayContaining(['École Exemple', 'Jacmel / NS IV', 'ÉE']));
  expect(byId(root, 'school-rank-chip')[0].props.accessibilityLabel).toBe('3e sur 31');
});

it('says "Pas encore classée" when unranked and draws the glyph when there is no school', () => {
  const root = render(<SchoolHero title="Ajoute ton école" chip={{ rest: 'Pas encore classée' }} monogram={null} />);
  expect(byId(root, 'school-rank-chip')[0].props.accessibilityLabel).toBe('Pas encore classée');
  expect(byId(root, 'school-house-glyph').length).toBeGreaterThan(0);
});

it('has a back button only when pushed', () => {
  const onBack = jest.fn();
  const root = render(<SchoolHero title="X" monogram="X" onBack={onBack} backLabel="Retour à Accueil" />);
  const back = root.findAll((n) => n.props.accessibilityLabel === 'Retour à Accueil' && typeof n.props.onPress === 'function')[0];
  act(() => { back.props.onPress(); });
  expect(onBack).toHaveBeenCalledTimes(1);
  expect(render(<SchoolHero title="X" monogram="X" />).findAll((n) => n.props.accessibilityLabel === 'Retour à Accueil').length).toBe(0);
});
