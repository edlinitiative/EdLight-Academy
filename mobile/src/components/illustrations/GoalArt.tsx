import React from 'react';
import { defineIllustration } from './base';

/** Objectif collectif: a shared progress bar, three marks riding it, a gold flag at the finish. */
const GoalArt = defineIllustration('goal', 'forest', (k) => {
  const { p } = k;
  return (
    <>
    {k.pa(`M${k.x0} 104Q65 92 ${k.x1} 104V${k.y1}H${k.x0}Z`, { fill: p.ground })}
    {k.rr(14, 58, 82, 22, { hero: true, r: 11 })}
    {k.rr(14, 58, 58, 22, { fill: p.deep, line: true, r: 11 })}
    {k.ci(28, 69, 4, { fill: p.paper })}
    {k.ci(42, 69, 4, { fill: p.paper })}
    {k.ci(56, 69, 4, { fill: p.paper })}
    {k.ln('M104 100V24', { w: 1.3 })}
    {k.pa('M104 24H116V44H104Z', { fill: p.gold, line: true })}
    {k.rr(96, 98, 16, 6, { fill: p.deep, line: true, r: 2 })}
    </>
  );
});

export default GoalArt;
