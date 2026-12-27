import React from 'react';
import { Link } from 'react-router-dom';
import useStore from '../contexts/store';
import '../styles/bd-static.css';

export default function Help() {
  const language = useStore((s) => s.language);
  const isCreole = language === 'ht';
  return (
    <div className="bd-wrap bd-page">
        <header className="bd-static-head">
            <h1 className="bd-h1">{isCreole ? 'Èd' : 'Aide'}</h1>
            <p className="bd-lead">
              {isCreole
                ? 'Ti gid pou kòmanse vit, plis konsèy pou rezoud pwoblèm.'
                : 'Des guides pour démarrer rapidement, plus des conseils de dépannage.'}
            </p>
          </header>

        <div className="bd-static-end">
            <section className="bd-static-sec">
              <h2 className="bd-static-sech">{isCreole ? 'Kòmanse' : 'Bien démarrer'}</h2>
              <ul className="bd-static-list">
                <li>
                  {isCreole
                    ? <>Ale nan <Link to="/courses">Kou yo</Link> epi chwazi matyè a ak nivo NS la.</>
                    : <>Allez dans <Link to="/courses">Cours</Link> puis choisissez la matière et le niveau NS.</>}
                </li>
                <li>
                  {isCreole
                    ? 'Louvri yon kou pou wè inite ak leson. Sèvi ak Pwochen/Anvan pou navige.'
                    : 'Ouvrez un cours pour voir les unités et les leçons. Utilisez Suivant/Précédent pour naviguer.'}
                </li>
                <li>
                  {isCreole
                    ? 'Klike Pratik pou kesyon ki adapte ak sa ou chwazi a.'
                    : 'Cliquez sur Pratique pour des questions adaptées à votre sélection.'}
                </li>
              </ul>
            </section>

            <section className="bd-static-sec">
              <h2 className="bd-static-sech">{isCreole ? 'Pratik & quiz inite' : 'Pratique et quiz d’unité'}</h2>
              <ul className="bd-static-list">
                <li>
                  {isCreole
                    ? <>Pratik: chwazi kou, nivo (NS I–IV), ak inite sou paj <Link to="/quizzes">Quiz yo</Link>.</>
                    : <>Pratique : choisissez le cours, le niveau (NS I–IV) et l’unité sur la page <Link to="/quizzes">Quiz</Link>.</>}
                </li>
                <li>
                  {isCreole
                    ? 'Quiz Inite: louvri nenpòt kou epi chwazi “Quiz Inite, 10 Kesyon” apre dènye sou-chapit la.'
                    : 'Quiz d’unité : ouvrez un cours et sélectionnez « Quiz d’unité, 10 questions » après le dernier sous-chapitre.'}
                </li>
                <li>
                  {isCreole
                    ? 'Ou gen jiska 3 esè ak endis ki vin pi presi; eksplikasyon parèt apre 3yèm esè a.'
                    : 'Vous avez jusqu’à 3 essais avec des indices progressifs ; l’explication apparaît après le 3e essai.'}
                </li>
              </ul>
            </section>

            <section className="bd-static-sec">
              <h2 className="bd-static-sech">{isCreole ? 'Depanaj' : 'Dépannage'}</h2>
              <ul className="bd-static-list">
                <li>
                  {isCreole
                    ? 'Videyo pa chaje: eseye rafrechi paj la oswa verifye koneksyon ou.'
                    : 'Vidéo qui ne charge pas : essayez de rafraîchir la page ou de vérifier votre connexion.'}
                </li>
                <li>
                  {isCreole
                    ? 'Pa gen kesyon pou yon inite: eseye yon lòt inite oswa yon lòt nivo; nou ajoute kesyon regilyèman.'
                    : 'Aucune question pour une unité : essayez une autre unité ou un autre niveau ; de nouvelles questions sont ajoutées régulièrement.'}
                </li>
                <li>
                  {isCreole
                    ? <>Ou bezwen èd? <Link to="/contact">Kontakte nou</Link> epi bay detay kou a ak inite a.</>
                    : <>Besoin d’aide ? <Link to="/contact">Contactez-nous</Link> en précisant le cours et l’unité.</>}
                </li>
              </ul>
            </section>
          <section className="bd-static-sec">
              <h2 className="bd-static-sech">{isCreole ? 'Aksè rapid' : 'Raccourcis'}</h2>
              <ul className="bd-static-list">
                <li><Link to="/courses">{isCreole ? 'Gade kou yo' : 'Explorer les cours'}</Link></li>
                <li><Link to="/quizzes">{isCreole ? 'Pratik quiz' : 'Quiz de pratique'}</Link></li>
                <li><Link to="/contact">{isCreole ? 'Kontakte sipò' : 'Contacter le support'}</Link></li>
                <li><Link to="/faq">{isCreole ? 'Gade kesyon yo (FAQ)' : 'Voir la FAQ'}</Link></li>
              </ul>
            </section>
        </div>
      </div>
  );
}
