import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, ActivityIndicator } from 'react-native';
import { WebView } from 'react-native-webview';
import { PlayCircle, WifiOff, RotateCcw, Play } from 'lucide-react-native';
import BoardCover from '../../courses/BoardCover';
import PressableScale from '../../ui/PressableScale';
import { typeScale, useTheme, CORNER } from '../../../theme/theme';
import { extractYouTubeId, lessonVideoThumbs, youTubeEmbedUrl } from '../../../utils/videoThumb';
import { formatResume, resumeSecondsFor, saveVideoPosition } from '../../../utils/videoPositions';
import Icon from '../../ui/Icon';
import LessonStill from '../../ui/LessonStill';

/** The shell document's origin (baseUrl below) — also the jsapi `origin`. */
const SHELL_ORIGIN = 'https://edlight-academy.web.app';

/**
 * Inside the HTML shell: speak YouTube's iframe widget protocol (what
 * iframe_api does internally) to receive `infoDelivery` position reports, and
 * forward one to React Native at most every 5 s, plus at once on pause. Only
 * messages from the YouTube origins are read.
 */
const BRIDGE_JS = String.raw`(function(){
  var f=document.getElementById('yt'); if(!f) return;
  var got=false,last=0,dur=0;
  function listen(){try{f.contentWindow.postMessage(JSON.stringify({event:'listening',id:1,channel:'widget'}),'*');}catch(e){}}
  f.addEventListener('load',function(){listen();var n=0;var iv=setInterval(function(){if(got||++n>20){clearInterval(iv);return;}listen();},500);});
  window.addEventListener('message',function(e){
    if(!/^https:\/\/(www\.)?youtube(-nocookie)?\.com$/.test(String(e.origin||''))) return;
    var d;try{d=typeof e.data==='string'?JSON.parse(e.data):e.data;}catch(x){return;}
    if(!d||d.event!=='infoDelivery'||!d.info) return; got=true;
    if(typeof d.info.duration==='number') dur=d.info.duration;
    if(d.info.playerState===0&&window.ReactNativeWebView){window.ReactNativeWebView.postMessage(JSON.stringify({type:'ended'}));}
    var t=d.info.currentTime; if(typeof t!=='number') return;
    var now=Date.now(); var paused=d.info.playerState===2;
    if(!paused&&now-last<5000) return; last=now;
    if(window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify({type:'pos',t:t,d:dur}));
  });
})();`;

/** The player's own ground (letterbox, offline, failure): marine, not pure black. */
const PLAYER_BG = '#0F1E38';
export const PLAYER_RADIUS = 0; // Boards: the lesson board is sharp

/**
 * The lesson player (Boards): the lesson's board, sharp and edge to edge.
 *
 * Facade first — the lesson's real ytimg still (BoardCover) plus the play disc.
 * The WebView (YouTube's chrome, cookies, red button) mounts only after the
 * tap, and always on youtube-nocookie.com/embed (memory: academy-video-url-
 * format). `autoStart` skips the facade when the student already pressed play
 * somewhere else (the course cover).
 *
 * Video is the one part of a lesson that ALWAYS needs the network: offline it
 * says so and the outline/progress stay on screen; a failure keeps the lesson
 * in place with a retry. Coming back online retries a player that failed.
 */
export default function LessonPlayer({
  videoUrl, thumbnail, isCreole, offline, durationLabel, autoStart = false, positionKey, uid, crop = 0,
  inset = false, durationMinutes, poster, onWatched,
}: {
  /**
   * R6 (Ted: "the colour-picker frame still shows on the lesson player"):
   * the facade's still, chosen by the same rules as every other lesson
   * still (coursData heroStills: the scanned good frame, never the opening
   * colour picker or a blank board). When given, the facade is the shared
   * LessonStill frame (pastel IllustrationCover fallback) instead of the raw
   * ytimg walk. `subject` / `topic` pick the fallback art.
   */
  poster?: { uris: readonly string[]; subject?: unknown; topic?: string | null };
  /**
   * P4-R5 (lesson page, handoff 02-video): the player sits inside the page
   * margins with the kit's 10pt corner, and a quiet 13pt line under it says
   * only what is real — the saved resume point and the lesson's length
   * ("Reprendre à 04:12 / 12 min"), with a hairline of progress when both
   * are known. No CC / speed labels: those live in YouTube's own controls.
   */
  inset?: boolean;
  /** The lesson's real length in minutes (for the caption's progress hairline). */
  durationMinutes?: number | null;
  /** Pillarbox trim for the facade still (physics recordings). */
  crop?: number;
  videoUrl: string;
  thumbnail?: string | null;
  isCreole?: boolean;
  offline: boolean;
  /** "14 min" — only a real duration; read to screen readers (the screen prints it in the meta line). */
  durationLabel?: string | null;
  autoStart?: boolean;
  /** "<courseId>:<lessonId>" — enables resume (save + restore the position). */
  positionKey?: string;
  uid?: string | null;
  /**
   * R7: fired once when the video ends or passes 90 % (the lesson page's
   * coach mark waits for it instead of covering the page on arrival).
   */
  onWatched?: () => void;
}) {
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const { colors, fonts } = useTheme();
  const [failed, setFailed] = useState(false);
  const [started, setStarted] = useState(autoStart);
  const [attempt, setAttempt] = useState(0);
  const wasOffline = useRef(offline);
  useEffect(() => {
    if (wasOffline.current && !offline) { setFailed(false); setAttempt((n) => n + 1); }
    wasOffline.current = offline;
  }, [offline]);
  useEffect(() => { setFailed(false); setStarted(autoStart); }, [videoUrl]); // eslint-disable-line react-hooks/exhaustive-deps

  // Resume (CON-02): this lesson's saved position on this device, read before
  // the tap; it becomes the embed's `start=`. The WebView waits for this read
  // (one AsyncStorage get) so it never loads twice; the start is then locked
  // for this mount so later saves do not reload the playing video.
  const [resumeAt, setResumeAt] = useState(0);
  const [resumeLoaded, setResumeLoaded] = useState(!positionKey);
  useEffect(() => {
    let alive = true;
    setResumeAt(0);
    if (!positionKey) { setResumeLoaded(true); return undefined; }
    setResumeLoaded(false);
    resumeSecondsFor(uid, positionKey)
      .then((s) => { if (alive) setResumeAt(s); })
      .catch(() => undefined)
      .finally(() => { if (alive) setResumeLoaded(true); });
    return () => { alive = false; };
  }, [positionKey, uid]);
  const lockedStart = useRef<{ key: string; at: number } | null>(null);
  if (!started || !resumeLoaded) lockedStart.current = null;
  else if (!lockedStart.current || lockedStart.current.key !== (positionKey ?? '')) lockedStart.current = { key: positionKey ?? '', at: resumeAt };
  const startAt = lockedStart.current?.at ?? 0;

  const watchedFired = useRef(false);
  useEffect(() => { watchedFired.current = false; }, [videoUrl]);
  const fireWatched = () => { if (!watchedFired.current) { watchedFired.current = true; onWatched?.(); } };
  const onBridgeMessage = (e: { nativeEvent: { data: string } }) => {
    if (!positionKey) return;
    let m: any;
    try { m = JSON.parse(e.nativeEvent.data); } catch { return; }
    if (m && m.type === 'ended') { fireWatched(); return; }
    if (!m || m.type !== 'pos' || typeof m.t !== 'number' || !Number.isFinite(m.t)) return;
    const d = typeof m.d === 'number' && Number.isFinite(m.d) && m.d > 0 ? m.d : undefined;
    if (d && m.t >= d * 0.9) fireWatched();
    void saveVideoPosition(uid, positionKey, m.t, d);
  };

  const ytId = extractYouTubeId(videoUrl);
  const embedUrl = ytId
    ? youTubeEmbedUrl(ytId, { autoplay: true, start: startAt, jsapiOrigin: positionKey ? SHELL_ORIGIN : undefined })
    : videoUrl;
  const stills = useMemo(() => lessonVideoThumbs(videoUrl, thumbnail), [videoUrl, thumbnail]);

  // Embed via an HTML shell with baseUrl set to the web app's origin: many
  // course videos are embed-restricted by domain, and YouTube rejects players
  // with no/unknown referrer ("Error 153"). WKWebView ignores custom Referer
  // headers, but baseUrl makes the iframe's parent document — and therefore
  // the referrer YouTube sees — the EdLight origin, same as the PWA.
  const html = `<!doctype html><html><head>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <style>html,body{margin:0;padding:0;background:#000;height:100%;overflow:hidden}</style>
    </head><body>
    <iframe id="yt" src="${embedUrl}" style="position:absolute;inset:0;width:100%;height:100%;border:0"
      allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>
    ${ytId && positionKey ? `<script>${BRIDGE_JS}</script>` : ''}
    </body></html>`;

  const box = { width: '100%' as const, aspectRatio: 16 / 9, borderRadius: inset ? CORNER : PLAYER_RADIUS, overflow: 'hidden' as const, backgroundColor: PLAYER_BG };

  // The caption line (inset mode only): real facts, one line, 13 muted.
  const resumeLabel = resumeAt > 0 ? t(`Reprendre à ${formatResume(resumeAt)}`, `Kontinye nan ${formatResume(resumeAt)}`) : null;
  const captionText = [resumeLabel, durationLabel].filter(Boolean).join(' / ');
  const watched = resumeAt > 0 && durationMinutes && durationMinutes > 0
    ? Math.min(1, resumeAt / (durationMinutes * 60)) : null;
  const wrap = (node: React.ReactNode) => {
    if (!inset) return <>{node}</>;
    return (
      <View>
        {node}
        {captionText ? (
          <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ marginTop: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Icon as={Play} size="xs" color={colors.muted} />
              <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, fontVariant: ['tabular-nums'] }}>
                {captionText}
              </Text>
            </View>
            {watched != null ? (
              <View style={{ height: 3, borderRadius: 2, backgroundColor: colors.border, marginTop: 8, overflow: 'hidden' }}>
                <View style={{ height: 3, width: `${Math.round(watched * 100)}%`, borderRadius: 2, backgroundColor: colors.azure }} />
              </View>
            ) : null}
          </View>
        ) : null}
      </View>
    );
  };

  if (offline || failed) {
    return wrap(
      <View accessibilityLiveRegion="polite" style={[box, { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, gap: 8 }]}>
        {offline ? <Icon as={WifiOff} color="#C9D4E8" size="xl" /> : <Icon as={PlayCircle} color="#C9D4E8" size="xl" />}
        <Text style={[typeScale.bodyMd, { color: '#ffffff', textAlign: 'center' }]}>
          {offline
            ? t('La vidéo a besoin d’une connexion internet.', 'Videyo a bezwen koneksyon entènèt.')
            : t('La vidéo ne s’est pas chargée.', 'Videyo a pa chaje.')}
        </Text>
        {!offline ? (
          <PressableScale
            onPress={() => { setFailed(false); setAttempt((n) => n + 1); }}
            accessibilityRole="button"
            accessibilityLabel={t('Réessayer la vidéo', 'Eseye videyo a ankò')}
            style={{ marginTop: 4, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16 }}
          >
            <Icon as={RotateCcw} color="#ffffff" size="sm" />
            <Text style={[typeScale.action, { color: '#ffffff' }]}>{t('Réessayer', 'Eseye ankò')}</Text>
          </PressableScale>
        ) : null}
      </View>,
    );
  }

  if (!started && poster && inset) {
    return wrap(
      <PosterFacade
        poster={poster}
        crop={crop}
        onPress={() => setStarted(true)}
        accessibilityLabel={`${resumeAt > 0 ? t(`Reprendre la vidéo à ${formatResume(resumeAt)}`, `Kontinye videyo a nan ${formatResume(resumeAt)}`) : t('Lire la vidéo', 'Jwe videyo a')}${durationLabel ? `, ${durationLabel}` : ''}`}
      />,
    );
  }

  if (!started) {
    return wrap(
      <BoardCover
        uris={stills}
        play
        crop={crop}
        playSize={44}
        onPress={() => setStarted(true)}
        accessibilityLabel={`${resumeAt > 0 ? t(`Reprendre la vidéo à ${formatResume(resumeAt)}`, `Kontinye videyo a nan ${formatResume(resumeAt)}`) : t('Lire la vidéo', 'Jwe videyo a')}${durationLabel ? `, ${durationLabel}` : ''}`}
      />,
    );
  }

  if (!resumeLoaded) {
    // A few ms (one local read) so the player starts at the saved second.
    return wrap(
      <View style={[box, { alignItems: 'center', justifyContent: 'center' }]}>
        <ActivityIndicator color="#ffffff" />
      </View>,
    );
  }

  return wrap(
    <View style={box}>
      <WebView
        key={attempt}
        source={{ html, baseUrl: SHELL_ORIGIN }}
        onMessage={onBridgeMessage}
        allowsFullscreenVideo
        // Inline playback inside the 16:9 box (playsinline=1 needs this on iOS).
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        style={{ flex: 1, backgroundColor: '#000000' }}
        containerStyle={{ flex: 1 }}
        originWhitelist={['*']}
        javaScriptEnabled
        startInLoadingState
        renderLoading={() => (
          <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: '#000000' }}>
            <ActivityIndicator color="#ffffff" />
          </View>
        )}
        onError={() => setFailed(true)}
        onHttpError={() => setFailed(true)}
      />
    </View>,
  );
}

/** The facade as the shared LessonStill (hero, 16:9, 10pt corner, play disc), sized to its column. */
function PosterFacade({ poster, crop, onPress, accessibilityLabel }: {
  poster: { uris: readonly string[]; subject?: unknown; topic?: string | null };
  crop: number; onPress: () => void; accessibilityLabel: string;
}) {
  const [width, setWidth] = useState(0);
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      pressedScale={0.99}
      style={{ width: '100%', aspectRatio: 16 / 9 }}
    >
      <View style={{ flex: 1 }} onLayout={(e) => { const w = Math.round(e.nativeEvent.layout.width); if (w > 0 && w !== width) setWidth(w); }}>
        {width > 0 ? (
          <LessonStill size="hero" width={width} uris={poster.uris} subject={poster.subject} topic={poster.topic} crop={crop} play />
        ) : null}
      </View>
    </PressableScale>
  );
}
