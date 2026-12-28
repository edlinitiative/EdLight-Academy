/**
 * School names arrive as students typed them ("Institution mixte fleur de chou
 * le sommet", "EFACAP jean Philippe d'aut de mirebalais"). Display-time title
 * case, so a list of schools reads as one list. Accents are kept; acronyms
 * (all caps) and words with deliberate inner capitals are left alone; French
 * linking words stay lowercase except as the first word. The stored name is
 * never changed — keys still come from normalizeName().
 */
const SMALL = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'et', 'à', 'au', 'aux', 'en', 'sur', 'pour', 'par']);

function capFirst(s: string): string {
  return s ? s.charAt(0).toLocaleUpperCase('fr') + s.slice(1) : s;
}

function word(w: string, first: boolean): string {
  if (!w) return w;
  const letters = w.replace(/[^\p{L}]/gu, '');
  // Acronym (EFACAP, CEFOP) or deliberate inner capital (McKinley): keep.
  if (letters.length > 1 && (letters === letters.toLocaleUpperCase('fr') || /\p{Ll}\p{Lu}/u.test(w))) return w;
  const lower = w.toLocaleLowerCase('fr');
  // d'… / l'… : the elision stays lowercase, the word after it is capitalised.
  const elision = /^([dl])['’](.+)$/u.exec(lower);
  if (elision) {
    const head = first ? elision[1].toLocaleUpperCase('fr') : elision[1];
    return `${head}${w.charAt(1)}${capFirst(elision[2])}`;
  }
  if (!first && SMALL.has(lower)) return lower;
  return lower.split('-').map(capFirst).join('-');
}

export function displaySchoolName(name: string | null | undefined): string {
  if (!name) return '';
  return name
    .trim()
    .split(/\s+/)
    .map((w, i) => word(w, i === 0))
    .join(' ');
}
