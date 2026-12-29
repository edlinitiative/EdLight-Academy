import React from 'react';
import { defineIllustration } from './base';

/** Mon école: the schoolhouse with its terracotta roof among sage hills, a palm beside it. */
const SchoolArt = defineIllustration('school', 'forest', (k) => {
  const { p } = k;
  return (
    <>
    {k.wide ? k.pa(`M${k.x0} 96Q30 78 60 88T${k.x1} 80V${k.y1}H${k.x0}Z`, { fill: p.ground }) : null}
    {k.wide ? k.pa(`M${k.x0} 104H${k.x1}V${k.y1}H${k.x0}Z`, { fill: p.ground }) : null}
    {k.ln('M28 104Q32 82 26 60', { c: p.deep, w: 1.8 })}
    {k.pa('M26 60Q14 52 15 66Q19 58 26 60ZM26 60Q24 44 36 46Q28 52 26 60ZM26 60Q38 52 42 64Q34 58 26 60Z', { fill: p.deep })}
    {k.rr(46, 60, 62, 44, { hero: true, r: 2 })}
    {k.pa('M40 62L77 34L114 62Z', { fill: p.warm, line: true })}
    {k.pa('M70 104V85A7 7 0 0 1 84 85V104Z', { fill: p.deep, line: true })}
    {k.rr(52, 70, 12, 12, { fill: p.strong, line: true, r: 1 })}
    {k.rr(90, 70, 12, 12, { fill: p.strong, line: true, r: 1 })}
    {k.ln('M77 34V18', { w: 1.1 })}
    {k.pa('M77 18L90 22L77 26Z', { fill: p.gold, line: true })}
    </>
  );
});

export default SchoolArt;
