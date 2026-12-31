/**
 * examNaming — human names for exam sessions.
 *
 * The catalog's official titles ("EXAMENS DE FIN D'ÉTUDES SECONDAIRES
 * BACCALAURÉAT RÉGULIER - JUILLET 2025") and raw type labels ("Bac
 * permanent", "Quartile") read like a records office, not a learning
 * product. Rows on the subject page lead with what a student actually
 * scans for — the session and year — and demote the administrative type
 * to a subtitle.
 */

import { sessionLabel, examTypeLabel, examTitleParts } from './examUtils';
import { TRACK_BY_CODE } from './trackConfig';

export interface SessionName {
  title: string;
  subtitle: string;
}

const MONTH_HT: Record<string, string> = {
  janvier: 'janvye', février: 'fevriye', mars: 'mas', avril: 'avril', mai: 'me', juin: 'jen',
  juillet: 'jiyè', août: 'out', septembre: 'septanm', octobre: 'oktòb', novembre: 'novanm', décembre: 'desanm',
};

const capitalize = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

/**
 * Name one exam row shown under a subject heading (subject + level are
 * already on the page, so neither is repeated here).
 *
 *   "juillet 2025" + régulier → "Session de juillet 2025" / "Épreuve régulière"
 *   topic "Probabilités"      → "Probabilités" / "Session de mars 2021"
 *   nothing but a year        → "Épreuve officielle 2019" / ""
 */
export function sessionRowName(exam: any, lang: 'fr' | 'ht' = 'fr'): SessionName {
  const ht = lang === 'ht';
  const year = exam?.year ? String(exam.year) : '';
  const session = exam?._session || '';
  const topic = (exam?._topic || '').trim();
  const typeRaw = exam?._examType || '';
  const typeLbl = examTypeLabel(typeRaw);

  // Administrative type, demoted and humanized for the subtitle.
  const typeSub = (() => {
    if (!typeLbl) return '';
    if (/permanent/i.test(typeLbl)) return ht ? 'Sesyon pèmanan' : 'Session permanente';
    if (/régulier/i.test(typeLbl)) return ht ? 'Sesyon regilye' : 'Session régulière';
    if (/rappel/i.test(typeLbl)) return ht ? 'Sesyon rapèl' : 'Session des rappels';
    if (/sujet type|modèle/i.test(typeLbl)) return ht ? 'Sijè modèl' : 'Sujet type';
    return typeLbl;
  })();

  const sess = sessionLabel(session); // "Session de juillet" | ''
  const sessHt = sess
    ? sess.replace(/^Session (de |d')/, 'Sesyon ').replace(/\S+$/, (m) => MONTH_HT[m.toLowerCase()] ?? m)
    : '';

  // Filière marker — the ONLY thing distinguishing same-session papers
  // (the 2025 Bac has one maths paper per track). Leads the subtitle.
  const tracks = (Array.isArray(exam?.tracks) ? exam.tracks : [])
    .filter((tr: string) => tr && tr !== 'ALL')
    .map((tr: string) => (TRACK_BY_CODE as any)[tr]?.shortLabel || tr);
  const trackStr = tracks.length ? tracks.join(' · ') : '';
  const withTrack = (sub: string) => [trackStr, sub].filter(Boolean).join(' · ');

  // Université papers come from many schools (FMP, INAGHEI, FDS, prep
  // centres…) and the school is what tells them apart, so it leads the row;
  // the year is already shown beside it.
  const school = String(exam?.school || '').trim();
  if (school) {
    // Imported titles read "School — Session — Paper(s)": the paper is the
    // useful subtitle (several papers of one school share a year).
    const parts = String(exam?.exam_title || '').split(' — ').map((x: string) => x.trim()).filter(Boolean);
    const paper = parts.length > 1
      ? parts.slice(1).filter((x: string) => !/concours|^(19|20)\d{2}/i.test(x)).join(' · ')
      : '';
    const sub = paper || (topic ? capitalize(topic) : sess ? `${ht ? sessHt : sess} ${year}`.trim() : typeSub);
    return { title: school, subtitle: withTrack(sub) };
  }

  // Bac papers are told apart by their nickname (« Induction », « Quartile »):
  // it leads the row, and the session it was set in goes underneath.
  const nickname = String(exam?.nickname || '').trim();
  if (nickname) {
    const when = sess ? `${ht ? sessHt : sess} ${year}`.trim()
      : /sujet type|modèle/i.test(typeLbl) ? (ht ? `Sijè modèl ${year}`.trim() : `Sujet type ${year}`.trim())
      : (ht ? `Egzamen ofisyèl ${year}` : `Épreuve officielle ${year}`).trim();
    return { title: nickname, subtitle: withTrack(when) };
  }

  if (topic) {
    const sub = sess ? `${ht ? sessHt : sess} ${year}`.trim() : typeSub;
    return { title: capitalize(topic), subtitle: withTrack(sub) };
  }

  if (sess) {
    return { title: `${ht ? sessHt : sess} ${year}`.trim(), subtitle: withTrack(typeSub) };
  }

  if (/sujet type|modèle/i.test(typeLbl)) {
    return { title: ht ? `Sijè modèl ${year}`.trim() : `Sujet type ${year}`.trim(), subtitle: withTrack('') };
  }

  const generic = ht ? 'Egzamen ofisyèl' : 'Épreuve officielle';
  return { title: `${generic} ${year}`.trim(), subtitle: withTrack(typeSub) };
}

/** Year range of a set of exams — "2003 – 2025", or just "2025". */
export function yearRange(exams: any[]): string {
  let min = Infinity;
  let max = 0;
  for (const e of exams || []) {
    const y = parseInt(e?.year, 10);
    if (Number.isFinite(y)) {
      min = Math.min(min, y);
      max = Math.max(max, y);
    }
  }
  if (!max) return '';
  return min === max ? String(max) : `${min} – ${max}`;
}

const GENERIC_ROW_TITLE = /^(session|sesyon|épreuve officielle|egzamen ofisyèl|sujet type|sijè modèl)\b/i;

/**
 * The heading of ONE paper's page (overview, results): the subject, joined by
 * the name that tells this paper apart when it has one (« Mathématiques ·
 * Graphe »), with the filière and session underneath. Replaces the catalog's
 * letterhead title (« Mathématiques · Bac régulier · SMP, MATH · Juillet
 * 2025 »), which reads like a records office.
 */
export function examHeading(exam: any, subjectLabel: string, lang: 'fr' | 'ht' = 'fr'): SessionName {
  const parts = examTitleParts(exam);
  const named = sessionRowName({
    ...exam,
    _topic: exam?._topic ?? parts.topic,
    _session: exam?._session ?? parts.session,
    _examType: exam?._examType ?? parts.examType,
  }, lang);
  const generic = GENERIC_ROW_TITLE.test(named.title);
  const title = subjectLabel
    ? (generic || !named.title ? subjectLabel : `${subjectLabel} · ${named.title}`)
    : named.title;
  const subtitle = generic ? [named.title, named.subtitle].filter(Boolean).join(' · ') : named.subtitle;
  return { title, subtitle };
}
