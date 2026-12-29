import React from 'react';
import { defineIllustration } from './base';

/** Anglais: two speech bubbles in conversation. */
const EnglishArt = defineIllustration('english', 'languages', (k) => {
  const { p } = k;
  return (
    <>
    {k.pa('M58 18H106A8 8 0 0 1 114 26V52A8 8 0 0 1 106 60H102V72L90 60H58A8 8 0 0 1 50 52V26A8 8 0 0 1 58 18Z', { fill: p.strong })}
    {k.ci(70, 39, 4, { fill: p.paper })}
    {k.ci(82, 39, 4, { fill: p.paper })}
    {k.ci(94, 39, 4, { fill: p.paper })}
    {k.pa('M24 46H76A8 8 0 0 1 84 54V84A8 8 0 0 1 76 92H42L28 106V92H24A8 8 0 0 1 16 84V54A8 8 0 0 1 24 46Z', { hero: true })}
    {k.ln('M28 62H70M28 76H56', { c: p.deep, w: 1.3 })}
    </>
  );
});

export default EnglishArt;
