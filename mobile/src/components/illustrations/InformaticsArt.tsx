import React from 'react';
import { defineIllustration } from './base';

/** Informatique: a laptop showing a prompt, the cursor in gold. */
const InformaticsArt = defineIllustration('informatics', 'informatics', (k) => {
  const { p } = k;
  return (
    <>
    {k.rr(28, 24, 74, 54, { fill: p.deep, hero: true, r: 6 })}
    {k.rr(35, 31, 60, 40, { r: 3 })}
    {k.ln('M45 43L53 51L45 59', { c: p.deep, w: 1.4 })}
    {k.rr(59, 55, 16, 5, { fill: p.gold, r: 2 })}
    {k.pa('M16 82H114L108 94Q106 98 100 98H30Q24 98 22 94Z', { fill: p.strong, line: true })}
    {k.rr(56, 82, 18, 4, { fill: p.deep, r: 2 })}
    </>
  );
});

export default InformaticsArt;
