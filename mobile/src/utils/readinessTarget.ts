/**
 * The readiness goal drawn on the meters ("Objectif"): the student's Note
 * visée (Profil › Mon objectif, /20) as a percentage, 14/20 → 70. Without one,
 * the default READINESS_TARGET (80). Read through useReadinessTarget
 * (hooks/useProfileDetails) on Home, Examens and Ma préparation.
 */
import { READINESS_TARGET } from './examReadiness';

export function readinessTargetOf(targetScore: number | null | undefined): number {
  if (typeof targetScore !== 'number' || !Number.isFinite(targetScore) || targetScore < 10 || targetScore > 20) return READINESS_TARGET;
  return Math.round(targetScore) * 5;
}
