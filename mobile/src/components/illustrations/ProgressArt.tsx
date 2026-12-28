import React from 'react';
import { Path, Rect } from 'react-native-svg';
import { defineIllustration, STROKE } from './base';

/** Progress: three rising bars and an upward arrow. */
const ProgressArt = defineIllustration('progress', 'chemistry', (p) => (
  <>
    <Rect x={14} y={40} width={9} height={12} rx={1.5} fill={p.mid} />
    <Rect x={27} y={32} width={9} height={20} rx={1.5} fill={p.mid} />
    <Rect x={40} y={24} width={9} height={28} rx={1.5} fill={p.deep} />
    <Path d="M10 52H54" stroke={p.deep} {...STROKE} />
    <Path d="M12 33L23 23L31 27L47 12M40 12H47V19" fill="none" stroke={p.deep} {...STROKE} />
  </>
));

export default ProgressArt;
