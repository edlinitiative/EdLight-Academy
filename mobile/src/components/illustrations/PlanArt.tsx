import React from 'react';
import { defineIllustration } from './base';

/** Plan de révision: a calendar page, one day marked in gold. */
const PlanArt = defineIllustration('plan', 'informatics', (k) => {
  const { p } = k;
  return (
    <>
    {k.rr(22, 28, 86, 76, { hero: true })}
    {k.pa('M22 46V34Q22 28 28 28H102Q108 28 108 34V46Z', { fill: p.deep, line: true })}
    {k.ln('M44 20V34M86 20V34', { w: 1.6 })}
    {k.rr(32, 54, 12, 10, { fill: p.mid, r: 2 })}
    {k.rr(50, 54, 12, 10, { fill: p.mid, r: 2 })}
    {k.rr(68, 54, 12, 10, { fill: p.mid, r: 2 })}
    {k.rr(86, 54, 12, 10, { fill: p.mid, r: 2 })}
    {k.rr(32, 70, 12, 10, { fill: p.mid, r: 2 })}
    {k.rr(50, 70, 12, 10, { fill: p.mid, r: 2 })}
    {k.rr(68, 70, 12, 10, { fill: p.gold, line: true, r: 2 })}
    {k.rr(86, 70, 12, 10, { fill: p.mid, r: 2 })}
    {k.rr(32, 86, 12, 10, { fill: p.mid, r: 2 })}
    {k.rr(50, 86, 12, 10, { fill: p.mid, r: 2 })}
    </>
  );
});

export default PlanArt;
