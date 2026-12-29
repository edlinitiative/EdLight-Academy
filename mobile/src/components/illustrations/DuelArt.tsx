import React from 'react';
import { defineIllustration } from './base';

/** Duel: two crossed swords, gold guards. */
const DuelArt = defineIllustration('duel', 'physics', (k) => {
  const { p } = k;
  return (
    <>
    {k.pa('M60 16L65 10L70 16V74H60Z', { hero: true, t: 'rotate(-40 65 60)' })}
    {k.rr(50, 74, 30, 7, { fill: p.gold, line: true, r: 3, t: 'rotate(-40 65 60)' })}
    {k.rr(61, 81, 8, 16, { fill: p.deep, line: true, r: 2, t: 'rotate(-40 65 60)' })}
    {k.el(65, 101, 5, 5, { fill: p.gold, line: true, t: 'rotate(-40 65 60)' })}
    {k.pa('M60 16L65 10L70 16V74H60Z', { hero: true, t: 'rotate(40 65 60)' })}
    {k.rr(50, 74, 30, 7, { fill: p.gold, line: true, r: 3, t: 'rotate(40 65 60)' })}
    {k.rr(61, 81, 8, 16, { fill: p.deep, line: true, r: 2, t: 'rotate(40 65 60)' })}
    {k.el(65, 101, 5, 5, { fill: p.gold, line: true, t: 'rotate(40 65 60)' })}
    </>
  );
});

export default DuelArt;
