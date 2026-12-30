/**
 * R7 (review: the resume row read "Examen / à l'instant"): a paper the
 * catalog does not know is one of our own sets; name it by its kind
 * ("Entraînement du jour") instead of the generic "Examen".
 */
export function resumeTitleFor(examId: string, title: string, isCreole: boolean): string {
  if (title && title !== 'Examen') return title;
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const id = String(examId ?? '');
  if (/^custom-daily-/.test(id)) return t('Entraînement du jour', 'Antrènman jodi a');
  if (/^custom-diagnostic-/.test(id)) return t('Mesurer mon niveau', 'Mezire nivo mwen');
  if (/^custom-mistakes-/.test(id)) return t('Mes erreurs', 'Erè mwen yo');
  if (/^custom-review-/.test(id)) return t('Révision', 'Revizyon');
  if (/^custom-similar-/.test(id)) return t('Questions similaires', 'Kesyon ki sanble');
  if (/^custom-/.test(id)) return t('Examen sur mesure', 'Egzamen sou mezi');
  return title && title !== 'Examen' ? title : t('Examen', 'Egzamen');
}
