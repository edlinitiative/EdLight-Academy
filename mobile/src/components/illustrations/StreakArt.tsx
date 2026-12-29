import React from 'react';
import { defineIllustration } from './base';

/** Régularité: the streak flame, a gold heart burning inside it. */
const StreakArt = defineIllustration('streak', 'economics', (k) => {
  const { p } = k;
  return (
    <>
    {k.pa('M65 112C40 112 26 94 30 74C33 60 42 52 46 38C54 46 57 54 57 62C63 50 67 36 63 16C86 30 103 54 100 80C98 98 86 112 65 112Z', { fill: p.deep, hero: true })}
    {k.pa('M65 104C53 104 46 95 48 85C50 77 56 73 58 65C64 72 66 78 66 83C70 79 73 74 74 68C81 76 84 86 82 93C80 100 74 104 65 104Z', { fill: p.gold, line: true })}
    {k.el(65, 117, 26, 3, { fill: p.mid })}
    </>
  );
});

export default StreakArt;
