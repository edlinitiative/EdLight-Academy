/**
 * tournois/themes — the set templates a tournament can be created from. Each is
 * an identity (colours + art) plus the settings it starts with, so creating one
 * takes a name and a tap, and no two kinds of tournament look alike.
 *
 * Pure data: the API only needs the ids (validateTournamentInput), the apps
 * read the rest.
 */
import type { TournamentFormat } from './config';

export const TOURNAMENT_THEMES = ['classique', 'maths', 'sciences', 'ayiti', 'langues', 'finale'] as const;
export type TournamentTheme = (typeof TOURNAMENT_THEMES)[number];

export interface TournamentTemplate {
  id: TournamentTheme;
  name: [fr: string, ht: string];
  /** An example name, shown as the placeholder. */
  example: [fr: string, ht: string];
  /** Poster fill (dark enough for white text in both app themes). */
  bg: string;
  /** A raised tile on the poster. */
  raised: string;
  /** Text and marks on `bg`. */
  accent: string;
  /** A GAME_ART key. */
  art: string;
  preset: {
    format: TournamentFormat;
    categories: string[];
    questionCount: number;
    secondsPerQuestion: number;
    windowHours: number;
    roundCount: number;
    roundHours: number;
    maxPlayers: number;
  };
}

const base = { windowHours: 24, roundCount: 5, roundHours: 24, maxPlayers: 16 };

export const TOURNAMENT_TEMPLATES: readonly TournamentTemplate[] = [
  {
    id: 'classique',
    name: ['Classique', 'Klasik'],
    example: ['Le défi du vendredi', 'Defi vandredi a'],
    bg: '#142440', raised: '#2C4A82', accent: '#E5B450', art: 'arena-champ',
    preset: { ...base, format: 'live', categories: ['maths_eclair', 'sciences', 'histoire_haiti'], questionCount: 10, secondsPerQuestion: 20 },
  },
  {
    id: 'maths',
    name: ['Maths', 'Matematik'],
    example: ['Sprint de calcul', 'Kous kalkil'],
    bg: '#132F73', raised: '#21448F', accent: '#A9C4FF', art: 'maths_eclair',
    preset: { ...base, format: 'live', categories: ['maths_eclair'], questionCount: 10, secondsPerQuestion: 15 },
  },
  {
    id: 'sciences',
    name: ['Sciences', 'Syans'],
    example: ['Labo des NS', 'Labo NS yo'],
    bg: '#0C3B30', raised: '#175244', accent: '#8BE0BC', art: 'sciences',
    preset: { ...base, format: 'window', categories: ['sciences', 'bio_corps', 'chimie_symboles'], questionCount: 15, secondsPerQuestion: 20, windowHours: 72 },
  },
  {
    id: 'ayiti',
    name: ['Ayiti', 'Ayiti'],
    example: ['La semaine Ayiti', 'Semèn Ayiti a'],
    bg: '#5B2416', raised: '#743322', accent: '#FFC39E', art: 'histoire_haiti',
    preset: { ...base, format: 'rounds', categories: ['histoire_haiti', 'geo_haiti', 'culture_haiti', 'personnalites_haiti'], questionCount: 10, secondsPerQuestion: 20 },
  },
  {
    id: 'langues',
    name: ['Langues', 'Lang'],
    example: ['Mots et proverbes', 'Mo ak pwovèb'],
    bg: '#32215C', raised: '#453078', accent: '#CDBBFF', art: 'anglais_vocab',
    preset: { ...base, format: 'window', categories: ['anglais_vocab', 'proverbes_haiti'], questionCount: 10, secondsPerQuestion: 20, windowHours: 72 },
  },
  {
    id: 'finale',
    name: ['Grande finale', 'Gran final'],
    example: ['La finale de la classe', 'Final klas la'],
    bg: '#17171B', raised: '#24242C', accent: '#F0C25C', art: 'arena-duel',
    preset: { ...base, format: 'bracket', categories: ['maths_eclair', 'sciences', 'histoire_haiti', 'capitals'], questionCount: 10, secondsPerQuestion: 15 },
  },
];

export function isTournamentTheme(v: unknown): v is TournamentTheme {
  return typeof v === 'string' && (TOURNAMENT_THEMES as readonly string[]).includes(v);
}

/**
 * The identity a tournament is drawn with: the one its creator chose, else (a
 * tournament made before templates, or on the web) one that fits what it asks.
 */
export function templateFor(t: { theme?: unknown; format?: string; categories?: readonly string[] }): TournamentTemplate {
  const byId = (id: TournamentTheme) => TOURNAMENT_TEMPLATES.find((x) => x.id === id)!;
  if (isTournamentTheme(t.theme)) return byId(t.theme);
  if (t.format === 'bracket') return byId('finale');
  const cats = t.categories ?? [];
  if (cats.length) {
    const fits = TOURNAMENT_TEMPLATES.find(
      (x) => x.id !== 'classique' && x.id !== 'finale' && cats.every((c) => x.preset.categories.includes(c)),
    );
    if (fits) return fits;
  }
  return byId('classique');
}
