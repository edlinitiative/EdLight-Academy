import React from 'react';
import { useReadiness } from '../../hooks/useReadiness';
import ReadinessCard from '../ReadinessCard';

/**
 * Home's readiness section — only once a mock exam is scored (the full
 * ReadinessCard). Before that the mock exam is a row of "Pour aujourd’hui"
 * (see useMockExamStart), not a section of its own.
 */
export default function HomeReadiness({ onFocusPress }: { onFocusPress: (subject: string) => void }) {
  const { hasData, isLoading } = useReadiness() as any;
  if (!isLoading && hasData) return <ReadinessCard onFocusPress={onFocusPress} />;
  return null;
}

/**
 * The subject a first mock exam should start on (highest coefficient), or
 * null when a mock exam is already scored / readiness is still loading.
 */
export function useMockExamStart(enabled: boolean): string | null {
  const { subjects, hasData, isLoading } = useReadiness() as any;
  if (!enabled || isLoading || hasData) return null;
  return (subjects || [])[0]?.subject ?? null;
}
