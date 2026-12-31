import React, { useState } from 'react';
import useStore from '../contexts/store';
import '../styles/bd-static.css';
import { isAnalyticsOptedOut, setAnalyticsOptOut } from '../utils/analytics';

export default function Privacy() {
  const { language } = useStore();
  const isCreole = language === 'ht';
  const t = (fr, ht) => (isCreole ? ht : fr);
  const [optedOut, setOptedOut] = useState(() => isAnalyticsOptedOut());
  const toggleMeasurement = () => {
    const next = !optedOut;
    setAnalyticsOptOut(next);
    setOptedOut(next);
  };

  return (
    <div className="bd-wrap bd-page">
        <header className="bd-static-head">
            <h1 className="bd-h1">{t('Politique de confidentialité', 'Règleman sou enfòmasyon prive')}</h1>
            <p className="bd-lead">
              {t(
                "Nous respectons votre vie privée. Cette page explique quelles données EdLight Academy collecte, comment elles sont utilisées, avec qui elles sont partagées et quels sont vos droits.",
                "Nou respekte vi prive ou. Paj sa a esplike ki done EdLight Academy ranmase, kijan yo itilize yo, ak ki moun yo pataje yo, ak ki dwa ou genyen.",
              )}
            </p>
            <p className="bd-static-date">{t('Date d’entrée en vigueur : 7 juillet 2026 · mise à jour le 30 décembre 2026', 'Dat li antre an vigè : 7 jiyè 2026 · mete ajou 30 desanm 2026')}</p>
          </header>

        <div className="bd-static-end">
          <article className="bd-static-sec">
            <h2 className="bd-static-sech">{t('Aide et correction par intelligence artificielle', 'Èd ak koreksyon avèk entèlijans atifisyèl')}</h2>
            <p>{t('Quand tu utilises Sandra ou la correction automatique d’une réponse rédigée, le texte nécessaire est transmis à nos fournisseurs d’intelligence artificielle pour produire la réponse. « Explique-moi » transmet la question, ta réponse et la correction disponible. Les échanges avec Sandra sont enregistrés et peuvent être consultés par les administrateurs pour le suivi du service ; ils ne sont pas partagés avec tes camarades ou ton professeur de classe. Les notes et explications générées par IA sont indicatives et peuvent contenir des erreurs. Tu peux demander la suppression de tes données ou supprimer ton compte.', 'Lè ou sèvi ak Sandra oswa koreksyon otomatik yon repons ekri, nou voye tèks ki nesesè a bay founisè entèlijans atifisyèl nou yo pou prepare repons lan. « Eksplike m » voye kesyon an, repons ou ak koreksyon ki disponib la. Nou anrejistre konvèsasyon Sandra yo; administratè yo ka konsilte yo pou swiv sèvis la, men nou pa pataje yo ak kamarad ou oswa pwofesè klas ou. Nòt ak eksplikasyon IA yo se endikasyon epi yo ka gen erè. Ou ka mande pou efase done ou oswa efase kont ou.')}</p>
          </article>
          <article className="bd-static-sec">
            <h2 className="bd-static-sech">{t('Classes privées (pilote)', 'Klas prive (pilòt)')}</h2>
            <p>{t('Rejoindre une classe est facultatif et nécessite ton accord puis l’approbation du professeur. Les membres voient ton nom, tes XP de pratique gagnés dans la classe et tes devoirs terminés. Le professeur approuvé voit aussi les scores de tes devoirs ; tes réponses et conversations Sandra ne sont pas partagées avec la classe ou le professeur. Le code ne donne pas accès au tableau sans approbation. Tu peux quitter à tout moment depuis Mes classes : ton nom et tes devoirs ne sont plus visibles. La suppression du compte efface tes données de classe ; si le professeur supprime son compte, ses classes sont supprimées.', 'Antre nan yon klas se chwa ou; sa mande akò ou epi apwobasyon pwofesè a. Manm yo wè non ou, XP pratik ou genyen nan klas la ak devwa ou fini. Pwofesè ki apwouve a wè nòt devwa ou tou; nou pa pataje repons ou ak konvèsasyon Sandra ou ak klas la oswa pwofesè a. Kòd la pa bay aksè ak tablo a san apwobasyon. Ou ka kite nenpòt lè nan Klas mwen yo: non ou ak devwa ou pa vizib ankò. Lè ou efase kont ou, done klas ou efase; si pwofesè a efase kont li, klas li yo efase.')}</p>
          </article>
          <article className="bd-static-sec">
            <h2 className="bd-static-sech">{t('Partager ton suivi avec un parent', 'Pataje swivi ou ak yon paran')}</h2>
            <p>{t('Depuis ton profil, tu peux créer un lien en lecture seule vers ton relevé de progression (7, 30 ou 90 jours). Toute personne qui a ce lien voit ton prénom, ta classe, tes progrès par cours, tes derniers scores d’examen, ta série, tes XP et ta dernière activité. Elle ne voit jamais ton nom complet, ton e-mail, ton école, tes réponses ni tes conversations Sandra. Tu vois combien de fois chaque lien a été ouvert et tu peux le désactiver à tout moment. Nous ne conservons qu’une empreinte du lien, pas le lien lui-même. La suppression du compte désactive et efface tous tes liens.', 'Depi nan pwofil ou, ou ka kreye yon lyen pou li sèlman sou relve pwogrè ou (7, 30 oswa 90 jou). Nenpòt moun ki gen lyen sa a wè premye non ou, klas ou, pwogrè ou nan chak kou, dènye nòt egzamen ou, seri ou, XP ou ak dènye aktivite ou. Li pa janm wè non konplè ou, imèl ou, lekòl ou, repons ou ni konvèsasyon Sandra ou. Ou wè konbyen fwa yo ouvri chak lyen epi ou ka dezaktive l nenpòt lè. Nou kenbe sèlman yon anprent lyen an, pa lyen an li menm. Lè ou efase kont ou, tout lyen ou yo dezaktive epi efase.')}</p>
          </article>
          <article className="bd-static-sec">
            <h2 className="bd-static-sech">{t('Tes amis et tes contacts', 'Zanmi ou ak kontak ou')}</h2>
            <p>{t('Trouver des amis avec tes contacts est facultatif. L’application ne demande l’accès à tes contacts que si tu appuies sur « Trouver mes amis ». Elle lit les adresses e-mail, les transforme en empreintes sur ton téléphone et envoie seulement ces empreintes à nos serveurs. Les noms et les numéros de tes contacts ne sont pas envoyés. Une empreinte n’est pas anonyme : une adresse peut être devinée et comparée ; c’est pourquoi nous utilisons les empreintes reçues pour une seule recherche, sans les enregistrer. Tu peux retirer l’accès aux contacts dans les réglages de ton téléphone à tout moment.', 'Jwenn zanmi ak kontak ou se chwa ou. Aplikasyon an mande aksè ak kontak ou sèlman si ou peze « Jwenn zanmi mwen yo ». Li li adrès imèl yo, li fè yo tounen anprent sou telefòn ou epi li voye anprent sa yo sèlman bay sèvè nou yo. Non ak nimewo kontak ou yo pa voye. Yon anprent pa anonim : moun ka devine yon adrès epi konpare l ; se poutèt sa nou sèvi ak anprent nou resevwa yo pou yon sèl rechèch, san nou pa anrejistre yo. Ou ka retire aksè ak kontak yo nan paramèt telefòn ou nenpòt lè.')}</p>
            <p>{t('Les autres élèves ne peuvent te trouver par ton e-mail que si tu actives « Me trouver par mon email » dans Réglages (désactivé par défaut). Nous gardons alors une empreinte de l’adresse vérifiée de ton compte, effacée dès que tu désactives l’option ou supprimes ton compte. Un élève qui te trouve voit ton pseudo, ton avatar et, si tu apparais au classement, ton école. Personne ne te trouve ainsi si tu as choisi « Personne » pour les invitations, ni si l’un de vous a bloqué l’autre. Tes amis, demandes d’amis et blocages sont enregistrés avec ton compte.', 'Lòt elèv ka jwenn ou ak imèl ou sèlman si ou aktive « Jwenn mwen ak imèl mwen » nan Paramèt (li dezaktive depi okòmansman). Lè sa a nou kenbe yon anprent adrès ki verifye sou kont ou, epi nou efase l depi ou dezaktive opsyon an oswa ou efase kont ou. Yon elèv ki jwenn ou wè ti non ou, avata ou ak lekòl ou si ou parèt nan klasman an. Pèsonn pa jwenn ou konsa si ou chwazi « Pèsonn » pou envitasyon yo, ni si youn nan nou bloke lòt la. Nou anrejistre zanmi ou, demann zanmi ak blokaj ou yo ak kont ou.')}</p>
          </article>
          <article className="bd-static-sec">
            <h2 className="bd-static-sech">{t('Ambassadeurs d’école', 'Anbasadè lekòl')}</h2>
            <p>{t('L’équipe EdLight peut désigner un ou deux élèves ambassadeurs par école. Un badge « Ambassadeur » apparaît à côté de leur pseudo dans les classements. Quand tu t’inscris avec le code d’un ambassadeur, il voit seulement des totaux (nombre de recrues et de recrues actives), jamais ton nom ni ton activité. Pour vérifier les inscriptions, nous enregistrons la date de ton inscription, les jours où tu as étudié pendant tes 14 premiers jours et une empreinte de ton adresse réseau, jamais l’adresse elle-même. Si tu supprimes ton compte, ces données ne sont plus liées à toi.', 'Ekip EdLight ka chwazi youn oswa de elèv anbasadè pou chak lekòl. Yon badj « Anbasadè » parèt bò kote ti non yo nan klasman yo. Lè ou enskri ak kòd yon anbasadè, li wè sèlman total (kantite rekri ak rekri aktif), li pa janm wè non ou ni aktivite ou. Pou verifye enskripsyon yo, nou anrejistre dat ou enskri, jou ou etidye pandan 14 premye jou ou yo ak yon anprent adrès rezo ou, pa janm adrès la li menm. Si ou efase kont ou, done sa yo pa lye avè ou ankò.')}</p>
          </article>
          <article className="bd-static-sec">
            <h2 className="bd-static-sech">{t('Qui sommes-nous', 'Ki moun nou ye')}</h2>
            <p>
              {t(
                "EdLight Academy est une plateforme éducative gratuite qui aide les élèves haïtiens à préparer le Baccalauréat, avec des cours, des vidéos, des quiz et des examens en français et en créole haïtien (Kreyòl). Pour toute question relative à cette politique ou à vos données, contactez-nous à ",
                "EdLight Academy se yon platfòm edikatif gratis ki ede elèv ayisyen prepare Bakaloreya a, ak kou, videyo, quiz ak egzamen an franse ak an kreyòl ayisyen (Kreyòl). Pou nenpòt kesyon sou règleman sa a oswa sou done ou, kontakte nou nan ",
              )}
              <a href="mailto:info@edlight.org">info@edlight.org</a>{' '}
              {t('ou consultez', 'oswa vizite')}{' '}
              <a href="https://edlight.org" target="_blank" rel="noopener noreferrer">edlight.org</a>.
            </p>
          </article>

          <article className="bd-static-sec">
            <h2 className="bd-static-sech">{t('Données que nous collectons', 'Done nou ranmase')}</h2>
            <ul className="bd-static-list">
              <li>
                <strong>{t('Informations de compte :', 'Enfòmasyon kont :')}</strong>{' '}
                {t(
                  "votre adresse e-mail et votre nom, fournis lors de l’inscription ou de la connexion. La connexion est gérée par Firebase Authentication, y compris la connexion avec Google (Google Sign-In).",
                  "adrès imèl ou ak non ou, ke ou bay lè ou enskri oswa lè ou konekte. Se Firebase Authentication ki jere koneksyon an, ansanm ak koneksyon avèk Google (Google Sign-In).",
                )}
              </li>
              <li>
                <strong>{t('Données d’apprentissage :', 'Done aprantisaj :')}</strong>{' '}
                {t(
                  "votre progression dans les cours et les leçons, vos tentatives et scores aux quiz et aux examens, vos points d’expérience (XP) et votre série de jours consécutifs (streak).",
                  "pwogrè ou nan kou yo ak leson yo, tantativ ou ak nòt ou nan quiz yo ak egzamen yo, pwen eksperyans (XP) ou ak seri jou youn dèyè lòt ou (streak).",
                )}
              </li>
              <li>
                <strong>{t('Contenu que vous publiez :', 'Kontni ou pibliye :')}</strong>{' '}
                {t('les commentaires que vous laissez sous les leçons.', 'kòmantè ou kite anba leson yo.')}
              </li>
              <li>
                <strong>{t('Informations techniques de base :', 'Enfòmasyon teknik debaz :')}</strong>{' '}
                {t(
                  "des données d’appareil et d’utilisation (type d’appareil, navigateur, identifiants techniques) nécessaires au bon fonctionnement du service et aux notifications.",
                  "done sou aparèy ou ak jan ou itilize sèvis la (kalite aparèy, navigatè, idantifyan teknik) ki nesesè pou sèvis la mache byen ak pou notifikasyon yo.",
                )}
              </li>
              <li>
                <strong>{t('Mesure d’audience :', 'Mezi odyans :')}</strong>{' '}
                {t(
                  "sur le site web, Google Analytics enregistre, à l’aide de cookies ou d’identifiants similaires, des données d’utilisation (pages vues, type d’appareil et de navigateur, pays approximatif, site ou annonce d’où vous venez) et certaines actions : création de compte, connexion, leçon ou quiz terminé, clic vers l’App Store ou Google Play. Les événements que nous envoyons ne contiennent ni votre nom ni votre adresse e-mail.",
                  "sou sit entènèt la, Google Analytics anrejistre, avèk cookies oswa idantifyan ki sanble, done sou jan ou itilize sit la (paj ou gade, kalite aparèy ak navigatè, peyi apeprè, sit oswa piblisite ou soti) ak kèk aksyon : kreye kont, konekte, fini yon leson oswa yon quiz, klike pou ale nan App Store oswa Google Play. Evènman nou voye yo pa genyen ni non ou ni adrès imèl ou.",
                )}
              </li>
            </ul>
          </article>

          <article className="bd-static-sec">
            <h2 className="bd-static-sech">{t('Comment nous utilisons vos données', 'Kijan nou itilize done ou')}</h2>
            <ul className="bd-static-list">
              <li>{t('Vous donner accès aux cours, aux leçons, aux quiz et aux examens.', 'Ba ou aksè ak kou yo, leson yo, quiz yo ak egzamen yo.')}</li>
              <li>{t('Suivre et afficher votre progression, vos scores, votre XP et votre série de jours.', 'Swiv epi montre pwogrè ou, nòt ou, XP ou ak seri jou ou.')}</li>
              <li>{t('Établir les classements (leaderboards) entre les élèves.', 'Etabli klasman (leaderboard) ant elèv yo.')}</li>
              <li>{t('Vous envoyer des notifications et des rappels d’étude.', 'Voye notifikasyon ak rapèl pou etidye ba ou.')}</li>
              <li>{t('Assurer le fonctionnement, la sécurité et l’amélioration de la plateforme.', 'Asire fonksyònman, sekirite ak amelyorasyon platfòm nan.')}</li>
              <li>{t(
                'Mesurer l’efficacité de nos propres annonces Google Ads, par exemple savoir si une visite venue d’une annonce mène à une inscription ou à un téléchargement de l’application.',
                'Mezire si pwòp piblisite Google Ads nou yo mache, pa egzanp konnen si yon vizit ki soti nan yon piblisite mennen nan yon enskripsyon oswa nan telechaje aplikasyon an.',
              )}</li>
            </ul>
          </article>

          <article className="bd-static-sec">
            <h2 className="bd-static-sech">{t('Partage et prestataires tiers', 'Pataj ak founisè tyès pati')}</h2>
            <p>
              {t('Nous ', 'Nou ')}<strong>{t('ne vendons pas', 'pa vann')}</strong>{' '}
              {t(
                "vos données personnelles. Nous faisons appel à un nombre limité de prestataires de services qui traitent des données pour notre compte :",
                "done pèsonèl ou. Nou sèvi ak yon ti kantite founisè sèvis ki trete done pou nou :",
              )}
            </p>
            <ul className="bd-static-list">
              <li>
                <strong>Google Firebase</strong>{' '}
                {t(
                  "— authentification (Firebase Authentication), base de données (Firestore) et notifications (Cloud Messaging).",
                  "— otantifikasyon (Firebase Authentication), baz done (Firestore) ak notifikasyon (Cloud Messaging).",
                )}
              </li>
              <li>
                <strong>YouTube</strong>{' '}
                {t(
                  "— les vidéos des leçons sont intégrées via des lecteurs YouTube ; le visionnage d’une vidéo peut être soumis à la politique de confidentialité de Google/YouTube.",
                  "— videyo leson yo entegre atravè lektè YouTube ; lè ou gade yon videyo, sa ka soumèt anba règleman sou enfòmasyon prive Google/YouTube.",
                )}
              </li>
              <li>
                <strong>Google Analytics {t('et', 'ak')} Google Ads</strong>{' '}
                {t(
                  "— mesure d’audience du site et mesure des résultats de nos annonces (voir ci-dessus). Google traite ces données selon ses propres règles : ",
                  "— mezi odyans sit la ak mezi rezilta piblisite nou yo (gade anwo a). Google trete done sa yo dapre pwòp règleman pa li : ",
                )}
                <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">policies.google.com/privacy</a>.
              </li>
            </ul>
          </article>

          <article className="bd-static-sec">
            <h2 className="bd-static-sech">{t('Vos choix sur la mesure d’audience', 'Chwa ou sou mezi odyans')}</h2>
            <p>
              {t(
                "Dans l’Espace économique européen, au Royaume-Uni et en Suisse, les cookies de mesure et publicitaires sont refusés par défaut. Ailleurs, ils sont actifs par défaut. Vous pouvez les refuser ici pour ce navigateur ; Google peut alors encore recevoir des signaux sans cookie, utilisés pour des statistiques agrégées. Les réglages de votre navigateur et les bloqueurs de publicité peuvent aussi les bloquer.",
                "Nan Espas ekonomik ewopeyen an, nan Wayòm Ini ak nan Swis, cookies pou mezi ak pou piblisite yo refize dabò. Lòt kote, yo aktif dabò. Ou ka refize yo isit la pou navigatè sa a ; Google ka toujou resevwa siyal san cookie, ki sèvi pou estatistik jeneral. Paramèt navigatè ou ak bloke-piblisite yo ka bloke yo tou.",
              )}
            </p>
            <button type="button" className="bd-btn bd-btn--quiet bd-btn--sm" onClick={toggleMeasurement} aria-pressed={optedOut}>
              {optedOut
                ? t('Accepter les cookies de mesure', 'Aksepte cookies pou mezi yo')
                : t('Refuser les cookies de mesure', 'Refize cookies pou mezi yo')}
            </button>
            {optedOut && (
              <p>
                {t('Refusés pour ce navigateur.', 'Refize pou navigatè sa a.')}
              </p>
            )}
          </article>

          <article className="bd-static-sec">
            <h2 className="bd-static-sech">{t('Sécurité', 'Sekirite')}</h2>
            <p>
              {t(
                "Vos données sont transmises de manière chiffrée (chiffrement en transit, HTTPS/TLS). Aucun système n’étant totalement infaillible, nous ne pouvons garantir une sécurité absolue, mais nous prenons des mesures raisonnables pour protéger vos informations.",
                "Done ou yo voye yon fason chifre (chifreman pandan transfè, HTTPS/TLS). Kòm pa gen okenn sistèm ki pafè nèt, nou pa ka garanti yon sekirite total, men nou pran mezi rezonab pou pwoteje enfòmasyon ou.",
              )}
            </p>
          </article>

          <article className="bd-static-sec">
            <h2 className="bd-static-sech">{t('Élèves et mineurs', 'Elèv ak minè')}</h2>
            <p>
              {t(
                "EdLight Academy s’adresse principalement à des élèves du secondaire, dont certains sont mineurs. Nous n’affichons pas de publicité sur la plateforme et ne vendons pas les données des élèves. Nous ne collectons que les données nécessaires à l’apprentissage, ainsi que la mesure d’audience décrite plus haut. Si vous êtes le parent ou le tuteur d’un mineur et souhaitez consulter ou supprimer ses données, contactez-nous à ",
                "EdLight Academy vize sitou elèv nan segondè, epi gen kèk ladan yo ki minè. Nou pa mete piblisite sou platfòm nan epi nou pa vann done elèv yo. Nou ranmase sèlman done ki nesesè pou aprantisaj la, ansanm ak mezi odyans nou dekri anwo a. Si ou se paran oswa responsab yon minè epi ou vle gade oswa efase done li, kontakte nou nan ",
              )}
              <a href="mailto:info@edlight.org">info@edlight.org</a>.
            </p>
          </article>

          <article className="bd-static-sec">
            <h2 className="bd-static-sech">{t('Conservation et suppression des données', 'Konsèvasyon ak efasman done')}</h2>
            <p>
              {t(
                "Nous conservons vos données tant que votre compte est actif. Vous pouvez à tout moment demander la suppression de votre compte et des données associées en écrivant à ",
                "Nou konsève done ou toutotan kont ou aktif. Ou ka mande nenpòt lè pou efase kont ou ak done ki mache avè l lè ou ekri nan ",
              )}
              <a href="mailto:info@edlight.org">info@edlight.org</a>.{' '}
              {t('Nous traiterons votre demande dans un délai raisonnable.', 'Nou pral trete demann ou nan yon delè rezonab.')}{' '}
              {t(
                "Après suppression, vos résultats dans les compétitions déjà jouées restent dans les classements sous le nom « Compte supprimé », sans aucune donnée permettant de vous identifier, afin que les résultats des autres participants ne soient pas modifiés.",
                "Apre efasman, rezilta ou nan konpetisyon ki deja jwe yo rete nan klasman yo sou non « Kont efase », san okenn done ki ka idantifye w, pou rezilta lòt patisipan yo pa chanje.",
              )}
            </p>
          </article>

          <article className="bd-static-sec">
            <h2 className="bd-static-sech">{t('Modifications de cette politique', 'Chanjman nan règleman sa a')}</h2>
            <p>
              {t(
                "Nous pouvons mettre à jour cette politique de temps à autre. En cas de changement important, nous actualiserons la date d’entrée en vigueur indiquée ci-dessus.",
                "Nou ka mete règleman sa a ajou detanzantan. Si gen yon chanjman enpòtan, nou pral mete ajou dat li antre an vigè a ki endike anwo a.",
              )}
            </p>
          </article>

          <article className="bd-static-sec">
            <h2 className="bd-static-sech">{t('Nous contacter', 'Kontakte nou')}</h2>
            <p>
              {t(
                "Pour toute question concernant vos données ou cette politique de confidentialité, écrivez-nous à ",
                "Pou nenpòt kesyon sou done ou oswa sou règleman sou enfòmasyon prive sa a, ekri nou nan ",
              )}
              <a href="mailto:info@edlight.org">info@edlight.org</a>.
            </p>
          </article>
        </div>
      </div>
  );
}
