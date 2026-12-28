import React from 'react';
import { Circle, Path, Rect } from 'react-native-svg';
import { defineIllustration, STROKE } from './base';

/** Révision: a fanned stack of flash cards. */
const RevisionArt = defineIllustration('revision', 'languages', (p) => (
  <>
    <Rect x={17} y={14} width={26} height={34} rx={3} fill={p.mid} transform="rotate(-13 30 31)" />
    <Rect x={21} y={15} width={26} height={34} rx={3} fill={p.deep} transform="rotate(9 34 32)" />
    <Rect x={19} y={17} width={26} height={34} rx={3} fill={p.paper} stroke={p.deep} {...STROKE} />
    <Circle cx={32} cy={28} r={4.5} fill={p.mid} />
    <Path d="M25 39H39M25 44H34" stroke={p.deep} {...STROKE} />
  </>
));

export default RevisionArt;
