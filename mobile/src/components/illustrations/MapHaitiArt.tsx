import React from 'react';
import { defineIllustration } from './base';

/** Géographie d'Haïti: the country's outline, La Gonâve in its gulf, the capital in gold, a compass needle. */
const MapHaitiArt = defineIllustration('mapHaiti', 'languages', (k) => {
  const { p } = k;
  return (
    <>
    {k.pa('M53 37L75 31L96 39L114 40L113 55L116 69L111 80L113 100L86 93L41 94L15 90L28 78L64 85L82 84L92 82L78 62L78 49L68 44Z', { fill: p.strong, hero: true })}
    {k.ln('M24 86Q50 88 70 89M88 46Q100 50 108 62', { c: p.deep, w: 0.9, dash: true })}
    {k.el(66, 71, 9, 3.5, { fill: p.half, line: true, t: 'rotate(-12 66 71)' })}
    {k.ci(92, 82, 4.5, { fill: p.gold, line: true })}
    {k.pa('M28 22L33 36L28 50L23 36Z', { fill: p.paper, line: true })}
    {k.pa('M28 22L33 36H23Z', { fill: p.deep, line: true })}
    {k.ci(28, 36, 2.5, { fill: p.gold })}
    </>
  );
});

export default MapHaitiArt;
