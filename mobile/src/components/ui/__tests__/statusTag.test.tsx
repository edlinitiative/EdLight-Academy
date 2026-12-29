/**
 * StatusTag (P4-R2): one status rendering everywhere, dot + word, never the
 * colour alone; the detail follows " / ".
 */
import React from 'react';
import StatusTag, { statusLabel } from '../StatusTag';

interface TestNode { type: any; props: Record<string, any>; children: any[]; findAll(p: (n: TestNode) => boolean): TestNode[] }
const renderer: { create(e: React.ReactElement): { root: TestNode; unmount(): void } } = require('react-test-renderer');
const { act }: { act(cb: () => unknown): any } = require('react-test-renderer');

function render(el: React.ReactElement) {
  let r: { root: TestNode; unmount(): void } | null = null;
  act(() => { r = renderer.create(el); });
  return r!;
}
const flat = (n: any): string => (typeof n === 'string' ? n : (n?.children ?? []).map(flat).join(''));

describe('StatusTag', () => {
  it('says the word, with the detail after " / "', () => {
    const r = render(<StatusTag state="learning" detail="2/6 leçons" />);
    const outer = r.root.findAll((n) => n.type === 'Text')[0];
    expect(flat(outer)).toBe('En progrès / 2/6 leçons');
    const box = r.root.findAll((n) => n.props.accessibilityLabel != null)[0];
    expect(box.props.accessibilityLabel).toBe('En progrès, 2/6 leçons');
    r.unmount();
  });
  it('every state has a French and a Kreyòl word', () => {
    for (const s of ['weak', 'refresh', 'verify', 'learning', 'mastered', 'done', 'upToDate', 'new'] as const) {
      expect(statusLabel(s)).toBeTruthy();
      expect(statusLabel(s, true)).toBeTruthy();
    }
    expect(statusLabel('weak')).toBe('À travailler');
    expect(statusLabel('done', true)).toBe('Fini');
  });
});
