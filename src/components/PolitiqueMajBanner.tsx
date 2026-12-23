'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useAnnonce } from '@/components/AnnonceFile';
import { DATE_INDICES_CONNEXION } from '@/lib/maj-politique';

/**
 * PolitiqueMajBanner — annonce d'une mise à jour de la politique de
 * confidentialité (§13 : modification signalée par un bandeau, 15 jours avant
 * son entrée en vigueur) et des CGU (§10).
 *
 * Information seule, sans décision à prendre : même emplacement et même DA
 * que l'avenant (#425), dans la file d'annonces (#507), après l'avenant et
 * l'invitation à la vérification. Fermée, elle ne revient plus sur cet
 * appareil (`localStorage`, clé datée : une prochaine mise à jour aura sa
 * propre clé). Elle s'éteint d'elle-même un mois après l'entrée en vigueur.
 */
export const MAJ_POLITIQUE = {
  cle: 'libre:politique-maj-2027-01',
  jusquAu: new Date('2027-02-08T00:00:00Z'),
} as const;

export const COPY_POLITIQUE_MAJ = {
  titre: 'Mise à jour',
  texte:
    `Notre politique de confidentialité et nos CGU évoluent. À partir du ${DATE_INDICES_CONNEXION}, pour repérer les faux profils, nous comparerons le pays de connexion à celui de la ville indiquée, et nous regarderons si la connexion passe par un VPN. L’accueil d’un nouveau compte peut aussi devenir automatique.`,
  lien: 'Lire la politique',
  lienCgu: 'Lire les CGU',
  fermer: 'Fermer cette annonce',
};

/** À montrer : avant la date de fin, et pas encore fermée sur cet appareil. */
function aMontrerInitial(maintenant: Date): boolean {
  if (maintenant >= MAJ_POLITIQUE.jusquAu) return false;
  try { return localStorage.getItem(MAJ_POLITIQUE.cle) !== '1'; } catch { return true; /* stockage indisponible : on montre */ }
}

// Chargé sans rendu serveur (`dynamic(…, { ssr: false })` dans le layout) :
// le stockage local se lit dès l'état initial.
export default function PolitiqueMajBanner({ maintenant }: { maintenant?: Date }) {
  const [aMontrer, setAMontrer] = useState(() => aMontrerInitial(maintenant ?? new Date()));

  function fermer() {
    try { localStorage.setItem(MAJ_POLITIQUE.cle, '1'); } catch { /* idem */ }
    setAMontrer(false);
  }

  const { visible } = useAnnonce('politique', aMontrer);
  if (!aMontrer || !visible) return null;

  return (
    <div role="region" aria-label="Mise à jour de la politique de confidentialité et des CGU" className="border-b border-coral/20 bg-sunken px-4 py-2 text-xs text-coral-dark dark:border-coral/30 dark:text-coral-light">
      <div className="mx-auto flex max-w-content flex-wrap items-center justify-center gap-x-2 gap-y-1.5 text-center">
        <span className="rounded-full bg-coral px-1.5 py-0.5 text-xs font-bold uppercase tracking-wider text-white">{COPY_POLITIQUE_MAJ.titre}</span>
        <span>
          {COPY_POLITIQUE_MAJ.texte}{' '}
          <Link href="/confidentialite" className="font-semibold underline underline-offset-2 hover:no-underline">{COPY_POLITIQUE_MAJ.lien}</Link>
          {' · '}
          <Link href="/cgu" className="font-semibold underline underline-offset-2 hover:no-underline">{COPY_POLITIQUE_MAJ.lienCgu}</Link>
        </span>
        <button
          type="button"
          onClick={fermer}
          className="inline-flex h-11 w-11 items-center justify-center rounded-full text-coral-dark/60 hover:text-coral-dark dark:text-coral-light/60 dark:hover:text-coral-light"
          aria-label={COPY_POLITIQUE_MAJ.fermer}
        >
          &times;
        </button>
      </div>
    </div>
  );
}
