import React from 'react';
import { defineIllustration } from './base';

/** Quiz express: a stopwatch, a sixth of the lap gone. */
const QuizArt = defineIllustration('quiz', 'physics', (k) => {
  const { p } = k;
  return (
    <>
    {k.rr(58, 14, 14, 8, { fill: p.deep, line: true, r: 2 })}
    {k.ln('M65 22V28M96 36L102 30', { w: 1.5 })}
    {k.ci(65, 68, 40, { hero: true })}
    {k.pa('M65 68V36A32 32 0 0 1 92.7 52Z', { fill: p.strong })}
    {k.ln('M65 32V38M101 68H95M65 104V98M29 68H35')}
    {k.ln('M65 68L84 57', { c: p.deep, w: 1.5 })}
    {k.ci(65, 68, 5, { fill: p.gold, line: true })}
    </>
  );
});

export default QuizArt;
