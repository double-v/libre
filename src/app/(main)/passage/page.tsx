'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import SiteShell from '@/components/ui/SiteShell';
import BottomSheet from '@/components/ui/BottomSheet';
import AvatarAtelier from '@/components/ui/AvatarAtelier';
import PassageScene from '@/components/passage/PassageScene';
import PassageRencontre from '@/components/passage/PassageRencontre';
import PassageChezToi from '@/components/passage/PassageChezToi';
import PassageAccueilCandidat from '@/components/passage/PassageAccueilCandidat';
import { usePassage } from '@/hooks/usePassage';
import { usePassagePresence } from '@/hooks/usePassagePresence';
import { cielDeLHeure, type Ciel } from '@/lib/passage/scene';
import { LEGENDE_PASSAGE } from '@/lib/passage/copie';
import { toast } from '@/lib/toast';

/**
 * La page du Passage (spec 014, US1, T033).
 *
 * Une seule requête d'entrée (`usePassage`), qui dit aussi si le parcours
 * d'accueil reste à faire : on renvoie alors vers `/bienvenue`. Ensuite, plus
 * aucun appel sans geste : pas de `setInterval`, pas de sondage. La présence
 * passe par le canal temps réel, et un mot reçu par l'événement `passage`.
 */
export default function PassagePage() {
  const router = useRouter();
  const { data: session } = useSession();
  const userId = session?.user?.id ?? null;
  const p = usePassage(userId);
  const actif = p.etat === 'pret' && p.moi !== null && !p.moi.parcours;
  const { eveilles } = usePassagePresence(actif);

  // Le ciel de l'heure locale. La scène ne s'affiche qu'après l'entrée, côté navigateur :
  // l'heure du serveur ne sert jamais au dessin.
  const [ciel] = useState<Ciel>(() => cielDeLHeure(new Date().getHours()));

  const [chezToi, setChezToi] = useState(false);
  const [atelier, setAtelier] = useState(false);
  const [motsDeposes, setMotsDeposes] = useState<ReadonlySet<string>>(new Set());

  useEffect(() => {
    if (p.moi?.parcours) router.replace('/bienvenue');
  }, [p.moi?.parcours, router]);

  const { ouvrir, fermer, envoyer, ecarter, rencontre, voisins } = p;
  const voisinOuvert = rencontre ? voisins.find((v) => v.id === rencontre.voisinId) ?? null : null;
  const eveilOuvert = voisinOuvert ? eveilles.has(voisinOuvert.id) : false;

  const onOuvrir = useCallback(
    (voisinId: string) => {
      setChezToi(false);
      ouvrir(voisinId);
    },
    [ouvrir],
  );

  const onEnvoyer = useCallback(
    async (texte: string) => {
      const r = await envoyer(texte);
      // Un mot à quelqu'un qui se repose se dépose devant sa porte : on referme et on continue.
      if (r.ok && voisinOuvert && !eveilOuvert) {
        const id = voisinOuvert.id;
        setMotsDeposes((s) => new Set(s).add(id));
        fermer();
        toast('Ton mot l’attendra ici pendant un mois au plus.', { tone: 'success' });
      }
      return r;
    },
    [envoyer, fermer, voisinOuvert, eveilOuvert],
  );

  const onEcarter = useCallback(async () => {
    if (!voisinOuvert) return { ok: false as const, phrase: '' };
    const pseudo = voisinOuvert.pseudo;
    const r = await ecarter(voisinOuvert.id);
    if (r.ok) toast(`Tu ne croiseras plus ${pseudo} au Passage.`, { tone: 'info' });
    return r;
  }, [ecarter, voisinOuvert]);

  const auteurs = useMemo(() => voisins.filter((v) => p.motEnAttente(v)), [voisins, p]);

  if (p.etat === 'chargement' || p.moi?.parcours) {
    return (
      <SiteShell className="py-12 text-center">
        <p className="text-muted" role="status">Le Passage s’ouvre…</p>
      </SiteShell>
    );
  }

  if (p.etat === 'exclu' || p.etat === 'erreur' || !p.moi) {
    return (
      <SiteShell className="py-12 text-center">
        <p className="mx-auto max-w-prose text-muted" role="status">
          {p.etat === 'exclu'
            ? 'Ton accès au Passage est suspendu pour le moment. Tu peux toujours écrire à l’équipe depuis les paramètres.'
            : 'Le Passage n’a pas pu s’ouvrir. Vérifie ta connexion, puis recharge la page.'}
        </p>
      </SiteShell>
    );
  }

  const panneau = voisinOuvert && rencontre ? (
    <PassageRencontre
      key={voisinOuvert.id}
      voisin={voisinOuvert}
      eveil={eveilOuvert}
      rencontre={rencontre}
      onFermer={fermer}
      onEnvoyer={onEnvoyer}
      onSignaler={p.signaler}
      onEcarter={onEcarter}
      onPouce={p.donnerPouce}
    />
  ) : chezToi ? (
    <PassageChezToi
      moiAvatar={p.moi.avatar}
      auteurs={auteurs}
      motHorsRue={p.motHorsRue}
      onLire={onOuvrir}
      onAtelier={() => {
        setChezToi(false);
        setAtelier(true);
      }}
      onFermer={() => setChezToi(false)}
    />
  ) : null;

  return (
    <SiteShell className="pb-24 pt-3 md:pb-10 md:pt-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-1 pb-2.5">
        <h1 className="whitespace-nowrap font-head text-[26px] font-bold leading-tight text-coral md:text-[30px]">Le Passage</h1>
        <p className="text-[15px] text-muted">Pas de photo ici : on se parle d’abord.</p>
      </div>

      {p.moi.candidat && (
        <Suspense fallback={null}>
          <PassageAccueilCandidat />
        </Suspense>
      )}

      <PassageScene
        ciel={ciel}
        moiAvatar={p.moi.avatar}
        voisins={voisins}
        eveilles={eveilles}
        motEnAttente={p.motEnAttente}
        motsDeposes={motsDeposes}
        boiteLevee={p.boiteLevee}
        voisinOuvert={voisinOuvert?.id ?? null}
        panneauOuvert={panneau !== null}
        onOuvrir={onOuvrir}
        onBoite={() => {
          fermer();
          setChezToi(true);
        }}
        onAtelier={() => setAtelier(true)}
        panneau={panneau}
      />

      <p id="passage-aide" className="mx-1 mt-3 max-w-[70ch] text-sm text-muted">{LEGENDE_PASSAGE}</p>

      {atelier && (
        <BottomSheet titre="Ton avatar" largeur="large" onClose={() => setAtelier(false)}>
          <AvatarAtelier
            config={p.moi.avatar}
            phrase={p.moi.phrase}
            onEnregistre={({ avatar, phrase }) => {
              p.majMoi(avatar, phrase);
              setAtelier(false);
              toast('Ton avatar est enregistré. C’est lui qu’on croise désormais au Passage.', { tone: 'success' });
            }}
          />
        </BottomSheet>
      )}
    </SiteShell>
  );
}
