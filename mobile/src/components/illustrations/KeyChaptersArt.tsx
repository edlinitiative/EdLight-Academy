import React from 'react';
import { defineIllustration } from './base';

/** Chapitres clés: books on a shelf, the most-asked one pulled up and banded in gold. */
const KeyChaptersArt = defineIllustration('keyChapters', 'svt', (k) => {
  const { p } = k;
  return (
    <>
    {k.rr(20, 44, 20, 60, { fill: p.mid, r: 3 })}
    {k.rr(44, 22, 24, 82, { hero: true, r: 3 })}
    {k.rr(44, 38, 24, 9, { fill: p.gold, line: true, r: 1 })}
    {k.rr(72, 40, 18, 64, { fill: p.strong, line: true, r: 3 })}
    {k.rr(92, 46, 16, 58, { fill: p.deep, line: true, r: 3, t: 'rotate(12 100 104)' })}
    {k.ln('M14 106H116', { w: 1.3 })}
    </>
  );
});

export default KeyChaptersArt;
