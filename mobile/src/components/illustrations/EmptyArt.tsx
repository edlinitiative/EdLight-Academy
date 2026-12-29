import React from 'react';
import { defineIllustration } from './base';

/** Empty state: an open, empty box. */
const EmptyArt = defineIllustration('empty', 'philosophy', (k) => {
  const { p } = k;
  return (
    <>
    {k.pa('M40 44L18 50L30 58Z', { line: true })}
    {k.pa('M90 44L112 50L100 58Z', { line: true })}
    {k.pa('M30 58L40 44H90L100 58Z', { fill: p.strong, line: true })}
    {k.rr(30, 58, 70, 48, { hero: true, r: 2 })}
    {k.rr(54, 74, 22, 7, { fill: p.deep, r: 3 })}
    </>
  );
});

export default EmptyArt;
