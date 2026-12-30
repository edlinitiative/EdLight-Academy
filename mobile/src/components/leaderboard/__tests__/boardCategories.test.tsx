/** Classements categories view (R6 item 5): cards per category, medal tiers, "Toi" highlights. */
import React from 'react';
import { Text } from 'react-native';

const renderer: any = require('react-test-renderer');
const { act }: any = require('react-test-renderer');

jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), selectionAsync: jest.fn(), notificationAsync: jest.fn(), ImpactFeedbackStyle: {}, NotificationFeedbackType: {} }));
jest.mock('../../arena/art', () => ({ Avatar: () => null, SchoolCrest: () => null }));
jest.mock('../../games/gameArt', () => ({ GameArt: () => null }));
jest.mock('../../illustrations', () => ({ IllustrationTile: () => null, artFor: (k: string) => k }));
jest.mock('../../../hooks/useBoardCategories', () => ({ useBoardCategories: () => ({ categories: [], isLoading: false }) }));
jest.mock('../../../contexts/store', () => { const s: any = { language: 'fr' }; const u: any = (sel?: any) => (sel ? sel(s) : s); return { __esModule: true, default: u }; });

import { BoardCategoriesView } from '../BoardCategories';
import type { BoardCategory } from '../../../utils/boardCategories';

const flat = (c: any): string => (Array.isArray(c) ? c.map(flat).join('') : c == null || typeof c === 'boolean' ? '' : typeof c === 'object' ? flat(c.props?.children) : String(c));
const t = (fr: string) => fr;
const row = (key: string, place: number, isMe = false, extra: any = {}) => ({ key, place, name: `N${key}`, value: 100 - place, unit: 'XP' as const, uid: key, isMe, ...extra });

const cats: BoardCategory[] = [
  { key: 'progress', tier: 'gold', rows: [row('a', 1), row('b', 2, true)], myPlace: 2, meRow: null },
  { key: 'records', tier: 'gold', rows: [row('memoire', 1, false, { gameId: 'memoire', unit: 'pts' })], myPlace: null, myCount: 0 },
  { key: 'school', tier: 'silver', label: 'Collège X', rows: [row('c', 1)], myPlace: 9, meRow: row('me', 9, true) },
];

it('draws one card per category with the "Toi" place (no tier tag), then the selected list', () => {
  let tree: any;
  act(() => { tree = renderer.create(<BoardCategoriesView categories={cats} t={t} />); });
  const ids = tree.root.findAll((n: any) => typeof n.props.testID === 'string' && n.props.testID.startsWith('board-cat-') && n.type !== Text).map((n: any) => n.props.testID);
  expect(ids).toEqual(expect.arrayContaining(['board-cat-progress', 'board-cat-records', 'board-cat-school', 'board-cat-panel-progress']));
  const texts = tree.root.findAllByType(Text).map((n: any) => flat(n.props.children));
  expect(texts).toEqual(expect.arrayContaining(['Catégories', 'Progression', 'Toi : 2e', 'Nb (toi)']));
  // R7: the "Or / Argent" tag said nothing to a student; medals live on the 1–3 discs.
  expect(texts).not.toContain('Or');
  // Select the school: its list and my row below the cut.
  const school = tree.root.find((n: any) => n.props.testID === 'board-cat-school' && n.props.onPress);
  act(() => { school.props.onPress(); });
  expect(tree.root.findAll((n: any) => n.props.testID === 'board-cat-panel-school').length).toBeGreaterThan(0);
  expect(tree.root.findAll((n: any) => n.props.testID === 'board-cat-row-me').length).toBeGreaterThan(0);
});

it('a short board I am not on shows my row and one nudge line', () => {
  let tree: any;
  const short: BoardCategory[] = [{ key: 'progress', tier: 'gold', rows: [row('a', 1)], myPlace: null, meRow: row('me', 0, true, { name: '', value: 0 }), nudge: true }];
  act(() => { tree = renderer.create(<BoardCategoriesView categories={short} t={t} />); });
  expect(tree.root.findAll((n: any) => n.props.testID === 'board-cat-nudge').length).toBeGreaterThan(0);
  const texts = tree.root.findAllByType(Text).map((n: any) => flat(n.props.children));
  expect(texts).toEqual(expect.arrayContaining(['Toi']));
});

it('renders nothing without categories', () => {
  let tree: any;
  act(() => { tree = renderer.create(<BoardCategoriesView categories={[]} t={t} />); });
  expect(tree.toJSON()).toBeNull();
});
