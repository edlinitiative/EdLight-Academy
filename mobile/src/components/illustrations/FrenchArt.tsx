import React from 'react';
import { Path, Rect } from 'react-native-svg';
import { defineIllustration, STROKE } from './base';

/** Français: a written page and a quill. */
const FrenchArt = defineIllustration('french', 'french', (p) => (
  <>
    <Rect x={13} y={12} width={28} height={38} rx={3} fill={p.paper} stroke={p.deep} {...STROKE} />
    <Path d="M19 22H35M19 28H35M19 34H29" stroke={p.mid} {...STROKE} />
    <Path d="M53 9C41 13 35 25 35 39L37 41C47 37 53 25 53 9Z" fill={p.deep} />
    <Path d="M50 14L37 39" stroke={p.mid} {...STROKE} strokeWidth={1.5} />
    <Path d="M35.5 40L31 50" stroke={p.deep} {...STROKE} />
  </>
));

export default FrenchArt;
