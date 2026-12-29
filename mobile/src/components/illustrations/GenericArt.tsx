import React from 'react';
import { defineIllustration } from './base';

/** Any other subject: an open book, its two pages lined, on a solid cover. */
const GenericArt = defineIllustration('generic', 'general', (k) => {
  const { p } = k;
  return (
    <>
    {k.pa('M14 40V100Q42 96 65 106Q88 96 116 100V40Z', { fill: p.deep, line: true })}
    {k.pa('M65 38Q44 26 20 30V92Q44 88 65 98Z', { hero: true })}
    {k.pa('M65 38Q86 26 110 30V92Q86 88 65 98Z', { hero: true })}
    {k.ln('M65 38V98')}
    {k.ln('M30 46Q44 42 56 48M30 58Q44 54 56 60M30 70Q44 66 56 72', { c: p.half, w: 0.9 })}
    {k.ln('M74 48Q86 42 100 46M74 60Q86 54 100 58', { c: p.half, w: 0.9 })}
    {k.rr(76, 68, 22, 12, { fill: p.gold, line: true, r: 2 })}
    </>
  );
});

export default GenericArt;
