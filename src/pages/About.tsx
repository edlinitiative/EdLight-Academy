import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useStudentsTotal, useExamTotals } from '../hooks/useCatalogFacts';
import { useT, useCatalogSummary } from './home/content';
import useStore from '../contexts/store';
import '../styles/bd-static.css';

const APPROACH_ITEMS = [
  {
    titleFr: 'Vidéos courtes et ciblées',
    descFr: 'Chaque concept est expliqué dans une vidéo claire et concise, pour apprendre à ton rythme.',
    titleHt: 'Videyo kout, byen klè',
    descHt: 'Nou eksplike chak konsèp nan yon videyo kout e klè, pou ou aprann nan ritm pa ou.',
  },
  {
    titleFr: 'Pratique après chaque leçon',
    descFr: 'Des questions ciblées après chaque leçon pour vérifier et renforcer la compréhension.',
    titleHt: 'Pratik apre chak leson',
    descHt: 'Kesyon pratik apre chak leson pou verifye epi ranfòse konpreyansyon.',
  },
  {
    titleFr: 'Suivi de progression personnalisé',
    descFr: 'Vois clairement où tu en es, par leçon, unité et matière.',
    titleHt: 'Swivi pwogrè pèsonalize',
    descHt: 'Konnen egzakteman kote ou ye, pa leson, pa inite, pa matyè.',
  },
  {
    titleFr: 'Contenu bilingue',
    descFr: 'Des ressources en français et en kreyòl pour servir chaque élève haïtien.',
    titleHt: 'Kontni 2 lang',
    descHt: 'Resous an franse ak an kreyòl pou sèvi chak elèv ayisyen.',
  },
];

const VALUES = [
  { label: 'Accessibilité', labelHt: 'Aksesibilite', desc: "L'éducation de qualité est un droit, pas un privilège.", descHt: 'Edikasyon kalite se yon dwa, se pa yon privilèj.' },
  { label: 'Excellence', labelHt: 'Eksèlans', desc: 'Nous visons les meilleurs standards pédagogiques haïtiens et mondiaux.', descHt: 'Nou vize pi bon estanda pedagojik ayisyen ak mondyal.' },
  { label: 'Communauté', labelHt: 'Kominote', desc: 'Construit par et pour les élèves et enseignants haïtiens.', descHt: 'Bati pa elèv ak pwofesè ayisyen, epi pou yo menm.' },
];

/* The concrete learning loop — explains how a student actually uses EdLight. */
const STEPS = [
  {
    n: '1',
    titleFr: 'Apprends', titleHt: 'Aprann',
    descFr: 'Regarde des leçons vidéo courtes, organisées par matière, niveau et unité.',
    descHt: 'Gade leson videyo kout, ki òganize pa matyè, nivo ak inite.',
  },
  {
    n: '2',
    titleFr: 'Pratique', titleHt: 'Pratike',
    descFr: 'Renforce chaque leçon avec des exercices ciblés et des indices progressifs.',
    descHt: 'Ranfòse chak leson ak egzèsis ki byen vize epi endis pwogresif.',
  },
  {
    n: '3',
    titleFr: 'Évalue-toi', titleHt: 'Evalye tèt ou',
    descFr: 'Passe de vrais examens officiels (9e, Bac, université) avec correction automatique.',
    descHt: 'Pase vrè egzamen ofisyèl (9yèm, Bak, inivèsite) ak koreksyon otomatik.',
  },
  {
    n: '4',
    titleFr: 'Progresse', titleHt: 'Avanse',
    descFr: 'Suis tes résultats en temps réel et vois exactement quoi réviser ensuite.',
    descHt: 'Swiv rezilta ou an tan reyèl epi wè egzakteman kisa pou revize apre sa.',
  },
];

/* What the platform actually offers — each links to the relevant section. */
const OFFERINGS = [
  {
    to: '/courses',
    titleFr: 'Cours structurés', titleHt: 'Kou estriktire',
    descFr: 'Des parcours complets en sciences et mathématiques, du fondamental au supérieur.',
    descHt: 'Pakou konplè nan syans ak matematik, soti fondamantal rive siperye.',
    ctaFr: 'Explorer les cours', ctaHt: 'Eksplore kou yo',
  },
  {
    to: '/exams',
    titleFr: 'Examens officiels', titleHt: 'Egzamen ofisyèl',
    descFr: 'La banque d’annales MENFP (9e, Baccalauréat, université) avec corrections détaillées.',
    descHt: 'Bank annè MENFP (9yèm, Bakaloreya, inivèsite) ak koreksyon detaye.',
    ctaFr: 'Voir les examens', ctaHt: 'Wè egzamen yo',
  },
  {
    to: '/quizzes',
    titleFr: 'Exercices & quiz', titleHt: 'Egzèsis & quiz',
    descFr: 'Entraîne-toi par unité avec des indices, trois essais et des explications complètes.',
    descHt: 'Antrene pa inite ak endis, twa esè ak eksplikasyon konplè.',
    ctaFr: 'Commencer un quiz', ctaHt: 'Kòmanse yon quiz',
  },
];

export default function About() {
  const navigate = useNavigate();
  const language = useStore((s) => s.language);
  const isCreole = language === 'ht';
  const t = useT();
  const { summary } = useCatalogSummary(t);
  const { papers, questions } = useExamTotals();
  const students = useStudentsTotal();
  // fr-FR groups with U+202F, which the display font lacks: use a no-break space.
  const nf = (n: number) => new Intl.NumberFormat('fr-FR').format(n).replace(/\u202f/g, '\u00a0');
  const facts = [
    { key: 'lessons', n: summary?.lessons || 0, label: t('leçons filmées', 'leson filme') },
    { key: 'papers', n: papers, label: t('sujets d’examen', 'sijè egzamen') },
    { key: 'questions', n: questions, label: t('questions corrigées', 'kesyon korije') },
    { key: 'students', n: students, label: t('élèves inscrits', 'elèv enskri') },
  ].filter((fact) => fact.n > 0);

  return (
    <div className="bd-wrap bd-page">
      <header className="bd-static-head">
        <h1 className="bd-h1 bd-h1--xl">
          {isCreole ? 'Bon jan edikasyon pou chak elèv ayisyen' : 'Une éducation de qualité pour chaque élève haïtien'}
        </h1>
        <p className="bd-lead">
          {isCreole
            ? 'EdLight ap bati enfrastrikti pou yon edikasyon syans (STEM) ki aksesib ak kalite ann Ayiti: kou ki byen estriktire, pratik egzamen ofisyèl, ak swivi pwogrè an tan reyèl, tout nan menm plas la.'
            : 'EdLight construit l’infrastructure pour une éducation STEM accessible et de qualité en Haïti : des cours structurés, des exercices d’examens officiels et un suivi de progression en temps réel, au même endroit.'}
        </p>
        <div className="bd-static-actions">
          <button type="button" className="bd-btn bd-btn--primary" onClick={() => navigate('/courses')}>
            {isCreole ? 'Eksplore kou yo' : 'Explorer les cours'}
          </button>
          <button type="button" className="bd-link" onClick={() => navigate('/exams')}>
            {isCreole ? 'Wè egzamen yo' : 'Voir les examens'}
          </button>
        </div>
      </header>

      {facts.length > 0 && (
        <dl className="bd-stats bd-about-stats">
          {facts.map((fact) => (
            <div key={fact.key} className="bd-stat">
              <dt className="bd-stat__label">{fact.label}</dt>
              <dd className="bd-stat__value" style={{ margin: 0 }}>{nf(fact.n)}</dd>
            </div>
          ))}
        </dl>
      )}

      {/* How it works: the concrete learning loop, a real sequence. */}
      <section className="bd-sec">
        <div className="bd-sech">
          <h2 className="bd-h2">{isCreole ? 'Kijan sa mache' : 'Comment ça marche'}</h2>
        </div>
        <ol className="bd-static-steps">
          {STEPS.map((step) => (
            <li key={step.n}>
              <span className="bd-row__num">{step.n}</span>
              <h3 className="bd-h3">{isCreole ? step.titleHt : step.titleFr}</h3>
              <p>{isCreole ? step.descHt : step.descFr}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* What you get: one sheet of rows, each a link. */}
      <section className="bd-sec">
        <div className="bd-sech">
          <h2 className="bd-h2">{isCreole ? 'Sa ou jwenn' : 'Ce que tu obtiens'}</h2>
        </div>
        <div className="bd-sheet">
          {OFFERINGS.map((o) => (
            <Link key={o.to} to={o.to} className="bd-row bd-row--link">
              <div className="bd-row__main">
                <div className="bd-row__title">{isCreole ? o.titleHt : o.titleFr}</div>
                <div className="bd-mute bd-small">{isCreole ? o.descHt : o.descFr}</div>
              </div>
              <span className="bd-link bd-link--sm">{isCreole ? o.ctaHt : o.ctaFr}</span>
            </Link>
          ))}
        </div>
      </section>

      <div className="bd-sec bd-static-end">
        <section className="bd-static-sec">
          <h2 className="bd-static-sech">{isCreole ? 'Kijan nou anseye' : 'Notre approche pédagogique'}</h2>
          <ul className="bd-static-list">
            {APPROACH_ITEMS.map((item) => (
              <li key={item.titleFr}>
                <strong>{isCreole ? item.titleHt : item.titleFr}.</strong>{' '}
                <span className="text-muted">{isCreole ? item.descHt : item.descFr}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="bd-static-sec">
          <h2 className="bd-static-sech">{isCreole ? 'Valè nou' : 'Nos valeurs'}</h2>
          <ul className="bd-static-list">
            {VALUES.map((v) => (
              <li key={v.label}>
                <strong>{isCreole ? v.labelHt : v.label}.</strong>{' '}
                <span className="text-muted">{isCreole ? v.descHt : v.desc}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="bd-static-sec">
          <h2 className="bd-static-sech">{isCreole ? 'Ekip nou' : 'Notre équipe'}</h2>
          <p>
            {isCreole
              ? 'Nou se yon ekip pwofesè, edikatè, ak enjenyè ayisyen ki angaje, ini sou yon sèl lide: chak elèv merite yon eksperyans aprantisaj kalite mondyal, kèlkeswa kote li rete.'
              : 'Nous sommes une équipe engagée d’enseignants, d’éducateurs et d’ingénieurs haïtiens, unis par une conviction : chaque élève mérite une expérience d’apprentissage de classe mondiale, quel que soit son lieu de vie.'}
          </p>
        </section>
      </div>

      <section className="bd-fill bd-static-cta">
        <div>
          <h2 className="bd-h2">{isCreole ? 'Pare pou kòmanse ?' : 'Prêt à commencer ?'}</h2>
          <p className="bd-mute" style={{ margin: 0 }}>
            {students >= 1000
              ? t(`Rejoins plus de ${nf(students)} élèves qui apprennent avec EdLight Academy.`, `Vin jwenn plis pase ${nf(students)} elèv k ap aprann ak EdLight Academy.`)
              : t('Rejoins des élèves à travers Haïti qui apprennent avec EdLight Academy.', 'Vin jwenn elèv atravè Ayiti k ap aprann ak EdLight Academy.')}
          </p>
        </div>
        <button type="button" className="bd-btn bd-btn--primary" onClick={() => navigate('/courses')}>
          {isCreole ? 'Eksplore kou yo' : 'Explorer les cours'}
        </button>
      </section>
    </div>
  );
}
