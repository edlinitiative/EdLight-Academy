import React from 'react';
import { View, Text } from 'react-native';
import { Clock, RefreshCw } from 'lucide-react-native';
import useStore from '../../contexts/store';
import { useMyAvatar } from '../../hooks/useMyAvatar';
import { fonts, CORNER } from '../../theme/theme';
import { arenaBoard as C } from '../../theme/arenaTheme';
import { tapLight } from '../../utils/haptics';
import type { Challenge } from '../../services/challengeService';
import { duelViewerRole, duelOutcome } from '../../utils/duels';
import PressableScale from '../ui/PressableScale';
import Icon from '../ui/Icon';
import { ARENA_BAND } from '../arena/ArenaBandHeader';
import { DuelFaceOff, DuelFacts, DuelQuestions, DuelSendPanel, expiryLabel } from './DuelKit';
import { DUEL_WIN_XP } from '../../../../shared/arena/rival';
import { Zap } from 'lucide-react-native';

/**
 * ChallengeCard — a duel link, seen by whoever opens it (TF 66 item 8).
 * Pure presentation: the host fetches the challenge and decides what
 * accepting does. Every state is a head-to-head on the Arène navy:
 *
 *  candidate   an invitation: their face and score, yours "?", "Score à
 *              battre", the three facts (5 questions / 1 tentative / +20 XP),
 *              the expiry, one bright "Relever le défi".
 *  challenger  your own open duel: the waiting state (code, WhatsApp, any app);
 *              once played: you vs them, who won, "Revanche".
 *  opponent    you already played it: you vs them, who won, "Revanche".
 *  spectator   someone else played it: the two scores, a quiet note.
 *  expired     a quiet notice.
 *
 * Faces are the students' arena avatars (seeded from the uid when none).
 */
export default function ChallengeCard({
  challenge,
  categoryLabel,
  onAccept,
  onRematch,
  busy = false,
}: {
  challenge: Challenge;
  /** Localized category display name (the host resolves id → label). */
  categoryLabel: string;
  onAccept: () => void;
  /** "Revanche": a new duel in the same theme (sent back as a link). */
  onRematch?: (categoryId: string) => void;
  busy?: boolean;
}) {
  const language = useStore((s) => s.language);
  const isCreole = language === 'ht';
  const me = useStore((s) => s.user);
  const { avatar: myAvatar } = useMyAvatar();
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);

  const name = challenge.challengerName || t('Un élève', 'Yon elèv');
  const now = Date.now();
  const expired = challenge.status === 'open' && challenge.expiresAt > 0 && now > challenge.expiresAt;
  const played = challenge.status === 'played' && !!challenge.opponent;
  const role = duelViewerRole(challenge, me?.uid);
  const total = challenge.total;
  const opp = challenge.opponent;
  const oppName = opp?.name || t('Ton ami', 'Zanmi ou');
  const exp = expiryLabel(challenge.expiresAt, now, t);

  const rematch = onRematch ? (
    <PressableScale
      testID="duel-rematch"
      onPress={() => { tapLight(); onRematch(challenge.categoryId); }}
      pressedScale={0.97}
      accessibilityRole="button"
      accessibilityLabel={t(`Revanche en ${categoryLabel}`, `Revanj nan ${categoryLabel}`)}
      style={{ minHeight: 48, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', borderRadius: CORNER, backgroundColor: ARENA_BAND.gold }}
    >
      {/* R7: the Arène's one primary is gold in every duel state. */}
      <Icon as={RefreshCw} color={ARENA_BAND.navy} size="sm" />
      <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: ARENA_BAND.navy }}>{t('Revanche', 'Revanj')}</Text>
    </PressableScale>
  ) : null;

  // R7: the page is all navy; what fills it under the card is real (the
  // questions you both played), never an empty white half.
  const questions = <DuelQuestions categoryId={challenge.categoryId} idxs={challenge.questionIdxs} isCreole={isCreole} />;

  // Your own open duel: the waiting state.
  if (role === 'challenger' && !played && !expired) {
    return (
      <View style={{ gap: 24 }}>
        <DuelSendPanel onNavy code={challenge.code} categoryId={challenge.categoryId} score={challenge.challengerScore} total={total} expiresAt={challenge.expiresAt} isCreole={isCreole} />
        {questions}
      </View>
    );
  }

  if (expired) {
    return (
      <View style={{ padding: 20, gap: 8, borderRadius: CORNER, backgroundColor: ARENA_BAND.raised }}>
        <Text style={{ fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, color: ARENA_BAND.text }}>{t('Ce défi a expiré', 'Defi sa a ekspire')}</Text>
        <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: ARENA_BAND.soft }}>
          {t(`${name} avait fait ${challenge.challengerScore}/${total} en ${categoryLabel}. Lance-lui un nouveau défi.`, `${name} te fè ${challenge.challengerScore}/${total} nan ${categoryLabel}. Voye yon nouvo defi ba li.`)}
        </Text>
        {onRematch ? (
          <PressableScale onPress={() => onRematch(challenge.categoryId)} accessibilityRole="button" accessibilityLabel={t('Nouveau défi', 'Nouvo defi')} style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: ARENA_BAND.gold }}>{t('Nouveau défi', 'Nouvo defi')}</Text>
          </PressableScale>
        ) : null}
      </View>
    );
  }

  if (played && opp) {
    // Who sits on the left: you when you are in it; the challenger for a spectator.
    const outcome = duelOutcome(challenge); // from the challenger's side
    const youAreChallenger = role === 'challenger';
    const youAreOpponent = role === 'opponent';
    const left = youAreOpponent
      ? { seed: me?.uid || 'toi', avatar: myAvatar, name: t('Toi', 'Ou'), score: opp.score }
      : youAreChallenger
        ? { seed: me?.uid || 'toi', avatar: myAvatar, name: t('Toi', 'Ou'), score: challenge.challengerScore }
        : { seed: challenge.challengerUid || name, avatar: challenge.challengerAvatar, name, score: challenge.challengerScore };
    const right = youAreOpponent
      ? { seed: challenge.challengerUid || name, avatar: challenge.challengerAvatar, name, score: challenge.challengerScore }
      : { seed: opp.uid || oppName, avatar: opp.avatar, name: oppName, score: opp.score };
    const verdict = outcome === 'tie'
      ? t('Égalité', 'Egalite')
      : youAreChallenger
        ? (outcome === 'won' ? t(`Tu as battu ${oppName}`, `Ou bat ${oppName}`) : t(`${oppName} t’a battu`, `${oppName} bat ou`))
        : youAreOpponent
          ? (outcome === 'lost' ? t(`Tu as battu ${name}`, `Ou bat ${name}`) : t(`${name} t’a battu`, `${name} bat ou`))
          : t('Ce défi a déjà été relevé par quelqu’un d’autre.', 'Yon lòt moun deja reponn defi sa a.');
    // The XP the winner earned (the server awards DUEL_WIN_XP to the better score).
    const iWon = (youAreChallenger && outcome === 'won') || (youAreOpponent && outcome === 'lost');
    const xp = iWon ? (
      <View testID="duel-xp" style={{ flexDirection: 'row', alignSelf: 'center', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: CORNER, backgroundColor: ARENA_BAND.well }}>
        <Icon as={Zap} color={ARENA_BAND.gold} size="sm" />
        <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: ARENA_BAND.gold, fontVariant: ['tabular-nums'] }}>{`+${DUEL_WIN_XP} XP`}</Text>
      </View>
    ) : null;
    return (
      <View style={{ gap: 24 }}>
        <DuelFaceOff onNavy testID="duel-faceoff" left={left} right={right} total={total} verdict={verdict}
          footer={role === 'spectator' ? null : <View style={{ gap: 14 }}>{xp}{rematch}</View>} />
        {role === 'spectator' ? null : questions}
      </View>
    );
  }

  // The invitation.
  return (
    <View style={{ gap: 12 }}>
      <DuelFaceOff
        onNavy
        testID="duel-invite"
        left={{ seed: challenge.challengerUid || name, avatar: challenge.challengerAvatar, name, score: challenge.challengerScore }}
        right={{ seed: me?.uid || 'toi', avatar: myAvatar, name: t('Toi', 'Ou'), score: null }}
        total={total}
        verdict={t(`Score à battre : ${challenge.challengerScore}/${total}`, `Nòt pou bat : ${challenge.challengerScore}/${total}`)}
        footer={(
          <View style={{ gap: 12 }}>
            <DuelFacts t={t} total={total} onBand well />
            {role === 'spectator' ? (
              <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: ARENA_BAND.soft, textAlign: 'center' }}>
                {t('Ce défi a déjà été relevé par quelqu’un d’autre.', 'Yon lòt moun deja reponn defi sa a.')}
              </Text>
            ) : (
              <PressableScale
                testID="duel-accept"
                onPress={() => { if (!busy) { tapLight(); onAccept(); } }}
                pressedScale={0.97}
                accessibilityRole="button"
                accessibilityLabel={t('Relever le défi', 'Reponn defi a')}
                accessibilityState={{ busy }}
                style={{ minHeight: 52, alignItems: 'center', justifyContent: 'center', borderRadius: CORNER, backgroundColor: ARENA_BAND.gold, opacity: busy ? 0.7 : 1 }}
              >
                <Text style={{ fontFamily: fonts.semibold, fontSize: 17, color: ARENA_BAND.navy }}>{t('Relever le défi', 'Reponn defi a')}</Text>
              </PressableScale>
            )}
            {exp ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                <Icon as={Clock} color={ARENA_BAND.soft} size="sm" />
                <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: ARENA_BAND.soft }}>{exp}</Text>
              </View>
            ) : null}
          </View>
        )}
      />
    </View>
  );
}
