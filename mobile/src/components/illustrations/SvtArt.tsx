import React from 'react';
import { defineIllustration } from './base';

/** SVT: a botanical sprig, one big leaf with its veins and two small ones. */
const SvtArt = defineIllustration('svt', 'svt', (k) => {
  const { p } = k;
  return (
    <>
    {k.pa('M58 100C32 98 18 78 22 58C46 60 60 78 58 100Z', { fill: p.mid })}
    {k.pa('M60 106C40 80 44 40 96 20C108 60 94 94 60 106Z', { fill: p.strong, hero: true })}
    {k.ln('M58 108C70 78 80 52 96 20', { w: 1.1 })}
    {k.ln('M68 84L56 70M74 70L64 54M80 56L72 42M70 82L86 74M76 66L94 56')}
    {k.pa('M72 98C88 102 104 94 112 80C96 74 80 80 72 98Z', { fill: p.paper, line: true })}
    {k.ln('M74 96L104 82', { c: p.deep })}
    </>
  );
});

export default SvtArt;
