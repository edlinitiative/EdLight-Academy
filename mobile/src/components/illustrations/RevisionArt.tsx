import React from 'react';
import { defineIllustration } from './base';

/** Révision: a flash card turning over (a circling arrow), a second card behind. */
const RevisionArt = defineIllustration('revision', 'languages', (k) => {
  const { p } = k;
  return (
    <>
    {k.rr(46, 22, 62, 46, { fill: p.mid, t: 'rotate(10 77 45)' })}
    {k.rr(22, 44, 72, 54, { hero: true })}
    {k.ln('M67.6 59.5A15 15 0 1 1 48.4 59.5', { c: p.deep, w: 1.5 })}
    {k.pa('M53.7 55L52.4 64.3L44.3 54.7Z', { fill: p.deep })}
    </>
  );
});

export default RevisionArt;
