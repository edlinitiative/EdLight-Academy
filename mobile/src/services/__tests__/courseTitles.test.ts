jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(), setItem: jest.fn() }));
jest.mock('firebase/firestore', () => ({ collection: jest.fn(), getDocs: jest.fn() }));
jest.mock('../firebase', () => ({ db: {} }));
jest.mock('../quizBank', () => ({ loadQuizBankSafe: jest.fn(), normalizeAndIndexQuizBank: jest.fn() }));

import { normalizeCourseTitles } from '../dataService';

describe('normalizeCourseTitles', () => {
  it('sentence-cases Title Case lesson and chapter titles once, idempotently', () => {
    const courses = [{ id: 'math-ns4', modules: [{ id: 'u', title: 'Les Nombres Complexes', lessons: [
      { id: 'a', title: 'Dérivée et Équation de la Tangente' },
      { id: 'b', title: 'Statistiques à Deux Variables (Partie 1)' },
      { id: 'c', title: 'Le système colonial de Saint-Domingue' },
      { id: 'd', title: 'Dérivées des Fonctions Usuelles (Partie 1)' },
    ] }] }];
    const once = normalizeCourseTitles(courses);
    const titles = once[0].modules[0].lessons.map((l: any) => l.title);
    expect(titles).toEqual(['Dérivée et équation de la tangente', 'Statistiques à deux variables (partie 1)', 'Le système colonial de Saint-Domingue', 'Dérivées des fonctions usuelles (partie 1)']);
    expect(once[0].modules[0].title).toBe('Les nombres complexes');
    expect(normalizeCourseTitles(once)).toEqual(once);
    expect(courses[0].modules[0].lessons[0].title).toBe('Dérivée et Équation de la Tangente');
  });
});
