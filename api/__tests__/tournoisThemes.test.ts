import { validateTournamentInput } from '../../shared/tournois/config';
import { creationPayload, defaultDraft } from '../../shared/tournois/creationInput';
import { TOURNAMENT_TEMPLATES, templateFor } from '../../shared/tournois/themes';
import { TRIVIA_CATEGORIES } from '../../src/data/triviaData';

const NOW = Date.UTC(2026, 9, 19, 13, 0);
const ALLOWED = TRIVIA_CATEGORIES.map((c) => c.id);
const draft = () => ({ ...defaultDraft(NOW), title: 'Défi' });
const check = (input: Record<string, unknown>) => validateTournamentInput(input, NOW, ALLOWED);

describe('tournament templates', () => {
  it('every template is a valid tournament the server accepts', () => {
    for (const tpl of TOURNAMENT_TEMPLATES) {
      const out = check(creationPayload({ ...draft(), ...tpl.preset, theme: tpl.id }));
      expect(out.ok ? out.config.theme : out.errors).toBe(tpl.id);
      expect(tpl.preset.categories.every((c) => ALLOWED.includes(c))).toBe(true);
    }
  });

  it('a creation without a theme is stored as before; an unknown one is refused', () => {
    const plain = check(creationPayload(draft()));
    expect(plain.ok && 'theme' in plain.config).toBe(false);
    expect(check({ ...creationPayload(draft()), theme: 'neon' })).toEqual({ ok: false, errors: ['theme'] });
  });

  it('older tournaments still get an identity that fits them', () => {
    expect(templateFor({ format: 'bracket' }).id).toBe('finale');
    expect(templateFor({ format: 'live', categories: ['maths_eclair'] }).id).toBe('maths');
    expect(templateFor({ format: 'window', categories: ['histoire_haiti', 'geo_haiti'] }).id).toBe('ayiti');
    expect(templateFor({ format: 'live', categories: ['flags', 'sciences'] }).id).toBe('classique');
    expect(templateFor({ theme: 'langues', format: 'bracket' }).id).toBe('langues');
  });
});
