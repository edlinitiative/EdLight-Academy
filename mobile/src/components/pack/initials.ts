/** Pure helper of PackKit (no React Native imports, so it tests on its own). */
/** "Exemple A." → "EA", "MathStar" → "M". */
export function initialsOf(name: string): string {
  const words = String(name).replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter(Boolean);
  if (!words.length) return '·';
  return words.slice(0, 2).map((w) => w[0]!.toUpperCase()).join('');
}

