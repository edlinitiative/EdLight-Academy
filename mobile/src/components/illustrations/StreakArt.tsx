import React from 'react';
import { defineIllustration } from './base';

/** Régularité: a week strip, four days checked, today waiting in gold. */
const StreakArt = defineIllustration('streak', 'economics', (k) => {
  const { p } = k;
  return (
    <>
    {k.rr(14, 42, 104, 46, { hero: true, r: 10 })}
    {k.rr(24, 56, 18, 18, { fill: p.deep, line: true, r: 4 })}
    {k.ln('M29 65L32 68L37 62', { c: p.paper, w: 1.1 })}
    {k.rr(48, 56, 18, 18, { fill: p.deep, line: true, r: 4 })}
    {k.ln('M53 65L56 68L61 62', { c: p.paper, w: 1.1 })}
    {k.rr(72, 56, 18, 18, { fill: p.deep, line: true, r: 4 })}
    {k.ln('M77 65L80 68L85 62', { c: p.paper, w: 1.1 })}
    {k.rr(96, 56, 18, 18, { fill: p.gold, line: true, r: 4 })}
    </>
  );
});

export default StreakArt;
