/** SchoolHero (R4): the forest header of Mon école: name, meta + place as text, crest. */
import React from 'react';
import { Text } from 'react-native';
import SchoolHero from '../SchoolHero';

interface TestNode { props: Record<string, any>; findAllByType(type: unknown): TestNode[]; findAll(p: (n: TestNode) => boolean): TestNode[] }
const renderer: { create(el: React.ReactElement): { root: TestNode } } = require('react-test-renderer');
const { act }: { act(cb: () => unknown): any } = require('react-test-renderer');

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 59, bottom: 34, left: 0, right: 0 }) }));
jest.mock('../../ui/ScreenHeader', () => ({ AvatarButton: () => null }));
jest.mock('../../../theme/theme', () => ({ ...jest.requireActual('../../../theme/theme'), useTheme: () => ({ isDark: false, colors: {} }) }));

const flat = (c: any): string => (Array.isArray(c) ? c.map(flat).join('') : c == null || typeof c === 'boolean' ? '' : typeof c === 'object' ? flat(c.props?.children) : String(c));
const render = (el: React.ReactElement) => { let tree: any; act(() => { tree = renderer.create(el); }); return tree.root as TestNode; };
const byId = (root: TestNode, id: string) => root.findAll((n) => n.props.testID === id);

it('shows the name, then the meta and the place as plain text (gold when ranked, no chip)', () => {
  const root = render(<SchoolHero title="École Exemple" meta="Jacmel / NS IV" place={{ text: '3e sur 31', ranked: true }} monogram="ÉE" />);
  const texts = root.findAllByType(Text).map((n) => flat(n.props.children));
  expect(texts).toEqual(expect.arrayContaining(['École Exemple', 'Jacmel / NS IV / 3e sur 31', 'ÉE']));
  expect(byId(root, 'school-hero-meta')[0].props.accessibilityLabel).toBe('Jacmel / NS IV, 3e sur 31');
  expect(byId(root, 'school-place')[0].props.style).toEqual(expect.objectContaining({ color: '#E5B450' }));
  expect(byId(root, 'school-rank-chip').length).toBe(0);
});

it('says "Pas encore classée" in the muted meta colour when unranked, and draws the glyph when there is no school', () => {
  const root = render(<SchoolHero title="Ajoute ton école" place={{ text: 'Pas encore classée', ranked: false }} monogram={null} />);
  expect(flat(byId(root, 'school-place')[0].props.children)).toBe('Pas encore classée');
  expect(byId(root, 'school-place')[0].props.style).toBeUndefined();
  expect(byId(root, 'school-house-glyph').length).toBeGreaterThan(0);
});

it('type on the scale: monogram 17, long name 22/28', () => {
  const root = render(<SchoolHero title="Collège Saint-Louis de Gonzague" monogram="CSL" />);
  const style = (n: TestNode) => [].concat(n.props.style).reduce((a: any, b: any) => ({ ...a, ...b }), {});
  const all = root.findAllByType(Text);
  expect(style(all.find((n) => flat(n.props.children) === 'CSL')!).fontSize).toBe(17);
  const title = style(all.find((n) => flat(n.props.children) === 'Collège Saint-Louis de Gonzague')!);
  expect([title.fontSize, title.lineHeight]).toEqual([22, 28]);
});

it('has a back button only when pushed', () => {
  const onBack = jest.fn();
  const root = render(<SchoolHero title="X" monogram="X" onBack={onBack} backLabel="Retour à Accueil" />);
  const back = root.findAll((n) => n.props.accessibilityLabel === 'Retour à Accueil' && typeof n.props.onPress === 'function')[0];
  act(() => { back.props.onPress(); });
  expect(onBack).toHaveBeenCalledTimes(1);
  expect(render(<SchoolHero title="X" monogram="X" />).findAll((n) => n.props.accessibilityLabel === 'Retour à Accueil').length).toBe(0);
});

it('R5 art: the flag stays ≥ 12pt clear of the avatar; the wall reads against the ground (≥ 1.8:1)', () => {
  const { heroArtGeometry, SCHOOL_FOREST } = require('../SchoolHero');
  for (const w of [320, 375, 393, 430]) {
    const g = heroArtGeometry(w);
    expect(g.avatarLeft - g.flagRight).toBeGreaterThanOrEqual(12);
  }
  const lum = (hex: string) => {
    const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const ratio = (a: string, b: string) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  for (const behind of [SCHOOL_FOREST.ground, SCHOOL_FOREST.sun, SCHOOL_FOREST.far]) expect(ratio(SCHOOL_FOREST.house, behind)).toBeGreaterThanOrEqual(1.8);
});

it('R6: a short name (CODOSA) stays on one line and widens the crest instead of wrapping', () => {
  const root = render(<SchoolHero title="Collège Dominique Savio" monogram="CODOSA" />);
  const text = byId(root, 'school-crest-text')[0];
  expect(text.props.numberOfLines).toBe(1);
  expect(text.props.style.fontSize).toBe(14);
  const crest = byId(root, 'school-crest')[0];
  expect(crest.props.style.minWidth).toBe(44);
  expect(crest.props.style.width).toBeUndefined();
  expect(crest.props.style.paddingHorizontal).toBe(10);
});
