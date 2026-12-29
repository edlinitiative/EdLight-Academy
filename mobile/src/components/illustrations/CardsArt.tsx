import React from 'react';
import { defineIllustration } from './base';

/** Banque de questions: a card file box, question cards standing in it. */
const CardsArt = defineIllustration('cards', 'brand', (k) => {
  const { p } = k;
  return (
    <>
    {k.rr(30, 18, 58, 44, { fill: p.mid, t: 'rotate(-8 59 40)' })}
    {k.rr(40, 22, 60, 44, { line: true, t: 'rotate(6 70 44)' })}
    {k.rr(48, 34, 24, 4, { fill: p.half, r: 2, t: 'rotate(6 70 44)' })}
    {k.rr(48, 44, 36, 4, { fill: p.half, r: 2, t: 'rotate(6 70 44)' })}
    {k.pa('M18 58H112L104 106H26Z', { fill: p.deep, hero: true })}
    {k.rr(52, 74, 26, 11, { fill: p.gold, line: true, r: 2 })}
    </>
  );
});

export default CardsArt;
