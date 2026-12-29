import React from 'react';
import { View, Text } from 'react-native';
import { Clock, Swords } from 'lucide-react-native';
import useStore from '../../contexts/store';
import { Avatar } from '../arena/art';
import { useMyAvatar } from '../../hooks/useMyAvatar';
import { ArenaButton } from '../arena/ArenaKit';
import { arenaBoard as C, arenaType } from '../../theme/arenaTheme';
import { fonts, CORNER } from '../../theme/theme';
import { tapLight } from '../../utils/haptics';
import type { Challenge } from '../../services/challengeService';
import { duelViewerRole } from '../../utils/duels';
import { nightType } from './night';
import Icon from '../ui/Icon';

/**
 * ChallengeCard — the "défi reçu" presentation for a duel link, on the night.
 * Pure presentation: the host screen fetches the challenge (useChallenge) and
 * decides what accepting does (launch the same question draw, then post the
 * score). States: open (one coral "Relever le défi") · already played (result
 * recap) · expired (quiet notice).
 *
 * Faces are generated from the uid (the student's arena avatar) — the
 * challenger is a real named student, never an initial disc.
 */
export default function ChallengeCard({
  challenge,
  categoryLabel,
  onAccept,
  busy = false,
}: {
  challenge: Challenge;
  /** Localized category display name (the host resolves id → label). */
  categoryLabel: string;
  onAccept: () => void;
  busy?: boolean;
}) {
  const language = useStore((s) => s.language);
  const me = useStore((s) => s.user);
  const { avatar: myAvatar } = useMyAvatar();
  const t = (fr: string, ht: string) => (language === 'ht' ? ht : fr);

  const name = challenge.challengerName || t('Un élève', 'Yon elèv');
  const expired = challenge.status === 'open' && challenge.expiresAt > 0 && Date.now() > challenge.expiresAt;
  const played = challenge.status === 'played' && !!challenge.opponent;
  const daysLeft = Math.max(0, Math.ceil((challenge.expiresAt - Date.now()) / 86_400_000));
  // Who is looking (P0 validation): the challenger can't play their own duel,
  // and a third person must not see the real opponent's score as "Toi".
  const role = duelViewerRole(challenge, me?.uid);
  const spectator = role === 'spectator';
  const mine = played ? challenge.opponent!.score : null;
  const rightLabel = spectator ? (challenge.opponent?.name || t('Adversaire', 'Advèsè')) : t('Toi', 'Ou');

  return (
    <View style={{ gap: 16 }}>
      <View style={{ padding: 20, gap: 16, borderRadius: CORNER, backgroundColor: C.surface }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Icon as={Swords} color={C.coral} size="md" />
          <Text style={[nightType.meta, { color: C.muted, flex: 1 }]}>
            {categoryLabel} / {challenge.total} {t('questions', 'kesyon')}
          </Text>
          {!played && !expired ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Icon as={Clock} color={C.muted} size="sm" />
              <Text style={[arenaType.status, { color: C.muted }]}>
                {t(`${daysLeft} j restants`, `${daysLeft} jou ki rete`)}
              </Text>
            </View>
          ) : null}
        </View>

        <Text style={[nightType.feature, { color: C.ink }]} numberOfLines={2}>
          {t(`${name} te défie`, `${name} ap defye w`)}
        </Text>

        {/* The stakes: their score against yours (or "?" until you play). */}
        <View
          accessible
          accessibilityLabel={t(
            `${name} : ${challenge.challengerScore} sur ${challenge.total}. Toi : ${mine ?? 'pas encore joué'}`,
            `${name} : ${challenge.challengerScore} sou ${challenge.total}. Ou menm : ${mine ?? 'poko jwe'}`,
          )}
          style={{ flexDirection: 'row', alignItems: 'center', padding: 14, borderRadius: CORNER, backgroundColor: C.bg }}
        >
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Avatar seed={challenge.challengerUid || name} config={challenge.challengerAvatar} size={48} />
            <View style={{ flexShrink: 1 }}>
              <Text numberOfLines={1} style={[arenaType.status, { color: C.muted }]}>{name}</Text>
              <Text style={[arenaType.num, { fontSize: 17, lineHeight: 22, color: C.ink }]}>{challenge.challengerScore}/{challenge.total}</Text>
            </View>
          </View>
          <View style={{}}>
            <Text style={[arenaType.status, { fontFamily: fonts.bold, color: C.inkSoft }]}>VS</Text>
          </View>
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 10 }}>
            <View style={{ alignItems: 'flex-end' }}>
              <Text numberOfLines={1} style={[arenaType.status, { color: C.muted }]}>{rightLabel}</Text>
              <Text style={[arenaType.num, { fontSize: 17, lineHeight: 22, color: C.ink }]}>{mine != null ? `${mine}/${challenge.total}` : '?'}</Text>
            </View>
            {spectator
              ? <Avatar seed={challenge.opponent?.uid || 'adversaire'} config={(challenge.opponent as any)?.avatar} size={48} />
              : <Avatar seed={me?.uid || 'toi'} config={myAvatar} size={48} />}
          </View>
        </View>

        {spectator ? (
          <Text style={[arenaType.body, { color: C.muted }]}>
            {t('Ce défi a déjà été relevé par quelqu’un d’autre.', 'Yon lòt moun deja reponn defi sa a.')}
          </Text>
        ) : played ? (
          <Text style={[arenaType.body, { color: C.inkSoft }]}>
            {challenge.opponent!.score > challenge.challengerScore
              ? t('Défi relevé : victoire.', 'Defi fèt : viktwa.')
              : challenge.opponent!.score === challenge.challengerScore
                ? t('Défi relevé : égalité.', 'Defi fèt : egalite.')
                : t('Défi relevé. Bien essayé.', 'Defi fèt. Bèl efò.')}
          </Text>
        ) : expired ? (
          <Text style={[arenaType.body, { color: C.muted }]}>{t('Ce défi a expiré.', 'Defi sa a ekspire.')}</Text>
        ) : role === 'challenger' ? (
          <Text style={[arenaType.body, { color: C.inkSoft }]}>
            {t('C’est ton défi : envoie le lien à un ami pour qu’il le relève.', 'Se defi pa w : voye lyen an bay yon zanmi pou l reponn li.')}
          </Text>
        ) : (
          <ArenaButton
            label={t('Relever le défi', 'Reponn defi a')}
            busy={busy}
            onPress={() => { tapLight(); onAccept(); }}
          />
        )}
      </View>
      {!played && !expired ? (
        <Text style={[arenaType.status, { color: C.muted, textAlign: 'center', paddingHorizontal: 12 }]}>
          {t(
            'Mêmes questions / une seule tentative / +20 XP au gagnant',
            'Menm kesyon yo / yon sèl tantativ / +20 XP pou moun ki genyen',
          )}
        </Text>
      ) : null}
    </View>
  );
}
