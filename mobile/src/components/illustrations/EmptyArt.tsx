import React from 'react';
import { defineIllustration } from './base';

/** Empty state: an open, empty box (dark inside, mid-tone body: reads on the dark tile). */
const EmptyArt = defineIllustration('empty', 'philosophy', (k) => {
  const { p } = k;
  return (
    <>
    {k.pa('M40 44L18 50L30 58Z', { line: true })}
    {k.pa('M90 44L112 50L100 58Z', { line: true })}
    {k.pa('M30 58L40 44H90L100 58Z', { fill: p.deep, line: true })}
    {k.rr(30, 58, 70, 48, { fill: p.half, hero: true, r: 2 })}
    {k.rr(53, 73, 24, 9, { fill: p.paper, line: true, r: 3 })}
    </>
  );
});

export default EmptyArt;
