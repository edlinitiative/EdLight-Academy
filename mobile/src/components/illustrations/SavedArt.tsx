import React from 'react';
import { Path, Rect } from 'react-native-svg';
import { defineIllustration, STROKE } from './base';

/** Saved: a page with a bookmark ribbon. */
const SavedArt = defineIllustration('saved', 'french', (p) => (
  <>
    <Rect x={14} y={12} width={32} height={40} rx={3} fill={p.paper} stroke={p.deep} {...STROKE} />
    <Path d="M19 21H29M19 29H40M19 36H40M19 43H33" stroke={p.mid} {...STROKE} />
    <Path d="M34 8H46V31L40 26L34 31Z" fill={p.deep} />
  </>
));

export default SavedArt;
