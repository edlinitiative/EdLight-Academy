import React from 'react';
import { defineIllustration } from './base';

/** Espagnol: a desk globe on its stand. */
const SpanishArt = defineIllustration('spanish', 'languages', (k) => {
  const { p } = k;
  return (
    <>
    {k.ln('M100 28A47 47 0 0 1 40 100', { w: 1.3 })}
    {k.ci(62, 60, 34, { hero: true })}
    {k.pa('M44 40Q54 34 62 42Q58 52 48 50Q40 48 44 40ZM68 60Q80 52 88 62Q88 76 76 80Q68 78 70 70Q64 66 68 60ZM40 68Q50 66 52 76Q46 84 38 80Z', { fill: p.strong })}
    {k.ln('M62 26A14 34 0 0 1 62 94A14 34 0 0 1 62 26', { w: 0.8 })}
    {k.ln('M28 60H96', { w: 0.8 })}
    {k.ln('M62 26A34 34 0 1 0 62 94A34 34 0 1 0 62 26')}
    {k.ln('M62 96V104', { w: 1.3 })}
    {k.rr(42, 104, 40, 8, { fill: p.deep, line: true, r: 3 })}
    </>
  );
});

export default SpanishArt;
