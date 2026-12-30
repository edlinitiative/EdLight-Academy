/**
 * The school's story post (Ted, 2026-12-29: "premade premium social posts
 * (WhatsApp / IG story) with student name and premade text, like Apply does
 * for scholars"). One component draws both the 1080×1920 PNG captured by
 * SchoolShareSheet and the preview in the sheet (`width`), so what the student
 * sees is exactly what gets posted.
 *
 *   [logo] EdLight Academy
 *
 *   Collège Dominique Savio          cream, the school
 *   Encore 4 élèves et CODOSA        gold, the state (ranked / forming)
 *   entre dans l'Arène
 *   ⚇ ⚇ ⚇ ⚇ ⚇                         the seats when still forming
 *   Ted J. / 120 XP cette semaine    the student (real alias, real XP)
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
const SCENE_H = 170;

export type SchoolStoryData = {
  school: string;
  monogram: string;
  headline: string;
  mine: string | null;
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
  const long = data.school.length > 26;
  return (
    <View style={{ width, height: u(STORY_UNIT_H), backgroundColor: F.ground, overflow: 'hidden' }}>
      {/* The forest along the bottom, drawn at unit size and scaled up. */}
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, bottom: 0, width, height: u(SCENE_H) }}>
        <View style={{ width: STORY_UNIT_W, height: SCENE_H, transform: [{ translateX: (width - STORY_UNIT_W) / 2 }, { translateY: (u(SCENE_H) - SCENE_H) / 2 }, { scale: k }] }}>
          <Scenery w={STORY_UNIT_W} h={SCENE_H} />
        </View>
      </View>

      <View style={{ paddingHorizontal: u(28), paddingTop: u(40), paddingBottom: u(SCENE_H + 4), flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(10) }}>
          <View style={{ width: u(36), height: u(36), borderRadius: u(10), backgroundColor: F.cream, alignItems: 'center', justifyContent: 'center' }}>
            <Image source={LOGO} onLoad={() => setLogo(true)} onError={() => setLogo(true)} style={{ width: u(30), height: u(30) }} resizeMode="contain" />
          </View>
          <Text style={{ fontFamily: fonts.heading, fontSize: u(19), letterSpacing: -0.3 * k, color: F.cream }}>EdLight Academy</Text>
        </View>

        <View style={{ marginTop: u(44) }}>
          <Text numberOfLines={3} style={{ fontFamily: fonts.heading, fontSize: u(long ? 26 : 32), lineHeight: u(long ? 31 : 37), letterSpacing: -0.8 * k, color: F.cream }}>
            {data.school}
          </Text>
          <Text numberOfLines={3} style={{ marginTop: u(14), fontFamily: fonts.heading, fontSize: u(21), lineHeight: u(27), letterSpacing: -0.3 * k, color: F.gold }}>
            {data.headline}
          </Text>
          {data.seats ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: u(6), marginTop: u(16) }}>
              {Array.from({ length: data.seats.target }, (_, i) => <SeatFigure key={i} on={i < data.seats!.count} size={u(30)} />)}
            </View>
          ) : null}
          {data.mine ? (
            <Text numberOfLines={2} style={{ marginTop: u(18), fontFamily: fonts.medium, fontSize: u(16), lineHeight: u(21), color: F.creamMuted, fontVariant: ['tabular-nums'] }}>{data.mine}</Text>
          ) : null}
        </View>

        <View style={{ flex: 1, minHeight: u(16) }} />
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
