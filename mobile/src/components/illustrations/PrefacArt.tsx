import React from 'react';
import { defineIllustration } from './base';

/** Préfac: the graduation cap (mortarboard), its gold tassel hanging. */
const PrefacArt = defineIllustration('prefac', 'physics', (k) => {
  const { p } = k;
  return (
    <>
    {k.pa('M38 62V84Q65 98 92 84V62L65 74Z', { fill: p.strong, line: true })}
    {k.pa('M65 28L114 50L65 72L16 50Z', { fill: p.deep, hero: true })}
    {k.ln('M65 50L100 60V82', { c: p.gold, w: 1.2 })}
    {k.ci(100, 86, 5, { fill: p.gold, line: true })}
    {k.ci(65, 50, 4, { fill: p.paper })}
    </>
  );
});

export default PrefacArt;
