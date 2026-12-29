import React from 'react';
import { defineIllustration } from './base';

/** Done: a check in a solid disc. */
const DoneArt = defineIllustration('done', 'svt', (k) => {
  const { p } = k;
  return (
    <>
    {k.ci(65, 63, 36, { fill: p.deep, hero: true })}
    {k.ln('M49 63L60 74L82 51', { c: p.paper, w: 2.6 })}
    </>
  );
});

export default DoneArt;
