/**
 * Bac filière (série) filter for exam papers (Ted, 2026-12-28: "the
 * subfilters like SMP, SVT, SES don't work").
 *
 * Every Bac paper in the catalog index carries `tracks`: the séries it is set
 * for (["SMP","SVT"], ["SES"], ["LET"], ["ARTS","LET"]…) or ["ALL"] for a
 * paper common to every série. Audit of the live index (589 listed Bac
 * papers, 2026-12-28): all 589 carry the field, 167 are ALL, 0 unclassified.
 * But 64 listed ALL papers name their séries in the title (MB2, 2026-12-29): for a common /
 * untagged paper the title's séries win (titleSeries). A paper without the
 * field or a série in its title is common (shown under every filière).
 */
export const ALL_TRACKS = 'all';

const SERIES_ALIAS: Record<string, string> = { SVT: 'SVT', SMP: 'SMP', SES: 'SES', LET: 'LET', LLA: 'LET', LA: 'LET', ARTS: 'ARTS' };
const isSeriesToken = (x: string) => Object.prototype.hasOwnProperty.call(SERIES_ALIAS, x);

/**
 * The séries a paper's TITLE names (MB2, 2026-12-29: 64 listed papers tagged ALL
 * say "(SVT, SMP)", "SÉRIE : (LLA)", "SÉRIES : SES, SMP & SVT" in their title,
 * so an SES student was shown SMP maths). Read from a bracket made only of
 * série names, or the words right after "Série(s)" / "Seri". Upper-case
 * names only, so "SVT — Philo A-C" (the subject, then the old série names)
 * names none. LLA / LA are the LET série. [] when the title names none.
 */
export function titleSeries(title: unknown): string[] {
  const t = String(title ?? '');
  const out = new Set<string>();
  for (const m of t.matchAll(/\(([^()]*)\)/g)) {
    const inner = m[1].trim().replace(/^s[ée]ries?\s*:?\s*/i, '');
    const toks = inner.split(/[\s,/&:\-]+/).filter((x) => x && x !== 'et' && x !== 'ET');
    if (toks.length && toks.every(isSeriesToken)) toks.forEach((x) => out.add(SERIES_ALIAS[x]));
  }
  for (const m of t.matchAll(/\bs[ée]ri(?:e|es)?\b\s*:?\s*\(?/gi)) {
    const rest = t.slice((m.index ?? 0) + m[0].length);
    for (const x of rest.split(/[\s,/&:()\-]+/)) {
      if (!x || x === 'et' || x === 'ET') continue;
      if (!isSeriesToken(x)) break;
      out.add(SERIES_ALIAS[x]);
    }
  }
  return Array.from(out);
}

function tracksOf(entry: any): string[] {
  const raw = entry?.tracks ?? entry?.track ?? entry?.series ?? entry?.filiere;
  const list = (Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(/[,/ ]+/) : [])
    .map((x: unknown) => String(x).trim().toUpperCase()).filter(Boolean);
  // A paper tagged common (or untagged) whose title names its séries is that
  // série's paper.
  if (list.length === 0 || list.includes('ALL')) {
    const named = titleSeries(entry?.exam_title ?? entry?.title);
    if (named.length) return named;
  }
  return list;
}

/** True when the paper belongs to the filière (`'all'` keeps everything). */
export function paperInTrack(entry: any, track: string | null | undefined): boolean {
  if (!track || track === ALL_TRACKS) return true;
  const list = tracksOf(entry);
  if (list.length === 0 || list.includes('ALL')) return true;
  return list.includes(String(track).toUpperCase());
}

/** Papers set specifically for each filière (common "ALL" papers excluded),
 *  so a chip with no papers of its own can be hidden. */
export function trackPaperCounts(entries: any[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of entries || []) {
    for (const tr of tracksOf(e)) if (tr !== 'ALL') out[tr] = (out[tr] ?? 0) + 1;
  }
  return out;
}
