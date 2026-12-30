/**
 * A tournament's face: its template's colour and large art with the name in
 * front. The same drawing as the app (mobile TournamentPoster): the creation
 * page's live preview and the tournament page itself.
 */
import React from 'react';
import type { TournamentTemplate, TournamentTheme } from '../../../shared/tournois/themes';
import './TournamentPoster.css';

export const templateVars = (tpl: TournamentTemplate) =>
  ({ '--tnp-bg': tpl.bg, '--tnp-raised': tpl.raised, '--tnp-accent': tpl.accent }) as React.CSSProperties;

/** A game illustration, in the page's theme. `kind` "tile" has its pastel ground. */
export function GameArtImg({ art, kind = 'motif', className = '' }: { art: string; kind?: 'motif' | 'tile'; className?: string }) {
  return (
    <span className={`tnp-img ${className}`} aria-hidden="true">
      <img className="tnp-img--light" src={`/art/game/${art}-${kind}-light.svg`} alt="" />
      <img className="tnp-img--dark" src={`/art/game/${art}-${kind}-dark.svg`} alt="" />
    </span>
  );
}

/** Squared paper and the citadel's crenels run edge to edge. */
function Spread({ theme }: { theme: 'maths' | 'ayiti' }) {
  const id = `tnp-${theme}`;
  return (
    <svg className="tnp-spread" aria-hidden="true" width="100%" height="100%">
      <defs>
        {theme === 'maths' ? (
          <pattern id={id} width="30" height="30" patternUnits="userSpaceOnUse">
            <path d="M30 0H0V30" fill="none" stroke="#fff" strokeOpacity="0.08" strokeWidth="1.5" />
          </pattern>
        ) : (
          <pattern id={id} width="60" height="90" patternUnits="userSpaceOnUse">
            <path d="M0 34h30v-22h30v22M0 64h30v-22h30v22" fill="none" stroke="#fff" strokeOpacity="0.09" strokeWidth="10" />
          </pattern>
        )}
      </defs>
      <rect width="100%" height={theme === 'maths' ? '100%' : 90} fill={`url(#${id})`} />
    </svg>
  );
}

/** Each template's own drawing behind its art, so no two posters read alike. */
function Pattern({ theme }: { theme: TournamentTheme }) {
  const line = { stroke: '#fff', strokeOpacity: 0.09, fill: 'none' };
  if (theme === 'sciences') {
    return <g {...line} strokeWidth={6}>{[0, 60, 120].map((a) => <ellipse key={a} cx={120} cy={120} rx={114} ry={52} transform={`rotate(${a} 120 120)`} />)}</g>;
  }
  if (theme === 'langues') {
    return (
      <g {...line} strokeWidth={10}>
        <path d="M24 34h132a12 12 0 0 1 12 12v78a12 12 0 0 1-12 12H76l-34 30v-30H24a12 12 0 0 1-12-12V46a12 12 0 0 1 12-12z" />
        <rect x={88} y={96} width={140} height={100} rx={12} />
      </g>
    );
  }
  if (theme === 'finale') {
    return (
      <g fill="#fff" fillOpacity={0.06}>
        {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((a) => <path key={a} d="M120 120L107 6h26z" transform={`rotate(${a} 120 120)`} />)}
      </g>
    );
  }
  return <g {...line} strokeWidth={14}><circle cx={120} cy={120} r={104} /><circle cx={120} cy={120} r={78} /></g>;
}

/** The pattern and art, for any block painted in the template's colour. */
export function PosterDecor({ template }: { template: TournamentTemplate }) {
  const spread = template.id === 'maths' || template.id === 'ayiti';
  return (
    <>
      {spread ? <Spread theme={template.id as 'maths' | 'ayiti'} /> : null}
      <div className="tnp-art" aria-hidden="true">
        {spread ? null : <svg className="tnp-art__pattern" viewBox="0 0 240 240"><Pattern theme={template.id} /></svg>}
        <GameArtImg art={template.art} className="tnp-art__img" />
      </div>
    </>
  );
}

export default function TournamentPoster({ template, title, lines }: {
  template: TournamentTemplate; title: string; lines: string[];
}) {
  return (
    <div className="tnp tnp-skin" style={templateVars(template)} data-testid="tn-poster" data-template={template.id}>
      <PosterDecor template={template} />
      <div className="tnp__text">
        <p className="tnp__title">{title}</p>
        {lines.filter(Boolean).map((line, i) => (
          <p key={line} className={i === 0 ? 'tnp__facts' : 'tnp__when'}>{line.replace(/(\d) /g, '$1\u00a0')}</p>
        ))}
      </div>
    </div>
  );
}
