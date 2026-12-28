import React from 'react';
import { Path } from 'react-native-svg';
import { defineIllustration, STROKE } from './base';

/** Préfac: an open book. */
const PrefacArt = defineIllustration('prefac', 'physics', (p) => (
  <>
    <Path d="M8 21V50C18 48 26 49 32 53C38 49 46 48 56 50V21Z" fill={p.mid} />
    <Path d="M32 20C26 15 18 14 10 16V46C18 44 26 45 32 50Z" fill={p.paper} stroke={p.deep} {...STROKE} />
    <Path d="M32 20C38 15 46 14 54 16V46C46 44 38 45 32 50Z" fill={p.paper} stroke={p.deep} {...STROKE} />
    <Path d="M15 24L27 26M15 31L27 33M15 38L23 39.3M37 26L49 24M37 33L49 31" stroke={p.mid} {...STROKE} />
  </>
));

export default PrefacArt;
