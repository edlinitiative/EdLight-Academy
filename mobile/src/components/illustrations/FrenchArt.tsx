import React from 'react';
import { defineIllustration } from './base';

/** Français: two books stacked under a quill. */
const FrenchArt = defineIllustration('french', 'french', (k) => {
  const { p } = k;
  return (
    <>
    {k.rr(20, 88, 84, 18, { fill: p.deep, hero: true, r: 3 })}
    {k.ln('M28 94H96', { c: p.paper, w: 0.8 })}
    {k.rr(28, 70, 72, 18, { line: true, r: 3 })}
    {k.rr(84, 70, 8, 18, { fill: p.strong, r: 0 })}
    {k.ln('M28 70H100V88H28Z')}
    {k.pa('M104 16C80 28 68 48 62 64L68 67C82 54 100 40 104 16Z', { fill: p.paper, line: true })}
    {k.ln('M101 21L65 66')}
    {k.ln('M63 66L58 76', { c: p.deep, w: 1.4 })}
    </>
  );
});

export default FrenchArt;
