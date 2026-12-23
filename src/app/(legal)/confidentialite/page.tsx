import { DATE_INDICES_CONNEXION } from '@/lib/maj-politique';
import type { Metadata } from 'next';
import { REGLES_RETENTION, regle } from '@/lib/retention/regles';

export const metadata: Metadata = {
  title: 'Politique de confidentialité',
  description: 'Politique de confidentialité de Libre — traitement des données personnelles conformément au RGPD.',
};

export default function ConfidentialitePage() {
  return (
    <article className="prose prose-gray dark:prose-invert max-w-none">
      <h1>Politique de confidentialité</h1>
      <p className="text-sm text-muted">
        Dernière mise à jour : 23 décembre 2026
      </p>

      <p>
        La présente politique de confidentialité décrit la manière dont Libre (&quot;nous&quot;, &quot;notre&quot;) collecte,
        utilise, conserve et protège vos données personnelles lorsque vous utilisez notre service accessible
        à l&apos;adresse <strong>getlibre.fr</strong>, conformément au Règlement Général sur la Protection des Données (RGPD)
        et à la loi Informatique et Libertés.
      </p>

      {/* ─── 1. Responsable du traitement ─── */}
      <h2>1. Responsable du traitement</h2>
      <p>
        Le responsable du traitement des données personnelles est :
      </p>
      <ul>
        <li><strong>Libre</strong></li>
        <li>Projet à but non lucratif</li>
        <li>Contact : <a href="mailto:contact@getlibre.fr">contact@getlibre.fr</a></li>
        <li>Contact DPO : <a href="mailto:dpo@getlibre.fr">dpo@getlibre.fr</a></li>
      </ul>
      <p>
        Libre n&apos;est pas une association : c&apos;est un projet personnel, porté bénévolement par une personne
        physique, qui est responsable du traitement de vos données. Une association pourra être créée si
        d&apos;autres personnes rejoignent le projet. Le responsable peut être joint à l&apos;adresse ci-dessus.
      </p>

      {/* ─── 2. Données collectées ─── */}
      <h2>2. Données personnelles collectées</h2>

      <h3>2.1 Données fournies lors de l&apos;inscription</h3>
      <ul>
        <li>Adresse e-mail (identifiant de connexion)</li>
        <li>Pseudo (nom d&apos;affichage publique)</li>
        <li>Mot de passe (stocké sous forme de hash bcrypt, jamais en clair)</li>
      </ul>

      <h3>2.2 Données fournies dans le profil</h3>
      <ul>
        <li>Date de naissance</li>
        <li>Identité de genre</li>
        <li>Orientation sexuelle</li>
        <li>Type(s) de relation recherchée(s)</li>
        <li>Centres d&apos;intérêt et pratiques</li>
        <li>Liens sociaux (optionnel)</li>
        <li>Photos de profil</li>
        <li>Biographie courte</li>
      </ul>

      <h3>2.3 Données de localisation</h3>
      <ul>
        <li>Latitude et longitude (géolocalisation, uniquement si vous activez la fonctionnalité &quot;À proximité&quot;)</li>
        <li>Préférence de distance maximale de recherche</li>
      </ul>

      <h3>2.4 Données de communication</h3>
      <ul>
        <li>Messages envoyés dans les conversations (chiffrés sur votre appareil, conservés chiffrés — voir §8.1 pour ce que cela protège exactement)</li>
        <li>Mots échangés au Passage, conservés en clair (voir §5 et §8.1)</li>
        <li>Votre avatar et sa phrase, visibles des membres qui se promènent au Passage</li>
      </ul>

      <h3>2.5 Données techniques</h3>
      <ul>
        <li>Identifiant d&apos;appareil (deviceId, stocké en localStorage)</li>
        <li>Jeton anti-robot Turnstile (Cloudflare, consulté puis supprimé)</li>
        <li>Navigateur utilisé (« user-agent ») : enregistré avec la trace de votre consentement (voir §5), avec un retour envoyé depuis le formulaire, et avec l&apos;abonnement aux notifications si vous l&apos;activez</li>
        <li>Adresses IP : traitées au passage par Cloudflare et Vercel ; conservées par Libre seulement avec la trace de votre consentement (voir §5), et, à l&apos;inscription, sous la forme d&apos;une empreinte chiffrée gardée 7 jours (voir §4)</li>
        <li>Fuseau horaire de votre navigateur : comparé à la ville que vous saisissez à la main, puis oublié — il n&apos;est jamais enregistré</li>
        <li>Pays de connexion, à partir du {DATE_INDICES_CONNEXION} : un simple code de pays (« FR », par exemple), relevé à l&apos;inscription et à la connexion, huit au plus, conservé avec votre compte. L&apos;adresse IP dont il est déduit n&apos;est pas conservée pour cela</li>
        <li>Jour de votre dernière visite : seulement la date, sans l&apos;heure ni l&apos;historique de vos visites. Elle sert à nos statistiques de fréquentation et à l&apos;ordre de Découvrir. Elle n&apos;est jamais montrée aux autres membres.</li>
      </ul>

      <h3>2.6 Notifications hors de l&apos;application</h3>
      <p>
        Si vous activez « Me prévenir hors de l&apos;app » dans les paramètres, votre navigateur
        crée un abonnement de notification propre à cet appareil. Nous conservons alors
        l&apos;adresse d&apos;envoi fournie par votre navigateur et ses clés d&apos;abonnement, ainsi que le
        type d&apos;appareil, pour savoir où envoyer. Nous ne conservons jamais le contenu des
        notifications envoyées ni leur historique : elles ne transportent d&apos;ailleurs ni le
        texte d&apos;un message, ni le nom de la personne qui vous écrit — seulement « nouveau
        message » ou « nouveau match ». Cet abonnement est supprimé quand vous désactivez le
        réglage, quand vous vous déconnectez sur cet appareil, et avec votre compte.
        Cette option est désactivée par défaut.
      </p>

      <h3>2.7 Données de modération</h3>
      <ul>
        <li>Signalements (raison, description)</li>
        <li>
          Demandes de vérification : le selfie, le code de quatre chiffres qui vous a été donné et
          son statut. Le selfie est enregistré sans ses métadonnées (position, appareil) ; nous
          gardons seulement le fait qu&apos;il en portait ou non. Le code écrit sur le selfie est lu
          automatiquement sur nos serveurs, sans aucun service extérieur. Cette lecture aide
          l&apos;équipe à vérifier le code ; elle ne décide jamais à sa place.
        </li>
        <li>Favoris (likes), blocages, matchs</li>
        <li>Pouces donnés après un échange au Passage, visibles de l&apos;équipe seulement</li>
        <li>Accueil d&apos;un nouveau compte : sa date et le membre de l&apos;équipe qui l&apos;a décidé</li>
        <li>Indices de sécurité calculés sur votre compte (voir §4 et §11)</li>
        <li>Journal de modération (actions des administrateurs, et invitations automatiques à la vérification)</li>
      </ul>

      {/* ─── 3. Bases légales ─── */}
      <h2>3. Bases légales du traitement</h2>
      <table>
        <thead>
          <tr>
            <th>Catégorie de données</th>
            <th>Base légale (RGPD)</th>
            <th>Article</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Identifiants de compte (e-mail, pseudo, mot de passe)</td>
            <td>Exécution du contrat</td>
            <td>Art. 6(1)(b)</td>
          </tr>
          <tr>
            <td>Profil (bio, photos, préférences d&apos;âge et de distance, localisation)</td>
            <td>Exécution du contrat</td>
            <td>Art. 6(1)(b)</td>
          </tr>
          <tr>
            <td>Orientation sexuelle, identité de genre, pratiques, genres et orientations recherchés</td>
            <td>Consentement explicite, distinct des CGU, retirable à tout moment (le retrait efface ces champs)</td>
            <td>Art. 9(2)(a)</td>
          </tr>
          <tr>
            <td>Communications (messages E2E, Passage)</td>
            <td>Exécution du contrat</td>
            <td>Art. 6(1)(b)</td>
          </tr>
          <tr>
            <td>Modération (signalements, vérifications)</td>
            <td>Intérêt légitime (sécurité des utilisateurs)</td>
            <td>Art. 6(1)(f)</td>
          </tr>
          <tr>
            <td>Lutte contre les faux profils</td>
            <td>Intérêt légitime (protéger les utilisateurs des arnaques)</td>
            <td>Art. 6(1)(f)</td>
          </tr>
          <tr>
            <td>Anti-robot (Turnstile, deviceId)</td>
            <td>Intérêt légitime (prévention des abus)</td>
            <td>Art. 6(1)(f)</td>
          </tr>
          <tr>
            <td>Feedback (user-agent)</td>
            <td>Consentement</td>
            <td>Art. 6(1)(a)</td>
          </tr>
          <tr>
            <td>Cookies non essentiels</td>
            <td>Consentement</td>
            <td>Art. 6(1)(a)</td>
          </tr>
        </tbody>
      </table>

      {/* ─── 4. Finalités ─── */}
      <h2>4. Finalités du traitement</h2>
      <p>Nous traitons vos données personnelles pour les finalités suivantes :</p>
      <ul>
        <li><strong>Fournir le service</strong>{' '}: inscription, profil, découverte, match, messagerie chiffrée</li>
        <li><strong>Géolocalisation</strong>{' '}: afficher les célibataires à proximité (uniquement si activé)</li>
        <li><strong>Modération et sécurité</strong>{' '}: vérification d&apos;identité, signalement, anti-spam/anti-bot</li>
        <li>
          <strong>Lutte contre les faux profils</strong>{' '}: nous recherchons, dans le texte de votre
          profil (pseudo, bio) et dans le texte écrit sur vos photos, les moyens de contact extérieurs à
          Libre (lien, identifiant de messagerie, numéro de téléphone). Cette lecture se fait sur nos
          serveurs : vos photos ne sont transmises à aucun tiers pour cela. Nous calculons aussi une
          empreinte de chaque photo, c&apos;est-à-dire un nombre qui ne permet pas de reconstituer
          l&apos;image, pour reconnaître une même photo publiée sur plusieurs comptes. Les empreintes
          d&apos;un compte banni sont conservées un an.
          <br />
          Nous relevons aussi des indices de comportement, à partir de données que le service
          possède déjà : un compte bloqué par plusieurs personnes en peu de temps, des « j&apos;aime »
          envoyés en rafale juste après l&apos;inscription, un vocabulaire typique des arnaques au
          paiement (coupons prépayés, rencontres tarifées), un appareil ou une adresse e-mail déjà
          utilisés par un compte banni, plusieurs inscriptions depuis la même connexion.
          À partir du {DATE_INDICES_CONNEXION}, nous comparons aussi le pays depuis lequel vous vous
          connectez à celui de votre ville, et nous regardons si la connexion passe par un hébergeur informatique ou un VPN, grâce à une liste
          enregistrée sur nos serveurs. Ce contrôle ne fait appel à aucun service extérieur, et seul son
          résultat est conservé, jamais l&apos;adresse. Un voyage ou un VPN de protection sont courants : ces
          indices ne sanctionnent rien à eux seuls. Quand un
          nouveau compte s&apos;inscrit depuis un appareil déjà utilisé par un compte que des membres
          ont bloqué ou écarté au Passage, ces blocages et écarts s&apos;appliquent aussi au nouveau
          compte, sans que personne en soit prévenu. Un appareil peut changer de mains : si ce
          n&apos;est pas la même personne, l&apos;équipe lève ces blocages après vérification. Pour ces
          comparaisons, l&apos;identifiant d&apos;appareil, l&apos;adresse e-mail et l&apos;adresse IP sont
          transformés en empreintes chiffrées, illisibles sans une clé que seuls nos serveurs
          détiennent. Aucun de ces indices n&apos;est envoyé à un tiers ni analysé par une
          intelligence artificielle. Leurs durées de conservation figurent au §5.
        </li>
        <li>
          <strong>Amélioration du service et réponse à vos retours</strong>{' '}: feedback utilisateur (avec
          votre consentement). Quand vous envoyez un retour en étant connecté·e, l&apos;équipe peut y
          répondre ; la réponse se lit dans l&apos;application (Paramètres › Mes retours), et nous vous
          prévenons par e-mail, sans recopier ni votre message ni la réponse.
        </li>
        <li><strong>Obligations légales</strong>{' '}: conservation des logs de modération si requis par la loi</li>
      </ul>
      <p>
        <strong>Nous n&apos;utilisons pas vos données à des fins publicitaires ou commerciales.</strong>{' '}
        Nous ne les vendons, ne les louons et ne les partageons jamais avec des tiers à des fins marketing.
      </p>

      {/* ─── 5. Durées de conservation ─── */}
      <h2>5. Durées de conservation</h2>
      <p>
        Les durées ci-dessous sont appliquées par une purge automatique quotidienne (#427) :
        ce tableau et la purge lisent la même liste.
      </p>
      <table>
        <thead>
          <tr>
            <th>Type de données</th>
            <th>Durée de conservation</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Compte actif (données de profil)</td>
            <td>Jusqu&apos;à suppression du compte par l&apos;utilisateur</td>
          </tr>
          <tr>
            <td>Messages (chiffrés E2E)</td>
            <td>Tant que le match existe : effacés avec la conversation au blocage, ou à la suppression du compte</td>
          </tr>
          <tr>
            <td>Tokens de vérification e-mail</td>
            <td>24 heures ou jusqu&apos;à utilisation (jeton signé, jamais stocké)</td>
          </tr>
          {REGLES_RETENTION.map((r) => (
            <tr key={r.id} data-retention={r.id}>
              <td>{r.donnees}</td>
              <td>{r.duree}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* ─── 6. Destinataires ─── */}
      <h2>6. Destinataires des données</h2>
      <p>Vos données sont accessibles à :</p>
      <ul>
        {/* #530 : les autres membres sont les destinataires de la fiche — le
            §6 ne disait que des sous-traitants, le lecteur de la case art. 9
            n'apprenait jamais que sa donnée se lit par autrui. */}
        <li><strong>Les autres membres</strong>{' '}: ce que votre fiche montre (bio, photos, genre, orientation, intérêts, pratiques). La messagerie reste chiffrée sur votre appareil, conservée chiffrée — ce que cela protège exactement est détaillé en §8.1.</li>
        <li><strong>L&apos;équipe Libre</strong>{' '}: administrateurs pour la modération (mots du Passage signalés, signalements, demandes de vérification)</li>
        <li><strong>Cloudflare</strong>{' '}: fournisseur de sécurité (Turnstile anti-bot, CDN). Politique de confidentialité : <a href="https://www.cloudflare.com/privacypolicy/" target="_blank" rel="noopener noreferrer">cloudflare.com/privacypolicy</a></li>
        <li><strong>Vercel</strong>{' '}: hébergement de l&apos;application. Politique de confidentialité : <a href="https://vercel.com/legal/privacy-policy" target="_blank" rel="noopener noreferrer">vercel.com/legal/privacy-policy</a></li>
        <li><strong>Neon</strong>{' '}: hébergement de la base de données (l&apos;ensemble des données décrites au §2), dans la région AWS eu-central-1 (Francfort, Allemagne). Politique : <a href="https://neon.tech/privacy-policy" target="_blank" rel="noopener noreferrer">neon.tech/privacy-policy</a></li>
        <li><strong>Resend</strong>{' '}: envoi d&apos;e-mails transactionnels (vérification, réinitialisation). Politique : <a href="https://resend.com/legal/privacy-policy" target="_blank" rel="noopener noreferrer">resend.com/legal/privacy-policy</a></li>
        <li><strong>Pusher</strong>{' '}: notifications en temps réel (WebSocket). Politique : <a href="https://pusher.com/legal/privacy/" target="_blank" rel="noopener noreferrer">pusher.com/legal/privacy</a></li>
        <li><strong>Cloudflare R2</strong>{' '}: stockage des photos de profil. Même politique que Cloudflare ci-dessus.</li>
      </ul>
      <p>
        <strong>Aucune donnée n&apos;est transférée à des fins publicitaires ou commerciales.</strong>{' '}
        Aucun sous-traitant n&apos;a les moyens de déchiffrer vos messages : la clé qui le permet reste
        scellée sur nos serveurs. Seule l&apos;équipe d&apos;exploitation de Libre peut techniquement y accéder,
        et uniquement dans les cas limitatifs décrits au §8.1.
      </p>

      {/* ─── 7. Transferts hors UE ─── */}
      <h2>7. Transferts de données hors Union européenne</h2>
      <p>
        La base de données reste dans l&apos;Union européenne (Neon, Francfort). Certains sous-traitants
        (Vercel, Cloudflare, Pusher, Resend) peuvent traiter des données en dehors de l&apos;Union européenne,
        au passage (requêtes, e-mails, notifications). Ces transferts sont encadrés par :
      </p>
      <ul>
        <li>Des clauses contractuelles types (SCC) approuvées par la Commission européenne</li>
        <li>Des garanties techniques (chiffrement en transit TLS 1.3, chiffrement au repos)</li>
        <li>Des évaluations d&apos;impact pour les transferts vers les États-Unis (sous le cadre EU-US Data Privacy Framework quand applicable)</li>
      </ul>

      {/* ─── 8. Sécurité ─── */}
      <h2>8. Mesures de sécurité</h2>
      <ul>
        <li><strong>Chiffrement des messages</strong>{' '}: chiffrés sur votre appareil (ECDH P-256 + AES-256-GCM) et conservés chiffrés. Ce que cela protège exactement est détaillé en §8.1 — lisez-le, il dit aussi ce que cela ne protège pas.</li>
        <li><strong>Chiffrement en transit</strong>{' '}: TLS 1.3 sur toutes les communications</li>
        <li><strong>Chiffrement au repos</strong>{' '}: base de données chiffrée sur le serveur</li>
        <li><strong>Hashage des mots de passe</strong>{' '}: bcrypt avec coût 12</li>
        <li><strong>Accès administrateur restreint</strong>{' '}: seuls les administrateurs vérifiés peuvent accéder aux données de modération</li>
        <li><strong>Authentification</strong>{' '}: JWT avec clé secrète, tokens à durée limitée</li>
        <li><strong>Protection anti-robot</strong>{' '}: Cloudflare Turnstile</li>
      </ul>

      <h3>8.1 Ce que le chiffrement protège — et ce qu&apos;il ne protège pas</h3>
      <p>
        Vos messages sont chiffrés sur votre appareil avant de partir, et restent chiffrés dans notre base de
        données. Cela les met hors de portée d&apos;une interception réseau, d&apos;un accès à la seule base de
        données, et de nos sous-traitants (hébergeur, temps réel, e-mail).
      </p>
      <p>
        <strong>Cela ne nous met pas, nous, hors de portée.</strong>{' '}Nous conservons votre clé de déchiffrement,
        elle-même scellée par une clé maître. Techniquement, nous pouvons donc lire vos messages. Nous ne le
        faisons pas — mais nous préférons vous le dire plutôt que de vous laisser croire l&apos;inverse.
      </p>
      <p>
        <strong>Pourquoi ce choix.</strong>{' '}Tant que la clé n&apos;existait que sur votre téléphone, changer
        d&apos;appareil ou vider le cache de votre navigateur effaçait définitivement toutes vos conversations,
        sans prévenir. Nous avons préféré réparer cela plutôt que de tenir une promesse que la réalité
        contredisait.
      </p>
      <p>
        <strong>Sur votre appareil.</strong>{' '}Pour éviter de tout redéchiffrer à chaque ouverture, les messages
        déjà lus sont gardés en clair dans le stockage local de votre navigateur. Ils sont effacés lorsque vous
        vous déconnectez.
      </p>
      <p>
        <strong>Combien de temps.</strong>{' '}Vos messages vivent aussi longtemps que la conversation. Quand un
        match se termine ou que votre compte est supprimé, ils disparaissent avec — clé comprise.
      </p>
      <p>
        <strong>Le Passage, lui, n&apos;est pas chiffré.</strong>{' '}Les mots qu&apos;on s&apos;y laisse sont
        conservés en clair sur nos serveurs pendant {regle('messagesPassage').jours} jours, puis effacés.
        C&apos;est ce qui permet à l&apos;équipe de lire les derniers échanges quand l&apos;une des deux
        personnes signale l&apos;autre. Le panneau de rencontre le rappelle, sous les mots échangés.
      </p>

      {/* ─── 9. Vos droits ─── */}
      <h2>9. Vos droits RGPD</h2>
      <p>
        Conformément au RGPD et à la loi Informatique et Libertés, vous disposez des droits suivants :
      </p>
      <ul>
        <li><strong>Droit d&apos;accès</strong>{' '}(art. 15 RGPD) : obtenir une copie de vos données personnelles</li>
        <li><strong>Droit de rectification</strong>{' '}(art. 16) : modifier vos données inexactes ou incomplètes</li>
        <li><strong>Droit à l&apos;effacement</strong>{' '}(art. 17) : supprimer votre compte et vos données</li>
        <li><strong>Droit à la limitation</strong>{' '}(art. 18) : suspendre le traitement de certaines données</li>
        <li><strong>Droit à la portabilité</strong>{' '}(art. 20) : exporter vos données dans un format structuré (JSON)</li>
        <li><strong>Droit d&apos;opposition</strong>{' '}(art. 21) : vous opposer au traitement fondé sur l&apos;intérêt légitime</li>
        <li><strong>Droit de retirer votre consentement</strong>{' '}(art. 7(3)) : à tout moment, sans affecter la licéité du traitement antérieur</li>
        <li><strong>Droit de définir des directives post-mortem</strong>{' '}(art. 32 loi Informatique et Libertés)</li>
      </ul>
      <p>
        <strong>Comment exercer vos droits :</strong>
      </p>
      <ul>
        <li><strong>Accès, rectification, portabilité</strong>{' '}: directement depuis vos paramètres de compte (Paramètres &gt; Exporter mes données)</li>
        <li><strong>Effacement</strong>{' '}: depuis Paramètres &gt; Supprimer mon compte</li>
        <li><strong>Retrait du consentement</strong>{' '}sur l&apos;orientation, le genre et les pratiques : depuis Paramètres &gt; Données sensibles. Ces champs sont effacés aussitôt ; le compte reste.</li>
        <li><strong>Tout autre droit</strong>{' '}: par e-mail à <a href="mailto:dpo@getlibre.fr">dpo@getlibre.fr</a></li>
      </ul>
      <p>
        Nous répondrons à votre demande dans un délai maximal d&apos;un mois. En cas de difficulté, vous pouvez
        déposer une réclamation auprès de la <strong>CNIL</strong>{' '}: <a href="https://www.cnil.fr/fr/plaintes" target="_blank" rel="noopener noreferrer">cnil.fr/fr/plaintes</a>.
      </p>

      {/* ─── 10. Cookies ─── */}
      <h2>10. Cookies et traceurs</h2>
      <p>
        Libre utilise des cookies strictement nécessaires au fonctionnement du service. Nous n&apos;utilisons
        <strong> aucun cookie publicitaire, de tiers ou de pistage</strong>.
      </p>

      <h3>10.1 Cookies essentiels (pas de consentement requis)</h3>
      <table>
        <thead>
          <tr>
            <th>Cookie</th>
            <th>Finalité</th>
            <th>Durée</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>next-auth.session-token</td>
            <td>Maintien de la session utilisateur</td>
            <td>Session (fermeture du navigateur)</td>
          </tr>
          <tr>
            <td>next-auth.csrf-token</td>
            <td>Protection contre les attaques CSRF</td>
            <td>Session</td>
          </tr>
          <tr>
            <td>next-auth.callback-url</td>
            <td>Redirection après connexion OAuth</td>
            <td>Session</td>
          </tr>
          <tr>
            <td>libre-theme</td>
            <td>Préférence de thème (clair/sombre)</td>
            <td>1 an</td>
          </tr>
          <tr>
            <td>libre_device_id</td>
            <td>Prévention anti-multi-comptes (localStorage)</td>
            <td>Persistant (localStorage)</td>
          </tr>
        </tbody>
      </table>

      <h3>10.2 Cookies non essentiels</h3>
      <p>
        Libre n&apos;utilise <strong>aucun cookie non essentiel</strong>. Pas de Google Analytics, pas de pixel
        de suivi, pas de cookie de publicité ciblée. Aucun consentement supplémentaire n&apos;est donc requis
        au-delà des cookies essentiels.
      </p>

      <h3>10.3 Cloudflare Turnstile</h3>
      <p>
        Cloudflare Turnstile est un service anti-bot qui peut déposer des cookies temporaires nécessaires
        à la vérification. Ces cookies sont gérés par Cloudflare et sont exemptés de consentement
        en tant que mesures de sécurité (art. 5(3) directive ePrivacy, exception pour la sécurité).
      </p>

      {/* ─── 11. Profilage ─── */}
      <h2>11. Profilage et décisions automatisées</h2>
      <p>
        L&apos;algorithme de découverte ne note pas les utilisateurs : il filtre par localisation, âge
        et préférences déclarées, sans rien prédire de votre comportement.
      </p>
      <p>
        Pour protéger les membres des faux profils et des arnaques, nous calculons en revanche un{' '}
        <strong>indice de fiabilité</strong>{' '}à partir des indices décrits au §4. C&apos;est un
        profilage au sens du RGPD, fondé sur notre intérêt légitime (art. 6(1)(f)) : la sécurité des
        personnes qui utilisent Libre. Cet indice n&apos;est visible que de l&apos;équipe ; il n&apos;apparaît
        jamais aux autres membres et ne change pas la façon dont votre profil leur est présenté.
      </p>
      <p>
        Quand plusieurs indices sérieux s&apos;accumulent sur un compte qui n&apos;a pas encore fait la
        vérification par selfie, l&apos;application l&apos;invite automatiquement à la faire. Cette
        invitation ne masque pas le profil et n&apos;empêche pas d&apos;écrire. Aucune sanction n&apos;est
        automatique (art. 22) : seul un membre de l&apos;équipe peut décider de ne rien faire, de masquer
        un profil jusqu&apos;à sa vérification, ou de bannir un compte. Vous pouvez contester une décision
        et demander une intervention humaine en écrivant à{' '}
        <a href="mailto:dpo@getlibre.fr">dpo@getlibre.fr</a>, ou vous opposer à ce traitement (art. 21).
      </p>
      <p>
        Un nouveau compte commence par le Passage, et le reste de Libre s&apos;ouvre après son accueil.
        L&apos;application peut l&apos;accorder automatiquement à un compte dont l&apos;adresse e-mail est
        confirmée depuis un certain temps, qui a composé son avatar et qui ne porte rien à examiner, comme
        un indice de fiabilité, un signalement ou une vérification en cours. Elle ne refuse jamais un accueil : dans tous les autres cas,
        la décision revient à une personne de l&apos;équipe. Si votre compte attend, vous pouvez demander
        qu&apos;une personne l&apos;examine en écrivant à{' '}
        <a href="mailto:dpo@getlibre.fr">dpo@getlibre.fr</a>. Les pouces reçus au Passage éclairent
        l&apos;équipe, sans jamais décider d&apos;un accueil.
      </p>

      {/* ─── 12. Mineurs ─── */}
      <h2>12. Protection des mineurs</h2>
      <p>
        Libre est réservé aux personnes âgées de <strong>18 ans ou plus</strong>.
        Conformément à l&apos;article 8 du RGPD, nous ne collectons pas de données auprès de mineurs
        de moins de 18 ans. Si nous découvrons qu&apos;un utilisateur est mineur, son compte est
        immédiatement supprimé.
      </p>

      {/* ─── 13. Modifications ─── */}
      <h2>13. Modifications de cette politique</h2>
      <p>
        Nous nous réservons le droit de modifier cette politique. Toute modification substantielle
        sera notifiée par e-mail et/ou par un bandeau visible sur le site au moins 15 jours avant
        son entrée en vigueur. La date de dernière mise à jour figure en en-tête de cette page.
      </p>
    </article>
  );
}