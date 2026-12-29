/** Registry of every drawing (see index.ts for usage notes). */
import type { IllustrationComponent } from './base';
import MathArt from './MathArt';
import PhysicsArt from './PhysicsArt';
import ChemistryArt from './ChemistryArt';
import SvtArt from './SvtArt';
import HistoryArt from './HistoryArt';
import FrenchArt from './FrenchArt';
import EnglishArt from './EnglishArt';
import SpanishArt from './SpanishArt';
import KreyolArt from './KreyolArt';
import EconomicsArt from './EconomicsArt';
import PhilosophyArt from './PhilosophyArt';
import InformaticsArt from './InformaticsArt';
import ArtMusicArt from './ArtMusicArt';
import GenericArt from './GenericArt';
import BacArt from './BacArt';
import PrefacArt from './PrefacArt';
import ProgressArt from './ProgressArt';
import ArenaArt from './ArenaArt';
import SchoolArt from './SchoolArt';
import RevisionArt from './RevisionArt';
import SavedArt from './SavedArt';
import SeriesArt from './SeriesArt';
import OfflineArt from './OfflineArt';
import EmptyArt from './EmptyArt';
import DoneArt from './DoneArt';
import PlanArt from './PlanArt';
import CitadelArt from './CitadelArt';
import MountainArt from './MountainArt';
import DuelArt from './DuelArt';
import QuizArt from './QuizArt';
import SurvivalArt from './SurvivalArt';
import InterschoolArt from './InterschoolArt';
import CardsArt from './CardsArt';
import StreakArt from './StreakArt';

export const SUBJECT_ILLUSTRATIONS = {
  math: MathArt,
  physics: PhysicsArt,
  chemistry: ChemistryArt,
  svt: SvtArt,
  history: HistoryArt,
  french: FrenchArt,
  english: EnglishArt,
  spanish: SpanishArt,
  kreyol: KreyolArt,
  economics: EconomicsArt,
  philosophy: PhilosophyArt,
  informatics: InformaticsArt,
  art: ArtMusicArt,
  generic: GenericArt,
} as const;

export const SECTION_ILLUSTRATIONS = {
  bac: BacArt,
  prefac: PrefacArt,
  progress: ProgressArt,
  arena: ArenaArt,
  school: SchoolArt,
  revision: RevisionArt,
  saved: SavedArt,
  series: SeriesArt,
  offline: OfflineArt,
  empty: EmptyArt,
  done: DoneArt,
  plan: PlanArt,
  citadel: CitadelArt,
  mountain: MountainArt,
  duel: DuelArt,
  quiz: QuizArt,
  survival: SurvivalArt,
  interschool: InterschoolArt,
  cards: CardsArt,
  streak: StreakArt,
} as const;

export type SubjectIllustrationName = keyof typeof SUBJECT_ILLUSTRATIONS;
export type SectionIllustrationName = keyof typeof SECTION_ILLUSTRATIONS;
export type IllustrationName = SubjectIllustrationName | SectionIllustrationName;

export const ILLUSTRATIONS: Record<IllustrationName, IllustrationComponent> = {
  ...SUBJECT_ILLUSTRATIONS,
  ...SECTION_ILLUSTRATIONS,
};

export {
  MathArt, PhysicsArt, ChemistryArt, SvtArt, HistoryArt, FrenchArt, EnglishArt, SpanishArt,
  KreyolArt, EconomicsArt, PhilosophyArt, InformaticsArt, ArtMusicArt, GenericArt,
  BacArt, PrefacArt, ProgressArt, ArenaArt, SchoolArt, RevisionArt, SavedArt, SeriesArt,
  OfflineArt, EmptyArt, DoneArt, PlanArt,
  CitadelArt, MountainArt, DuelArt, QuizArt, SurvivalArt, InterschoolArt, CardsArt, StreakArt,
};
