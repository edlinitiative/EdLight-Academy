import React from 'react';
import { defineIllustration } from './base';

/** Kreyòl: a tanbou, the tall Haitian drum, its skin laced down to the band. */
const KreyolArt = defineIllustration('kreyol', 'kreyol', (k) => {
  const { p } = k;
  return (
    <>
    {k.el(65, 110, 32, 3, { fill: p.mid })}
    {k.pa('M48 96L44 108H54L58 100H72L76 108H86L82 96Z', { fill: p.deep, line: true })}
    {k.pa('M38 32Q34 68 46 98H84Q96 68 92 32Z', { fill: p.deep, hero: true })}
    {k.pa('M37 72Q65 80 93 72L91 84Q65 92 39 84Z', { fill: p.warm })}
    {k.ln('M47 40L45 46M59 41V47M71 41V47M83 40L85 46', { c: p.paper })}
    {k.ln('M38 32Q34 68 46 98H84Q96 68 92 32')}
    {k.ln('M37 72Q65 80 93 72M39 84Q65 92 91 84')}
    {k.el(65, 32, 27, 8, { line: true })}
    {k.ln('M86 14L104 32M108 20L92 36', { w: 1.6 })}
    {k.ci(86, 14, 4, { fill: p.gold, line: true })}
    {k.ci(108, 20, 4, { fill: p.gold, line: true })}
    </>
  );
});

export default KreyolArt;
