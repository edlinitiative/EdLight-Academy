import { frenchMath, quantityLabel } from '../../../shared/question/layout';
import React, { useEffect, useMemo, useState } from 'react';
import { PixelRatio, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { fonts, useColors } from '../theme/theme';
import { KATEX_CSS, KATEX_JS } from './katexAssets';
import { APP_FONT_WOFF } from './appFontAsset';
import { groupInlineMath } from '../utils/mathBreaks';
import { autoMath as autoMathPass, typesetOption, plainMath } from '../utils/autoMath';
import { katexSource } from '../utils/mathRouting';
import { mathToRuns } from '../utils/mathText';
import { renderRuns } from './MathRunsText';
import ExamTable from './ExamTable';
import { hasTable, splitTables } from '../utils/tables';
import { proseSegments, stripProseMarks } from '../utils/proseMarks';
import { CORNER } from '../theme/theme';

/**
 * Render mixed prose + LaTeX. The whole string is NOT LaTeX — only the
 * segments delimited by $…$ / $$…$$ / \(…\) are. KaTeX's auto-render walks the
 * text nodes and typesets just those, so plain French sentences stay plain
 * (the old code fed the entire sentence to katex.render, which painted it in
 * KaTeX's red error style and clipped it at a fixed height).
 *
 * Prose inside the WebView is set in the app's face (R18): a ~17 KB subset of
 * Plus Jakarta Sans (appFontAsset), at the caller's size and line height scaled by
 * the system text size (Dynamic Type), so a question with a formula reads in
 * the same type as one without. (The full 381 KB TTF, tried 2026-12-27, made
 * the page too heavy to paint reliably on a cold start.) Inline formulas wrap
 * only after a relation ("=", "≤"…): utils/mathBreaks.
 *
 * TRUE OFFLINE: the KaTeX CSS (with every woff2 font inlined as a base64
 * data: URI), engine, and auto-render helper are all bundled via `katexAssets`
 * (snapshotted from the installed katex package by scripts/genKatexAssets.mjs).
 * Nothing is fetched from a CDN, so math typesets fully with zero network —
 * essential for the poor-connectivity contexts this app targets. If KaTeX ever
 * fails to run we still degrade gracefully to delimiter-stripped raw LaTeX in
 * the themed ink color.
 *
 * The WebView reports its rendered height back through postMessage so long,
 * wrapping questions are never cut off.
 */
const KATEX_HTML = (text: string, display: boolean, ink: string, size = 16, lineHeight?: number, fit = false) => `
<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>${KATEX_CSS}</style>
<style>
  @font-face { font-family: 'AppSans'; src: url(data:font/woff;base64,${APP_FONT_WOFF}) format('woff'); font-weight: 400; font-style: normal; }
  /* Flush with the native 16pt margin; only the $…$ segments use KaTeX's glyphs. */
  html, body {
    margin: 0; padding: 0;
    font-family: 'AppSans', -apple-system, system-ui, sans-serif;
    font-size: ${size}px; line-height: ${lineHeight ? `${lineHeight}px` : 1.45}; color: ${ink};
    -webkit-text-size-adjust: 100%;
    background: transparent;
  }
  /* The text's own line breaks ("a) …\nb) …") are kept; HTML would run the
     sub-questions of a paper into one paragraph. */
  #math { white-space: pre-line; }${fit ? `
  /* fit (R26): one line, as wide as its content; the width is reported. */
  #math { display: inline-block; white-space: nowrap; vertical-align: top; }
  body { line-height: 0; } #math { line-height: ${lineHeight ? `${lineHeight}px` : 1.45}; }` : ''}
  /* KaTeX inherits currentColor, so themed body color carries into the math. */
  .katex { font-size: ${display ? '1.15em' : '1.05em'}; color: ${ink}; }
  /* A little air above / below inline math, so a tall inline fraction does
     not touch the line above (its .base boxes then grow the line box). */
  #math .katex .base { margin: 3px 0; }
  #math .katex .mfrac { padding: 0.12em 0; }
</style>
<script>${KATEX_JS}</script>
</head>
<body>
<div id="math"></div>
<script>
  function postHeight() {
    if (window.ReactNativeWebView) {
      ${fit
        ? 'var r = document.getElementById("math").getBoundingClientRect(); window.ReactNativeWebView.postMessage(String(document.body.scrollHeight) + "|" + String(Math.ceil(r.width) + 2));'
        : 'window.ReactNativeWebView.postMessage(String(document.body.scrollHeight));'}
    }
  }
  document.addEventListener("DOMContentLoaded", function() {
    var el = document.getElementById("math");
    el.textContent = ${JSON.stringify(text)};
    try {
      if (typeof renderMathInElement === 'function') {
        renderMathInElement(el, {
          delimiters: [
            { left: '$$', right: '$$', display: true },
            { left: '$', right: '$', display: false },
            { left: '\\\\(', right: '\\\\)', display: false },
            { left: '\\\\[', right: '\\\\]', display: true },
          ],
          throwOnError: false,
          // Inline \\frac would be set at ~70% (illegible on a phone); keep fractions
          // at text size, as before (r7 tried text style: too small).
          macros: { '\\\\frac': '\\\\dfrac' },
        });
      } else {
        // Should not happen (KaTeX is bundled), but if the engine failed to
        // evaluate: the raw text is already in the (themed) body color; strip
        // the delimiters so it reads cleaner.
        el.textContent = el.textContent
          .replace(/\\$\\$?/g, '')
          .replace(/\\\\[()\\[\\]]/g, '');
      }
    } catch (e) { /* leave plain text in the themed ink color */ }
    postHeight();
    setTimeout(postHeight, 150);
    setTimeout(postHeight, 500);
    setTimeout(postHeight, 1200);
    setTimeout(postHeight, 2400);
  });
</script>
</body>
</html>
`;

// Only reach for the WebView when the text plausibly contains typeset math:
// paired $…$ delimiters or an actual TeX command. Exported so other surfaces
// (e.g. the Sandra chat) can route just the math-bearing lines through KaTeX.
export const HAS_MATH = /\$[^$]+\$|\\\(|\\\[|\\frac|\\sqrt|\\int|\\sum|\\prod|\\lim|\\pm|\\times|\\cdot|\\div/;

interface MathTextProps {
  text: string;
  display?: boolean;
  style?: any;
  /** Typeset unmarked math ("z = x + iy", "|z - 1|"): utils/autoMath. Maths / physics prompts only. */
  autoMath?: boolean;
  /** R26: one line, as wide as its content (a label in a row: "a =" before its field). */
  fit?: boolean;
}

/**
 * Text that carries a table ("| Prix | Quantité |…" or "[Table: …]") is drawn
 * as prose blocks and real grids; everything else goes straight to the
 * formula/prose renderer below.
 */
export function MathText(props: MathTextProps) {
  const raw = String(props.text ?? '');
  if (!hasTable(raw)) return <MathTextBody {...props} />;
  const flat = StyleSheet.flatten(props.style) ?? {};
  const fontSize = typeof flat.fontSize === 'number' ? Math.min(flat.fontSize, 16) : 15;
  return (
    <View style={{ gap: 12, alignSelf: 'stretch' }}>
      {splitTables(raw).map((b, i) => (b.kind === 'table'
        ? <ExamTable key={i} header={b.header} rows={b.rows} fontSize={fontSize - 1} />
        : b.kind === 'code'
          ? <CodeBlock key={i} text={b.text} />
          : <MathTextBody key={i} {...props} text={b.text} />))}
    </View>
  );
}

/** A structural formula or diagram drawn in characters: monospaced, unwrapped. */
function CodeBlock({ text }: { text: string }) {
  const colors = useColors();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} bounces={false}
      style={{ borderRadius: CORNER, backgroundColor: colors.surfaceAlt }}
      contentContainerStyle={{ padding: 14 }}>
      <Text style={{ fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', fontSize: 13, lineHeight: 17, color: colors.ink }}>{text}</Text>
    </ScrollView>
  );
}

function MathTextBody({ text, display = false, style, autoMath = false, fit = false }: MathTextProps) {
  const colors = useColors();
  const rawText = frenchMath(autoMath ? autoMathPass(String(text ?? '')) : String(text ?? ''));
  // KaTeX only typesets DELIMITED segments. Undelimited LaTeX — which exam
  // content ships constantly ("36\sqrt{\frac{2}{7}}") — used to reach the
  // WebView, match no delimiters, and leave raw source on screen. Route it
  // through mathToText instead, which renders readable Unicode.
  // What KaTeX should typeset, or null for the plain path: delimited math,
  // a bare formula given its delimiters, prose words wrapped in \text{} — see
  // utils/mathRouting.
  const katex = katexSource(stripProseMarks(rawText));
  const useKatex = katex != null;
  const safeText = useKatex ? katex : rawText;
  const [height, setHeight] = useState(display ? 44 : 28);
  // fit: the content's own width (reported by the page), first an estimate.
  const [fitWidth, setFitWidth] = useState<number | null>(null);
  // Cold-start safety (2026-12-27): the WebView can take seconds to load, or
  // not load at all, which left exam questions blank. Until it reports its
  // height, the readable native version shows in its place; the typeset one
  // swaps in when ready. A WebView that hasn't loaded after 4 s is remounted once.
  const [loaded, setLoaded] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const flatStyle = StyleSheet.flatten(style) ?? {};
  const size = typeof flatStyle.fontSize === 'number' ? flatStyle.fontSize : 16;
  const lh = typeof flatStyle.lineHeight === 'number' ? flatStyle.lineHeight : undefined;
  // R26: the caller's colour on the typeset path too (it was always ink, so a
  // muted line read in ink once its math loaded; the native path took it).
  const ink = typeof flatStyle.color === 'string' ? flatStyle.color : colors.ink;
  // Native Text scales with the system text size; the WebView must too.
  const scale = PixelRatio.getFontScale() || 1;
  const html = useMemo(
    () => KATEX_HTML(groupInlineMath(safeText), display, ink, size * scale, lh ? lh * scale : undefined, fit),
    [safeText, display, ink, size, lh, scale, fit],
  );

  useEffect(() => {
    if (!useKatex || loaded || attempt >= 1) return;
    const id = setTimeout(() => setAttempt((a) => a + 1), 4000);
    return () => clearTimeout(id);
  }, [useKatex, loaded, attempt, html]);

  if (!safeText) return null;
  // Plain path: prose with its bold runs, and every bit of LaTeX-ish markup
  // turned into text with real exponents and indices (MathRunsText).
  const plain = (src: string) => {
    const flat = StyleSheet.flatten(style) ?? {};
    const fontSize = typeof flat.fontSize === 'number' ? flat.fontSize : 16;
    // Plus Jakarta Regular unless the caller names a face: a bare <Text> falls back to
    // the system font, which is how question text ended up in SF.
    const family = flat.fontFamily ?? fonts.regular;
    const inner = { color: flat.color ?? colors.ink, fontFamily: family };
    return (
      <Text style={[{ color: colors.ink, fontFamily: fonts.regular }, style]}>
        {proseSegments(src).map((r, i) => (r.bold
          ? <Text key={i} style={{ fontFamily: fonts.bold }}>{renderRuns(mathToRuns(r.text), fontSize, { ...inner, fontFamily: fonts.bold }, `b${i}-`)}</Text>
          : <React.Fragment key={i}>{renderRuns(mathToRuns(r.text), fontSize, inner, `p${i}-`)}</React.Fragment>))}
      </Text>
    );
  };
  if (!useKatex) return plain(safeText);

  const web = (
    <WebView
      key={attempt}
      source={{ html }}
      // `backgroundColor: 'transparent'` alone only clears the surface on iOS —
      // on Android the native WebView still paints white, which hid every
      // formula in dark mode (near-white ink on white). `opaque={false}` makes
      // the Android surface genuinely transparent; it's a no-op on iOS.
      opaque={false}
      style={{
        height,
        backgroundColor: 'transparent',
        ...StyleSheet.flatten(style),
        ...(fit ? { width: fitWidth ?? Math.ceil(String(rawText).replace(/\$/g, '').length * size * scale * 0.62) + 8 } : null),
      }}
      onMessage={(e) => {
        const [hs, ws] = String(e.nativeEvent?.data ?? '').split('|');
        const h = Number(hs);
        const w = Number(ws);
        if (fit && Number.isFinite(w) && w > 0) setFitWidth(Math.min(w, 400));
        if (Number.isFinite(h) && h > 0) { setHeight(Math.min(Math.max(h, 24), 800)); setLoaded(true); }
      }}
      scrollEnabled={false}
      showsVerticalScrollIndicator={false}
      originWhitelist={['*']}
    />
  );
  if (loaded) return web;
  // Not loaded yet: the native version holds the place; the WebView loads
  // invisibly on top and takes over on its first height message.
  return (
    <View>
      {/* R26: the stand-in in the math voice too (italic letters, true minus). */}
      {plain(plainMath(rawText))}
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, opacity: 0 }}>{web}</View>
    </View>
  );
}

/**
 * An answer option of a typeset group (R26, utils/autoMath optionGroupTypeset:
 * one voice per question; R24: the sans √ read as a slanted slash). Numbers
 * of the group are typeset too (typesetOption). Touches pass through to the
 * row it sits in.
 */
export function OptionMath({ label, style }: { label: string; style?: any }) {
  return (
    <View pointerEvents="none">
      <MathText text={quantityLabel(label) ?? typesetOption(label)} style={style} />
    </View>
  );
}

export function MathBlock({ latex }: { latex: string }) {
  return (
    <View className="my-2">
      <MathText text={`$$${String(latex ?? '')}$$`} display />
    </View>
  );
}

export default MathText;
