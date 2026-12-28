/**
 * Hint copy speaks "tu", like the rest of the app (R8; R20 decision 1).
 *
 * The authored hints (exam JSON, Dec 2026 generation pass) mostly address the
 * student as "vous": "Rappelez-vous la définition…", "Pensez à…", "N'oubliez
 * pas…". Rewriting ~20k hints is a content pass; until then the common forms
 * are normalised at render:
 *
 *   imperatives        Calculez → Calcule, Considérez → Considère,
 *                      Choisissez → Choisis, Écrivez → Écris, Prenez → Prends
 *   pronominal         Rappelez-vous → Rappelle-toi, Assurez-vous → Assure-toi
 *   "vous" + verb      vous pouvez → tu peux, vous obtenez → tu obtiens
 *   vos                → tes
 *
 * Only where it is safe: a capitalised "-ez" word is rewritten only at the
 * start of a sentence (or with "-vous"), so a name such as "Cortez" mid-
 * sentence is left alone; "chez", "assez", "nez" are never verbs; "votre"
 * stays (ton / ta needs the noun's gender). Anything else is left as written.
 *
 * Also: a leading "1. " / "2) " the author numbered the hint with is dropped
 * (the hint box numbers what it shows).
 */

const L = 'A-Za-zÀ-ÖØ-öø-ÿŒœ';
const NOT_VERBS = new Set(['chez', 'assez', 'nez', 'rez', 'suez']);

/** 3rd-group (and other irregular) imperatives: "-ez" form (lowercase) → "tu" form. */
const IRREGULAR: Record<string, string> = {
  lisez: 'lis', relisez: 'relis', élisez: 'élis',
  écrivez: 'écris', décrivez: 'décris', inscrivez: 'inscris', réécrivez: 'réécris', transcrivez: 'transcris',
  construisez: 'construis', traduisez: 'traduis', réduisez: 'réduis', déduisez: 'déduis', produisez: 'produis',
  introduisez: 'introduis', conduisez: 'conduis', reproduisez: 'reproduis',
  résolvez: 'résous', concluez: 'conclus', incluez: 'inclus', excluez: 'exclus',
  partez: 'pars', repartez: 'repars', sortez: 'sors', servez: 'sers', dormez: 'dors', sentez: 'sens', ressentez: 'ressens',
  prenez: 'prends', reprenez: 'reprends', comprenez: 'comprends', apprenez: 'apprends', surprenez: 'surprends',
  mettez: 'mets', remettez: 'remets', permettez: 'permets', admettez: 'admets', omettez: 'omets', transmettez: 'transmets', soumettez: 'soumets',
  tenez: 'tiens', retenez: 'retiens', obtenez: 'obtiens', maintenez: 'maintiens', contenez: 'contiens', détenez: 'détiens',
  venez: 'viens', revenez: 'reviens', souvenez: 'souviens', devenez: 'deviens', prévenez: 'préviens', intervenez: 'interviens',
  faites: 'fais', refaites: 'refais', dites: 'dis', redites: 'redis',
  voyez: 'vois', revoyez: 'revois', prévoyez: 'prévois', croyez: 'crois', soyez: 'sois', ayez: 'aie', sachez: 'sache',
  suivez: 'suis', poursuivez: 'poursuis', vivez: 'vis', buvez: 'bois', courez: 'cours', parcourez: 'parcours',
  rendez: 'rends', attendez: 'attends', répondez: 'réponds', descendez: 'descends', entendez: 'entends', étendez: 'étends',
  vendez: 'vends', perdez: 'perds', défendez: 'défends', tendez: 'tends', confondez: 'confonds', interrompez: 'interromps',
  recevez: 'reçois', percevez: 'perçois', concevez: 'conçois', apercevez: 'aperçois',
  soustrayez: 'soustrais', extrayez: 'extrais', distrayez: 'distrais',
  battez: 'bats', combattez: 'combats', rejoignez: 'rejoins', joignez: 'joins', craignez: 'crains', atteignez: 'atteins', éteignez: 'éteins', peignez: 'peins',
  allez: 'va', asseyez: 'assieds', voulez: 'veux', pouvez: 'peux', devez: 'dois', savez: 'sais', avez: 'as',
  // -eler / -eter / e+consonant (-e- → -è- or doubled consonant)
  appelez: 'appelle', rappelez: 'rappelle', épelez: 'épelle', renouvelez: 'renouvelle', jetez: 'jette', rejetez: 'rejette', projetez: 'projette',
  achetez: 'achète', levez: 'lève', relevez: 'relève', soulevez: 'soulève', enlevez: 'enlève', prélevez: 'prélève',
  menez: 'mène', amenez: 'amène', emmenez: 'emmène', ramenez: 'ramène', pesez: 'pèse', semez: 'sème', complétez: 'complète',
  // -ir verbs ending in -issez that are -er verbs
  glissez: 'glisse', hissez: 'hisse', tissez: 'tisse', plissez: 'plisse', lissez: 'lisse',
};
/** After "que vous" these are subjunctives ("que vous ayez"): left as written. */
const SUBJUNCTIVE = new Set(['ayez', 'soyez', 'sachiez', 'puissiez', 'fassiez', 'alliez']);
/** Present tense after "tu" where it differs from the imperative + "s". */
const PRESENT: Record<string, string> = { aie: 'as', sois: 'es', sache: 'sais', va: 'vas' };

/** "-ez" (lowercase) → "tu" imperative, or null when it is not a verb we know how to turn. */
function imperativeOf(word: string): string | null {
  const w = word.toLocaleLowerCase('fr');
  if (NOT_VERBS.has(w)) return null;
  if (IRREGULAR[w]) return IRREGULAR[w];
  if (w === 'êtes') return 'es';
  if (!w.endsWith('ez') || w.length < 4) return null;
  const stem = w.slice(0, -2);
  if (/iss$/.test(stem) && stem.length > 3) return `${stem.slice(0, -2)}s`; // choisissez → choisis
  if (/[ou]y$/.test(stem)) return `${stem.slice(0, -1)}ie`; // employez → emploie, appuyez → appuie
  if (/ay$/.test(stem)) return `${stem.slice(0, -1)}ie`; // essayez → essaie
  // considérez → considère, repérez → repère: é in the last syllable before consonants
  const accent = stem.replace(/é([^aeiouyàâéèêëîïôûù]+)$/, 'è$1');
  return `${accent}e`;
}

/** Keep the source word's capitalisation (first letter). */
function matchCase(src: string, out: string): string {
  return src.charAt(0) === src.charAt(0).toLocaleUpperCase('fr') && src.charAt(0) !== src.charAt(0).toLocaleLowerCase('fr')
    ? out.charAt(0).toLocaleUpperCase('fr') + out.slice(1)
    : out;
}

/** Hint text addressed in "tu" (see the file comment). Kreyòl hints pass through. */
export function hintToTu(text: string): string {
  let s = String(text ?? '');
  if (!/ez\b|ez-vous|vous|vos\b|êtes/i.test(s)) return s;
  // 1. "vous" + verb: tu + present tense.
  s = s.replace(new RegExp(`(^|[^${L}])([Vv]ous)\\s+((?:[${L}]+ez|êtes))(?![${L}])`, 'g'), (m, pre: string, vous: string, verb: string) => {
    if (SUBJUNCTIVE.has(verb.toLocaleLowerCase('fr'))) return m;
    const imp = imperativeOf(verb);
    if (!imp) return m;
    const present = PRESENT[imp] ?? (imp.endsWith('e') ? `${imp}s` : imp);
    return `${pre}${matchCase(vous, 'tu')} ${present}`;
  });
  // 2. Pronominal imperatives: "Rappelez-vous" → "Rappelle-toi".
  s = s.replace(new RegExp(`(^|[^${L}])([${L}]+ez)-vous(?![${L}])`, 'g'), (m, pre: string, verb: string) => {
    const imp = imperativeOf(verb);
    return imp ? `${pre}${matchCase(verb, imp)}-toi` : m;
  });
  // 3. Plain imperatives. Lowercase anywhere; capitalised only at a sentence start.
  s = s.replace(new RegExp(`(^|[^${L}])([${L}]+ez)(?![${L}-])`, 'g'), (m, pre: string, verb: string, offset: number, all: string) => {
    const before = all.slice(0, offset + pre.length);
    // Still after "vous" (step 1 left it: a subjunctive, an unknown verb).
    if (/(?:^|[^A-Za-zÀ-ÿ])vous\s+$/i.test(before)) return m;
    const capital = verb.charAt(0) !== verb.charAt(0).toLocaleLowerCase('fr');
    if (capital) {
      const atStart = /^\s*$/.test(before) || /[.!?:;«"(\n—–-]\s*$/.test(before) || /(?:^|\s)[a-z\d]{1,2}[.)]\s*$/i.test(before);
      if (!atStart) return m;
    }
    // "N'oubliez" keeps its elision: the match starts after the apostrophe.
    const imp = imperativeOf(verb);
    return imp ? `${pre}${matchCase(verb, imp)}` : m;
  });
  // 4. "vos" → "tes".
  s = s.replace(new RegExp(`(^|[^${L}])([Vv])os(?![${L}])`, 'g'), (_m, pre: string, v: string) => `${pre}${v === 'V' ? 'T' : 't'}es`);
  return s;
}

/** Drop an author's leading "1. " / "2) " (the hint box numbers what it shows). */
export function stripHintNumber(text: string): string {
  return String(text ?? '').replace(/^\s*\d{1,2}\s*[.)]\s+/, '');
}

/** One hint, ready to show: no author number, "tu" in French. */
export function hintForDisplay(text: string, isCreole: boolean): string {
  const bare = stripHintNumber(text);
  return isCreole ? bare : hintToTu(bare);
}
