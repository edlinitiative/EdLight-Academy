import React from 'react';
import { defineIllustration } from './base';

/** Défi / Mode Histoire: a snow-capped peak, a gold flag on the summit. */
const MountainArt = defineIllustration('mountain', 'chemistry', (k) => {
  const { p } = k;
  return (
    <>
    {k.pa('M60 104L88 58L116 104Z', { fill: p.mid })}
    {k.wide ? k.pa(`M${k.x0} 104H${k.x1}V${k.y1}H${k.x0}Z`, { fill: p.ground }) : null}
    {k.pa('M14 104L56 34L78 66L88 54L110 104Z', { fill: p.strong, hero: true })}
    {k.pa('M56 34L67 52L61 49L55 56L50 51L45 54Z', { line: true })}
    {k.ln('M28 100Q46 86 42 74T54 52', { c: p.deep, dash: true })}
    {k.ln('M56 34V14', { w: 1.2 })}
    {k.pa('M56 14L71 19L56 24Z', { fill: p.gold, line: true })}
    </>
  );
});

export default MountainArt;
