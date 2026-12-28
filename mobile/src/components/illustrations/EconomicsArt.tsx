import React from 'react';
import { Ellipse, Path } from 'react-native-svg';
import { defineIllustration, STROKE } from './base';

/** Économie: three rising stacks of coins. */
const EconomicsArt = defineIllustration('economics', 'economics', (p) => (
  <>
    <Path d="M10 40V50A7 2.5 0 0 0 24 50V40Z" fill={p.deep} />
    <Path d="M10 44A7 2.5 0 0 0 24 44M10 48A7 2.5 0 0 0 24 48" fill="none" stroke={p.mid} {...STROKE} strokeWidth={1.4} />
    <Ellipse cx={17} cy={40} rx={7} ry={2.5} fill={p.paper} stroke={p.deep} {...STROKE} strokeWidth={1.6} />
    <Path d="M25 32V50A7 2.5 0 0 0 39 50V32Z" fill={p.deep} />
    <Path d="M25 36A7 2.5 0 0 0 39 36M25 40A7 2.5 0 0 0 39 40M25 44A7 2.5 0 0 0 39 44M25 48A7 2.5 0 0 0 39 48" fill="none" stroke={p.mid} {...STROKE} strokeWidth={1.4} />
    <Ellipse cx={32} cy={32} rx={7} ry={2.5} fill={p.paper} stroke={p.deep} {...STROKE} strokeWidth={1.6} />
    <Path d="M40 22V50A7 2.5 0 0 0 54 50V22Z" fill={p.deep} />
    <Path d="M40 26A7 2.5 0 0 0 54 26M40 30A7 2.5 0 0 0 54 30M40 34A7 2.5 0 0 0 54 34M40 38A7 2.5 0 0 0 54 38M40 42A7 2.5 0 0 0 54 42M40 46A7 2.5 0 0 0 54 46" fill="none" stroke={p.mid} {...STROKE} strokeWidth={1.4} />
    <Ellipse cx={47} cy={22} rx={7} ry={2.5} fill={p.paper} stroke={p.deep} {...STROKE} strokeWidth={1.6} />
  </>
));

export default EconomicsArt;
