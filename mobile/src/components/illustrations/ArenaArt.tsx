import React from 'react';
import { Path, Rect } from 'react-native-svg';
import { defineIllustration, STROKE } from './base';

/** Arène: a plain trophy cup (no star, by house rule). */
const ArenaArt = defineIllustration('arena', 'economics', (p) => (
  <>
    <Path d="M21 16H15V20C15 26 18 29 22 29M43 16H49V20C49 26 46 29 42 29" fill="none" stroke={p.deep} {...STROKE} strokeWidth={2.5} />
    <Path d="M21 12H43V24C43 33 38 38 32 38C26 38 21 33 21 24Z" fill={p.deep} />
    <Path d="M26 16V24C26 28 27.5 31 30 33" fill="none" stroke={p.mid} {...STROKE} />
    <Rect x={29.5} y={37} width={5} height={8} fill={p.deep} />
    <Path d="M22 52V48C22 46 23.5 44 26 44H38C40.5 44 42 46 42 48V52Z" fill={p.deep} />
    <Rect x={27} y={47} width={10} height={2.5} rx={1} fill={p.mid} />
  </>
));

export default ArenaArt;
