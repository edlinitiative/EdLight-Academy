/**
 * Render tests for the native tournament creation form and the PIN card.
 */
import React from 'react';
import { Share, Switch, Text, TextInput } from 'react-native';
import TournoisCreateForm, { TournoisPinCard, type CreationMemory } from '../TournoisCreateForm';
import { ArenaButton } from '../ArenaKit';
import ProfileOptionSheet from '../../profile/ProfileOptionSheet';
import type { TournamentDraft } from '../../../../../shared/tournois/creationInput';

// Full-form renders are slow under a loaded full-suite run; the default 5 s flakes.
jest.setTimeout(20000);

interface TestNode {
  type: unknown;
  props: Record<string, any>;
  findAll(predicate: (node: TestNode) => boolean): TestNode[];
  findAllByType(type: unknown): TestNode[];
}
interface ReactTestRenderer {
  root: TestNode;
  toJSON(): unknown;
}
const renderer: { create(element: React.ReactElement): ReactTestRenderer } =
  require('react-test-renderer');
const { act }: { act(callback: () => unknown): any } = require('react-test-renderer');

jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));
jest.mock('../../../services/firebase', () => ({ db: {}, auth: { currentUser: null } }));
jest.mock('firebase/firestore', () => ({}));
jest.mock('../../../services/telemetry', () => ({ trackEvent: jest.fn() }));

const NOW = new Date(2026, 9, 19, 9, 0, 0, 0).getTime();

const buttons = (tree: ReactTestRenderer) => tree.root.findAllByType(ArenaButton);
const button = (tree: ReactTestRenderer, label: string) => {
  const found = buttons(tree).filter((b) => b.props.label === label);
  if (found.length !== 1) throw new Error(`button "${label}": ${found.length}`);
  return found[0];
};
const press = (tree: ReactTestRenderer, label: string) =>
  act(() => {
    button(tree, label).props.onPress();
  });
const input = (tree: ReactTestRenderer, label: string) =>
  tree.root.findAllByType(TextInput).find((n) => n.props.accessibilityLabel === label)!;
const texts = (tree: ReactTestRenderer) =>
  tree.root.findAllByType(Text).map((n) => [].concat(n.props.children).join(''));

function mount(ht = false, onSubmit = jest.fn(async (_: TournamentDraft) => true)) {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = renderer.create(
      <TournoisCreateForm ht={ht} busy={false} onSubmit={onSubmit} onClose={() => {}} now={() => NOW} />,
    );
  });
  return { tree, onSubmit };
}

const byId = (tree: ReactTestRenderer, id: string) =>
  tree.root.findAll((n) => n.props.testID === id && typeof n.props.onPress === 'function')[0];
const tap = (tree: ReactTestRenderer, id: string) =>
  act(() => {
    byId(tree, id).props.onPress();
  });
const sheet = (tree: ReactTestRenderer) => tree.root.findAllByType(ProfileOptionSheet)[0];
/** Open a row and choose from its sheet, the way a tap does. */
const choose = (tree: ReactTestRenderer, row: string, ...keys: string[]) => {
  tap(tree, `tournois-row-${row}`);
  act(() => {
    sheet(tree).props.onSave(keys);
    sheet(tree).props.onClose();
  });
};
const name = (tree: ReactTestRenderer, value: string, label = 'Nom du tournoi') =>
  act(() => input(tree, label).props.onChangeText(value));
const create = (tree: ReactTestRenderer) =>
  act(async () => {
    byId(tree, 'tournois-submit').props.onPress();
  });

describe('TournoisCreateForm', () => {
  it('needs only a name: the Classique template sets the rest', async () => {
    const { tree, onSubmit } = mount();
    name(tree, 'Défi du vendredi');
    await create(tree);
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Défi du vendredi',
        theme: 'classique',
        format: 'live',
        visibility: 'public',
        teamRule: 'solo',
        startsAt: NOW + 10 * 60_000,
      }),
    );
  });

  it('a template changes how it plays and keeps the name and the people', async () => {
    const { tree, onSubmit } = mount();
    name(tree, 'Semaine Ayiti');
    choose(tree, 'visibility', 'private');
    tap(tree, 'tournois-template-ayiti');
    expect(byId(tree, 'tournois-template-ayiti').props.accessibilityState).toEqual({ selected: true });
    await create(tree);
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Semaine Ayiti',
        theme: 'ayiti',
        format: 'rounds',
        visibility: 'private',
        categories: ['histoire_haiti', 'geo_haiti', 'culture_haiti', 'personnalites_haiti'],
      }),
    );
  });

  it('every web option is reachable from a row', async () => {
    const { tree, onSubmit } = mount();
    name(tree, 'Salle NS3');
    choose(tree, 'format', 'rounds');
    choose(tree, 'categories', 'sciences');
    choose(tree, 'count', '15', '30');
    choose(tree, 'rounds', '7');
    choose(tree, 'roundHours', '48');
    tap(tree, 'tournois-row-more');
    choose(tree, 'teamRule', 'school');
    choose(tree, 'teamSize', '3');
    choose(tree, 'visibility', 'unlisted');
    act(() => tree.root.findAllByType(Switch)[0].props.onValueChange(false));
    const day = new Date(2026, 9, 22).getTime();
    const at = new Date(2026, 9, 22, 18, 30).getTime();
    tap(tree, 'tournois-row-start');
    tap(tree, `tournois-day-${day}`);
    tap(tree, `tournois-time-${at}`);
    await create(tree);
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        format: 'rounds', categories: ['sciences'], questionCount: 15, secondsPerQuestion: 30,
        roundCount: 7, roundHours: 48, teamRule: 'school', teamSize: 3,
        visibility: 'unlisted', creatorPlays: false, startsAt: at,
      }),
    );
    expect(texts(tree).some((s) => s.includes('jusqu’au '))).toBe(true);
  });

  it('a knockout asks for a player cap instead of a team mode', () => {
    const { tree } = mount();
    tap(tree, 'tournois-template-finale');
    tap(tree, 'tournois-row-more');
    expect(byId(tree, 'tournois-row-players')).toBeTruthy();
    expect(byId(tree, 'tournois-row-teamRule')).toBeUndefined();
  });

  it('resends the identical draft after a lost receipt', async () => {
    let clock = NOW;
    const onSubmit = jest.fn(async (_: TournamentDraft) => false);
    let tree!: ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <TournoisCreateForm ht={false} busy={false} onSubmit={onSubmit} onClose={() => {}} now={() => clock} />,
      );
    });
    name(tree, 'Défi');
    await create(tree);
    clock += 30_000;
    await create(tree);
    expect(onSubmit.mock.calls[1][0]).toEqual(onSubmit.mock.calls[0][0]);
  });

  it('counts the ten minutes from the tap, however long the page sat', async () => {
    let clock = NOW;
    const onSubmit = jest.fn(async (_: TournamentDraft) => true);
    let tree!: ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <TournoisCreateForm ht={false} busy={false} onSubmit={onSubmit} onClose={() => {}} now={() => clock} />,
      );
    });
    name(tree, 'Défi');
    clock += 9 * 60_000;
    await create(tree);
    expect(onSubmit.mock.calls[0][0].startsAt).toBe(clock + 10 * 60_000);
  });

  it('a template leaves hand-picked settings alone', async () => {
    const { tree, onSubmit } = mount();
    name(tree, 'Salle NS3');
    choose(tree, 'categories', 'sciences');
    tap(tree, 'tournois-template-ayiti');
    await create(tree);
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ theme: 'ayiti', format: 'rounds', categories: ['sciences'] }),
    );
  });

  it('keeps the draft and the hand-picked settings through a close', async () => {
    const keep: CreationMemory = { current: null };
    const onSubmit = jest.fn(async (_: TournamentDraft) => true);
    const open = () => {
      let tree!: ReactTestRenderer;
      act(() => {
        tree = renderer.create(
          <TournoisCreateForm ht={false} busy={false} keep={keep} onSubmit={onSubmit} onClose={() => {}} now={() => NOW} />,
        );
      });
      return tree;
    };
    const first = open();
    name(first, 'Salle NS3');
    choose(first, 'categories', 'sciences');
    const again = open();
    tap(again, 'tournois-template-ayiti');
    await create(again);
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Salle NS3', theme: 'ayiti', categories: ['sciences'] }),
    );
  });

  it('refuses invalid input locally and names the fields', async () => {
    const { tree, onSubmit } = mount();
    choose(tree, 'categories');
    await create(tree);
    expect(onSubmit).not.toHaveBeenCalled();
    const all = texts(tree);
    expect(all).toContain('Donne un nom (3 à 60 lettres).');
    expect(all).toContain('Choisis au moins un thème.');
  });

  it('renders in Kreyòl', () => {
    const { tree } = mount(true);
    expect(input(tree, 'Non tounwa a')).toBeTruthy();
    expect(texts(tree)).toContain('Nouvo tounwa');
    expect(texts(tree)).toContain('Kreye tounwa a');
  });
});

describe('TournoisPinCard', () => {
  it('shows the PIN prominently with copy/share and the join link', () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as any);
    let tree!: ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <TournoisPinCard tid="t_abcdef" pin="482913" title="Salle NS3" visibility="private" ht={false} />,
      );
    });
    const pin = tree.root.findAll((n) => n.props.testID === 'tournament-pin' && n.type === Text)[0];
    expect(pin.props.children).toBe('482 913');
    expect(pin.props.selectable).toBe(true);
    expect(pin.props.accessibilityLabel).toBe('PIN 4 8 2 9 1 3');
    const link = 'https://academy.edlight.org/tournois/rejoindre?pin=482913';
    expect(texts(tree)).toContain(link);
    press(tree, 'Copier ou partager le PIN');
    expect(share).toHaveBeenLastCalledWith({ message: '482913' });
    press(tree, 'Partager le lien d’invitation');
    // One sentence + the link, no em-dash (owner feedback on share texts).
    expect(share).toHaveBeenLastCalledWith({ message: `Rejoins mon tournoi « Salle NS3 » avec le PIN 482 913 : ${link}` });
  });
});
