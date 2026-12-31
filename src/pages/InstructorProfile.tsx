import React, { useEffect, useState } from 'react';
import PixelAvatar from '../components/PixelAvatar';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from '../components/icons';
import { courseCover, courseCoverStyle } from '../utils/courseCovers';
import useStore from '../contexts/store';
import { getInstructor, type Instructor } from '../services/instructorService';
import { getCachedCourses } from '../services/dataService';
import { Skeleton, SkeletonText } from '../components/Skeleton';
import '../styles/bd-static.css';

/**
 * InstructorProfile — /enseignants/:instructorId
 *
 * The public face of a volunteer teacher: who they are, what they teach,
 * where they teach, and the EdLight courses they run. World-readable —
 * a named, credentialed person behind a course is a trust signal for
 * students and parents (and for the recruiting funnel: the page links
 * back to /enseigner).
 */

const SUBJECT_LABELS: Record<string, { fr: string; ht: string }> = {
  math: { fr: 'Mathématiques', ht: 'Matematik' },
  physics: { fr: 'Physique', ht: 'Fizik' },
  chemistry: { fr: 'Chimie', ht: 'Chimi' },
  economics: { fr: 'Économie', ht: 'Ekonomi' },
  other: { fr: 'Autre', ht: 'Lòt' },
};

const LEVEL_LABELS: Record<string, string> = {
  '9af': '9e AF', ns1: 'NS I', ns2: 'NS II', ns3: 'NS III', ns4: 'NS IV',
};


export default function InstructorProfile() {
  const { instructorId } = useParams();
  const navigate = useNavigate();
  const language = useStore((s) => s.language);
  const ht = language === 'ht';
  const L = (fr: string, kr: string) => (ht ? kr : fr);

  const [instructor, setInstructor] = useState<Instructor | null | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    setInstructor(undefined);
    if (!instructorId) { setInstructor(null); return; }
    getInstructor(instructorId).then((i) => {
      if (alive) setInstructor(i && i.visible !== false ? i : null);
    });
    return () => { alive = false; };
  }, [instructorId]);

  // Resolve the instructor's courses against the cached catalog for titles.
  const catalog = getCachedCourses()?.data || [];
  const courses = (instructor?.courseIds || [])
    .map((id) => catalog.find((c: any) => c.id === id))
    .filter(Boolean) as any[];

  if (instructor === undefined) {
    return (
      <div className="bd-wrap bd-page" aria-busy="true">
        <div className="bd-inst-head">
          <Skeleton width={88} height={88} radius={999} />
          <div style={{ flex: 1 }}>
            <Skeleton width="45%" height={30} style={{ marginBottom: '0.6rem' }} />
            <Skeleton width="30%" height={16} />
          </div>
        </div>
        <div style={{ maxWidth: '68ch', marginTop: 28 }}><SkeletonText lines={3} lastWidth="70%" /></div>
      </div>
    );
  }

  if (instructor === null) {
    return (
      <div className="bd-wrap bd-page">
        <div className="bd-static-404">
          <h1 className="bd-h1">{L('Profil introuvable', 'Nou pa jwenn pwofil la')}</h1>
          <p className="bd-lead" style={{ marginTop: 12 }}>
            {L('Cet enseignant n’existe pas ou n’est plus visible.', 'Pwofesè sa a pa egziste oswa li pa vizib ankò.')}
          </p>
          <div className="bd-static-actions">
            <button type="button" className="bd-btn bd-btn--primary" onClick={() => navigate('/courses')}>
              {L('Voir les cours', 'Gade kou yo')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const bio = (ht ? instructor.bio_ht : instructor.bio_fr) || instructor.bio_fr || '';
  const tags = [
    ...(instructor.subjects || []).map((s) => SUBJECT_LABELS[s]?.[ht ? 'ht' : 'fr'] || s),
    ...(instructor.levels || []).map((l) => LEVEL_LABELS[l] || l),
  ];

  return (
    <div className="bd-wrap bd-page">
      <button type="button" className="bd-link bd-link--sm bd-crumb" onClick={() => navigate(-1)}>
        <ArrowLeft size={15} aria-hidden /> {L('Retour', 'Tounen')}
      </button>

      <header className="bd-inst-head">
        {instructor.photoUrl ? (
          <img className="bd-inst-photo" src={instructor.photoUrl} alt="" />
        ) : (
          <span className="bd-inst-photo" aria-hidden>
            <PixelAvatar seed={instructor.id || instructor.name} size={88} />
          </span>
        )}
        <div style={{ minWidth: 0 }}>
          <h1 className="bd-h1">{instructor.name}</h1>
          <p className="bd-mute" style={{ margin: '6px 0 0' }}>
            {L('Enseignant EdLight', 'Pwofesè EdLight')}
            {instructor.credentials ? `, ${instructor.credentials}` : ''}
            {instructor.school ? ` · ${instructor.school}` : ''}
          </p>
          {tags.length > 0 && <p className="bd-tiny" style={{ margin: '6px 0 0' }}>{tags.join(' · ')}</p>}
        </div>
      </header>

      {bio && <p className="bd-inst-bio">{bio}</p>}

      {courses.length > 0 && (
        <section className="bd-sec">
          <div className="bd-sech">
            <h2 className="bd-h2">{L('Ses cours sur EdLight Academy', 'Kou li yo sou EdLight Academy')}</h2>
          </div>
          <div className="bd-sheet">
            {courses.map((c) => {
              const cover = courseCover(c.id);
              return (
                <Link key={c.id} to={`/courses/${encodeURIComponent(c.id)}`} className="bd-row bd-row--link">
                  {cover && (
                    <span className="bd-board bd-board--sm bd-inst-thumb" aria-hidden>
                      <img src={cover} alt="" loading="lazy" style={courseCoverStyle(c.id)} />
                    </span>
                  )}
                  <span className="bd-row__main">
                    <span className="bd-row__title" style={{ display: 'block' }}>{c.name}</span>
                    <span className="bd-tiny">
                      {[c.subject, c.level ? String(c.level).toUpperCase() : ''].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  <span className="bd-link bd-link--sm">{L('Ouvrir', 'Louvri')}</span>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      <p className="bd-mute bd-sec" style={{ marginBottom: 0 }}>
        {L('Vous enseignez ? ', 'Ou anseye ? ')}
        <Link className="bd-link" to="/enseigner">{L('Rejoignez l’équipe d’enseignants bénévoles', 'Antre nan ekip pwofesè volontè yo')}</Link>
      </p>
    </div>
  );
}
