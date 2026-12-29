import React from 'react';
import { defineIllustration } from './base';

/** Préfac: the university, a columned facade on its steps, a gold oculus. */
const PrefacArt = defineIllustration('prefac', 'physics', (k) => {
  const { p } = k;
  return (
    <>
    {k.pa('M16 48L65 18L114 48Z', { fill: p.deep, line: true })}
    {k.ci(65, 37, 5, { fill: p.gold, line: true })}
    {k.rr(20, 48, 90, 9, { line: true, r: 1 })}
    {k.rr(26, 57, 10, 35, { line: true, r: 1 })}
    {k.rr(44, 57, 10, 35, { line: true, r: 1 })}
    {k.rr(76, 57, 10, 35, { line: true, r: 1 })}
    {k.rr(94, 57, 10, 35, { line: true, r: 1 })}
    {k.pa('M57 92V73A8 8 0 0 1 73 73V92Z', { fill: p.strong, line: true })}
    {k.rr(20, 92, 90, 7, { fill: p.mid, line: true, r: 1 })}
    {k.rr(14, 99, 102, 8, { hero: true, r: 1 })}
    </>
  );
});

export default PrefacArt;
