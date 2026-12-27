import React from 'react';
import useStore from '../contexts/store';
import '../styles/bd-static.css';

export default function Terms() {
  const { language } = useStore();
  const isCreole = language === 'ht';
  const t = (fr, ht) => (isCreole ? ht : fr);

  return (
    <div className="bd-wrap bd-page">
        <header className="bd-static-head">
            <h1 className="bd-h1">{t('Conditions d’utilisation', 'Kondisyon itilizasyon')}</h1>
            <p className="bd-lead">
              {t(
                "Ces conditions régissent votre utilisation d’EdLight Academy. En utilisant le site, vous les acceptez.",
                "Kondisyon sa yo gouvène jan ou itilize EdLight Academy. Lè ou itilize sit la, ou dakò avèk yo.",
              )}
            </p>
          </header>

        <div className="bd-static-end">
          <article className="bd-static-sec">
            <h2 className="bd-static-sech">{t('1. Acceptation des conditions', '1. Aksepte kondisyon yo')}</h2>
            <p>
              {t(
                "En accédant à la plateforme ou en l’utilisant, vous acceptez ces Conditions d’utilisation et notre Politique de confidentialité.",
                "Lè ou aksede platfòm nan oswa ou itilize l, ou dakò ak Kondisyon itilizasyon sa yo ak Règleman sou enfòmasyon prive nou an.",
              )}
            </p>
          </article>

          <article className="bd-static-sec">
            <h2 className="bd-static-sech">{t('2. Comptes et accès', '2. Kont ak aksè')}</h2>
            <p>
              {t(
                "Vous êtes responsable de la confidentialité de votre compte et de toutes les activités qui s’y déroulent. Prévenez-nous de toute utilisation non autorisée.",
                "Se ou ki responsab pou kenbe kont ou konfidansyèl ak pou tout aktivite ki fèt anba l. Avèti nou si gen nenpòt itilizasyon san otorizasyon.",
              )}
            </p>
          </article>

          <article className="bd-static-sec">
            <h2 className="bd-static-sech">{t('3. Utilisations autorisées', '3. Itilizasyon ki otorize')}</h2>
            <ul className="bd-static-list">
              <li>{t('Utilisez le site pour un apprentissage personnel et non commercial.', 'Itilize sit la pou aprantisaj pèsonèl, pa pou komès.')}</li>
              <li>{t('Respectez toutes les lois applicables et les droits d’autrui.', 'Respekte tout lwa ki aplikab yo ak dwa lòt moun.')}</li>
              <li>{t('N’essayez pas de perturber, de faire de l’ingénierie inverse ou de détourner la plateforme.', 'Pa eseye deranje platfòm nan, demonte l pou wè kijan li fèt, oswa mal itilize l.')}</li>
            </ul>
          </article>

          <article className="bd-static-sec">
            <h2 className="bd-static-sech">{t('4. Contenu et propriété intellectuelle', '4. Kontni ak pwopriyete entèlektyèl')}</h2>
            <p>
              {t(
                "Les supports de cours et les quiz sont fournis pour votre apprentissage. Ne redistribuez pas et ne copiez pas le contenu sans autorisation.",
                "Materyèl kou yo ak quiz yo bay pou aprantisaj ou. Pa redistribye ni kopye kontni an san otorizasyon.",
              )}
            </p>
          </article>

          <article className="bd-static-sec">
            <h2 className="bd-static-sech">{t('5. Avertissements', '5. Avètisman')}</h2>
            <p>
              {t(
                "Le service est fourni « tel quel », sans garanties. Nous nous efforçons d’être exacts mais ne garantissons pas un contenu sans erreur ni une disponibilité ininterrompue.",
                "Sèvis la bay « jan li ye a », san garanti. Nou fè jefò pou li egzak, men nou pa garanti yon kontni san erè ni yon disponiblite san koupi.",
              )}
            </p>
          </article>

          <article className="bd-static-sec">
            <h2 className="bd-static-sech">{t('6. Modifications et résiliation', '6. Chanjman ak rezilyasyon')}</h2>
            <p>
              {t(
                "Nous pouvons mettre à jour la plateforme ou ces conditions de temps à autre. Nous pouvons suspendre ou résilier l’accès en cas de violation ou pour des raisons de sécurité.",
                "Nou ka mete platfòm nan oswa kondisyon sa yo ajou detanzantan. Nou ka sispann oswa rezilye aksè a si gen vyolasyon oswa pou rezon sekirite.",
              )}
            </p>
          </article>

          <article className="bd-static-sec">
            <h2 className="bd-static-sech">{t('7. Contact', '7. Kontak')}</h2>
            <p>
              {t('Des questions sur ces conditions ? Écrivez à ', 'Ou gen kesyon sou kondisyon sa yo ? Ekri nan ')}
              <a href="mailto:info@edlight.org">info@edlight.org</a>.
            </p>
          </article>
        </div>
      </div>
  );
}
