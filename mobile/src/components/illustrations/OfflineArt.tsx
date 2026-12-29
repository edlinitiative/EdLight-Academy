import React from 'react';
import { defineIllustration } from './base';

/** Hors ligne: a phone receiving a download, a cloud behind it (solid phone body: reads on the dark tile). */
const OfflineArt = defineIllustration('offline', 'general', (k) => {
  const { p } = k;
  return (
    <>
    {k.pa('M24 54H58C66 54 70 48 70 42C70 35 64 30 57 31C55 24 48 20 41 20C32 20 26 27 26 35C19 36 16 41 16 46C16 51 20 54 24 54Z', { fill: p.half })}
    {k.rr(52, 28, 48, 80, { fill: p.deep, hero: true, r: 8 })}
    {k.rr(58, 38, 36, 58, { fill: p.paper, line: true, r: 3 })}
    {k.ln('M76 46V72', { c: p.deep, w: 1.8 })}
    {k.pa('M66 66L76 78L86 66Z', { fill: p.deep, line: true })}
    {k.ln('M66 86H86', { c: p.deep, w: 1.5 })}
    </>
  );
});

export default OfflineArt;
