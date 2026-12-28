import React from 'react';
import { Circle, Path, Rect } from 'react-native-svg';
import { defineIllustration, STROKE } from './base';

/** Plan: a calendar with one day marked. */
const PlanArt = defineIllustration('plan', 'informatics', (p) => (
  <>
    <Rect x={12} y={16} width={40} height={36} rx={4} fill={p.paper} stroke={p.deep} {...STROKE} />
    <Path d="M12 20A4 4 0 0 1 16 16H48A4 4 0 0 1 52 20V26H12Z" fill={p.deep} />
    <Rect x={20.5} y={10} width={3} height={10} rx={1.5} fill={p.mid} />
    <Rect x={40.5} y={10} width={3} height={10} rx={1.5} fill={p.mid} />
    <Rect x={18} y={32} width={4} height={4} rx={1} fill={p.mid} />
    <Rect x={26} y={32} width={4} height={4} rx={1} fill={p.mid} />
    <Rect x={34} y={32} width={4} height={4} rx={1} fill={p.mid} />
    <Rect x={42} y={32} width={4} height={4} rx={1} fill={p.mid} />
    <Rect x={18} y={39} width={4} height={4} rx={1} fill={p.mid} />
    <Rect x={26} y={39} width={4} height={4} rx={1} fill={p.mid} />
    <Rect x={42} y={39} width={4} height={4} rx={1} fill={p.mid} />
    <Rect x={18} y={46} width={4} height={4} rx={1} fill={p.mid} />
    <Rect x={26} y={46} width={4} height={4} rx={1} fill={p.mid} />
    <Rect x={34} y={46} width={4} height={4} rx={1} fill={p.mid} />
    <Rect x={42} y={46} width={4} height={4} rx={1} fill={p.mid} />
    <Circle cx={36} cy={41} r={4.5} fill={p.deep} />
  </>
));

export default PlanArt;
