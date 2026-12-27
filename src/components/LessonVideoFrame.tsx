import React, { useEffect, useState } from 'react';
import { getYouTubeVideoId } from './YouTubePlayer';
import { RotateCcw, WifiOff } from './icons';
import { posterUrl } from '../utils/videoPosters';

/**
 * The lesson video: the lesson's real board, sharp-cornered, with a player
 * bar under it (Boards design, 2026-12).
 *
 * Every lesson is a youtube-nocookie embed, and a bare embed opens on
 * YouTube's own chrome. So the frame opens on the lesson's real board
 * (i.ytimg.com, already allowed by the CSP's img-src) with our play button,
 * and the iframe is only created on press — which also spares a phone on a
 * slow connection the ~1 MB player until it is wanted.
 *
 * Poster order: the frame picked by eye for this video (videoPosters) →
 * YouTube's hq still → the course's own curated board (`fallback`), for the
 * videos whose every still is covered by the teacher's tablet menu. Never a
 * plain coloured block.
 *
 * Failure states (PRD §13 "video failure"): the lesson keeps its identity and
 * offers a retry. Offline, the frame says the video needs a connection
 * instead of starting a player that cannot load. Once playing, the bar holds
 * "Recharger la vidéo" and the provider's own page — never on top of the
 * provider's controls.
 *
 * Non-YouTube URLs, and any URL we can't read an id from, go straight to the
 * plain iframe.
 */
export interface PosterFallback {
  src: string;
  style?: React.CSSProperties;
}

export default function LessonVideoFrame({
  src,
  title,
  isCreole = false,
  offline = false,
  onRetry,
  onPlayingChange,
  minutes = 0,
  fallback = null,
  level = null,
}: {
  src: string;
  title: string;
  isCreole?: boolean;
  offline?: boolean;
  /** Remount the frame (the parent bumps its key). */
  onRetry?: () => void;
  /** Told when the real player is on screen. */
  onPlayingChange?: (playing: boolean) => void;
  /** Real length in minutes; 0 (unknown or the catalogue's placeholder) shows none. */
  minutes?: number;
  /** A real board from the same course, for videos with no usable still. */
  fallback?: PosterFallback | null;
  /** Class tag on the board's corner ("NS I"), when known. */
  level?: string | null;
}) {
  const L = (fr: string, ht: string) => (isCreole ? ht : fr);
  const id = safeId(src);
  const [playing, setPlaying] = useState(false);
  // 0: the picked frame, 1: YouTube's hq still, 2: the course board, 3: none.
  const firstStage = () => (id && posterUrl(id) ? 0 : fallback ? 2 : 3);
  const [stage, setStage] = useState(firstStage);

  // A new lesson starts framed again.
  useEffect(() => {
    setPlaying(false);
    setStage(firstStage());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, fallback?.src]);

  const live = !!id && playing && !offline;
  useEffect(() => { onPlayingChange?.(live); }, [live, onPlayingChange]);

  const next = () => setStage((s) => (s === 0 ? 1 : s === 1 && fallback ? 2 : 3));
  const poster = stage === 0
    ? posterUrl(id)
    : stage === 1
      ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg`
      : stage === 2 ? fallback?.src : null;
  const watchUrl = lessonVideoWatchUrl(src);
  const minutesLabel = minutes > 0 ? `${minutes} min` : '';

  const bar = (
    <div className="bd-player bd-lsn-video__bar">
      {live || !id ? (
        <>
          <span className="bd-lsn-video__state">{L('Lecture', 'Lekti')}</span>
          <span className="bd-player__track" aria-hidden="true" />
          {onRetry && (
            <button type="button" className="bd-lsn-video__barlink" onClick={onRetry}>
              {L('Recharger la vidéo', 'Rechaje videyo a')}
            </button>
          )}
        </>
      ) : (
        <>
          <button
            type="button"
            className="bd-lsn-video__barplay"
            onClick={() => setPlaying(true)}
            disabled={offline}
            aria-label={L('Lancer la vidéo', 'Lanse videyo a')}
          >
            <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M7 4.5v15l13-7.5z" fill="currentColor" /></svg>
          </button>
          <span className="bd-num">{minutesLabel ? `0:00 / ${minutesLabel}` : L('Vidéo de la leçon', 'Videyo leson an')}</span>
          <span className="bd-player__track" aria-hidden="true"><i style={{ width: 0 }} /></span>
        </>
      )}
      {watchUrl && (
        <a className="bd-lsn-video__barlink" href={watchUrl} target="_blank" rel="noopener noreferrer">
          {L('Ouvrir sur YouTube', 'Louvri sou YouTube')}
        </a>
      )}
    </div>
  );

  if (!id || (playing && !offline)) {
    return (
      <div className="bd-lsn-video">
        <div className="bd-board bd-lsn-video__board">
          <iframe
            key={src}
            src={id ? withParams(src) : src}
            title={title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        </div>
        {bar}
      </div>
    );
  }

  if (offline) {
    return (
      <div className="bd-lsn-video">
        <div className="bd-board bd-lsn-video__board bd-lsn-video__board--state" role="status">
          {poster && <img src={poster} alt="" decoding="async" style={stage === 2 ? fallback?.style : undefined} />}
          <span className="bd-lsn-video__veil">
            <WifiOff size={24} aria-hidden="true" />
            <strong>{L('La vidéo a besoin d’une connexion', 'Videyo a bezwen koneksyon')}</strong>
            <span>{L('Elle se chargera quand tu seras de nouveau en ligne.', 'L ap chaje lè ou gen entènèt ankò.')}</span>
            {onRetry && (
              <button type="button" className="bd-btn bd-btn--quiet bd-btn--sm" onClick={onRetry}>
                <RotateCcw size={15} aria-hidden="true" /> {L('Réessayer', 'Eseye ankò')}
              </button>
            )}
          </span>
        </div>
        {bar}
      </div>
    );
  }

  return (
    <div className="bd-lsn-video">
      <button
        type="button"
        className="bd-board bd-lsn-video__board bd-lsn-video__press"
        onClick={() => setPlaying(true)}
        aria-label={`${L('Lancer la vidéo', 'Lanse videyo a')} : ${title}`}
      >
        {poster ? (
          <img
            key={poster}
            src={poster}
            alt=""
            decoding="async"
            style={stage === 2 ? fallback?.style : undefined}
            // maxresdefault 404s on older uploads; YouTube then serves a 120×90
            // grey placeholder (200 OK), so check the natural size too.
            onLoad={(e) => {
              if (stage < 2 && (e.currentTarget as HTMLImageElement).naturalWidth <= 120) next();
            }}
            onError={next}
          />
        ) : (
          <span className="bd-lsn-video__name" aria-hidden="true">{title}</span>
        )}
        <span className="bd-board__play" aria-hidden="true" />
        {level && <span className="bd-board__lvl" aria-hidden="true">{level}</span>}
      </button>
      {bar}
    </div>
  );
}

/** The provider's own page for a lesson video — the supported fallback. */
export function lessonVideoWatchUrl(src: string): string | null {
  const id = safeId(src);
  return id ? `https://www.youtube.com/watch?v=${id}` : null;
}

function safeId(src: string): string | null {
  try {
    const id = getYouTubeVideoId(src);
    return id && id !== 'placeholder' && /^[\w-]{6,}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

/** The press already happened, so the player starts on load, without suggestions from other channels. */
function withParams(src: string): string {
  try {
    const u = new URL(src);
    u.searchParams.set('autoplay', '1');
    u.searchParams.set('rel', '0');
    u.searchParams.set('modestbranding', '1');
    u.searchParams.set('playsinline', '1');
    return u.toString();
  } catch {
    return src;
  }
}
