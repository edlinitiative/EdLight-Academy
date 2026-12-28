import React from 'react';
import { Circle, Path } from 'react-native-svg';
import { defineIllustration, STROKE } from './base';

/** Philosophie: a balance, weighing two ideas. */
const PhilosophyArt = defineIllustration('philosophy', 'philosophy', (p) => (
  <>
    <Path d="M32 16V47" stroke={p.deep} {...STROKE} strokeWidth={2.5} />
    <Path d="M22 52H42L38 47H26Z" fill={p.deep} />
    <Path d="M14 22H50" stroke={p.deep} {...STROKE} />
    <Circle cx={32} cy={15} r={3} fill={p.deep} />
    <Path d="M14 22L9 36M14 22L19 36M50 22L45 36M50 22L55 36" fill="none" stroke={p.deep} {...STROKE} strokeWidth={1.4} />
    <Path d="M8 36A6 4.5 0 0 0 20 36Z" fill={p.mid} stroke={p.deep} {...STROKE} strokeWidth={1.6} />
    <Path d="M44 36A6 4.5 0 0 0 56 36Z" fill={p.mid} stroke={p.deep} {...STROKE} strokeWidth={1.6} />
  </>
));

export default PhilosophyArt;
