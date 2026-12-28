import React from 'react';
import { Circle, Ellipse, Path } from 'react-native-svg';
import { defineIllustration, STROKE } from './base';

/** Art & Musique: a paint palette and a note. */
const ArtMusicArt = defineIllustration('art', 'art', (p) => (
  <>
    <Path d="M30 14C16 14 8 24 8 34C8 46 18 52 28 50C33 49 32 44 30 42C28 39 31 36 35 37C42 39 47 36 47 28C47 20 40 14 30 14Z" fill={p.paper} stroke={p.deep} {...STROKE} />
    <Circle cx={20} cy={24} r={3.2} fill={p.deep} />
    <Circle cx={30} cy={21} r={3} fill={p.mid} />
    <Circle cx={39} cy={26} r={2.8} fill={p.deep} />
    <Circle cx={16.5} cy={35} r={3} fill={p.mid} />
    <Path d="M53 18V42" stroke={p.deep} {...STROKE} strokeWidth={2.4} />
    <Ellipse cx={49} cy={43} rx={4.6} ry={3.5} fill={p.deep} transform="rotate(-20 49 43)" />
    <Path d="M53 18C56 22 59 24 58 30" fill="none" stroke={p.deep} {...STROKE} strokeWidth={2.4} />
  </>
));

export default ArtMusicArt;
