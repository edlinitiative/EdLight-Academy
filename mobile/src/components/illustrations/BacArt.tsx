import React from 'react';
import { Circle, Path } from 'react-native-svg';
import { defineIllustration, STROKE } from './base';

/** Bac / exam: a paper with a check badge. */
const BacArt = defineIllustration('bac', 'brand', (p) => (
  <>
    <Path d="M18 10H37L46 19V50A3 3 0 0 1 43 53H18A3 3 0 0 1 15 50V13A3 3 0 0 1 18 10Z" fill={p.paper} stroke={p.deep} {...STROKE} />
    <Path d="M37 10V19H46Z" fill={p.mid} stroke={p.deep} {...STROKE} />
    <Path d="M21 25H38M21 31H38M21 37H30" stroke={p.mid} {...STROKE} />
    <Circle cx={44} cy={46} r={9} fill={p.deep} />
    <Path d="M40 46L43 49L48.5 43" fill="none" stroke={p.paper} {...STROKE} strokeWidth={2.2} />
  </>
));

export default BacArt;
