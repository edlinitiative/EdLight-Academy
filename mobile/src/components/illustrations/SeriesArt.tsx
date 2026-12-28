import React from 'react';
import { Path, Rect } from 'react-native-svg';
import { defineIllustration } from './base';

/** Séries: a film frame with a play mark. */
const SeriesArt = defineIllustration('series', 'art', (p) => (
  <>
    <Rect x={10} y={16} width={44} height={32} rx={3} fill={p.deep} />
    <Rect x={14} y={19} width={3} height={2.5} rx={0.6} fill={p.mid} />
    <Rect x={21} y={19} width={3} height={2.5} rx={0.6} fill={p.mid} />
    <Rect x={28} y={19} width={3} height={2.5} rx={0.6} fill={p.mid} />
    <Rect x={35} y={19} width={3} height={2.5} rx={0.6} fill={p.mid} />
    <Rect x={42} y={19} width={3} height={2.5} rx={0.6} fill={p.mid} />
    <Rect x={48} y={19} width={3} height={2.5} rx={0.6} fill={p.mid} />
    <Rect x={14} y={42.5} width={3} height={2.5} rx={0.6} fill={p.mid} />
    <Rect x={21} y={42.5} width={3} height={2.5} rx={0.6} fill={p.mid} />
    <Rect x={28} y={42.5} width={3} height={2.5} rx={0.6} fill={p.mid} />
    <Rect x={35} y={42.5} width={3} height={2.5} rx={0.6} fill={p.mid} />
    <Rect x={42} y={42.5} width={3} height={2.5} rx={0.6} fill={p.mid} />
    <Rect x={48} y={42.5} width={3} height={2.5} rx={0.6} fill={p.mid} />
    <Rect x={14} y={24} width={36} height={16} rx={1.5} fill={p.paper} />
    <Path d="M29 27.5L37 32L29 36.5Z" fill={p.deep} />
  </>
));

export default SeriesArt;
