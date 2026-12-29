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
  IllustrationTile,
  IllustrationCover,
  SubjectTile,
  TILE_SIZES,
  illustrationPalette,
  subjectIllustrationName,
  type IllustrationName,
} from '..';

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
  it('covers the 14 subjects and 20 sections (with the question bank and régularité)', () => {
    expect(Object.keys(SUBJECT_ILLUSTRATIONS)).toHaveLength(14);
    expect(Object.keys(SECTION_ILLUSTRATIONS)).toHaveLength(20);
    for (const n of ['citadel', 'mountain', 'duel', 'quiz', 'survival', 'interschool', 'cards', 'streak']) expect(ILLUSTRATIONS[n as IllustrationName]).toBeDefined();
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
