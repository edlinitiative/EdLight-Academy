/**
 * assessmentLock — is an exam or a game open on this phone? While it is, Sandra
 * is unreachable (no button, and her screen only says why), even after the
 * student leaves the exam screen. The server refuses too (/api/chat).
 *
 * Every lock has an end, so nobody is ever locked out for good.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type LockKind = 'exam' | 'competition';
type Lock = { kind: LockKind; until: number };

const KEY = 'edlight:sandra:locks';
const ROUND_TTL_MS = 10 * 60 * 1000; // same as the server's
const SAFETY_URL = 'https://academy.edlight.org/api/sandra-safety';

export const LOCK_MESSAGE: Record<LockKind, { fr: string; ht: string }> = {
  exam: {
    fr: 'Sandra est en pause : un examen est encore ouvert. Remets ta copie, ou reviens un peu plus tard. Si quelque chose ne va pas, parle à un adulte de confiance.',
    ht: 'Sandra ap tann : yon egzamen toujou louvri. Remèt kopi ou, oswa tounen yon ti kras pita. Si yon bagay pa bon, pale ak yon granmoun ou fè konfyans.',
  },
  competition: {
    fr: 'Sandra est en pause pendant une partie. Reviens après. Si quelque chose ne va pas, parle à un adulte de confiance.',
    ht: 'Sandra ap tann pandan yon pati. Tounen apre. Si yon bagay pa bon, pale ak yon granmoun ou fè konfyans.',
  },
};

let locks: Record<string, Lock> = {};
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const save = () => { AsyncStorage.setItem(KEY, JSON.stringify(locks))?.catch(() => {}); };

// Locks survive the app being killed; one taken since launch wins.
Promise.resolve(AsyncStorage.getItem(KEY))
  .then((raw) => {
    if (!raw) return;
    locks = { ...JSON.parse(raw), ...locks };
    emit();
  })
  .catch(() => {});

export function lockAssessment(key: string, kind: LockKind, until: number): void {
  locks = { ...locks, [key]: { kind, until } };
  save();
  emit();
}

export function unlockAssessment(key: string): void {
  if (!locks[key]) return;
  const { [key]: _gone, ...rest } = locks;
  locks = rest;
  save();
  emit();
}

const live = (now: number) => Object.values(locks).filter((l) => l.until > now);

export function openAssessment(now = Date.now()): LockKind | null {
  const open = live(now);
  if (!open.length) return null;
  return open.some((l) => l.kind === 'exam') ? 'exam' : 'competition';
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => { listeners.delete(l); };
};

export function useAssessmentLock(): LockKind | null {
  const kind = useSyncExternalStore(subscribe, () => openAssessment());
  const [, setTick] = useState(0);
  // Re-read when the next lock runs out.
  useEffect(() => {
    if (!kind) return;
    const next = Math.min(...live(Date.now()).map((l) => l.until));
    const timer = setTimeout(() => setTick((n) => n + 1), Math.max(0, next - Date.now()) + 50);
    return () => clearTimeout(timer);
  });
  return kind;
}

/** Duels, trivia and games happen on the phone only: the server has to be told. */
async function signalRound(open: boolean): Promise<void> {
  try {
    const { auth } = require('./firebase') as typeof import('./firebase');
    const token = await auth.currentUser?.getIdToken();
    if (!token) return;
    await fetch(SAFETY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action: 'round', open }),
    });
  } catch {
    /* offline: the server cannot be asked either */
  }
}

let rounds = 0;

/**
 * Hold the lock while a round is on screen. Released when the round ends; a
 * screen left in the middle of a round keeps it until it expires (10 min).
 */
export function useCompetitiveRound(active: boolean): void {
  const key = useRef<string>('');
  if (!key.current) key.current = `round:${Date.now()}:${rounds++}`;
  const held = useRef(false);
  useEffect(() => {
    if (active === held.current) return;
    held.current = active;
    if (active) lockAssessment(key.current, 'competition', Date.now() + ROUND_TTL_MS);
    else unlockAssessment(key.current);
    void signalRound(active);
  }, [active]);
}
