import React from 'react';
import { Path, Rect } from 'react-native-svg';
import { defineIllustration, STROKE } from './base';

/** Informatique: a laptop showing a code bracket pair. */
const InformaticsArt = defineIllustration('informatics', 'informatics', (p) => (
  <>
    <Rect x={14} y={14} width={36} height={25} rx={3} fill={p.deep} />
    <Rect x={17.5} y={17.5} width={29} height={18} rx={1.5} fill={p.paper} />
    <Path d="M25 22L21 26.5L25 31M39 22L43 26.5L39 31" fill="none" stroke={p.deep} {...STROKE} />
    <Path d="M34 21L30 32" stroke={p.mid} {...STROKE} />
    <Path d="M9 41H55L52 47H12Z" fill={p.mid} />
    <Rect x={27} y={41} width={10} height={2} rx={1} fill={p.deep} />
  </>
));

export default InformaticsArt;
