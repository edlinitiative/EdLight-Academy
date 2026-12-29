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
import MathCurveArt from './MathCurveArt';
import MathCompassArt from './MathCompassArt';
import MathFractionArt from './MathFractionArt';
import SignpostArt from './SignpostArt';
import AnnalesArt from './AnnalesArt';
import LadderArt from './LadderArt';
import GaugeArt from './GaugeArt';
import GoalArt from './GoalArt';
import MapHaitiArt from './MapHaitiArt';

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

/** Maths variants: chosen per chapter / topic by mathArtFor (./subjectIllustration),
 *  so a maths-heavy screen does not repeat one picture. `math` (the solids) is the fourth. */
export const MATH_VARIANTS = {
  mathCurve: MathCurveArt,
  mathCompass: MathCompassArt,
  mathFraction: MathFractionArt,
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
  signpost: SignpostArt,
  annales: AnnalesArt,
  ladder: LadderArt,
  gauge: GaugeArt,
  goal: GoalArt,
  mapHaiti: MapHaitiArt,
} as const;

export type SubjectIllustrationName = keyof typeof SUBJECT_ILLUSTRATIONS;
export type SectionIllustrationName = keyof typeof SECTION_ILLUSTRATIONS;
export type MathVariantName = keyof typeof MATH_VARIANTS;
export type IllustrationName = SubjectIllustrationName | MathVariantName | SectionIllustrationName;

export const ILLUSTRATIONS: Record<IllustrationName, IllustrationComponent> = {
  ...SUBJECT_ILLUSTRATIONS,
  ...MATH_VARIANTS,
  ...SECTION_ILLUSTRATIONS,
};

/**
 * ONE MEANING PER PICTURE (P4 R2). Each name stands for exactly one thing in
 * the app; wire a name only where it means what is written here. A new
 * meaning needs a new motif, not a reused one (tested: no two names share a
 * meaning). Screen workers: pick by meaning, not by look.
 */
export const ILLUSTRATION_MEANING: Record<IllustrationName, string> = {
  // Subjects (SubjectTile / subjectArtFor).
  math: 'Mathématiques (default; solids, espace, volumes, statistiques)',
  mathCurve: 'Mathématiques: fonctions, dérivées, limites, courbes',
  mathCompass: 'Mathématiques: géométrie, vecteurs, trigonométrie, barycentre',
  mathFraction: 'Mathématiques: nombres, algèbre, fractions, équations, complexes',
  physics: 'Physique',
  chemistry: 'Chimie',
  svt: 'SVT / biologie',
  history: 'Histoire-Géo (the subject)',
  french: 'Français',
  english: 'Anglais',
  spanish: 'Espagnol',
  kreyol: 'Kreyòl',
  economics: 'Économie',
  philosophy: 'Philosophie',
  informatics: 'Informatique',
  art: 'Art et musique / culture',
  generic: 'Any other subject or course (fallback)',
  // Sections.
  bac: 'Baccalauréat: the bac goal, Au Bac exercises, bac exams',
  prefac: 'Préfac / concours d\'entrée à l\'université',
  progress: 'Ta progression: stats and chapter tests (staircase)',
  arena: 'Arène / championnat (trophy)',
  school: 'Mon école / ton établissement',
  revision: 'Révision: mes points faibles, cartes à revoir',
  saved: 'Enregistré: leçons et questions sauvegardées',
  series: 'Séries originales (video episodes)',
  offline: 'Hors ligne / téléchargements',
  empty: 'Empty state: nothing here yet',
  done: 'Session terminée (result screen only, not list rows)',
  plan: 'Plan de révision (calendar)',
  citadel: 'Histoire d\'Haïti (game, covers)',
  mountain: 'Objectif « Progresser »: your own climb (Accueil goal tile, Progression honour)',
  duel: 'Duel 1 contre 1',
  quiz: 'Quiz express / partie rapide (stopwatch)',
  survival: 'Mode survie',
  interschool: 'Inter-écoles: classement des écoles (podium)',
  cards: 'Banque de questions',
  streak: 'Régularité: série de jours',
  signpost: 'Filière / orientation (choisir ta filière)',
  annales: 'Annales officielles (past papers)',
  ladder: 'Mode Histoire (Arène story mode)',
  gauge: 'Niveau / diagnostic (mesurer mon niveau, niveau estimé)',
  goal: 'Objectif collectif (school goal)',
  mapHaiti: 'Géographie d\'Haïti',
};

export {
  MathArt, PhysicsArt, ChemistryArt, SvtArt, HistoryArt, FrenchArt, EnglishArt, SpanishArt,
  KreyolArt, EconomicsArt, PhilosophyArt, InformaticsArt, ArtMusicArt, GenericArt,
  BacArt, PrefacArt, ProgressArt, ArenaArt, SchoolArt, RevisionArt, SavedArt, SeriesArt,
  OfflineArt, EmptyArt, DoneArt, PlanArt,
  CitadelArt, MountainArt, DuelArt, QuizArt, SurvivalArt, InterschoolArt, CardsArt, StreakArt,
  MathCurveArt, MathCompassArt, MathFractionArt, SignpostArt, AnnalesArt, LadderArt, GaugeArt, GoalArt, MapHaitiArt,
};
