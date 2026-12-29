/**
 * Mémoire — concentration with country ↔ capital pairs (RN port).
 * Score = pairs×10 − moves (a move = one two-card attempt), so fewer flips
 * score higher, same formula as code.edlight.org's Code Memory.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Dimensions } from 'react-native';
import { Timer, MousePointerClick } from 'lucide-react-native';
import { CAPITAL_PAIRS } from '../../data/triviaData';
import { buildMemoryDeck, MemoryCard } from '../../utils/gameGen';
import GameOverCard, { GameReward } from './GameOverCard';
import { typeScale } from '../../theme/theme';
import { useArenaColors, arenaBoard as C } from '../../theme/arenaTheme';
import { ArenaButton } from '../arena/ArenaKit';
import PressableScale from '../ui/PressableScale';
import { success, warn } from '../../utils/haptics';
import { CORNER, fonts } from '../../theme/theme';
import Icon from '../ui/Icon';

/** Body copy on the sweep scale: 15 regular, ~1.45 line height. */
const BODY = { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22 } as const;

const PAIRS = 6;
// The night has one accent (coral); the cards speak in tonal steps.
const ACCENT = C.coral;

const GRID_PAD = 16;
const CARD_GAP = 10;
// 3 columns × 4 rows for the 12-card deck. Cap width so cards don't balloon on
// iPad (portrait + requireFullScreen → stable width); phones unchanged.
const GRID_W = Math.min(Dimensions.get('window').width, 560);
const CARD_W = Math.floor((GRID_W - GRID_PAD * 2 - CARD_GAP * 2) / 3);
const CARD_H = Math.round(CARD_W * 1.0);

interface MemoireGameProps {
  isCreole: boolean;
  onExit: () => void;
  onRecord: (r: { gameId: string; score: number; maxScore: number }) => Promise<any>;
  highScore?: number | null;
}

export default function MemoireGame({
  isCreole, onExit, onRecord, highScore = null,
}: MemoireGameProps) {
  const colors = useArenaColors();
  const [nonce, setNonce] = useState(0);
  const deck = useMemo(() => buildMemoryDeck(CAPITAL_PAIRS, PAIRS, isCreole), [isCreole, nonce]);

  const [flipped, setFlipped] = useState<string[]>([]); // card ids face-up (unmatched)
  const [matched, setMatched] = useState<Set<string>>(new Set());
  const [moves, setMoves] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [reward, setReward] = useState<GameReward | null>(null);
  const lockRef = useRef(false);
  const recordedRef = useRef(false);
  const flipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const done = matched.size === deck.length && deck.length > 0;

  useEffect(() => {
    // No clock while finished — or with an empty deck (nothing to match).
    if (done || deck.length === 0) return;
    const iv = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(iv);
  }, [done, nonce, deck.length]);

  useEffect(() => () => {
    if (flipTimerRef.current) clearTimeout(flipTimerRef.current);
  }, []);

  const score = Math.max(0, PAIRS * 10 - moves);

  useEffect(() => {
    if (!done || recordedRef.current) return;
    recordedRef.current = true;
    onRecord({ gameId: 'memoire', score, maxScore: PAIRS * 10 })
      .then(setReward).catch(() => setReward(null));
  }, [done, score, onRecord]);

  const flip = (card: MemoryCard) => {
    if (lockRef.current || matched.has(card.id) || flipped.includes(card.id)) return;
    const next = [...flipped, card.id];
    setFlipped(next);
    if (next.length < 2) return;

    lockRef.current = true;
    setMoves((m) => m + 1);
    const [a, b] = next.map((id) => deck.find((c) => c.id === id)!);
    if (a.pairId === b.pairId && a.side !== b.side) {
      success();
      flipTimerRef.current = setTimeout(() => {
        setMatched((prev) => new Set([...prev, a.id, b.id]));
        setFlipped([]);
        lockRef.current = false;
      }, 400);
    } else {
      warn();
      flipTimerRef.current = setTimeout(() => {
        setFlipped([]);
        lockRef.current = false;
      }, 900);
    }
  };

  const replay = () => {
    recordedRef.current = false;
    lockRef.current = false;
    setNonce((n) => n + 1);
    setFlipped([]); setMatched(new Set()); setMoves(0); setSeconds(0); setReward(null);
  };

  if (done) {
    return (
      <GameOverCard
        score={score}
        maxScore={PAIRS * 10}
        stats={[
          { label: isCreole ? 'Mouvman' : 'Coups', value: moves },
          { label: isCreole ? 'Tan' : 'Temps', value: `${seconds}s` },
        ]}
        reward={reward}
        onReplay={replay}
        onExit={onExit}
        isCreole={isCreole}
        accent={ACCENT}
        highScore={highScore}
        shareSubject={isCreole ? 'Memwa' : 'Mémoire'}
      />
    );
  }

  // Empty pair bank: friendly message instead of a blank grid with a running
  // clock (deck.length === 0 previously left exactly that on screen).
  if (deck.length === 0) {
    return (
      <View className="flex-1 items-center justify-center px-8" style={{ backgroundColor: colors.bg }}>
        <Text style={[typeScale.title, { color: colors.ink, textAlign: 'center', marginBottom: 8 }]}>
          {isCreole ? 'Poko gen pè kat' : 'Aucune paire disponible'}
        </Text>
        <Text style={[BODY, { color: colors.muted, textAlign: 'center', marginBottom: 16 }]}>
          {isCreole ? 'Tounen pita, n ap ajoute kontni.' : 'Reviens plus tard, du contenu arrive.'}
        </Text>
        <ArenaButton
          variant="secondary"
          onPress={onExit}
          label={isCreole ? 'Tounen nan jwèt yo' : 'Retour aux jeux'}
        />
      </View>
    );
  }

  return (
    <View className="flex-1 pt-3" style={{ backgroundColor: colors.bg }}>
      {/* HUD */}
      <View className="flex-row items-center justify-between px-4 mb-3">
        <View className="flex-row items-center gap-1.5">
          <Icon as={MousePointerClick} color={colors.muted} size="sm" />
          <Text style={[typeScale.bodyMd, { color: colors.muted }]}>
            {moves} {isCreole ? 'mouvman' : 'coups'}
          </Text>
        </View>
        <Text style={[typeScale.label, { color: C.inkSoft }]}>
          {isCreole ? 'Peyi ↔ Kapital' : 'Pays ↔ Capitale'}
        </Text>
        <View className="flex-row items-center gap-1.5">
          <Icon as={Timer} color={colors.muted} size="sm" />
          <Text style={[typeScale.bodyMd, { color: colors.muted }]}>{seconds}s</Text>
        </View>
      </View>

      {/* Card grid */}
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: CARD_GAP,
          paddingHorizontal: GRID_PAD,
        }}
      >
        {deck.map((card) => {
          const isMatched = matched.has(card.id);
          const isUp = flipped.includes(card.id) || isMatched;
          return (
            <PressableScale
              key={card.id}
              onPress={() => flip(card)}
              accessibilityRole="button"
              accessibilityLabel={isUp ? card.label : (isCreole ? 'Vire kat la' : 'Retourner la carte')}
              pressedScale={0.94}
              style={{
                width: CARD_W,
                height: CARD_H,
                borderRadius: CORNER,
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: 6,
                // Opaque tonal steps only: face-down countries vs capitals
                // differ by one step; face-up lifts; a match is a success wash.
                backgroundColor: isMatched ? C.successSoft : isUp ? C.signalSoft : card.side === 'a' ? C.surfaceRaised : C.secondary,
              }}
            >
              {isUp ? (
                <Text
                  numberOfLines={3}
                  adjustsFontSizeToFit
                  style={[typeScale.label, {
                    color: isMatched ? colors.success : colors.ink,
                    textAlign: 'center',
                  }]}
                >
                  {card.label}
                </Text>
              ) : (
                <Text style={[typeScale.display, { color: C.muted }]}>
                  ?
                </Text>
              )}
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}
