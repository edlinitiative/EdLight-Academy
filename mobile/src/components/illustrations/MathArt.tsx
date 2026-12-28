import React from 'react';
import { Circle, Path } from 'react-native-svg';
import { defineIllustration, STROKE } from './base';

/** Mathématiques: a right triangle with its angle marks and a vertex dot. */
const MathArt = defineIllustration('math', 'math', (p) => (
  <>
    <Path d="M10 52H54" stroke={p.mid} {...STROKE} />
    <Path d="M16 48V16L48 48Z" fill={p.paper} stroke={p.deep} {...STROKE} />
    <Path d="M16 41h7v7" fill="none" stroke={p.deep} {...STROKE} />
    <Path d="M38 48A10 10 0 0 1 40.9 40.9" fill="none" stroke={p.mid} {...STROKE} />
    <Circle cx={16} cy={16} r={3.6} fill={p.deep} />
  </>
));

export default MathArt;
