import React from 'react';
import { defineIllustration } from './base';

/** Maths (géométrie, vecteurs, trigonométrie): a set square and a compass drawing its arc. */
const MathCompassArt = defineIllustration('mathCompass', 'math', (k) => {
  const { p } = k;
  return (
    <>
    {k.pa('M18 106V40L84 106Z', { hero: true })}
    {k.pa('M30 94V68L56 94Z', { fill: p.mid })}
    {k.ln('M30 106V100M42 106V100M54 106V100M66 106V100', { w: 0.8 })}
    {k.ln('M110 90A38 38 0 0 0 98 62', { c: p.deep, w: 1.1, dash: true })}
    {k.pa('M84 26L66 92L72 93L89 28Z', { fill: p.deep, line: true })}
    {k.pa('M89 26L108 90L102 92L84 28Z', { fill: p.strong, line: true })}
    {k.ci(86, 24, 8, { fill: p.gold, hero: true })}
    </>
  );
});

export default MathCompassArt;
