/**
 * ScreenHeader (P4): the tab-root header. The avatar is the only way into
 * Profil now, so it must open the root 'Profile' route and read as "Profil".
 */
import React from 'react';
import useStore from '../../../contexts/store';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: mockNavigate }) }));
jest.mock('../../../hooks/useMyAvatar', () => ({ useMyAvatar: () => ({ avatar: null, loading: false }) }));
jest.mock('../../arena/art/avatars/Avatar', () => 'GeneratedFace');

import ScreenHeader from '../ScreenHeader';

interface TestNode { type: any; props: Record<string, any>; children: any[]; findAll(p: (n: TestNode) => boolean): TestNode[] }
const renderer: { create(e: React.ReactElement): { root: TestNode; unmount(): void } } = require('react-test-renderer');
const { act }: { act(cb: () => unknown): any } = require('react-test-renderer');

const texts = (root: TestNode) =>
  root.findAll((n) => n.type === 'Text').map((n) => n.children.flat().filter((c: any) => typeof c === 'string').join(''));

let tree: any;
afterEach(() => { act(() => tree?.unmount()); mockNavigate.mockReset(); });

function render(el: React.ReactElement) {
  act(() => { tree = renderer.create(el); });
  return tree.root as TestNode;
}

describe('ScreenHeader', () => {
  it('renders the title as a header and the subtitle', () => {
    useStore.setState({ language: 'fr', theme: 'light', user: { uid: 'u1', name: 'Samuel' } } as any);
    const root = render(<ScreenHeader title="Cours" subtitle="Ton programme / NS IV" />);
    const header = root.findAll((n) => n.type === 'Text' && n.props.accessibilityRole === 'header')[0];
    expect(header.children.join('')).toBe('Cours');
    expect(texts(root)).toContain('Ton programme / NS IV');
  });

  it('the avatar shows the initial, is labelled Profil and opens the Profile route', () => {
    useStore.setState({ language: 'fr', theme: 'light', user: { uid: 'u1', name: 'samuel' } } as any);
    const root = render(<ScreenHeader title="Arène" />);
    expect(texts(root)).toContain('S');
    const avatar = root.findAll((n) => n.props?.accessibilityLabel === 'Profil' && typeof n.props.onPress === 'function')[0];
    act(() => avatar.props.onPress());
    expect(mockNavigate).toHaveBeenCalledWith('Profile');
  });

  it('labels the avatar Pwofil in Kreyòl and hides it on request', () => {
    useStore.setState({ language: 'ht', theme: 'light', user: null } as any);
    let root = render(<ScreenHeader title="Arèn" />);
    expect(root.findAll((n) => n.props?.accessibilityLabel === 'Pwofil').length).toBeGreaterThan(0);
    act(() => tree.unmount());
    root = render(<ScreenHeader title="Arèn" showAvatar={false} />);
    expect(root.findAll((n) => n.props?.accessibilityLabel === 'Pwofil').length).toBe(0);
  });

  it('wordmark variant reads as EdLight', () => {
    useStore.setState({ language: 'fr', theme: 'light', user: null } as any);
    const root = render(<ScreenHeader wordmark />);
    expect(root.findAll((n) => n.type === 'Text' && n.props.accessibilityLabel === 'EdLight').length).toBe(1);
  });
});
