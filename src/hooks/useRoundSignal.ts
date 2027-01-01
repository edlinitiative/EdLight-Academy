import { useEffect, useRef } from 'react';
import { authedFetch } from '../services/firebase';

function send(open: boolean) {
  try {
    void Promise.resolve(authedFetch('/api/sandra-safety', { action: 'round', open })).catch(() => undefined);
  } catch {
    /* signed out or offline: nothing to tell */
  }
}

/**
 * Tell the server a game is being played, so Sandra refuses meanwhile
 * (api/sandra-safety). Closed when the round ends on screen; a page left in the
 * middle of a round stays signalled until the server expires it (10 min).
 */
export function useRoundSignal(active: boolean): void {
  const signalled = useRef(false);
  useEffect(() => {
    if (active === signalled.current) return;
    signalled.current = active;
    send(active);
  }, [active]);
}
