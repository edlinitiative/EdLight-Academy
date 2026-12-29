import React from 'react';
import { defineIllustration } from './base';

/** Maths (fonctions, dérivées, limites): a curve on axes over graph paper, the tangent point in gold. */
const MathCurveArt = defineIllustration('mathCurve', 'math', (k) => {
  const { p } = k;
  return (
    <>
    {k.rr(18, 22, 94, 84, { hero: true, r: 6 })}
    {k.ln('M18 50H112M18 78H112M48 22V106M80 22V106', { c: p.ring, w: 0.8 })}
    {k.pa('M32 94Q58 94 72 66L72 94Z', { fill: p.soft })}
    {k.ln('M30 94H104M30 94V32', { w: 1.1 })}
    {k.ln('M32 94Q58 94 72 66T102 34', { c: p.deep, w: 1.9 })}
    {k.ln('M52 92L96 40', { c: p.strong, w: 1, dash: true })}
    {k.ci(72, 66, 6, { fill: p.gold, line: true })}
    </>
  );
});

export default MathCurveArt;
