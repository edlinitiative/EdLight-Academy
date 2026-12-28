import React from 'react';
import { Circle, Path, Rect } from 'react-native-svg';
import { defineIllustration, STROKE } from './base';

/** Mon école: a school house with a flag. */
const SchoolArt = defineIllustration('school', 'history', (p) => (
  <>
    <Path d="M8 52H56" stroke={p.mid} {...STROKE} />
    <Path d="M32 14V6" stroke={p.deep} {...STROKE} />
    <Path d="M32 6H41L39 8.5L41 11H32Z" fill={p.mid} />
    <Rect x={15} y={29} width={34} height={23} fill={p.paper} stroke={p.deep} {...STROKE} />
    <Path d="M10 30L32 14L54 30Z" fill={p.deep} />
    <Circle cx={32} cy={24} r={3} fill={p.paper} />
    <Rect x={19.5} y={35} width={6} height={6} rx={1} fill={p.mid} />
    <Rect x={38.5} y={35} width={6} height={6} rx={1} fill={p.mid} />
    <Path d="M28 52V44A4 4 0 0 1 36 44V52Z" fill={p.deep} />
  </>
));

export default SchoolArt;
