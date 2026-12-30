/**
 * The school's story post (Ted, 2026-12-29: "premade premium social posts
 * (WhatsApp / IG story) with student name and premade text, like Apply does
 * for scholars"). One component draws both the 1080×1920 PNG captured by
 * SchoolShareSheet and the preview in the sheet (`width`), so what the student
 * sees is exactly what gets posted.
 *
 *   [logo] EdLight Academy
 *                                    ┐
 *   Collège Dominique Savio          │ cream 26, the school ONCE
 *   3e                               │ gold, the hero number (rank or "3 / 5")
 *   sur 31 écoles cette semaine      │ cream, what the number means
 *   ⚇ ⚇ ⚇ ⚇ ⚇                         │ filled seats when still forming
 *   Samuel                           │ cream 20, the student
 *   1 139 XP cette semaine           ┘ cream-muted 15   (block centred: no empty middle)
 *
 *   Rejoins-nous                     the call, the referral code, the site
 *   ⌂ the Mon école forest, house and palm along the bottom
 *
 * The logo sits on a cream tile (the blue mark disappears on dark grounds).
 * Real data only: every number comes from the page's view model.
 */
import React, { useEffect, useState } from 'react';
import { View, Text, Image } from 'react-native';
import { fonts } from '../../theme/theme';
import { SCHOOL_FOREST as F, Scenery } from './SchoolHero';
import { SeatFigure } from './SchoolSeatsPanel';

const LOGO = require('../../../assets/logo.png');
export const STORY_UNIT_W = 360;
export const STORY_UNIT_H = 640;
const SCENE_H = 150;

export type SchoolStoryData = {
  school: string;
  monogram: string;
  /** The one sentence (a11y). */
  headline: string;
  /** The big gold number and its caption. */
  hero: { value: string; caption: string };
  /** The student's name and XP line; null when unknown / zero. */
  name: string | null;
  xpLine: string | null;
  /** Seats to draw (forming / page state); null when ranked. */
  seats: { count: number; target: number } | null;
  code: string | null;
  lang: 'fr' | 'ht';
};

export default function SchoolStoryCard({ data, width = 1080, onReady }: { data: SchoolStoryData; width?: number; onReady?: () => void }) {
  const k = width / STORY_UNIT_W;
  const u = (n: number) => Math.round(n * k * 10) / 10;
  const t = (fr: string, ht: string) => (data.lang === 'ht' ? ht : fr);
  const [logo, setLogo] = useState(false);
  useEffect(() => {
    if (!logo || !onReady) return undefined;
    const raf = requestAnimationFrame(() => onReady());
    return () => cancelAnimationFrame(raf);
  }, [logo, onReady]);
  useEffect(() => {
    if (!onReady) return undefined;
    const fallback = setTimeout(() => onReady(), 900);
    return () => clearTimeout(fallback);
  }, [onReady]);
  const long = data.school.length > 28;
  // "12 / 10" style values are wider than a rank: a step smaller so they never wrap.
  const heroSize = data.hero.value.length > 4 ? 84 : 112;
  return (
    <View style={{ width, height: u(STORY_UNIT_H), backgroundColor: F.ground, overflow: 'hidden' }}>
      {/* The forest along the bottom, drawn at unit size and scaled up. */}
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, bottom: 0, width, height: u(SCENE_H) }}>
        <View style={{ width: STORY_UNIT_W, height: SCENE_H, transform: [{ translateX: (width - STORY_UNIT_W) / 2 }, { translateY: (u(SCENE_H) - SCENE_H) / 2 }, { scale: k }] }}>
          <Scenery w={STORY_UNIT_W} h={SCENE_H} />
        </View>
      </View>

      <View style={{ paddingHorizontal: u(28), paddingTop: u(36), paddingBottom: u(SCENE_H + 8), flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(10) }}>
          <View style={{ width: u(34), height: u(34), borderRadius: u(10), backgroundColor: F.cream, alignItems: 'center', justifyContent: 'center' }}>
            <Image source={LOGO} onLoad={() => setLogo(true)} onError={() => setLogo(true)} style={{ width: u(28), height: u(28) }} resizeMode="contain" />
          </View>
          <Text style={{ fontFamily: fonts.heading, fontSize: u(18), letterSpacing: -0.3 * k, color: F.cream }}>EdLight Academy</Text>
        </View>

        {/* The message, centred in the space between the logo and the call (no empty middle). */}
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <Text testID="story-school" numberOfLines={2} style={{ fontFamily: fonts.heading, fontSize: u(long ? 22 : 26), lineHeight: u(long ? 27 : 31), letterSpacing: -0.6 * k, color: F.cream }}>
            {data.school}
          </Text>
          <Text testID="story-hero" numberOfLines={1} adjustsFontSizeToFit
            style={{ marginTop: u(6), fontFamily: fonts.heading, fontSize: u(heroSize), lineHeight: u(heroSize * 1.08), letterSpacing: -0.04 * u(heroSize), color: F.gold, fontVariant: ['tabular-nums'] }}>
            {data.hero.value}
          </Text>
          <Text testID="story-hero-caption" numberOfLines={2} style={{ marginTop: u(2), fontFamily: fonts.semibold, fontSize: u(19), lineHeight: u(24), letterSpacing: -0.2 * k, color: F.cream }}>
            {data.hero.caption}
          </Text>
          {data.seats ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: u(6), marginTop: u(16) }}>
              {Array.from({ length: data.seats.target }, (_, i) => <SeatFigure key={i} on={i < data.seats!.count} size={u(28)} />)}
            </View>
          ) : null}
          {data.name ? (
            <View testID="story-student" style={{ marginTop: u(28), paddingTop: u(16), borderTopWidth: Math.max(1, u(1)), borderTopColor: F.seam }}>
              <Text numberOfLines={1} style={{ fontFamily: fonts.semibold, fontSize: u(20), lineHeight: u(25), letterSpacing: -0.3 * k, color: F.cream }}>{data.name}</Text>
              {data.xpLine ? (
                <Text numberOfLines={1} style={{ marginTop: u(2), fontFamily: fonts.medium, fontSize: u(15), lineHeight: u(20), color: F.creamMuted, fontVariant: ['tabular-nums'] }}>{data.xpLine}</Text>
              ) : null}
            </View>
          ) : null}
        </View>

        <View>
          <Text style={{ fontFamily: fonts.heading, fontSize: u(20), color: F.cream }}>{t('Rejoins-nous', 'Vin jwenn nou')}</Text>
          <Text style={{ marginTop: u(4), fontFamily: fonts.medium, fontSize: u(14), color: F.creamMuted }}>
            {data.code ? t(`Code ${data.code} / academy.edlight.org`, `Kòd ${data.code} / academy.edlight.org`) : 'academy.edlight.org / @edlightacademy'}
          </Text>
        </View>
      </View>
    </View>
  );
}
