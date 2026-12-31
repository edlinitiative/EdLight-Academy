/** A game illustration exported from the app, in the page's theme. */
import React from 'react';
import './GameArtImg.css';

/** `kind` "tile" has its pastel ground; "motif" is the drawing alone. */
export default function GameArtImg({ art, kind = 'motif', className = '' }: { art: string; kind?: 'motif' | 'tile'; className?: string }) {
  return (
    <span className={`tnp-img ${className}`} aria-hidden="true">
      <img className="tnp-img--light" src={`/art/game/${art}-${kind}-light.svg`} alt="" />
      <img className="tnp-img--dark" src={`/art/game/${art}-${kind}-dark.svg`} alt="" />
    </span>
  );
}
