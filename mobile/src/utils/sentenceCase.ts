/**
 * "Nombres Complexes (Partie 1)" → "Nombres complexes (partie 1)": a lesson
 * title stored in Title Case reads like the chapter elsewhere (MB4). Only
 * when every word of 3+ letters is capitalised (French small words like
 * "des", "les", "une" don't count either way); acronyms (NS, SVT) and Roman
 * numerals stay.
 */
const SMALL = new Set(['des', 'les', 'une', 'aux', 'par', 'pour', 'sur', 'dans', 'avec', 'sans', 'entre']);
export function sentenceCaseTitle(title: string): string {
  const words = String(title ?? '').split(/(\s+|\()/);
  const alpha = words.filter((w) => /^[A-Za-zÀ-ÿ]{3,}/.test(w) && !SMALL.has(w));
  if (alpha.length < 2 || !alpha.every((w) => /^[A-ZÀ-Þ]/.test(w))) return title;
  let first = true;
  return words.map((w) => {
    if (!/^[A-Za-zÀ-ÿ]/.test(w)) return w;
    if (first) { first = false; return w; }
    if (/^[A-ZÀ-Þ0-9]+$/.test(w.replace(/[^A-Za-zÀ-ÿ0-9]/g, '')) && w.length <= 4) return w; // NS, SVT, IV
    return w.charAt(0).toLowerCase() + w.slice(1);
  }).join('');
}
