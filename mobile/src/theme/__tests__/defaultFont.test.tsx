import React from 'react';
import { StyleSheet, Text, TextInput } from 'react-native';
import { fonts } from '../theme';
import { DEFAULT_FONT_FAMILY } from '../defaultFont';

type Node = { type: unknown; props: Record<string, any>; findAll(p: (n: Node) => boolean): Node[] };
const renderer: { create(el: React.ReactElement): { root: Node } } = require('react-test-renderer');
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const { act }: { act(cb: () => unknown): any } = require('react-test-renderer');

function hosts(el: React.ReactElement): Node[] {
  let r!: { root: Node };
  act(() => { r = renderer.create(el); });
  return r.root.findAll((n) => typeof n.type === 'string');
}
const family = (n: Node) => (StyleSheet.flatten(n.props.style) as { fontFamily?: string } | undefined)?.fontFamily;
const byText = (ns: Node[], s: string) => ns.find((n) => [].concat(n.props.children).includes(s as never))!;

describe('default font (one family app-wide)', () => {
  it('a bare <Text> renders in Plus Jakarta Sans Regular', () => {
    expect(family(byText(hosts(<Text>Bonjou</Text>), 'Bonjou'))).toBe(DEFAULT_FONT_FAMILY);
  });

  it('a family the caller names still wins', () => {
    expect(family(byText(hosts(<Text style={{ fontFamily: fonts.heading }}>Titre</Text>), 'Titre'))).toBe('PlusJakartaSans-SemiBold');
  });

  it('nested text inherits its parent face (no default forced on the child)', () => {
    // Real RN Text provides this context to its children; the Jest mock does
    // not, so the test provides it the way a parent <Text> would.
    const Ancestor = (require('react-native') as { unstable_TextAncestorContext: React.Context<boolean> }).unstable_TextAncestorContext;
    const ns = hosts(<Ancestor.Provider value><Text style={{ color: 'red' }}>rouge</Text></Ancestor.Provider>);
    expect(family(byText(ns, 'rouge'))).toBeUndefined();
  });

  it('a bare <TextInput> gets the default family too', () => {
    const ns = hosts(<TextInput placeholder="Chèche" />);
    expect(family(ns.find((n) => n.props.placeholder === 'Chèche')!)).toBe(DEFAULT_FONT_FAMILY);
  });
});
