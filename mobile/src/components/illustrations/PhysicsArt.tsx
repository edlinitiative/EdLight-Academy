import React from 'react';
import { G } from 'react-native-svg';
import { defineIllustration } from './base';

/** Physique: an atom, three violet orbits round a gold nucleus. */
const PhysicsArt = defineIllustration('physics', 'physics', (k) => {
  const { p } = k;
  return (
    <>
    {k.ci(65, 65, 34, { fill: p.soft })}
    {k.ln('M17 65A48 17 0 1 0 113 65A48 17 0 1 0 17 65Z', { c: p.deep, w: 1.3 })}
    <G transform="rotate(60 65 65)">{k.ln('M17 65A48 17 0 1 0 113 65A48 17 0 1 0 17 65Z', { c: p.deep, w: 1.3 })}</G>
    <G transform="rotate(120 65 65)">{k.ln('M17 65A48 17 0 1 0 113 65A48 17 0 1 0 17 65Z', { c: p.deep, w: 1.3 })}</G>
    {k.ci(65, 65, 12, { fill: p.gold, hero: true })}
    {k.ci(113, 65, 6, { fill: p.paper, line: true })}
    {k.ci(41, 23, 5, { fill: p.deep, line: true })}
    </>
  );
});

export default PhysicsArt;
