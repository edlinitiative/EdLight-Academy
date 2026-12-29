import React from 'react';
import { defineIllustration } from './base';

/** Jeux: the games hub, a game controller with its thumbstick and two buttons (no cross pad: it read as a "+"). */
const ControllerArt = defineIllustration('controller', 'informatics', (k) => {
  const { p } = k;
  return (
    <>
    {k.pa('M40 44H90C104 44 112 56 115 74C118 92 110 100 101 100C93 100 89 93 83 86H47C41 93 37 100 29 100C20 100 12 92 15 74C18 56 26 44 40 44Z', { hero: true })}
    {k.ci(41, 70, 11, { fill: p.mid, line: true })}
    {k.ci(41, 70, 5, { fill: p.deep })}
    {k.ci(88, 64, 6, { fill: p.gold, line: true })}
    {k.ci(100, 76, 6, { fill: p.deep, line: true })}
    {k.rr(58, 56, 14, 5, { fill: p.half, r: 2 })}
    </>
  );
});

export default ControllerArt;
