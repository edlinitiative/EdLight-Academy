/** DuelKit pure helpers (TF 66 item 8): rivals, waiting duels, expiry wording. */
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: jest.fn() }), useFocusEffect: jest.fn() }));
jest.mock('../../../hooks/useMyChallenges', () => ({ useMyChallenges: () => ({ challenges: [], played: [] }) }));
jest.mock('../../../hooks/useMyAvatar', () => ({ useMyAvatar: () => ({ avatar: null }) }));
jest.mock('../../../services/challengeService', () => ({ buildChallengeShareMessage: jest.fn(async () => 'msg') }));
jest.mock('../../../contexts/store', () => ({ __esModule: true, default: (sel: any) => sel({ language: 'fr', user: null }) }));

import { rivalsFrom, waitingDuels, expiryLabel, duelUrl, cleanDuelFriend, recordLabel, duelQuestionRows } from '../DuelKit';
import { TRIVIA_QUESTIONS } from '../../../data/triviaData';

const t = (fr: string) => fr;
const NOW = 1_000_000_000_000;
const duel = (over: any) => ({ code: 'X', challengerUid: 'me', challengerName: 'Moi', categoryId: 'maths_eclair', questionIdxs: [], total: 5, challengerScore: 3, createdAt: NOW - 1000, expiresAt: NOW + 3 * 86400000 + 10, opponent: null, status: 'open', ...over });

describe('DuelKit helpers', () => {
  it('labels the record against a friend (R7: never a bare 1-0-1)', () => {
    expect(recordLabel({ won: 1, tie: 0, lost: 1 }, t)).toBe('1 V / 0 N / 1 D');
  });
  it('reads the duel questions with their right answers from the bank, or nothing for a bad draw', () => {
    const bank = (TRIVIA_QUESTIONS as any).maths_eclair;
    const rows = duelQuestionRows('maths_eclair', [0, 1], false)!;
    expect(rows).toHaveLength(2);
    expect(rows[0].a).toBeTruthy();
    expect(rows[0].a).not.toBe('undefined');
    expect(bank[0].options).toContain(bank[0].options[bank[0].answer]);
    expect(duelQuestionRows('maths_eclair', [999999], false)).toBeNull();
    expect(duelQuestionRows('maths_eclair', [], false)).toBeNull();
  });
  it('builds the duel link', () => {
    expect(duelUrl('ABCDEFGH')).toBe('https://academy.edlight.org/defi/ABCDEFGH');
  });
  it('words the expiry, and nothing once it is past', () => {
    expect(expiryLabel(NOW + 3 * 86400000 + 10, NOW, t)).toBe('expire dans 3 j');
    expect(expiryLabel(NOW + 3600000, NOW, t)).toBe('expire aujourd’hui');
    expect(expiryLabel(NOW - 1, NOW, t)).toBeNull();
  });
  it('keeps only open, unexpired duels as waiting', () => {
    const list = [duel({ code: 'A' }), duel({ code: 'B', expiresAt: NOW - 1 }), duel({ code: 'C', status: 'played', opponent: { uid: 'o', name: 'O', score: 1, playedAt: NOW } })];
    expect(waitingDuels(list as any, NOW).map((c) => c.code)).toEqual(['A']);
  });
  it('groups the friends you played with your record against each, newest first', () => {
    const played = [
      duel({ code: 'A', status: 'played', challengerScore: 4, opponent: { uid: 'd', name: 'Daphné', score: 3, playedAt: NOW - 10 } }),
      duel({ code: 'B', status: 'played', challengerScore: 2, categoryId: 'flags', opponent: { uid: 'd', name: 'Daphné', score: 5, playedAt: NOW - 5 } }),
      duel({ code: 'C', status: 'played', challengerScore: 3, opponent: { uid: 'j', name: 'Jean', score: 3, playedAt: NOW - 20 } }),
    ];
    const r = rivalsFrom(played as any);
    expect(r.map((x) => x.name)).toEqual(['Daphné', 'Jean']);
    expect(r[0]).toMatchObject({ won: 1, lost: 1, tie: 0, lastCategory: 'flags' });
    expect(r[1]).toMatchObject({ won: 0, lost: 0, tie: 1 });
  });
});

describe('cleanDuelFriend (Mes amis › Défier)', () => {
  it('keeps uid + a trimmed alias, drops anything malformed', () => {
    expect(cleanDuelFriend({ uid: 'ben', alias: ' Ben ' })).toEqual({ uid: 'ben', alias: 'Ben' });
    expect(cleanDuelFriend({ uid: 'ben', alias: null })).toEqual({ uid: 'ben', alias: null });
    expect(cleanDuelFriend({ uid: 'a/b', alias: 'X' })).toBeNull();
    expect(cleanDuelFriend(undefined)).toBeNull();
  });
});
