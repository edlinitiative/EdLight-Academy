import React from 'react';
import { defineIllustration } from './base';

/** La Citadelle Laferrière in terracotta stone on its mountains (Histoire d'Haïti covers). */
const CitadelArt = defineIllustration('citadel', 'history', (k) => {
  const { p } = k;
  return (
    <>
    {k.pa('M14 100L44 52L62 72L86 40L116 100Z', { fill: p.mid })}
    {k.wide ? k.pa(`M${k.x0} 98Q40 90 65 94T${k.x1} 92V${k.y1}H${k.x0}Z`, { fill: p.ground }) : null}
    {k.pa('M22 98V58H32V50H42V58H52V40H64V32H76V40H86V52L112 72V98Z', { fill: p.warm, hero: true })}
    {k.ln('M52 58H86', { w: 0.8 })}
    {k.pa('M58 98V84A7 7 0 0 1 72 84V98Z', { fill: p.deep, line: true })}
    {k.rr(30, 68, 7, 9, { fill: p.deep, r: 1 })}
    {k.rr(64, 44, 6, 8, { fill: p.deep, r: 1 })}
    {k.rr(92, 76, 7, 9, { fill: p.deep, r: 1 })}
    </>
  );
});

export default CitadelArt;
