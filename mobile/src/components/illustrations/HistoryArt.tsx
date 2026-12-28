import React from 'react';
import { Circle, Path, Rect } from 'react-native-svg';
import { defineIllustration } from './base';

/** Histoire-Géo: a columned building with a pediment. */
const HistoryArt = defineIllustration('history', 'history', (p) => (
  <>
    <Path d="M12 26L32 14L52 26Z" fill={p.deep} />
    <Circle cx={32} cy={22} r={2.2} fill={p.paper} />
    <Rect x={14} y={26.5} width={36} height={4} fill={p.mid} />
    <Rect x={16.5} y={31} width={5} height={17} fill={p.deep} />
    <Rect x={25} y={31} width={5} height={17} fill={p.deep} />
    <Rect x={34} y={31} width={5} height={17} fill={p.deep} />
    <Rect x={42.5} y={31} width={5} height={17} fill={p.deep} />
    <Rect x={12} y={48} width={40} height={3.5} fill={p.deep} />
    <Rect x={9} y={51.5} width={46} height={3} fill={p.mid} />
  </>
));

export default HistoryArt;
