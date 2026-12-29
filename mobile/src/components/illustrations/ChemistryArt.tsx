import React from 'react';
import { defineIllustration } from './base';

/** Chimie: an Erlenmeyer flask, liquid and bubbles, a test tube behind. */
const ChemistryArt = defineIllustration('chemistry', 'chemistry', (k) => {
  const { p } = k;
  return (
    <>
    {k.rr(90, 26, 16, 62, { fill: p.mid, r: 8, t: 'rotate(14 98 57)' })}
    {k.pa('M54 16H76V48L100 92Q105 106 90 106H40Q25 106 30 92L54 48Z', { hero: true })}
    {k.pa('M41 72H89L100 92Q105 106 90 106H40Q25 106 30 92Z', { fill: p.strong })}
    {k.ln('M41 72H89', { c: p.deep })}
    {k.ln('M54 16H76V48L100 92Q105 106 90 106H40Q25 106 30 92L54 48Z')}
    {k.ln('M50 16H80')}
    {k.ci(58, 88, 5, { fill: p.paper, line: true })}
    {k.ci(70, 60, 4, { fill: p.paper, line: true })}
    {k.ci(64, 40, 3, { fill: p.deep })}
    </>
  );
});

export default ChemistryArt;
