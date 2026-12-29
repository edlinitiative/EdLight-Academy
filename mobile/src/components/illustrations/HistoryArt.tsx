import React from 'react';
import { defineIllustration } from './base';

/** Histoire-Géo: a folded map in terracotta and paper, a dashed route to a pin. */
const HistoryArt = defineIllustration('history', 'history', (k) => {
  const { p } = k;
  return (
    <>
    {k.pa('M16 34L46 24L80 34L112 24V96L80 106L46 96L16 106Z', { hero: true })}
    {k.pa('M16 34L46 24V96L16 106Z', { fill: p.warm })}
    {k.pa('M80 34L112 24V96L80 106Z', { fill: p.warm })}
    {k.ln('M16 34L46 24L80 34L112 24V96L80 106L46 96L16 106Z')}
    {k.ln('M46 24V96M80 34V106')}
    {k.ln('M26 88C38 74 50 88 62 72S84 60 94 52', { c: p.deep, w: 1.1, dash: true })}
    {k.pa('M96 60C88 50 86 46 86 42A10 10 0 0 1 106 42C106 46 104 50 96 60Z', { fill: p.deep, line: true })}
    {k.ci(96, 42, 4, { fill: p.gold })}
    </>
  );
});

export default HistoryArt;
