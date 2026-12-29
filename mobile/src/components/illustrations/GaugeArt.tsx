import React from 'react';
import { defineIllustration } from './base';

/** Niveau / diagnostic: a gauge, three bands from low to high, the needle and its gold hub. */
const GaugeArt = defineIllustration('gauge', 'informatics', (k) => {
  const { p } = k;
  return (
    <>
    {k.wide ? k.pa(`M${k.x0} 96H${k.x1}V${k.y1}H${k.x0}Z`, { fill: p.ground }) : null}
    {k.pa('M16 90A49 49 0 0 1 114 90Z', { hero: true })}
    {k.pa('M41.1 87.5L25.2 85.8A40 40 0 0 1 43.8 56.1L52.3 69.6A24 24 0 0 0 41.1 87.5Z', { fill: p.mid })}
    {k.pa('M54.5 68.4L47.5 54A40 40 0 0 1 82.5 54L75.5 68.4A24 24 0 0 0 54.5 68.4Z', { fill: p.strong })}
    {k.pa('M77.7 69.6L86.2 56.1A40 40 0 0 1 104.8 85.8L88.9 87.5A24 24 0 0 0 77.7 69.6Z', { fill: p.deep })}
    {k.pa('M61 93L96 56L69 87Z', { fill: p.deep, line: true })}
    {k.ci(65, 90, 8, { fill: p.gold, line: true })}
    </>
  );
});

export default GaugeArt;
