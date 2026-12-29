import React from 'react';
import { defineIllustration } from './base';

/** Progresser: a staircase climbed step by step, a gold flag on the top step. */
const ProgressArt = defineIllustration('progress', 'chemistry', (k) => {
  const { p } = k;
  return (
    <>
    {k.ci(36, 40, 16, { fill: p.soft })}
    {k.pa('M14 106V88H40V70H64V52H88V34H114V106Z', { fill: p.strong, hero: true })}
    {k.ln('M40 88H114M64 70H114M88 52H114', { c: p.half })}
    {k.ln('M22 82Q34 66 50 64T78 46', { c: p.deep, dash: true })}
    {k.ln('M101 34V14', { w: 1.2 })}
    {k.pa('M101 14L115 19L101 24Z', { fill: p.gold, line: true })}
    </>
  );
});

export default ProgressArt;
