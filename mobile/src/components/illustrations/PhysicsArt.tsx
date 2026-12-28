import React from 'react';
import { Circle, Ellipse } from 'react-native-svg';
import { defineIllustration, STROKE } from './base';

/** Physique: an atom, three orbits around a nucleus. */
const PhysicsArt = defineIllustration('physics', 'physics', (p) => (
  <>
    <Ellipse cx={32} cy={32} rx={8} ry={21} fill="none" stroke={p.mid} {...STROKE} />
    <Ellipse cx={32} cy={32} rx={21} ry={8} fill="none" stroke={p.deep} {...STROKE} transform="rotate(30 32 32)" />
    <Ellipse cx={32} cy={32} rx={21} ry={8} fill="none" stroke={p.deep} {...STROKE} transform="rotate(-30 32 32)" />
    <Circle cx={32} cy={32} r={5} fill={p.deep} />
    <Circle cx={50.2} cy={42.5} r={3} fill={p.paper} stroke={p.deep} {...STROKE} />
  </>
));

export default PhysicsArt;
