import React from 'react';
import { defineIllustration } from './base';

/** Arène: the gold trophy with its star on a dark plinth. */
const ArenaArt = defineIllustration('arena', 'gold', (k) => {
  const { p } = k;
  return (
    <>
    {k.ln('M38 30H24V40Q24 58 42 60M92 30H106V40Q106 58 88 60', { w: 2 })}
    {k.pa('M38 20H92V52Q92 76 65 80Q38 76 38 52Z', { fill: p.gold, hero: true })}
    {k.pa('M65 33L68.2 41.6L77.4 42L70.2 47.7L72.6 56.5L65 51.5L57.4 56.5L59.8 47.7L52.6 42L61.8 41.6Z', { fill: p.paper, line: true })}
    {k.rr(59, 80, 12, 12, { fill: p.deep, line: true, r: 1 })}
    {k.rr(40, 92, 50, 14, { fill: p.deep, hero: true, r: 3 })}
    {k.rr(54, 97, 22, 4, { fill: p.gold, r: 2 })}
    </>
  );
});

export default ArenaArt;
