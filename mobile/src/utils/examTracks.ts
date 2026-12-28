/**
 * Bac filière (série) filter for exam papers (Ted, 2026-12-28: "the
 * subfilters like SMP, SVT, SES don't work").
 *
 * Every Bac paper in the catalog index carries `tracks`: the séries it is set
 * for (["SMP","SVT"], ["SES"], ["LET"], ["ARTS","LET"]…) or ["ALL"] for a
 * paper common to every série. Audit of the live index (589 listed Bac
 * papers, 2026-12-28): all 589 carry the field, 167 are ALL, 0 unclassified;
 * so nothing is derived from titles. A paper without the field is treated as
 * common (shown under every filière) rather than hidden.
 */
export const ALL_TRACKS = 'all';

function tracksOf(entry: any): string[] {
  const raw = entry?.tracks ?? entry?.track ?? entry?.series ?? entry?.filiere;
  const list = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(/[,/ ]+/) : [];
  return list.map((x) => String(x).trim().toUpperCase()).filter(Boolean);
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
