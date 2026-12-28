import React from 'react';
import { Path } from 'react-native-svg';
import { defineIllustration, STROKE } from './base';

/** Offline: a cloud with a download arrow. */
const OfflineArt = defineIllustration('offline', 'general', (p) => (
  <>
    <Path d="M19 43C12 43 9 37 11 32C12.5 28 16 26.5 19.5 27C20.5 20 26 16 32 16C39 16 43.5 21 44.5 26.5C50 26.5 54 30.5 54 35C54 39.5 50.5 43 46 43Z" fill={p.paper} stroke={p.deep} {...STROKE} />
    <Path d="M32 26V46M26 40L32 46L38 40" fill="none" stroke={p.deep} {...STROKE} strokeWidth={2.4} />
    <Path d="M24 53H40" stroke={p.mid} {...STROKE} strokeWidth={2.4} />
  </>
));

export default OfflineArt;
