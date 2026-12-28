/**
 * A subject's line icon in its quiet accent (Ted, 2026-12-28). The glyph comes
 * from utils/subjectIcon (or the course map for a course object), the colour
 * from theme/subjectAccent. Decorative: the row it sits in carries the label.
 *
 * Accent rule: only this icon and the subject's progress bar take the colour.
 */
import React from 'react';
import { View } from 'react-native';
import { subjectIcon } from '../../utils/subjectIcon';
import { courseSubjectIcon, courseSubjectCode, SUBJECT_META } from '../../utils/subjectMeta';
import { useSubjectAccent } from '../../theme/subjectAccent';

export type SubjectLike = string | { code?: string; subject?: string; name?: string } | null | undefined;

/** Glyph for a subject string or a course object. */
export function subjectGlyph(subject: SubjectLike): any {
  if (subject && typeof subject === 'object') {
    const code = courseSubjectCode(subject);
    if (code) return courseSubjectIcon(subject);
    return subjectIcon(subject.subject ?? subject.name);
  }
  return subjectIcon(subject);
}

/** The subject key for accents: a course resolves through its catalogue code. */
function accentInput(subject: SubjectLike): unknown {
  if (subject && typeof subject === 'object') {
    const code = courseSubjectCode(subject);
    return code ? SUBJECT_META[code].name : subject;
  }
  return subject;
}

export default function SubjectIcon({
  subject,
  size = 20,
  strokeWidth = 1.75,
  tint,
}: {
  subject: SubjectLike;
  size?: number;
  strokeWidth?: number;
  /** Override the accent (rare: a selected/disabled state). */
  tint?: string;
}) {
  const accent = useSubjectAccent(accentInput(subject));
  const Icon = subjectGlyph(subject);
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Icon color={tint ?? accent} size={size} strokeWidth={strokeWidth} />
    </View>
  );
}

/** Accent for a subject string or a course object (for its progress bar). */
export function useSubjectLikeAccent(subject: SubjectLike): string {
  return useSubjectAccent(accentInput(subject));
}
