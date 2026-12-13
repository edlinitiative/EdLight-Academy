/**
 * One chosen frame per course for its catalogue card.
 *
 * The card used to take whichever lesson sat a third of the way into the
 * course, so the covers were luck: a nearly blank board, writing cut off at
 * the edge, or the iPad's colour-picker menu open over the board. These were
 * picked from every lesson's frames (YouTube's own still plus its three
 * automatic mid-video frames), scored for a readable amount of writing, no
 * writing cut at the sides and no menu, then checked by eye.
 *
 * Values are `{videoId}/{frame}` on i.ytimg.com (already in the CSP's
 * img-src). `maxres*` is 1280×720, already 16:9, so it fills the card with
 * no letterbox and stays sharp on a 2× screen (the old 640×480 `sd*` stills
 * were upscaled and soft).
 *
 * A course missing here (a new one) falls back to the automatic frame.
 */
type Cover = { frame: string; position?: string; crop?: number };

// Re-curated 2026-10-17 (learning-journey audit #4): every still of every
// lesson was scored and the finalists judged by eye at card size. Each is a
// real frame of a lesson in that course — no stock or invented artwork.
//   course     lesson the frame comes from
//   math-ns1   U5 L3 Trigonométrie — the trigonometric circle
//   math-ns2   U3 L5 Arcs remarquables — the unit circle with its arcs
//   math-ns3   U1 L5 Produit scalaire (dimension 3) — two vectors, big writing
//   math-ns4   U3 L2 Dérivées et fonctions — the derivative as a limit
//   chem-ns1   U3 L3 Masse volumique et molaire — the crystal lattice
//   econ-ns1   U1 L2 Notion d'offre — supply table and curve
//   econ-ns2   U6 L2 Circuit économique — the circular-flow diagram
//   econ-ns3   U2 L2 Déplacement de la courbe de demande — the shifted curves
//   econ-ns4   U2 L1 Produit intérieur brut — the PIB formulas
//   phys-ns1   U4 L6 Levier — the lever lifting a rock, with its definition
//   phys-ns2   U5 L6 Manomètre — the open-air manometer's U-tube
//   phys-ns3   U3 L3 Groupement des condensateurs — the series formulas and circuit
//   hist-ns1   U1 L1 D'Ayiti à Saint-Domingue — the governor and intendant under a map of the colony
// HD swap 2026-12-12: same lessons, their 1280×720 frames (math-ns4 moved to
// the tangent-curve frame of the same lesson, easier to read at card size).
// `crop` trims that fraction off every side: the physics recordings have
// ~64 px pillarbox bars inside the 16:9 frame, so 0.055 hides them with a hair to spare.
// `position` is an optional object-position for the 16:9 card crop. All thirteen
// were chosen with their content already centred, and the stills are 16:9
// pictures letterboxed in 4:3, so any offset from centre shows a black bar —
// leave it unset unless a future frame really needs it.
const COURSE_COVERS: Record<string, Cover> = {
  'math-ns1': { frame: 'eLmxna326QM/maxresdefault' },
  'math-ns2': { frame: 'bms0NxhaUDg/maxresdefault' },
  'math-ns3': { frame: 'd8zrnduv0Gc/maxres1' },
  'math-ns4': { frame: 'JH_sSDwehqo/maxresdefault' },
  'chem-ns1': { frame: 'Xe0jGLMZoXg/maxresdefault' },
  'econ-ns1': { frame: 's8V74XR5BcY/maxresdefault' },
  'econ-ns2': { frame: 'zy68zhmLVS0/maxres3' },
  'econ-ns3': { frame: 'AqIcMfBkjzA/maxres3' },
  'econ-ns4': { frame: 'bh8l5kXnXkU/maxres1' },
  'phys-ns1': { frame: 'fthM25Oi3z0/maxres1', crop: 0.055 },
  'phys-ns2': { frame: 'cGCD0K194KQ/maxresdefault', crop: 0.055 },
  'phys-ns3': { frame: 'L-8UMFiz5mc/maxresdefault', crop: 0.055 },
  'hist-ns1': { frame: 'DETAn1wCrTk/maxres3' },
};

export function courseCover(courseId?: string | null): string | null {
  const cover = courseId ? COURSE_COVERS[courseId] : undefined;
  return cover ? `https://i.ytimg.com/vi/${cover.frame}.jpg` : null;
}

/** object-position for the course's cover (centre when not set). */
export function courseCoverPosition(courseId?: string | null): string | undefined {
  return courseId ? COURSE_COVERS[courseId]?.position : undefined;
}

/** Inline style for the cover <img>: its object-position and, when the frame
 *  has bars to hide, a centred zoom clipped back to the image's own box (so
 *  it never spills over neighbouring content). */
export function courseCoverStyle(courseId?: string | null): { objectPosition?: string; clipPath?: string; transform?: string } | undefined {
  const cover = courseId ? COURSE_COVERS[courseId] : undefined;
  if (!cover) return undefined;
  const style: { objectPosition?: string; clipPath?: string; transform?: string } = {};
  if (cover.position) style.objectPosition = cover.position;
  if (cover.crop) {
    style.clipPath = `inset(${cover.crop * 100}%)`;
    style.transform = `scale(${(1 / (1 - 2 * cover.crop)).toFixed(4)})`;
  }
  return Object.keys(style).length ? style : undefined;
}

/** Exposed for tests. */
export const __courseCoverTable = COURSE_COVERS;
