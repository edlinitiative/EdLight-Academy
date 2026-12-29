import React from 'react';
import { defineIllustration } from './base';

/** Mathématiques: geometric solids, an outlined cube, a cobalt sphere and a pyramid with a gold apex. */
const MathArt = defineIllustration('math', 'math', (k) => {
  const { p } = k;
  return (
    <>
    {k.pa('M14 112V52L74 112Z', { fill: p.mid })}
    {k.ci(96, 34, 16, { fill: p.deep, hero: true })}
    {k.ci(91, 29, 4, { fill: p.half })}
    {k.pa('M84 104L100 66L116 98Z', { fill: p.strong, hero: true })}
    {k.ln('M100 66L97 102', { w: 0.9 })}
    {k.pa('M22 58L50 44L78 58V90L50 104L22 90Z', { hero: true })}
    {k.pa('M22 58L50 72V104L22 90Z', { fill: p.strong })}
    {k.pa('M50 72L78 58V90L50 104Z', { fill: p.mid })}
    {k.ln('M22 58L50 44L78 58V90L50 104L22 90ZM22 58L50 72L78 58M50 72V104')}
    {k.ci(100, 66, 4, { fill: p.gold, line: true })}
    </>
  );
});

export default MathArt;
