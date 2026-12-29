import React from 'react';
import { defineIllustration } from './base';

/** Filière / orientation: a signpost, two boards pointing two different ways. */
const SignpostArt = defineIllustration('signpost', 'physics', (k) => {
  const { p } = k;
  return (
    <>
    {k.wide ? k.pa(`M${k.x0} 104Q65 96 ${k.x1} 104V${k.y1}H${k.x0}Z`, { fill: p.ground }) : null}
    {k.rr(60, 24, 10, 82, { fill: p.deep, line: true, r: 2 })}
    {k.pa('M24 32H92L106 43L92 54H24Z', { hero: true })}
    {k.rr(34, 41, 40, 5, { fill: p.half, r: 2 })}
    {k.pa('M106 62H38L24 73L38 84H106Z', { fill: p.strong, hero: true })}
    {k.rr(48, 71, 44, 5, { fill: p.paper, r: 2 })}
    {k.ci(65, 22, 6, { fill: p.gold, line: true })}
    </>
  );
});

export default SignpostArt;
