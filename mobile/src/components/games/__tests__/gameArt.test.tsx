import React from 'react';
type Node = { props: any; findAll(p: (n: Node) => boolean): Node[] };
type Tree = { root: Node & { findByProps(p: object): Node }; unmount(): void };
const renderer: { create(el: React.ReactElement): Tree } = require('react-test-renderer');
const { act }: { act(cb: () => unknown): any } = require('react-test-renderer');
import { GameArt, GAME_ART, gameArtSpec } from '../gameArt';
import { GAME_MOTIFS } from '../../illustrations/GameArts';
import { illustrationPalette } from '../../illustrations/palette';
import { GAMES } from '../../../data/games';
import { TRIVIA_CATEGORIES } from '../../../data/triviaData';

const ARENA = ['arena-quick', 'arena-duel', 'arena-room', 'arena-story', 'arena-school', 'arena-activity', 'arena-champ', 'arena-live'];

describe('GameArt', () => {
  it('has a motif for every game, the Défi du jour, every trivia theme and every Arène mode', () => {
    for (const g of GAMES) expect(GAME_ART[g.id]).toBeDefined();
    expect(GAME_ART.daily).toBeDefined();
    for (const c of TRIVIA_CATEGORIES) expect(GAME_ART[c.id]).toBeDefined();
    for (const id of ARENA) expect(GAME_ART[id]).toBeDefined();
    expect(gameArtSpec('unknown').art).toBe('generic');
  });

  it('gives the games of the Jeux grid, and the Arène modes, distinct motifs and accents', () => {
    const games = [...GAMES.map((g) => g.id), 'daily'];
    for (const ids of [games, ARENA]) {
      expect(new Set(ids.map((id) => GAME_ART[id].art)).size).toBe(ids.length);
    }
    expect(new Set(games.map((id) => illustrationPalette(GAME_ART[id].tone, 'light').deep)).size).toBe(games.length);
  });

  it('renders each cover flat, on its pastel tile, at the requested size', () => {
    for (const id of [...Object.keys(GAME_ART), 'unknown']) {
      let tree!: Tree;
      act(() => { tree = renderer.create(<GameArt gameId={id} size={64} />); });
      const root = tree.root.findByProps({ testID: `game-art-${id}` });
      expect(root.props.accessibilityElementsHidden).toBe(true);
      const style = Object.assign({}, ...[root.props.style].flat(3).filter(Boolean));
      expect(style).toMatchObject({ width: 64, height: 64, borderRadius: 10, backgroundColor: illustrationPalette(gameArtSpec(id).tone, 'light').tile });
      // Flat: no gradients anywhere in the drawing.
      expect(tree.root.findAll((n) => typeof n.props.fill === 'string' && n.props.fill.startsWith('url('))).toHaveLength(0);
      act(() => tree.unmount());
    }
  });

  it.each(Object.keys(GAME_MOTIFS))('motif %s draws only its palette', (name) => {
    const Art = (GAME_MOTIFS as Record<string, any>)[name];
    let tree!: Tree;
    act(() => { tree = renderer.create(<Art size={64} />); });
    const allowed = new Set(Object.values(illustrationPalette(Art.defaultTone, 'light')).map((v) => String(v).toUpperCase()));
    const used = new Set<string>();
    for (const n of tree.root.findAll(() => true)) for (const k of ['fill', 'stroke']) {
      const v = n.props[k];
      if (typeof v === 'string' && v !== 'none') used.add(v.toUpperCase());
    }
    expect(used.size).toBeGreaterThanOrEqual(2);
    for (const c of used) expect(allowed.has(c)).toBe(true);
    act(() => tree.unmount());
  });
});
