import React from 'react';
import { G } from 'react-native-svg';
import { defineIllustration } from './base';

/** Mode Histoire: a ladder leaning on a terracotta wall, its top rung in gold. */
const LadderArt = defineIllustration('ladder', 'history', (k) => {
  const { p } = k;
  return (
    <>
    {k.wide ? k.pa(`M${k.x0} 104H${k.x1}V${k.y1}H${k.x0}Z`, { fill: p.ground }) : null}
    {k.pa('M74 104V34Q74 26 82 26H116V104Z', { fill: p.warm })}
    {k.pa('M88 104V84A10 10 0 0 1 108 84V104Z', { fill: p.mid })}
    {k.ln('M80 46H116M80 66H116', { c: p.mid, w: 0.9 })}
    <G transform="rotate(16 56 64)">
      {k.rr(41, 36, 30, 6, { line: true, r: 2 })}
      {k.rr(41, 54, 30, 6, { line: true, r: 2 })}
      {k.rr(41, 72, 30, 6, { line: true, r: 2 })}
      {k.rr(41, 90, 30, 6, { line: true, r: 2 })}
      {k.rr(41, 18, 30, 6, { fill: p.gold, line: true, r: 2 })}
      {k.rr(34, 14, 9, 94, { fill: p.deep, hero: true, r: 3 })}
      {k.rr(69, 14, 9, 94, { fill: p.deep, hero: true, r: 3 })}
    </G>
    </>
  );
});

export default LadderArt;
