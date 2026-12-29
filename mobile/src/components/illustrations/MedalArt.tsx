import React from 'react';
import { defineIllustration } from './base';

/** Champion: a gold medal on its terracotta ribbon (Mon école honours). */
const MedalArt = defineIllustration('medal', 'gold', (k) => {
  const { p } = k;
  return (
    <>
    {k.pa('M44 14H60L76 52H60Z', { fill: p.warm, line: true })}
    {k.pa('M86 14H70L54 52H70Z', { fill: p.strong, line: true })}
    {k.ci(65, 78, 26, { fill: p.gold, hero: true })}
    {k.ci(65, 78, 15, { line: true })}
    {k.ci(65, 78, 6, { fill: p.deep })}
    </>
  );
});

export default MedalArt;
