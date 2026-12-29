/**
 * One family app-wide: every <Text> and <TextInput> that does not name a
 * fontFamily renders in Plus Jakarta Sans Regular instead of the system font.
 *
 * Why a patch and not `Text.defaultProps`: on React 19 / RN 0.81 `Text` and
 * `TextInput` are plain function components, and React 19 ignores
 * `defaultProps` on function components. So we swap the `Text` / `TextInput`
 * getters on the `react-native` module object for thin wrappers that put the
 * default family FIRST in the style array (any fontFamily the caller passes
 * still wins). Babel compiles `import { Text } from 'react-native'` to a
 * property read at render time, so every call site picks the wrapper up as long
 * as this module runs before the first render (theme.ts imports it, and theme
 * is loaded by the navigator before anything mounts).
 *
 * Nested text: a <Text> inside another <Text> must INHERIT its parent's face
 * (bold run inside a sentence, coloured span...), so the wrapper adds nothing
 * when there is a text ancestor.
 *
 * Weights: Plus Jakarta is loaded per weight (see App.tsx useFonts), so the
 * weight lives in the family name (fonts.medium / semibold / bold). Do not set
 * fontWeight with a custom family: Android then falls back to the system face.
 *
 * JSX (not createElement) on purpose: NativeWind's jsx runtime resolves
 * className on the inner element, so <Text className=...> keeps working.
 */
import * as React from 'react';
import * as RN from 'react-native';

export const DEFAULT_FONT_FAMILY = 'PlusJakartaSans-Regular';

const DEFAULT_STYLE = { fontFamily: DEFAULT_FONT_FAMILY } as const;

let installed = false;

export function installDefaultFont(): void {
  if (installed) return;
  installed = true;
  // The real CommonJS export object: `import * as RN` is an interop COPY, so
  // patching it would change nothing for the rest of the app.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mod = require('react-native') as Record<string, unknown>;
  const BaseText = mod.Text as unknown as React.ComponentType<RN.TextProps>;
  const BaseInput = mod.TextInput as unknown as React.ComponentType<RN.TextInputProps>;
  const Ancestor = (mod as unknown as { unstable_TextAncestorContext?: React.Context<boolean> })
    .unstable_TextAncestorContext;

  function AppText(props: RN.TextProps) {
    const nested = Ancestor ? React.useContext(Ancestor) : false;
    if (nested) return <BaseText {...props} />;
    return <BaseText {...props} style={[DEFAULT_STYLE, props.style]} />;
  }
  AppText.displayName = 'Text';

  function AppTextInput(props: RN.TextInputProps) {
    return <BaseInput {...props} style={[DEFAULT_STYLE, props.style]} />;
  }
  AppTextInput.displayName = 'TextInput';
  // TextInput carries statics (State, focus helpers) that some code reads.
  Object.assign(AppTextInput, BaseInput);

  try {
    Object.defineProperty(mod, 'Text', { configurable: true, enumerable: true, get: () => AppText });
    Object.defineProperty(mod, 'TextInput', { configurable: true, enumerable: true, get: () => AppTextInput });
  } catch {
    // Non-configurable export (should not happen on RN 0.81): keep the system
    // fallback rather than crash; typeScale tokens still carry the family.
  }
}
