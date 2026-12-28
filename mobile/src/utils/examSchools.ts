/**
 * Université / pré-fac school filter (Ted, 2026-12-28: "they should be able
 * to choose which school, this way they can prepare for exams related to that
 * school"). Port of the web exam browser's school filter (EdLight-Academy PR
 * #142 filters on the raw `e.school`; the web has no alias table), plus one
 * canonical key and short name per school so a future spelling ("FMP",
 * "Faculté de Médecine", "Médecine et Pharmacie") lands on the same chip.
 *
 * Live index audit 2026-12-28: 247 listed université papers, all with
 * `school`, 14 distinct names, no duplicate spellings yet.
 */
export const ALL_SCHOOLS = 'all';
export const OTHER_SCHOOLS = 'AUTRES';
/** Schools with fewer papers than this are grouped under "Autres". */
export const MIN_SCHOOL_PAPERS = 3;

type SchoolDef = { key: string; short: string; match: RegExp };

// Order matters: the most specific patterns first ("FDSE / Faculté
// d'Ethnologie" is Ethnologie; "Faculté des Sciences" must not swallow
// Sciences Humaines or Sciences Économiques).
const SCHOOLS: SchoolDef[] = [
  { key: 'FMP', short: 'FMP', match: /m[ée]decine|pharmacie|\bFMP\b/i },
  { key: 'FO', short: 'Odontologie', match: /odontolog/i },
  { key: 'INAGHEI', short: 'INAGHEI', match: /inaghei/i },
  { key: 'FE', short: 'Ethnologie', match: /ethnolog/i },
  { key: 'FDSE', short: 'FDSE', match: /droit|\bFDSE\b/i },
  { key: 'FASCH', short: 'FASCH', match: /sciences humaines|\bFASCH\b/i },
  { key: 'FLA', short: 'FLA', match: /linguistique|\bFLA\b/i },
  { key: 'FDS', short: 'FDS', match: /facult[ée] des sciences\b|\bFDS\b/i },
  { key: 'CHCL', short: 'CHCL', match: /\bCHCL\b|christophe/i },
  { key: 'CTPEA', short: 'CTPEA', match: /\bCTPEA\b/i },
  { key: 'ENST', short: 'ENST', match: /\bENST\b/i },
  { key: 'ESIH', short: 'ESIH', match: /\bESIH\b/i },
  { key: 'UNIQ', short: 'UNIQ', match: /\bUNIQ\b|quisqueya/i },
  { key: 'ENS', short: 'ENS', match: /\bENS\b|normale sup/i },
  { key: 'MSPP', short: 'Infirmières', match: /infirmi|\bMSPP\b/i },
  { key: 'PREFAC', short: 'Préfac', match: /pr[ée]fac|centre de pr[ée]paration/i },
  { key: 'UEH', short: 'UEH', match: /\bUEH\b/i },
];

/** Canonical school of a paper: { key, short, long } or null when it has none. */
export function schoolOf(entry: any): { key: string; short: string; long: string } | null {
  const raw = String(entry?.school ?? entry?.institution ?? '').trim();
  if (!raw) return null;
  const def = SCHOOLS.find((d) => d.match.test(raw));
  return def ? { key: def.key, short: def.short, long: raw } : { key: raw.toUpperCase(), short: raw, long: raw };
}

export type SchoolOption = { key: string; short: string; long: string; count: number };

/**
 * The chips: schools with at least `min` papers, most papers first, then
 * "Autres" gathering the small ones. `others` lists the keys inside Autres.
 */
export function schoolOptions(entries: any[], min = MIN_SCHOOL_PAPERS): { options: SchoolOption[]; others: string[] } {
  const by = new Map<string, SchoolOption>();
  for (const e of entries || []) {
    const s = schoolOf(e);
    if (!s) continue;
    const cur = by.get(s.key) ?? { ...s, count: 0 };
    cur.count += 1;
    by.set(s.key, cur);
  }
  const all = Array.from(by.values()).sort((a, b) => b.count - a.count || a.short.localeCompare(b.short, 'fr'));
  const big = all.filter((o) => o.count >= min);
  const small = all.filter((o) => o.count < min);
  const options = [...big];
  if (small.length) options.push({ key: OTHER_SCHOOLS, short: 'Autres', long: small.map((o) => o.long).join(', '), count: small.reduce((n, o) => n + o.count, 0) });
  return { options, others: small.map((o) => o.key) };
}

/** True when the paper belongs to the chosen school (`'all'` keeps everything). */
export function paperInSchool(entry: any, school: string | null | undefined, others: string[] = []): boolean {
  if (!school || school === ALL_SCHOOLS) return true;
  const key = schoolOf(entry)?.key;
  if (!key) return false;
  return school === OTHER_SCHOOLS ? others.includes(key) : key === school;
}

/** Short name for a school key ("FMP", "Autres"), for headers. */
export function schoolShortName(key: string): string {
  if (key === OTHER_SCHOOLS) return 'Autres';
  return SCHOOLS.find((d) => d.key === key)?.short ?? key;
}

/** The named schools (key + short name), for pickers such as Profil's "Université visée". */
export function knownSchools(): { key: string; short: string }[] {
  return SCHOOLS.map(({ key, short }) => ({ key, short }));
}

/** AsyncStorage key for the remembered school, per account. */
export const schoolStorageKey = (uid: string | null | undefined) => `edlight:examSchool:${uid || 'guest'}`;
