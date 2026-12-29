import React from 'react';
import { defineIllustration } from './base';

/** Histoire-Géo: a folded map in sand tones (three different panels, never a flag), a dashed route to one terracotta pin. */
const HistoryArt = defineIllustration('history', 'history', (k) => {
  const { p } = k;
  return (
    <>
    {k.pa('M16 34L46 24L80 34L112 24V96L80 106L46 96L16 106Z', { hero: true })}
    {k.pa('M16 34L46 24V96L16 106Z', { fill: p.soft })}
    {k.pa('M80 34L112 24V96L80 106Z', { fill: p.mid })}
    {k.ln('M16 34L46 24L80 34L112 24V96L80 106L46 96L16 106Z')}
    {k.ln('M46 24V96M80 34V106')}
    {k.ln('M24 92C36 78 48 90 60 76S80 64 90 58', { c: p.deep, w: 1.1, dash: true })}
    {k.pa('M96 64C88 54 86 50 86 46A10 10 0 0 1 106 46C106 50 104 54 96 64Z', { fill: p.warm, line: true })}
    {k.ci(96, 46, 4, { fill: p.paper, line: true })}
    </>
  );
});

export default HistoryArt;
