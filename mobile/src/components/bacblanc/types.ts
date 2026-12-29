/**
 * The view the Bac blanc screens render (SPEC-BACBLANC §7 "View model B
 * codes against"). Structural copies of Worker A's shapes so the components
 * stay free of storage imports; useBacBlanc's view must satisfy them.
 */
export type PaperState = 'todo' | 'running' | 'done' | 'pending' | 'unmarked' | 'notSat' | 'abandoned' | 'noPaper';

export type PaperView = {
  subject: string;
  examId: string | null;
  year: number | null;
  coef: number;
  minutes: number | null;
  points: number | null;
  state: PaperState;
  /** running: time left now. */
  remainingMs?: number;
  /** running: wall-clock deadline (preferred over remainingMs for a live count). */
  deadlineMs?: number | null;
  /** handed in: time used. */
  usedMs?: number;
  note20?: number | null;
  coverage?: { marked: number; available: number } | null;
  delta?: number | null;
  /** Handed in by the clock (deadline passed). */
  autoHandIn?: boolean;
};

export type HeroView =
  | { kind: 'count'; done: number; total: number }
  | {
    kind: 'moyenne';
    value: number;
    target20: number | null;
    delta: number | null;
    noted: number;
    total: number;
    excluded: string[];
    dateMs: number;
    /** OWNER DECISION: AI-graded points count in the /20, and the report says so. */
    aiPoints?: number;
  };

export type FocusView = { chapterId: string; title: string; lost: number; subject?: string };
