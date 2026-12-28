import React from 'react';
import { Path } from 'react-native-svg';
import { defineIllustration, STROKE } from './base';

/** Empty state: an open, empty box. */
const EmptyArt = defineIllustration('empty', 'philosophy', (p) => (
  <>
    <Path d="M14 30L8 20L26 12L32 22Z" fill={p.mid} />
    <Path d="M32 22L38 12L56 20L50 30Z" fill={p.mid} />
    <Path d="M14 30L32 22L50 30L32 38Z" fill={p.paper} stroke={p.deep} {...STROKE} strokeWidth={1.6} />
    <Path d="M14 30L32 38V54L14 46Z" fill={p.mid} stroke={p.deep} {...STROKE} strokeWidth={1.6} />
    <Path d="M32 38L50 30V46L32 54Z" fill={p.deep} stroke={p.deep} {...STROKE} strokeWidth={1.6} />
  </>
));

export default EmptyArt;
