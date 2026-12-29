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
import TimedPaperArt from './TimedPaperArt';
import MedalArt from './MedalArt';
import ControllerArt from './ControllerArt';
import KeyChaptersArt from './KeyChaptersArt';
import AllExamsArt from './AllExamsArt';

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
  timedPaper: TimedPaperArt,
  medal: MedalArt,
  controller: ControllerArt,
  keyChapters: KeyChaptersArt,
  allExams: AllExamsArt,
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
  history: 'Histoire-Géo (the subject): a folded map in sand tones, a route to one pin (never three flag-like panels)',
  french: 'Français',
  english: 'Anglais',
  spanish: 'Espagnol',
  kreyol: 'Kreyòl',
  economics: 'Économie',
  philosophy: 'Philosophie',
  informatics: 'Informatique',
  art: 'Art et musique / culture',
  generic: 'Cours: courses in general (Explorer), and the fallback for any other subject',
  // Sections.
  bac: 'Baccalauréat: the bac goal, Au Bac exercises, bac exams',
  prefac: 'Préfac / concours d\'entrée à l\'université',
  progress: 'Ta progression: stats and chapter tests (staircase)',
  arena: 'Arène: the Arène itself and its Défi du jour (trophy). Not a champion, not a school ranking',
  school: 'Mon école / ton établissement',
  revision: 'Révision: mes points faibles, cartes à revoir (a flash card flipped front to back; not a reload arrow)',
  saved: 'Enregistré: leçons et questions sauvegardées',
  series: 'Séries originales (video episodes)',
  offline: 'Hors ligne / téléchargements',
  empty: 'Empty state: nothing here yet',
  done: 'Session terminée (result screen only, not list rows)',
  plan: 'Plan de révision (calendar)',
  citadel: 'Histoire d\'Haïti (game, covers)',
  mountain: 'Objectif « Progresser »: your own climb (Accueil goal tile, Progression honour)',
  duel: 'Duel 1 contre 1',
  quiz: 'Quiz express / quiz rapides: a short quick round (stopwatch). Not a bac blanc, not the games hub',
  survival: 'Mode survie',
  interschool: 'Inter-écoles: competition and ranking between schools (podium)',
  cards: 'Banque de questions',
  streak: 'Régularité: série de jours (the streak flame; not a grid of checks)',
  signpost: 'Filière / orientation (choisir ta filière)',
  annales: 'Annales officielles (past papers)',
  ladder: 'Mode Histoire (Arène story mode)',
  gauge: 'Niveau / diagnostic (mesurer mon niveau, niveau estimé)',
  goal: 'Objectif collectif (school goal): a target with a gold pennant in the bullseye. Not a climb (mountain), not tests (stairs)',
  mapHaiti: 'Géographie d\'Haïti',
  timedPaper: 'Bac blanc / examen blanc: a full timed mock paper',
  medal: 'Champion: the top student of a period (Mon école honours)',
  controller: 'Jeux: the games hub (Explorer)',
  keyChapters: 'Chapitres clés: the chapters most asked at the exam',
  allExams: 'Autres examens: every class and exam to choose from',
};

export {
  MathArt, PhysicsArt, ChemistryArt, SvtArt, HistoryArt, FrenchArt, EnglishArt, SpanishArt,
  KreyolArt, EconomicsArt, PhilosophyArt, InformaticsArt, ArtMusicArt, GenericArt,
  BacArt, PrefacArt, ProgressArt, ArenaArt, SchoolArt, RevisionArt, SavedArt, SeriesArt,
  OfflineArt, EmptyArt, DoneArt, PlanArt,
  CitadelArt, MountainArt, DuelArt, QuizArt, SurvivalArt, InterschoolArt, CardsArt, StreakArt,
  MathCurveArt, MathCompassArt, MathFractionArt, SignpostArt, AnnalesArt, LadderArt, GaugeArt, GoalArt, MapHaitiArt,
  TimedPaperArt, MedalArt, ControllerArt, KeyChaptersArt, AllExamsArt,
};
