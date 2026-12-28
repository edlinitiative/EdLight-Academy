import React from 'react';
import { Circle, Ellipse, Path, Rect } from 'react-native-svg';
import { defineIllustration, STROKE } from './base';

/** Espagnol: a globe with a small speech bubble. */
const SpanishArt = defineIllustration('spanish', 'languages', (p) => (
  <>
    <Circle cx={28} cy={35} r={16} fill={p.paper} stroke={p.deep} {...STROKE} />
    <Ellipse cx={28} cy={35} rx={7} ry={16} fill="none" stroke={p.mid} {...STROKE} />
    <Path d="M12 35H44M14.5 27H41.5M14.5 43H41.5" stroke={p.mid} {...STROKE} strokeWidth={1.6} />
    <Rect x={37} y={9} width={18} height={13} rx={4} fill={p.deep} />
    <Path d="M41 21L39 27L47 21Z" fill={p.deep} />
    <Circle cx={41.5} cy={15.5} r={1.4} fill={p.paper} />
    <Circle cx={46} cy={15.5} r={1.4} fill={p.paper} />
    <Circle cx={50.5} cy={15.5} r={1.4} fill={p.paper} />
  </>
));

export default SpanishArt;
