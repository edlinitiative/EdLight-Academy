/** Réglages › Confidentialité: "Apparaître parmi les meilleurs de mon école". */
import React from 'react';

interface TestNode { props: Record<string, any>; findAll(p: (n: TestNode) => boolean): TestNode[] }
const renderer: { create(el: React.ReactElement): { root: TestNode; toJSON(): unknown } } = require('react-test-renderer');
const { act }: { act(cb: () => unknown): any } = require('react-test-renderer');

const mockSetShow = jest.fn(async () => true);
const mockPref = { show: true, saving: false };
let mockUid: string | null = 'u1';
jest.mock('../../../hooks/useSchoolStats', () => ({ useShowInSchoolTop: () => ({ ...mockPref, loading: false, setShow: mockSetShow }) }));
jest.mock('../../../contexts/store', () => ({ __esModule: true, default: (sel: any) => sel({ language: 'fr', user: mockUid ? { uid: mockUid } : null }) }));
jest.mock('../../profile/SettingsCard', () => ({
  SettingsRow: (p: any) => { const { View } = require('react-native'); return <View testID="row" {...p}>{p.accessory}</View>; },
  SettingsSwitch: (p: any) => { const { View } = require('react-native'); return <View testID="switch" {...p} />; },
}));
jest.mock('lucide-react-native', () => ({ Medal: () => null }));

import SchoolTopPrivacyRow from '../SchoolTopPrivacyRow';

const render = (el: React.ReactElement) => { let tree: any; act(() => { tree = renderer.create(el); }); return tree; };
const host = (root: TestNode, id: string) => root.findAll((n) => n.props.testID === id && typeof (n as any).type === 'string')[0];

it('clearly worded, on by default, and saves the choice', () => {
  const tree = render(<SchoolTopPrivacyRow />);
  const row = host(tree.root, 'row');
  expect(row.props.label).toBe('Apparaître parmi les meilleurs de mon école');
  const sw = host(tree.root, 'switch');
  expect(sw.props.value).toBe(true);
  act(() => { sw.props.onValueChange(false); });
  expect(mockSetShow).toHaveBeenCalledWith(false);
});

it('reflects off, and is absent when signed out', () => {
  mockPref.show = false;
  expect(host(render(<SchoolTopPrivacyRow />).root, 'switch').props.value).toBe(false);
  mockUid = null;
  expect(render(<SchoolTopPrivacyRow />).toJSON()).toBeNull();
});
