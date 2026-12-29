import React from 'react';
import { defineIllustration } from './base';

/** Philosophie: a balance in equilibrium, its pivot in gold. */
const PhilosophyArt = defineIllustration('philosophy', 'philosophy', (k) => {
  const { p } = k;
  return (
    <>
    {k.ln('M65 32V96', { w: 1.6 })}
    {k.pa('M42 106L50 94H80L88 106Z', { fill: p.deep, hero: true })}
    {k.ln('M22 38H108', { w: 1.6 })}
    {k.ln('M30 38L18 70M30 38L42 70M100 38L88 70M100 38L112 70', { c: p.half })}
    {k.pa('M14 70H46Q44 86 30 86Q16 86 14 70Z', { fill: p.strong, hero: true })}
    {k.pa('M84 70H116Q114 86 100 86Q86 86 84 70Z', { fill: p.strong, hero: true })}
    {k.ci(65, 32, 6, { fill: p.gold, line: true })}
    </>
  );
});

export default PhilosophyArt;
