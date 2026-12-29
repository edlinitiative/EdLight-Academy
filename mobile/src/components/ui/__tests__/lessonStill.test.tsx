/**
 * LessonStill (P4-R3): the one frame for real lesson stills: two sizes at
 * 16:9, radius 10, the pastel cover when there is no usable (or a blank) still.
 */
import React from 'react';
import LessonStill, { LESSON_STILL_SIZES, STILL_EDGE_LIGHT } from '../LessonStill';
import { BLANK_STILL_IDS } from '../../../data/lessonStillBlank';
import { CORNER } from '../../../theme/theme';

interface TestNode { type: any; props: Record<string, any>; children: any[]; findAll(p: (n: TestNode) => boolean): TestNode[] }
const renderer: { create(e: React.ReactElement): { root: TestNode; unmount(): void } } = require('react-test-renderer');
const { act }: { act(cb: () => unknown): any } = require('react-test-renderer');

function render(el: React.ReactElement) {
  let r: { root: TestNode; unmount(): void } | null = null;
  act(() => { r = renderer.create(el); });
  return r!;
}
const byId = (r: { root: TestNode }, id: string) => r.root.findAll((n) => n.props.testID === id && typeof n.type === 'string');
const flatStyle = (s: any): any => (Array.isArray(s) ? Object.assign({}, ...s.map(flatStyle)) : s ?? {});

describe('LessonStill', () => {
  it('draws a real still at the row size (96 × 54), radius 10', () => {
    const r = render(<LessonStill uris={['https://i.ytimg.com/vi/abc/sd2.jpg']} subject="MATH" />);
    const box = byId(r, 'lesson-still')[0];
    const st = flatStyle(box.props.style);
    expect([st.width, st.height]).toEqual([LESSON_STILL_SIZES.row.width, LESSON_STILL_SIZES.row.height]);
    expect(st.borderRadius).toBe(CORNER);
    r.unmount();
  });
  it('card size is 173 × 97 and a width keeps 16:9', () => {
    const a = render(<LessonStill size="card" uris={['https://i.ytimg.com/vi/abc/sd2.jpg']} />);
    expect(flatStyle(byId(a, 'lesson-still')[0].props.style).height).toBe(97);
    a.unmount();
    const b = render(<LessonStill size="hero" width={352} uris={['https://i.ytimg.com/vi/abc/sd2.jpg']} />);
    expect(flatStyle(byId(b, 'lesson-still')[0].props.style).height).toBe(198);
    b.unmount();
  });
  it('falls back to the pastel cover with no still or a near-blank board', () => {
    const blank = [...BLANK_STILL_IDS][0];
    for (const uris of [[], [`https://i.ytimg.com/vi/${blank}/sd2.jpg`]]) {
      const r = render(<LessonStill uris={uris} subject="ECON" />);
      expect(byId(r, 'lesson-still-fallback')).toHaveLength(1);
      expect(byId(r, 'lesson-still')).toHaveLength(0);
      r.unmount();
    }
  });
  it('light-mode edge reads on the white page (contrast >= 1.3:1, R4)', () => {
    const lum = (h: string) => {
      const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
        .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    };
    expect(1.05 / (lum(STILL_EDGE_LIGHT) + 0.05)).toBeGreaterThanOrEqual(1.3);
  });
});
