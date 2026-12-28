/**
 * Mon Bac's setup sheet ("ton examen", SPEC §2) is asked ONCE: it auto-opens
 * on the Examens tab only when something is missing (class, filière or école
 * visée), never twice (the flag is set on Continuer AND on Plus tard), never
 * over the first-run class picker or another onboarding surface. Tapping the
 * page title re-opens it at any time (that path ignores this rule).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

/** AsyncStorage flag, per account. */
export const setupKey = (uid: string | null | undefined) => `edlight:monbac:setup:${uid || 'guest'}`;

export function shouldAutoOpenSetup({ missing, flag, gradeChosen, onboardingBusy }: {
  missing: ReadonlyArray<string>;
  /** The stored flag: true once seen; null while still reading (never open then). */
  flag: boolean | null;
  /** The first-run WelcomeGradeModal has been answered. */
  gradeChosen: boolean;
  /** Another onboarding surface is showing (useOnboardingSurface() !== 'none'). */
  onboardingBusy: boolean;
}): boolean {
  return missing.length > 0 && flag === false && gradeChosen && !onboardingBusy;
}

/** Whether the sheet was already shown on this phone for this account. */
export async function readSetupSeen(uid: string | null | undefined): Promise<boolean> {
  try { return (await AsyncStorage.getItem(setupKey(uid))) != null; } catch { return false; }
}

export async function markSetupSeen(uid: string | null | undefined): Promise<void> {
  try { await AsyncStorage.setItem(setupKey(uid), String(Date.now())); } catch { /* best-effort */ }
}
