import { resumeTitleFor } from '../resumeTitle';

it('names our own sets by kind instead of "Examen"', () => {
  expect(resumeTitleFor('custom-daily-2026-12-29-abc', 'Examen', false)).toBe('Entraînement du jour');
  expect(resumeTitleFor('custom-mistakes-x', '', false)).toBe('Mes erreurs');
  expect(resumeTitleFor('bac-2025-maths', 'Maths', false)).toBe('Maths');
  expect(resumeTitleFor('bac-2025-maths', 'Examen', true)).toBe('Egzamen');
});
