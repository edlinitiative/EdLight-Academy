import React from 'react';
import { defineIllustration } from './base';

/** Économie: rising bars and a trend line ending in a gold arrow. */
const EconomicsArt = defineIllustration('economics', 'economics', (k) => {
  const { p } = k;
  return (
    <>
    {k.ci(94, 58, 26, { fill: p.soft })}
    {k.rr(24, 76, 20, 30, { hero: true, r: 2 })}
    {k.rr(52, 58, 20, 48, { fill: p.strong, hero: true, r: 2 })}
    {k.rr(80, 40, 20, 66, { fill: p.deep, hero: true, r: 2 })}
    {k.ln('M16 106H114', { w: 1.1 })}
    {k.ln('M22 62L44 46L64 52L96 22', { c: p.deep, w: 1.3 })}
    {k.pa('M102 16L86 20L98 32Z', { fill: p.gold, line: true })}
    </>
  );
});

export default EconomicsArt;
