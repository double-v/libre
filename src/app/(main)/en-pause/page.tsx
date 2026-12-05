'use client';

import Link from 'next/link';
import SiteShell from '@/components/ui/SiteShell';
import { buttonClassName } from '@/components/ui/Button';
import { COPY_EN_PAUSE } from '@/lib/features';
import { useUnread } from '@/hooks/useUnread';

/**
 * Page d'atterrissage d'une fonctionnalité coupée (#418). Le proxy y renvoie
 * `/passage` et `/crossings` quand leur interrupteur est baissé. Une seule
 * copie, douce, sans nommer d'admin ni de raison : ce n'est pas au membre de
 * porter nos chantiers.
 *
 * Un candidat (spec 014, US7-2) n'a que le Passage : on lui dit que son
 * inscription tient toujours, et on l'envoie vers son profil, pas vers
 * Découvrir, qui le renverrait au Passage, puis ici. Le statut vient des
 * non-lus, déjà chargés par le layout ; inconnu, il vaut « membre ».
 */
export default function EnPausePage() {
  const { candidat } = useUnread();
  return (
    <SiteShell width="app">
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4 text-center">
        <h1 className="text-xl font-bold text-content">En pause</h1>
        <p className="text-sm text-muted">{candidat ? COPY_EN_PAUSE.candidat : COPY_EN_PAUSE.membre}</p>
        {candidat ? (
          <Link href="/profile" className={buttonClassName('primary')}>
            Remplir mon profil
          </Link>
        ) : (
          <Link href="/discover" className={buttonClassName('primary')}>
            Retour à Découvrir
          </Link>
        )}
      </div>
    </SiteShell>
  );
}
