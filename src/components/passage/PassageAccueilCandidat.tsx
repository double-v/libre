'use client';

import { useSearchParams } from 'next/navigation';
import { ACCUEIL_CANDIDAT, phraseSectionFermee } from '@/lib/passage/copie';

/**
 * L'accueil du candidat au Passage (spec 014, US3, T046).
 *
 * Deux phrases au plus : celle qui dit qu'on commence ici, et, quand le proxy
 * vient de renvoyer depuis une section fermée (`?ferme=<section>`), celle qui
 * explique pourquoi. Jamais une erreur sèche, jamais de délai, de rang ni de
 * nombre (US3-2, US3-3). Le paramètre de l'URL ne s'affiche jamais tel quel :
 * `phraseSectionFermee` n'en tire qu'une phrase connue.
 *
 * Rendu sous `<Suspense>` par la page : `useSearchParams` l'exige. Des `div`
 * et non des `p` : la règle globale `p { margin-bottom }` n'est pas dans un
 * layer et battrait les utilitaires d'espacement.
 */
export default function PassageAccueilCandidat() {
  const ferme = phraseSectionFermee(useSearchParams().get('ferme'));
  return (
    <section
      aria-labelledby="passage-accueil-titre"
      className="mx-1 mb-3 rounded-md border border-hairline bg-sunken px-4 py-3 text-[15px] leading-relaxed text-content"
    >
      <h2 id="passage-accueil-titre" className="font-semibold">
        {ACCUEIL_CANDIDAT.titre}
      </h2>
      {ferme && (
        <div role="status" className="mt-1">
          {ferme}
        </div>
      )}
      <div className="mt-1 text-muted">{ACCUEIL_CANDIDAT.texte}</div>
    </section>
  );
}
