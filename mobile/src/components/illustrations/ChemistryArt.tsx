import React from 'react';
import { Circle, Path } from 'react-native-svg';
import { defineIllustration, STROKE } from './base';

/** Chimie: a round-bottom flask, half full, with bubbles. */
const ChemistryArt = defineIllustration('chemistry', 'chemistry', (p) => (
  <>
    <Path d="M27 13V26.9A14 14 0 1 0 37 26.9V13" fill={p.paper} stroke={p.deep} {...STROKE} />
    <Path d="M19.7 42A12.5 12.5 0 0 0 44.3 42Z" fill={p.mid} />
    <Path d="M24 13H40" stroke={p.deep} {...STROKE} />
    <Circle cx={28} cy={47} r={2} fill={p.paper} />
    <Circle cx={36} cy={45} r={1.5} fill={p.paper} />
    <Circle cx={32} cy={33} r={1.6} fill={p.mid} />
  </>
));

export default ChemistryArt;
