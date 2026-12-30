/** A subject's drawing exported from the app, in the page's theme. */
import React from 'react';
import './GameArtImg.css';

const MATCHES: [RegExp, string][] = [
  [/math|matem/, 'math'],
  [/physi|fizik/, 'physics'],
  [/chimi|chimie|chemi/, 'chemistry'],
  [/svt|bio|science/, 'svt'],
  [/histoi|istwa|geo/, 'history'],
  [/philo|filozofi/, 'philosophy'],
  [/espagnol|panyol|spanish/, 'spanish'],
  [/anglais|angle|english/, 'english'],
  [/franc|frans/, 'french'],
  [/kreyol|creole/, 'kreyol'],
  [/econom|ekonomi/, 'economics'],
  [/inform/, 'informatics'],
  [/art|musi/, 'art'],
];

export function subjectArtName(subject: string): string {
  const s = String(subject || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return MATCHES.find(([re]) => re.test(s))?.[1] ?? 'generic';
}

export default function SubjectArtImg({ subject, art, className = '' }: { subject?: string; art?: string; className?: string }) {
  const name = art ?? subjectArtName(subject || '');
  return (
    <span className={`tnp-img bd-art ${className}`} aria-hidden="true">
      <img className="tnp-img--light" src={`/art/subject/${name}-light.svg`} alt="" />
      <img className="tnp-img--dark" src={`/art/subject/${name}-dark.svg`} alt="" />
    </span>
  );
}
