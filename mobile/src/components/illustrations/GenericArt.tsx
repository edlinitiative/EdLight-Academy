import React from 'react';
import { Path, Rect } from 'react-native-svg';
import { defineIllustration, STROKE } from './base';

/** Generic subject: a stack of three books with a ribbon. */
const GenericArt = defineIllustration('generic', 'general', (p) => (
  <>
    <Rect x={11} y={43} width={42} height={8} rx={2} fill={p.deep} />
    <Rect x={45} y={44.5} width={6} height={5} rx={1} fill={p.paper} />
    <Rect x={15} y={35} width={34} height={8} rx={2} fill={p.mid} />
    <Path d="M21 35V43" stroke={p.deep} {...STROKE} />
    <Rect x={13} y={24} width={36} height={9} rx={2} fill={p.paper} stroke={p.deep} {...STROKE} />
    <Path d="M17 28.5H38" stroke={p.mid} {...STROKE} />
    <Path d="M41 33V41L44 38.5L47 41V33" fill={p.deep} />
  </>
));

export default GenericArt;
