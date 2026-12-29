import React from 'react';
import { defineIllustration } from './base';

/** Annales: a stack of past papers, fanned, the top one dated by a small calendar tab. */
const AnnalesArt = defineIllustration('annales', 'brand', (k) => {
  const { p } = k;
  return (
    <>
    {k.rr(44, 16, 58, 76, { fill: p.mid, t: 'rotate(11 73 54)' })}
    {k.rr(30, 22, 58, 78, { line: true, t: 'rotate(-7 59 61)' })}
    {k.rr(36, 28, 60, 80, { hero: true })}
    {k.rr(44, 38, 24, 22, { fill: p.deep, line: true, r: 3 })}
    {k.rr(48, 47, 16, 9, { fill: p.paper, r: 2 })}
    {k.ci(50, 38, 3, { fill: p.gold, line: true })}
    {k.ci(62, 38, 3, { fill: p.gold, line: true })}
    {k.rr(74, 44, 14, 4, { fill: p.half, r: 2 })}
    {k.rr(44, 68, 44, 4, { fill: p.half, r: 2 })}
    {k.rr(44, 78, 44, 4, { fill: p.half, r: 2 })}
    {k.rr(44, 88, 28, 4, { fill: p.half, r: 2 })}
    </>
  );
});

export default AnnalesArt;
