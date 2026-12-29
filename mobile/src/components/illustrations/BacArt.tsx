import React from 'react';
import { defineIllustration } from './base';

/** Bac: an exam paper on a second sheet, sealed with a gold check. */
const BacArt = defineIllustration('bac', 'brand', (k) => {
  const { p } = k;
  return (
    <>
    {k.rr(46, 16, 58, 78, { fill: p.mid, t: 'rotate(8 75 55)' })}
    {k.rr(28, 22, 60, 82, { hero: true })}
    {k.rr(38, 33, 28, 7, { fill: p.deep, r: 3 })}
    {k.rr(38, 48, 40, 4, { fill: p.half, r: 2 })}
    {k.rr(38, 58, 40, 4, { fill: p.half, r: 2 })}
    {k.rr(38, 68, 32, 4, { fill: p.half, r: 2 })}
    {k.rr(38, 78, 22, 4, { fill: p.half, r: 2 })}
    {k.ci(90, 90, 16, { fill: p.gold, hero: true })}
    {k.ln('M83 90L88 95L97 85', { w: 1.5 })}
    </>
  );
});

export default BacArt;
