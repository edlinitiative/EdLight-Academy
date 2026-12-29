import React from 'react';
import { defineIllustration } from './base';

/** Autres examens: every class and exam, a grid of four papers, one picked in gold. */
const AllExamsArt = defineIllustration('allExams', 'general', (k) => {
  const { p } = k;
  return (
    <>
    {k.rr(22, 22, 38, 38, { hero: true })}
    {k.rr(31, 32, 20, 4, { fill: p.half, r: 2 })}
    {k.rr(31, 42, 14, 4, { fill: p.half, r: 2 })}
    {k.rr(70, 22, 38, 38, { fill: p.mid, line: true })}
    {k.rr(22, 70, 38, 38, { fill: p.mid, line: true })}
    {k.rr(70, 70, 38, 38, { fill: p.gold, hero: true })}
    {k.ln('M80 89L86 95L98 82', { c: p.deep, w: 1.6 })}
    </>
  );
});

export default AllExamsArt;
