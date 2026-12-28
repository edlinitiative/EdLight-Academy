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
  it('covers the 14 subjects and 12 sections', () => {
    expect(Object.keys(SUBJECT_ILLUSTRATIONS)).toHaveLength(14);
    expect(Object.keys(SECTION_ILLUSTRATIONS)).toHaveLength(12);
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

describe('palette', () => {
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
