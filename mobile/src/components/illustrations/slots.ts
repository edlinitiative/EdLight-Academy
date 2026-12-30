/**
 * Screen slots → illustration (P4 R3). ONE MEANING PER PICTURE, enforced where
 * screens wire the art, not only in the registry.
 *
 * Every place a screen shows a section illustration has a slot key here
 * ('<screen>.<thing>'). Screens call `artFor('examens.bacBlanc')` instead of
 * writing a name literal, so the whole app's wiring is reviewable in one
 * table and tested:
 *   - each slot names a `concept` (what the picture means in that place);
 *   - one picture → one concept, and one concept → one picture, across ALL
 *     slots (illustrations.test: 'slots').
 * Reusing a picture for a different idea fails the test: add a motif instead.
 *
 * Subject art (SubjectTile / subjectArtFor) and the game identities
 * (components/games/gameArt) are resolved per subject / game and are not slots.
 */
import type { IllustrationName } from './registry';

export type ArtSlot = { art: IllustrationName; concept: string };

export const ART_SLOTS = {
  // Accueil: Explorer row (40pt tiles).
  'explorer.cours': { art: 'generic', concept: 'courses' },
  'explorer.questions': { art: 'cards', concept: 'question-bank' },
  'explorer.revision': { art: 'revision', concept: 'revision' },
  'explorer.examens': { art: 'bac', concept: 'bac' },
  'explorer.arene': { art: 'arena', concept: 'arena' },
  'explorer.jeux': { art: 'controller', concept: 'games' },
  'explorer.plan': { art: 'plan', concept: 'revision-plan' },
  'explorer.horsLigne': { art: 'offline', concept: 'offline' },
  // Accueil: goals, rows.
  'accueil.goalBac': { art: 'bac', concept: 'bac' },
  'accueil.goalPrefac': { art: 'prefac', concept: 'prefac' },
  'accueil.goalProgress': { art: 'mountain', concept: 'own-climb' },
  'accueil.examenBlanc': { art: 'timedPaper', concept: 'mock-exam' },
  'accueil.niveau': { art: 'gauge', concept: 'level' },
  'accueil.ecole': { art: 'school', concept: 'my-school' },
  // Examens.
  'examens.bac': { art: 'bac', concept: 'bac' },
  'examens.prefac': { art: 'prefac', concept: 'prefac' },
  'examens.autres': { art: 'allExams', concept: 'other-exams' },
  'examens.quizRapides': { art: 'quiz', concept: 'quick-quiz' },
  'examens.annales': { art: 'annales', concept: 'annales' },
  'examens.bacBlanc': { art: 'timedPaper', concept: 'mock-exam' },
  'examens.plan': { art: 'plan', concept: 'revision-plan' },
  'examens.pointsFaibles': { art: 'revision', concept: 'revision' },
  'examens.chapitresCles': { art: 'keyChapters', concept: 'key-chapters' },
  'examens.horsLigne': { art: 'offline', concept: 'offline' },
  'examens.filiere': { art: 'signpost', concept: 'orientation' },
  /** Concours: "Choisir ton école visée" is the same choice of path as the filière. */
  'examens.ecoleVisee': { art: 'signpost', concept: 'orientation' },
  'examens.niveau': { art: 'gauge', concept: 'level' },
  // Mon plan (WeekPlan day rows).
  'plan.examenBlanc': { art: 'timedPaper', concept: 'mock-exam' },
  // Cours tab + chapter page.
  'cours.banqueQuestions': { art: 'cards', concept: 'question-bank' },
  'cours.tests': { art: 'progress', concept: 'chapter-tests' },
  'cours.revision': { art: 'revision', concept: 'revision' },
  'cours.auBac': { art: 'bac', concept: 'bac' },
  'cours.enregistre': { art: 'saved', concept: 'saved' },
  'cours.horsLigne': { art: 'offline', concept: 'offline' },
  'cours.vide': { art: 'empty', concept: 'empty' },
  'cours.series': { art: 'series', concept: 'original-series' },
  // Arène.
  'arene.defiDuJour': { art: 'arena', concept: 'arena' },
  'arene.duel': { art: 'duel', concept: 'duel' },
  'arene.quizExpress': { art: 'quiz', concept: 'quick-quiz' },
  'arene.modeHistoire': { art: 'ladder', concept: 'story-mode' },
  'arene.survie': { art: 'survival', concept: 'survival' },
  'arene.interEcoles': { art: 'interschool', concept: 'interschool' },
  'arene.tournoi': { art: 'interschool', concept: 'interschool' },
  'arene.ecole': { art: 'school', concept: 'my-school' },
  // Mon école.
  'ecole.hero': { art: 'school', concept: 'my-school' },
  'ecole.goal': { art: 'goal', concept: 'school-goal' },
  'ecole.classement': { art: 'interschool', concept: 'interschool' },
  'ecole.jouerArene': { art: 'arena', concept: 'arena' },
  'ecole.champion': { art: 'medal', concept: 'champion' },
  'ecole.progression': { art: 'mountain', concept: 'own-climb' },
  'ecole.regularite': { art: 'streak', concept: 'streak' },
  // Profil (sweep 12-29): earned achievements, "Mon espace".
  'profil.succesSerie': { art: 'streak', concept: 'streak' },
  'profil.succesQuiz': { art: 'quiz', concept: 'quick-quiz' },
  'profil.horsLigne': { art: 'offline', concept: 'offline' },
  'profil.progression': { art: 'mountain', concept: 'own-climb' },
  // Bienvenue (first-run flow): the welcome scene, the two languages, the Bac séries.
  'bienvenue.hero': { art: 'mapHaiti', concept: 'welcome' },
  'bienvenue.kreyol': { art: 'kreyol', concept: 'language-kreyol' },
  'bienvenue.francais': { art: 'french', concept: 'language-french' },
  'bienvenue.serieSVT': { art: 'svt', concept: 'serie-svt' },
  'bienvenue.serieSMP': { art: 'physics', concept: 'serie-smp' },
  'bienvenue.serieSES': { art: 'economics', concept: 'serie-ses' },
  'bienvenue.serieLET': { art: 'philosophy', concept: 'serie-lettres' },
  'bienvenue.serieARTS': { art: 'art', concept: 'serie-arts' },
  // Mes amis: the empty friend list (friends are who you duel).
  'amis.vide': { art: 'duel', concept: 'duel' },
  // Shared states.
  'etat.vide': { art: 'empty', concept: 'empty' },
  'etat.horsLigne': { art: 'offline', concept: 'offline' },
  'etat.termine': { art: 'done', concept: 'session-done' },
  'etat.enregistre': { art: 'saved', concept: 'saved' },
} as const satisfies Record<string, ArtSlot>;

export type ArtSlotKey = keyof typeof ART_SLOTS;

/** The illustration for a screen slot. */
export function artFor(slot: ArtSlotKey): IllustrationName {
  return ART_SLOTS[slot].art;
}
