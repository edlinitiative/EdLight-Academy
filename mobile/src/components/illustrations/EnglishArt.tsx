import React from 'react';
import { Path, Rect } from 'react-native-svg';
import { defineIllustration, STROKE } from './base';

/** Anglais: two speech bubbles in conversation. */
const EnglishArt = defineIllustration('english', 'languages', (p) => (
  <>
    <Rect x={26} y={13} width={27} height={18} rx={6} fill={p.mid} />
    <Path d="M44 30L49 37L37 30Z" fill={p.mid} />
    <Path d="M18 24H36A6 6 0 0 1 42 30V38A6 6 0 0 1 36 44H25L17 51L18 44A6 6 0 0 1 12 38V30A6 6 0 0 1 18 24Z" fill={p.paper} stroke={p.deep} {...STROKE} />
    <Path d="M19 31H35M19 37H29" stroke={p.deep} {...STROKE} />
  </>
));

export default EnglishArt;
