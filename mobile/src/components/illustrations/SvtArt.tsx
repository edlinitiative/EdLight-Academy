import React from 'react';
import { Path } from 'react-native-svg';
import { defineIllustration, STROKE } from './base';

/** SVT / Biologie: two leaves on a stem. */
const SvtArt = defineIllustration('svt', 'svt', (p) => (
  <>
    <Path d="M22 46C14 44 10 36 12 27C20 29 24 37 22 46Z" fill={p.mid} />
    <Path d="M22 46C18 30 30 16 48 16C48 34 38 46 22 46Z" fill={p.deep} />
    <Path d="M24 44L44 20M32 34.5L39 35.5M30 37L29.5 30" fill="none" stroke={p.paper} {...STROKE} strokeWidth={1.6} />
    <Path d="M22 46L15 53" stroke={p.deep} {...STROKE} />
  </>
));

export default SvtArt;
