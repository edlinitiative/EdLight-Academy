import React from 'react';
import { defineIllustration } from './base';

/** Bac blanc / examen blanc: an exam paper against the clock, a small stopwatch on its corner. */
const TimedPaperArt = defineIllustration('timedPaper', 'french', (k) => {
  const { p } = k;
  return (
    <>
    {k.rr(38, 16, 60, 80, { fill: p.mid, t: 'rotate(7 68 56)' })}
    {k.rr(24, 22, 62, 84, { hero: true })}
    {k.rr(34, 36, 30, 5, { fill: p.deep, r: 2 })}
    {k.rr(34, 50, 42, 4, { fill: p.half, r: 2 })}
    {k.rr(34, 61, 42, 4, { fill: p.half, r: 2 })}
    {k.rr(34, 72, 26, 4, { fill: p.half, r: 2 })}
    {k.rr(85, 62, 10, 7, { fill: p.deep, line: true, r: 2 })}
    {k.ci(90, 88, 24, { hero: true })}
    {k.pa('M90 88V68A20 20 0 0 1 109 81.8Z', { fill: p.strong })}
    {k.ln('M90 88L99 80', { c: p.deep, w: 1.4 })}
    {k.ci(90, 88, 4, { fill: p.gold, line: true })}
    </>
  );
});

export default TimedPaperArt;
