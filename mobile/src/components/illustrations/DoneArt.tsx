import React from 'react';
import { Circle, Path } from 'react-native-svg';
import { defineIllustration, STROKE } from './base';

/** Done / celebration: a medallion with a check. */
const DoneArt = defineIllustration('done', 'svt', (p) => (
  <>
    <Path d="M24 38L19 54L25 51L28 56L31 41ZM40 38L45 54L39 51L36 56L33 41Z" fill={p.mid} />
    <Circle cx={32} cy={28} r={15} fill={p.deep} />
    <Circle cx={32} cy={28} r={11} fill="none" stroke={p.mid} {...STROKE} strokeWidth={1.5} />
    <Path d="M25.5 28.5L30 33L38.5 23.5" fill="none" stroke={p.paper} {...STROKE} strokeWidth={2.5} />
  </>
));

export default DoneArt;
