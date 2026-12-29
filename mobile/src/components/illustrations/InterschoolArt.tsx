import React from 'react';
import { defineIllustration } from './base';

/** Inter-écoles: the podium, first place flagged in gold. */
const InterschoolArt = defineIllustration('interschool', 'gold', (k) => {
  const { p } = k;
  return (
    <>
    {k.rr(16, 70, 32, 36, { fill: p.mid, line: true, r: 2 })}
    {k.rr(82, 80, 32, 26, { fill: p.strong, line: true, r: 2 })}
    {k.rr(48, 52, 34, 54, { hero: true, r: 2 })}
    {k.ci(65, 72, 7, { fill: p.gold, line: true })}
    {k.ln('M65 52V24', { w: 1.2 })}
    {k.pa('M65 24L82 29L65 34Z', { fill: p.deep, line: true })}
    </>
  );
});

export default InterschoolArt;
