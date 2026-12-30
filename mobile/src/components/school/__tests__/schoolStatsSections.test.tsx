/** SchoolStatsSections: the Mon école sections from the public aggregate, each only with data. */
import React from 'react';
import { Text } from 'react-native';
import SchoolStatsSections from '../SchoolStatsSections';
import type { SchoolStatsView } from '../../../utils/schoolStatsView';

interface TestNode { props: Record<string, any>; findAllByType(type: unknown): TestNode[]; findAll(p: (n: TestNode) => boolean): TestNode[] }
const renderer: { create(el: React.ReactElement): { root: TestNode; toJSON(): unknown } } = require('react-test-renderer');
const { act }: { act(cb: () => unknown): any } = require('react-test-renderer');

jest.mock('../../../theme/theme', () => ({ ...jest.requireActual('../../../theme/theme'), useTheme: () => ({ isDark: false, colors: { border: '#ddd', muted: '#777', ink: '#111', azure: '#05f', faint: '#999' } }) }));
jest.mock('../../illustrations', () => ({ IllustrationTile: () => null, SubjectTile: () => null, artFor: (k: string) => k }));
jest.mock('../../games/gameArt', () => ({ GameArt: () => null }));
jest.mock('../../ui/Avatar', () => ({ __esModule: true, default: () => null }));
jest.mock('../../leaderboard/BoardCategories', () => ({ PlaceDisc: ({ place }: any) => { const { Text: T } = require('react-native'); return <T>{`#${place}`}</T>; } }));
jest.mock('../../ui/SectionTitle', () => ({ __esModule: true, default: ({ title }: any) => { const { Text: T } = require('react-native'); return <T testID="section">{title}</T>; } }));
jest.mock('../../arena/art', () => ({ SchoolCrest: () => null }));
jest.mock('../../../data/games', () => ({ GAMES: [] }));
jest.mock('../../../utils/haptics', () => ({ tapLight: () => {} }));
jest.mock('../../ui/ScreenHeader', () => ({ __esModule: true, default: () => null, AvatarButton: () => null }));
jest.mock('../SchoolHero', () => ({ SCHOOL_FOREST: { house: '#4A8370' } }));

const flat = (c: any): string => (Array.isArray(c) ? c.map(flat).join('') : c == null || typeof c === 'boolean' ? '' : typeof c === 'object' ? flat(c.props?.children) : String(c));
const render = (el: React.ReactElement) => { let tree: any; act(() => { tree = renderer.create(el); }); return tree.root as TestNode; };
const t = (fr: string) => fr;
const sections = (root: TestNode) => root.findAll((n) => n.props.testID === 'section' && typeof (n as any).type === 'string').map((n) => flat(n.props.children));
const texts = (root: TestNode) => root.findAllByType(Text).map((n) => flat(n.props.children));

const full: SchoolStatsView = {
  active: 12,
  xp: null,
  period: null,
  subjects: [{ key: 'MATH', label: 'Mathématiques', subjectName: 'Mathématiques', n: 9 }],
  games: [{ key: 'mots', gameId: 'mots', label: 'Mots', n: 6 }],
  classes: [{ key: 'NS1', label: 'NS I', n: 5 }, { key: 'NS4', label: 'NS IV', n: 10 }],
  bacPrep: 10,
  tournaments: [{ key: 't1', label: 'Coupe Delmas', n: 6 }],
  top: [
    { tag: 'a', alias: 'Moi M.', xpWeek: 1200, records: 2, streak: 4, place: 1, mine: true },
    { tag: 'b', alias: 'Bê B.', xpWeek: 200, records: 0, streak: 0, place: 2, mine: false },
  ],
  meListed: true,
  region: { department: 'Ouest', rank: 2, of: 9, active: 40 },
};

it('merges, folds and grids: no duplicate people, no one-row sections, Bac not repeated beside the NS IV bar', () => {
  const honours = [
    { kind: 'champion', alias: 'Moi M.', label: 'Champion', value: '1 200 XP', art: 'medal' as any },
    { kind: 'regular', alias: 'Cé C.', label: 'Régularité', value: '6 j sur 7', art: 'streak' as any },
  ];
  const root = render(<SchoolStatsSections view={{ ...full, xp: 4200, period: { start: '2026-12-21', end: '2026-12-27' } }} honours={honours} onHideMe={() => {}} t={t} />);
  expect(sections(root)).toEqual(['Les meilleurs de l’école', 'En bref', 'Par classe', 'Aussi à l’école']);
  const all = texts(root);
  // Moi M. once (honour as meta), Cé C. appended once.
  expect(all.filter((x) => x.startsWith('Moi M.')).length).toBe(1);
  expect(all).toEqual(expect.arrayContaining(['Moi M. (toi)', 'Champion / 2 records', 'Cé C.', 'Régularité / 6 j sur 7', 'Bê B.']));
  // En bref: actifs, XP, region, the one tournament (Bac skipped: the NS IV bar says it).
  expect(all).toEqual(expect.arrayContaining(['12', 'élèves actifs', '4 200', 'XP gagnés', '2e / 9', 'dans le département Ouest', '6', 'au tournoi Coupe Delmas']));
  expect(all).not.toContain('préparent le Bac');
  // One-row subjects and games fold into "Aussi".
  expect(all).toEqual(expect.arrayContaining(['Mathématiques', '9 élèves', 'Mots', '6 joueurs']));
});

it('En bref carries the period; Bac is a cell when there is no NS IV bar', () => {
  const root = render(<SchoolStatsSections view={{ ...full, classes: [{ key: 'NS4', label: 'NS IV', n: 10 }], period: { start: '2026-12-21', end: '2026-12-27' }, xp: null }} t={t} />);
  const title = root.findAll((n) => n.props.testID === 'school-brief-title' && n.props.note !== undefined)[0];
  expect(title.props.note).toBe('Semaine du 21 au 27 déc.');
  expect(texts(root)).toContain('préparent le Bac');
});

it('"Me masquer" only when the viewer is listed, and it calls back', () => {
  const onHideMe = jest.fn();
  const root = render(<SchoolStatsSections view={full} onHideMe={onHideMe} t={t} />);
  const btn = root.findAll((n) => n.props.testID === 'school-top-hide' && typeof n.props.onPress === 'function')[0];
  act(() => { btn.props.onPress(); });
  expect(onHideMe).toHaveBeenCalledTimes(1);
  const other = render(<SchoolStatsSections view={{ ...full, meListed: false, top: full.top.map((s) => ({ ...s, mine: false })) }} onHideMe={onHideMe} t={t} />);
  expect(texts(other)).not.toContain('Me masquer');
});

it('hides sections without data, and renders nothing without a view', () => {
  const root = render(<SchoolStatsSections view={{ ...full, subjects: [], games: [], classes: [], bacPrep: null, tournaments: [], top: [], meListed: false, region: null }} t={t} />);
  expect(sections(root)).toEqual([]); // a lone "actifs" cell is not a grid
  const none = renderer.create(<SchoolStatsSections view={null} t={t} />);
  expect(none.toJSON()).toBeNull();
});
