/** Hint copy in "tu" (R20 decision 1): utils/hintText. */
import { hintToTu, stripHintNumber, hintForDisplay } from '../hintText';

describe('hintToTu', () => {
  it('turns the common imperatives', () => {
    expect(hintToTu('Rappelez-vous la définition du module.')).toBe('Rappelle-toi la définition du module.');
    expect(hintToTu('Utilisez la formule. Calculez ensuite le discriminant.')).toBe('Utilise la formule. Calcule ensuite le discriminant.');
    expect(hintToTu('Pensez à factoriser, puis vérifiez le signe.')).toBe('Pense à factoriser, puis vérifie le signe.');
    expect(hintToTu('Considérez le triangle. Repérez les angles.')).toBe('Considère le triangle. Repère les angles.');
    expect(hintToTu('Choisissez la bonne valeur, réfléchissez au signe.')).toBe('Choisis la bonne valeur, réfléchis au signe.');
    expect(hintToTu('Écrivez l\'équation et résolvez-la.')).toBe('Écris l\'équation et résolvez-la.');
    expect(hintToTu("N'oubliez pas l'unité.")).toBe("N'oublie pas l'unité.");
    expect(hintToTu('Demandez-vous si la suite est croissante. Assurez-vous du signe.')).toBe('Demande-toi si la suite est croissante. Assure-toi du signe.');
    expect(hintToTu('Prenez la dérivée. Essayez x = 0.')).toBe('Prends la dérivée. Essaie x = 0.');
    expect(hintToTu('Définissez A puis traduisez.')).toBe('Définis A puis traduis.');
  });
  it('"vous" + verb takes the present tense of "tu"', () => {
    expect(hintToTu('Si vous calculez Δ, vous obtenez 9.')).toBe('Si tu calcules Δ, tu obtiens 9.');
    expect(hintToTu('Vous pouvez utiliser vos résultats.')).toBe('Tu peux utiliser tes résultats.');
    expect(hintToTu('vous avez trouvé, vous êtes proche')).toBe('tu as trouvé, tu es proche');
  });
  it('leaves what it cannot turn safely', () => {
    expect(hintToTu('Le conquistador Cortez arrive chez les Aztèques.')).toBe('Le conquistador Cortez arrive chez les Aztèques.');
    expect(hintToTu('Il faut assez de temps.')).toBe('Il faut assez de temps.');
    expect(hintToTu('Relisez votre réponse.')).toBe('Relis votre réponse.');
    expect(hintToTu('Il faut que vous ayez le signe.')).toBe('Il faut que vous ayez le signe.');
    expect(hintToTu('La dérivée est positive.')).toBe('La dérivée est positive.');
  });
});

describe('stripHintNumber / hintForDisplay', () => {
  it('drops the author\'s number', () => {
    expect(stripHintNumber('1. Pensez au module.')).toBe('Pensez au module.');
    expect(stripHintNumber('2) Calculez.')).toBe('Calculez.');
    expect(stripHintNumber('1,5 est la valeur')).toBe('1,5 est la valeur');
  });
  it('French in "tu", Kreyòl untouched', () => {
    expect(hintForDisplay('1. Rappelez-vous la définition.', false)).toBe('Rappelle-toi la définition.');
    expect(hintForDisplay('1. Sonje definisyon an.', true)).toBe('Sonje definisyon an.');
  });
});
