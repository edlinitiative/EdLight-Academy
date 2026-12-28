import React from 'react';
type Node = { props: any };
type Tree = { root: { findByProps(p: object): Node }; unmount(): void };
const renderer: { create(el: React.ReactElement): Tree } = require('react-test-renderer');
const { act }: { act(cb: () => unknown): any } = require('react-test-renderer');
import { GameArt, GAME_ART_GRADIENTS, gameArtGradient } from '../gameArt';
import { GAMES } from '../../../data/games';
import { TRIVIA_CATEGORIES } from '../../../data/triviaData';

describe('GameArt', () => {
  it('has an identity gradient for every game, the Défi du jour and every trivia theme', () => {
    for (const g of GAMES) expect(GAME_ART_GRADIENTS[g.id]).toBeDefined();
    expect(GAME_ART_GRADIENTS.daily).toBeDefined();
    for (const c of TRIVIA_CATEGORIES) expect(GAME_ART_GRADIENTS[c.id]).toBeDefined();
    expect(gameArtGradient('unknown')).toHaveLength(2);
  });

  it('renders each icon as a decorative square of the requested size', () => {
    for (const id of [...GAMES.map((g) => g.id), ...TRIVIA_CATEGORIES.map((c) => c.id), 'daily', 'unknown']) {
      let tree!: Tree;
      act(() => { tree = renderer.create(<GameArt gameId={id} size={64} />); });
      const root = tree.root.findByProps({ testID: `game-art-${id}` });
      expect(root.props.accessibilityElementsHidden).toBe(true);
      const style = Object.assign({}, ...[root.props.style].flat(3).filter(Boolean));
      expect(style).toMatchObject({ width: 64, height: 64, borderRadius: 10 });
      act(() => tree.unmount());
    }
  });
});
