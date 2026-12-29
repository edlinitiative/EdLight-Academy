import React from 'react';
import { defineIllustration } from './base';

/** Objectif collectif: a target, a gold pennant planted in its bullseye. */
const GoalArt = defineIllustration('goal', 'forest', (k) => {
  const { p } = k;
  return (
    <>
    {k.ci(62, 78, 38, { hero: true })}
    {k.ci(62, 78, 26, { fill: p.strong, line: true })}
    {k.ci(62, 78, 14, { line: true })}
    {k.ci(62, 78, 5, { fill: p.deep })}
    {k.ln('M62 78V16', { w: 1.3 })}
    {k.pa('M62 16H90L82 26L90 36H62Z', { fill: p.gold, line: true })}
    </>
  );
});

export default GoalArt;
