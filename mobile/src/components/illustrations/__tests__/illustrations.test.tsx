/**
 * Every illustration renders in both schemes, switches tone, and stays inside
 * the house rules (no raw colours outside the palette, tile sizes <= 100pt).
 */
import React from 'react';
import useStore from '../../../contexts/store';
import { SUBJECT_ACCENTS } from '../../../theme/subjectAccent';
import {
  ILLUSTRATIONS,
  SUBJECT_ILLUSTRATIONS,
  SECTION_ILLUSTRATIONS,
  MATH_VARIANTS,
  ILLUSTRATION_MEANING,
  mathArtFor,
  subjectArtFor,
  MATH_ARTS,
  IllustrationTile,
  IllustrationCover,
  SubjectTile,
  TILE_SIZES,
  illustrationPalette,
  subjectIllustrationName,
  ART_SLOTS,
  artFor,
  SchoolHouseGlyph,
  type IllustrationName,
} from '..';
import { GAME_MOTIFS } from '../GameArts';

interface TestNode { type: any; props: Record<string, any>; findAll(p: (n: TestNode) => boolean): TestNode[] }
const renderer: { create(e: React.ReactElement): { root: TestNode; toJSON(): any; update(e: React.ReactElement): void; unmount(): void } } = require('react-test-renderer');
const { act }: { act(cb: () => unknown): any } = require('react-test-renderer');

function render(el: React.ReactElement) {
  let r!: ReturnType<typeof renderer.create>;
  act(() => { r = renderer.create(el); });
  return r;
}

/** Every fill/stroke colour used anywhere in the rendered tree. */
function colours(r: ReturnType<typeof renderer.create>): Set<string> {
  const out = new Set<string>();
  for (const n of r.root.findAll(() => true)) {
    for (const k of ['fill', 'stroke']) {
      const v = n.props[k];
      if (typeof v === 'string' && v !== 'none') out.add(v.toUpperCase());
    }
  }
  return out;
}

const names = Object.keys(ILLUSTRATIONS) as IllustrationName[];

afterEach(() => { act(() => { useStore.setState({ theme: 'light' } as any); }); });

describe('illustration set', () => {
  it('covers the 14 subjects, 3 maths variants and 31 sections', () => {
    expect(Object.keys(SUBJECT_ILLUSTRATIONS)).toHaveLength(14);
    expect(Object.keys(MATH_VARIANTS)).toHaveLength(3);
    expect(Object.keys(SECTION_ILLUSTRATIONS)).toHaveLength(31);
    for (const n of ['citadel', 'mountain', 'duel', 'quiz', 'survival', 'interschool', 'cards', 'streak', 'signpost', 'annales', 'ladder', 'gauge', 'goal', 'mapHaiti', 'timedPaper', 'medal', 'controller', 'keyChapters', 'allExams']) expect(ILLUSTRATIONS[n as IllustrationName]).toBeDefined();
  });

  it('gives every name exactly one meaning, and no meaning to two names', () => {
    const meanings = ILLUSTRATION_MEANING as Record<string, string>;
    expect(Object.keys(meanings).sort()).toEqual([...names].sort());
    for (const n of names) expect(typeof meanings[n] === 'string' && meanings[n].trim().length > 3).toBe(true);
    const norm = (m: string) => m.trim().toLowerCase().replace(/\s+/g, ' ');
    const seen = new Map<string, string>();
    for (const n of names) {
      const m = norm(meanings[n]);
      expect(seen.get(m) ?? n).toBe(n);
      seen.set(m, n);
    }
  });

  it('keeps every drawing a distinct component (no name aliases another)', () => {
    expect(new Set(names.map((n) => ILLUSTRATIONS[n])).size).toBe(names.length);
    expect(new Set(names.map((n) => ILLUSTRATIONS[n].illustrationName)).size).toBe(names.length);
  });

  it('gives Histoire, Économie, Mon école and Arène four different accents', () => {
    const deep = (n: IllustrationName) => illustrationPalette(ILLUSTRATIONS[n].defaultTone, 'light').deep;
    expect(new Set(['history', 'economics', 'school', 'arena'].map((n) => deep(n as IllustrationName))).size).toBe(4);
  });

  describe.each(names)('%s', (name) => {
    const Art = ILLUSTRATIONS[name];

    it('renders, draws only palette colours, and follows the tone', () => {
      const r = render(<Art size={64} />);
      const def = illustrationPalette(Art.defaultTone, 'light');
      const allowed = new Set(Object.values(def).map((v) => v.toUpperCase()));
      const used = colours(r);
      expect(used.size).toBeGreaterThanOrEqual(2);
      for (const c of used) expect(allowed.has(c)).toBe(true);
      // Pack frame: the soft disc behind every motif; `bare` drops it.
      expect(used.has(def.halo.toUpperCase())).toBe(true);
      const b = render(<Art size={64} bare />);
      expect(colours(b).has(def.halo.toUpperCase())).toBe(false);
      b.unmount();

      const other = Art.defaultTone === 'kreyol' ? 'math' : 'kreyol';
      act(() => { r.update(<Art size={64} tone={other} />); });
      expect(colours(r).has(illustrationPalette(other, 'light').deep.toUpperCase())).toBe(true);
      expect(colours(r).has(def.deep.toUpperCase())).toBe(false);
      r.unmount();
    });

    it('switches with the app theme and honours a forced scheme', () => {
      act(() => { useStore.setState({ theme: 'dark' } as any); });
      const r = render(<Art />);
      expect(colours(r).has(illustrationPalette(Art.defaultTone, 'dark').deep.toUpperCase())).toBe(true);
      act(() => { r.update(<Art scheme="light" />); });
      expect(colours(r).has(illustrationPalette(Art.defaultTone, 'light').deep.toUpperCase())).toBe(true);
      r.unmount();
    });

    it('renders on its tile at every size', () => {
      for (const size of TILE_SIZES) {
        const r = render(<IllustrationTile name={name} size={size} />);
        const tile = r.root.findAll((n) => n.props.testID === `illustration-tile-${name}`)[0];
        const style = Object.assign({}, ...[tile.props.style].flat(2).filter(Boolean));
        expect(style.width).toBe(size);
        expect(style.width).toBeLessThanOrEqual(100);
        expect(style.borderRadius).toBe(10);
        expect(style.backgroundColor).toBe(illustrationPalette(ILLUSTRATIONS[name].defaultTone, 'light').tile);
        r.unmount();
      }
    });
  });
});

describe('IllustrationCover', () => {
  it.each([['square', 1], ['wide', 9 / 16], ['card', 3 / 4]] as const)('%s keeps its aspect', (aspect, ratio) => {
    const r = render(<IllustrationCover name="history" width={160} aspect={aspect} />);
    const box = r.root.findAll((n) => n.props.testID === 'illustration-cover-history')[0];
    const style = Object.assign({}, ...[box.props.style].flat(2).filter(Boolean));
    expect(style.width).toBe(160);
    expect(style.height).toBe(Math.round(160 * ratio));
    expect(style.borderRadius).toBe(10);
    r.unmount();
  });

  it('resolves a subject, and shows the play disc and duration on request', () => {
    const r = render(<IllustrationCover subject="Chimie NS1" width={170} play duration="10:24" />);
    expect(r.root.findAll((n) => n.props.testID === 'illustration-chemistry').length).toBeGreaterThan(0);
    expect(JSON.stringify(r.toJSON())).toContain('10:24');
    r.unmount();
  });
});

function lum(hex: string) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

describe('palette', () => {
  it('keeps the motif outline at 3:1 or more on its tile, light and dark', () => {
    for (const k of [...Object.keys(SUBJECT_ACCENTS), 'brand', 'forest', 'gold']) for (const sch of ['light', 'dark'] as const) {
      const p = illustrationPalette(k as any, sch);
      expect(contrast(p.ink, p.tile)).toBeGreaterThanOrEqual(3);
      expect(contrast(p.ink, p.halo)).toBeGreaterThanOrEqual(3);
    }
  });

  it('keeps dark-mode paper off white', () => {
    for (const k of Object.keys(SUBJECT_ACCENTS)) {
      const hex = illustrationPalette(k as any, 'dark').paper.replace('#', '');
      const lum = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)).reduce((a, b) => a + b, 0) / 3;
      expect(lum).toBeLessThan(120);
    }
  });

  it('derives every subject accent from theme/subjectAccent', () => {
    for (const [k, v] of Object.entries(SUBJECT_ACCENTS)) {
      expect(illustrationPalette(k as any, 'light').deep).toBe(v.light);
      expect(illustrationPalette(k as any, 'dark').deep).toBe(v.dark);
    }
  });
});

describe('SubjectTile', () => {
  it.each([
    ['Mathématiques', 'math'],
    ['Chimie NS1', 'chemistry'],
    ['PHYS', 'physics'],
    ['SVT', 'svt'],
    ['Histoire-Géo', 'history'],
    ['Français', 'french'],
    ['Anglais', 'english'],
    ['Espagnol', 'spanish'],
    ['Kreyòl', 'kreyol'],
    ['Économie', 'economics'],
    ['Philosophie', 'philosophy'],
    ['Informatique', 'informatics'],
    ['Art & Musique', 'art'],
    ['Quelque chose', 'generic'],
    [{ code: 'ES' }, 'spanish'],
  ])('%p → %s', (subject, expected) => {
    expect(subjectIllustrationName(subject)).toBe(expected);
    const r = render(<SubjectTile subject={subject} size={48} />);
    expect(r.root.findAll((n) => n.props.testID === `illustration-${expected}`).length).toBeGreaterThan(0);
    r.unmount();
  });
});

describe('maths variants', () => {
  it('picks a drawing that fits the chapter', () => {
    expect(mathArtFor('Les fonctions logarithmes')).toBe('mathCurve');
    expect(mathArtFor('Dérivées et tangentes')).toBe('mathCurve');
    expect(mathArtFor('Le Barycentre')).toBe('mathCompass');
    expect(mathArtFor('Produit scalaire et vecteurs')).toBe('mathCompass');
    expect(mathArtFor('Nombres complexes (partie 4)')).toBe('mathFraction');
    expect(mathArtFor('Calcul des probabilités')).toBe('math');
    expect(mathArtFor('Géométrie dans l\'espace')).toBe('mathCompass');
  });

  it('is deterministic and spreads unknown keys over all four', () => {
    const keys = Array.from({ length: 60 }, (_, i) => `chapitre-${i}`);
    const got = keys.map(mathArtFor);
    expect(keys.map(mathArtFor)).toEqual(got);
    expect(new Set(got)).toEqual(new Set(MATH_ARTS));
  });

  it('subjectArtFor varies maths by topic only', () => {
    expect(subjectArtFor('Mathématiques')).toBe('math');
    expect(subjectArtFor('Mathématiques', 'Les fonctions')).toBe('mathCurve');
    expect(subjectArtFor('Chimie', 'Les fonctions')).toBe('chemistry');
    const r = render(<SubjectTile subject="Maths" topic="Le Barycentre" size={44} />);
    expect(r.root.findAll((n) => n.props.testID === 'illustration-mathCompass').length).toBeGreaterThan(0);
    r.unmount();
    const c = render(<IllustrationCover subject="Maths" topic="Nombres complexes" width={160} />);
    expect(c.root.findAll((n) => n.props.testID === 'illustration-mathFraction').length).toBeGreaterThan(0);
    c.unmount();
  });
});

describe('frame marks', () => {
  const plusCount = (r: ReturnType<typeof renderer.create>) =>
    new Set(r.root.findAll((n) => typeof n.props.d === 'string' && /^M[\d.]+ [\d.]+h[\d.]+M[\d.]+ [\d.]+v[\d.]+$/.test(n.props.d)).map((n) => n.props.d)).size;
  it('draws no "+" mark on any tile or cover, at any size (Ted, 2026-12-28)', () => {
    for (const name of names) {
      for (const size of TILE_SIZES) { const r = render(<IllustrationTile name={name} size={size} />); expect(plusCount(r)).toBe(0); r.unmount(); }
      for (const aspect of ['square', 'wide', 'card'] as const) { const c = render(<IllustrationCover name={name} width={240} aspect={aspect} />); expect(plusCount(c)).toBe(0); c.unmount(); }
    }
  });
});

describe('slots (one meaning per picture, as screens wire it)', () => {
  const slots = Object.entries(ART_SLOTS) as [string, { art: IllustrationName; concept: string }][];
  it('names only real illustrations', () => {
    for (const [, v] of slots) expect(ILLUSTRATIONS[v.art]).toBeDefined();
    expect(artFor('examens.bacBlanc')).toBe('timedPaper');
  });
  it('never uses one picture for two concepts, nor two pictures for one concept', () => {
    const byArt = new Map<string, Set<string>>();
    const byConcept = new Map<string, Set<string>>();
    for (const [, { art, concept }] of slots) {
      byArt.set(art, (byArt.get(art) ?? new Set()).add(concept));
      byConcept.set(concept, (byConcept.get(concept) ?? new Set()).add(art));
    }
    const clash = (m: Map<string, Set<string>>) => [...m].filter(([, v]) => v.size > 1).map(([k, v]) => `${k}: ${[...v].join(' / ')}`);
    expect(clash(byArt)).toEqual([]);
    expect(clash(byConcept)).toEqual([]);
  });
  it('wires the R3 decisions: bac blanc, champion, school ranking, Explorer Jeux each have their own picture', () => {
    expect(artFor('examens.bacBlanc')).not.toBe(artFor('arene.quizExpress'));
    expect(artFor('explorer.jeux')).not.toBe(artFor('arene.quizExpress'));
    expect(artFor('ecole.champion')).toBe('medal');
    expect(artFor('ecole.classement')).toBe('interschool');
    expect(artFor('arene.defiDuJour')).toBe('arena');
  });
  it('keeps the game identities off the section pictures (no game motif shares a name)', () => {
    for (const k of Object.keys(GAME_MOTIFS)) expect((ILLUSTRATIONS as Record<string, unknown>)[k]).toBeUndefined();
  });
});

describe('cover backing (R3)', () => {
  it('draws no dot field and no corner half-disc: only the soft disc and the ground band', () => {
    for (const name of names) {
      const c = render(<IllustrationCover name={name} width={320} aspect="wide" />);
      const smallDots = c.root.findAll((n) => n.props.r !== undefined && Number(n.props.r) < 2.5 && n.type !== 'View');
      expect(smallDots.length).toBe(0);
      const halfDisc = c.root.findAll((n) => typeof n.props.d === 'string' && /A34 34 0 0 1/.test(n.props.d));
      expect(halfDisc.length).toBe(0);
      c.unmount();
    }
  });
});

describe('SchoolHouseGlyph', () => {
  it('is a 24-grid line icon in the given colour', () => {
    const r = render(<SchoolHouseGlyph color="#123456" size={26} strokeWidth={1.75} />);
    const svg = r.root.findAll((n) => n.props.testID === 'school-house-glyph')[0];
    expect(svg.props.viewBox).toBe('0 0 24 24');
    expect(svg.props.stroke).toBe('#123456');
    expect(svg.props.fill).toBe('none');
    expect(svg.props.width).toBe(26);
    r.unmount();
  });
});

describe('R4: one row family, one meaning per picture', () => {
  const groundOf = (name: IllustrationName) => illustrationPalette(ILLUSTRATIONS[name].defaultTone, 'light').ground.toUpperCase();
  const GROUNDED: IllustrationName[] = ['school', 'citadel', 'mountain', 'ladder', 'signpost', 'gauge'];

  it('draws ground planes on wide covers only: every tile and square cover is a motif on its soft disc', () => {
    for (const name of names) {
      for (const size of TILE_SIZES) {
        const r = render(<IllustrationTile name={name} size={size} />);
        expect(colours(r).has(groundOf(name))).toBe(false);
        r.unmount();
      }
      const sq = render(<IllustrationCover name={name} width={160} aspect="square" />);
      expect(colours(sq).has(groundOf(name))).toBe(false);
      sq.unmount();
    }
    for (const name of GROUNDED) {
      const w = render(<IllustrationCover name={name} width={320} aspect="wide" />);
      expect(colours(w).has(groundOf(name))).toBe(true);
      w.unmount();
    }
  });

  it('keeps the game motifs in the same row family', () => {
    for (const [, Art] of Object.entries(GAME_MOTIFS)) {
      const r = render(<Art size={44} />);
      expect(colours(r).has(illustrationPalette(Art.defaultTone, 'light').ground.toUpperCase())).toBe(false);
      r.unmount();
    }
  });

  it('draws goal as a target (concentric rings) with a gold pennant, not a bar', () => {
    const r = render(<IllustrationTile name="goal" size={64} />);
    const p = illustrationPalette('forest', 'light');
    const rings = r.root.findAll((n) => n.props.r !== undefined && n.props.cx === 62 && n.props.cy === 78 && n.props.stroke === p.ink);
    expect(new Set(rings.map((n) => n.props.r)).size).toBeGreaterThanOrEqual(3);
    expect(colours(r).has(p.gold.toUpperCase())).toBe(true);
    expect(r.root.findAll((n) => n.props.rx !== undefined && Number(n.props.height) === 22).length).toBe(0);
    r.unmount();
  });

  it('draws revision as two cards and an open arc (no full circling reload arrow)', () => {
    const r = render(<IllustrationTile name="revision" size={64} />);
    const ds = r.root.findAll((n) => typeof n.props.d === 'string').map((n) => n.props.d as string);
    expect(ds.some((d) => /A15 15 0 1 1/.test(d))).toBe(false);
    expect(r.root.findAll((n) => n.props.rx !== undefined && Number(n.props.height) === 62).length).toBeGreaterThanOrEqual(2);
    r.unmount();
  });

  it('keeps the history map panels off the terracotta (no tricolour flag)', () => {
    const r = render(<IllustrationTile name="history" size={64} />);
    const p = illustrationPalette('history', 'light');
    const warmFills = r.root.findAll((n) => n.props.fill === p.warm && typeof n.props.d === 'string');
    expect(new Set(warmFills.map((n) => n.props.d)).size).toBe(1); // the pin only
    r.unmount();
  });

  it('draws streak and allExams with different shapes (flame vs grid of papers)', () => {
    const rects = (name: IllustrationName) => { const r = render(<IllustrationTile name={name} size={64} />); const n = new Set(r.root.findAll((x) => x.props.rx !== undefined && x.props.width !== undefined).map((x) => `${x.props.x},${x.props.y},${x.props.width},${x.props.height}`)).size; r.unmount(); return n; };
    expect(rects('streak')).toBeLessThanOrEqual(1);
    expect(rects('allExams')).toBeGreaterThanOrEqual(4);
  });

  it('keeps the empty and offline outlines at 3:1 or more in dark mode', () => {
    for (const name of ['empty', 'offline'] as IllustrationName[]) {
      const p = illustrationPalette(ILLUSTRATIONS[name].defaultTone, 'dark');
      expect(contrast(p.ink, p.tile)).toBeGreaterThanOrEqual(3);
      expect(contrast(p.ink, p.halo)).toBeGreaterThanOrEqual(3);
      expect(contrast(p.deep, p.tile)).toBeGreaterThanOrEqual(3);
    }
  });
});
