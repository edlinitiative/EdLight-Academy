import React from 'react';
import { defineIllustration } from './base';

/** Art & Musique: a painter's palette and its brush. */
const ArtMusicArt = defineIllustration('art', 'art', (k) => {
  const { p } = k;
  return (
    <>
    {k.pa('M62 24C92 24 112 42 112 64C112 80 100 86 90 82C80 78 74 86 78 94C80 100 72 104 62 104C34 104 16 86 16 64C16 42 34 24 62 24Z', { hero: true })}
    {k.ci(38, 52, 8, { fill: p.deep, line: true })}
    {k.ci(62, 40, 8, { fill: p.gold, line: true })}
    {k.ci(86, 50, 8, { fill: p.strong, line: true })}
    {k.ci(40, 80, 8, { fill: p.mid, line: true })}
    {k.ln('M114 20L84 58', { w: 2.2 })}
    {k.pa('M84 58L76 68Q72 74 78 72Q86 70 88 62Z', { fill: p.deep, line: true })}
    </>
  );
});

export default ArtMusicArt;
