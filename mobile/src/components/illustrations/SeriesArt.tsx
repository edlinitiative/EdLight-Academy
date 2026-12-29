import React from 'react';
import { defineIllustration } from './base';

/** Séries: a stack of episodes, the front one playing, its progress in gold. */
const SeriesArt = defineIllustration('series', 'art', (k) => {
  const { p } = k;
  return (
    <>
    {k.rr(44, 18, 64, 42, { fill: p.mid })}
    {k.rr(34, 30, 68, 46, { fill: p.strong })}
    {k.rr(22, 44, 74, 54, { hero: true })}
    {k.ci(59, 68, 13, { fill: p.deep, line: true })}
    {k.pa('M55 61V75L67 68Z', { fill: p.paper })}
    {k.rr(30, 87, 58, 4, { fill: p.half, r: 2 })}
    {k.rr(30, 87, 24, 4, { fill: p.gold, r: 2 })}
    </>
  );
});

export default SeriesArt;
