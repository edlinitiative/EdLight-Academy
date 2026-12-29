import React from 'react';
import { defineIllustration } from './base';

/** Survie: a lifebuoy, four bands round the ring. */
const SurvivalArt = defineIllustration('survival', 'health', (k) => {
  const { p } = k;
  return (
    <>
    {k.ci(65, 65, 36, { hero: true })}
    {k.pa('M71.6 49.4L79.1 31.9A36 36 0 0 1 98.1 50.9L80.6 58.4A17 17 0 0 0 71.6 49.4Z', { fill: p.deep })}
    {k.pa('M80.6 71.6L98.1 79.1A36 36 0 0 1 79.1 98.1L71.6 80.6A17 17 0 0 0 80.6 71.6Z', { fill: p.deep })}
    {k.pa('M58.4 80.6L50.9 98.1A36 36 0 0 1 31.9 79.1L49.4 71.6A17 17 0 0 0 58.4 80.6Z', { fill: p.deep })}
    {k.pa('M49.4 58.4L31.9 50.9A36 36 0 0 1 50.9 31.9L58.4 49.4A17 17 0 0 0 49.4 58.4Z', { fill: p.deep })}
    {k.ln('M29 65A36 36 0 1 0 101 65A36 36 0 1 0 29 65')}
    {k.ci(65, 65, 17, { fill: p.tile, line: true })}
    </>
  );
});

export default SurvivalArt;
