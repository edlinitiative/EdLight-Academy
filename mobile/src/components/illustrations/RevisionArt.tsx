import React from 'react';
import { defineIllustration } from './base';

/** Révision: a flash card flipped over, its dark back and its lined front, an arc arrow arching from one to the other. */
const RevisionArt = defineIllustration('revision', 'languages', (k) => {
  const { p } = k;
  return (
    <>
    {k.rr(16, 48, 48, 62, { fill: p.deep, hero: true, t: 'rotate(-10 40 79)' })}
    {k.rr(28, 72, 24, 9, { fill: p.gold, line: true, r: 3, t: 'rotate(-10 40 79)' })}
    {k.rr(64, 44, 48, 62, { hero: true, t: 'rotate(8 88 75)' })}
    {k.rr(72, 60, 30, 5, { fill: p.half, r: 2, t: 'rotate(8 88 75)' })}
    {k.rr(72, 72, 22, 5, { fill: p.half, r: 2, t: 'rotate(8 88 75)' })}
    {k.rr(72, 84, 28, 5, { fill: p.half, r: 2, t: 'rotate(8 88 75)' })}
    {k.ln('M36 38Q60 10 86 30', { c: p.deep, w: 1.5 })}
    {k.pa('M93 36L82 34L89 25Z', { fill: p.deep, line: true })}
    </>
  );
});

export default RevisionArt;
