import React from 'react';
import { defineIllustration } from './base';

/** Enregistré: a page held by its bookmark ribbon. */
const SavedArt = defineIllustration('saved', 'french', (k) => {
  const { p } = k;
  return (
    <>
    {k.rr(38, 20, 64, 82, { fill: p.mid, t: 'rotate(6 70 61)' })}
    {k.rr(26, 24, 64, 82, { hero: true })}
    {k.rr(36, 42, 30, 4, { fill: p.half, r: 2 })}
    {k.rr(36, 54, 44, 4, { fill: p.half, r: 2 })}
    {k.rr(36, 66, 44, 4, { fill: p.half, r: 2 })}
    {k.rr(36, 78, 30, 4, { fill: p.half, r: 2 })}
    {k.pa('M68 16H84V58L76 51L68 58Z', { fill: p.deep, line: true })}
    </>
  );
});

export default SavedArt;
