import React from 'react';
import { defineIllustration } from './base';

/** Maths (nombres, algèbre, fractions): a pie cut in quarters, the missing quarter lifted out in gold. */
const MathFractionArt = defineIllustration('mathFraction', 'math', (k) => {
  const { p } = k;
  return (
    <>
    {k.ci(58, 68, 40, { fill: p.paper, hero: true })}
    {k.pa('M58 68L58 28A40 40 0 0 1 98 68Z', { fill: p.deep, line: true })}
    {k.pa('M58 68L98 68A40 40 0 0 1 58 108Z', { fill: p.strong, line: true })}
    {k.pa('M58 68L58 108A40 40 0 0 1 18 68Z', { fill: p.mid, line: true })}
    {k.pa('M52 62L12 62A40 40 0 0 1 52 22Z', { fill: p.gold, hero: true })}
    {k.rr(102, 38, 14, 14, { fill: p.deep, line: true, r: 3 })}
    {k.ln('M100 66H116', { w: 1.2 })}
    {k.rr(102, 80, 14, 14, { line: true, r: 3 })}
    </>
  );
});

export default MathFractionArt;
