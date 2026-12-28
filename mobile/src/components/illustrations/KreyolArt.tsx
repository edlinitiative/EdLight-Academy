import React from 'react';
import { Circle, Ellipse, Path } from 'react-native-svg';
import { defineIllustration, STROKE } from './base';

/** Kreyòl: a tanbou drum and its stick. */
const KreyolArt = defineIllustration('kreyol', 'kreyol', (p) => (
  <>
    <Path d="M18 22V44A14 5 0 0 0 46 44V22Z" fill={p.deep} />
    <Path d="M18 31A14 5 0 0 0 46 31" fill="none" stroke={p.mid} {...STROKE} strokeWidth={1.8} />
    <Path d="M23 34.6V45.6M27.5 35.6V46.6M32 36V47M36.5 35.6V46.6M41 34.6V45.6" stroke={p.mid} {...STROKE} strokeWidth={1.6} />
    <Path d="M18 44A14 5 0 0 0 46 44" fill="none" stroke={p.mid} {...STROKE} strokeWidth={1.6} />
    <Ellipse cx={32} cy={22} rx={14} ry={5} fill={p.paper} stroke={p.deep} {...STROKE} />
    <Path d="M51 9L40 19" stroke={p.deep} {...STROKE} strokeWidth={2.2} />
    <Circle cx={51.5} cy={8.5} r={2.6} fill={p.deep} />
  </>
));

export default KreyolArt;
