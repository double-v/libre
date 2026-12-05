'use client';

import Button from '@/components/ui/Button';
import CaseTag, { type CaseTagVariant } from '@/components/ui/CaseTag';
import SeverityStripe from '@/components/ui/SeverityStripe';
import type { MembreListe, PoucesRecus, StatutMembre } from '@/lib/moderation/membres';
import type { NiveauFiabilite } from '@/lib/fraude/fiabilite';
import type { TypeCas } from '@/lib/moderation/cas';
import { duree, ilYa, vuLe } from '@/lib/moderation/temps';

export const LIBELLE_CAS: Record<TypeCas, string> = {
  report: 'Signalement',
  verif: 'Selfie',
  photo: 'Photo',
  reponse: 'Réponse',
  relecture: 'Relecture',
  indice: 'Indice',
  candidat: 'Candidat',
};

const nombre = (n: number, aucun: string, un: string, plusieurs: string) => (n === 0 ? aucun : `${n} ${n > 1 ? plusieurs : un}`);

/**
 * Les agrégats du Passage d'un candidat en une ligne courte (spec 014,
 * FR-032) : des nombres, jamais un texte de mot ni un donneur. Le total des
 * pouces est `cooptation + autres`. La répartition (cooptation, vérifiés) va
 * en étiquettes : la ligne doit tenir dans la colonne de liste, à 375 px
 * comme à côté d'une fiche.
 */
export function resumePassage(rencontres: number, mots: number, p: PoucesRecus): string {
  return [
    nombre(rencontres, 'Aucune rencontre', 'rencontre', 'rencontres'),
    nombre(mots, 'aucun mot', 'mot', 'mots'),
    nombre(p.cooptation + p.autres, 'aucun pouce', 'pouce', 'pouces'),
  ].join(' · ');
}

export type EtatAccueil = 'pret' | 'en_cours' | 'fait' | 'deja';

/** Étiquette de statut ; un compte actif n'en porte pas. */
export function StatutTag({ statut }: { statut: StatutMembre }) {
  if (statut === 'banni') return <CaseTag variant="bad">Banni</CaseTag>;
  if (statut === 'masque') return <CaseTag>Masqué</CaseTag>;
  if (statut === 'non_confirme') return <CaseTag>Non confirmé</CaseTag>;
  return null;
}

/** Étiquette de fiabilité ; un compte fiable n'en porte pas. */
export function FiabiliteTag({ niveau }: { niveau: NiveauFiabilite }) {
  if (niveau === 'douteux') return <CaseTag variant="bad">Douteux</CaseTag>;
  if (niveau === 'a_surveiller') return <CaseTag variant="warn">À surveiller</CaseTag>;
  return null;
}

/** Avatar rond : la photo principale, ou l'initiale sur fond doux. */
export function Avatar({ src, pseudo, taille = 40 }: { src: string | null; pseudo: string; taille?: 40 | 56 }) {
  const dim = taille === 56 ? 'h-14 w-14 text-lg' : 'h-10 w-10 text-sm';
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element -- proxy des photos, dérogation admin tracée
    return <img src={src} alt="" className={`${dim} shrink-0 rounded-full bg-sunken object-cover`} />;
  }
  return (
    <span aria-hidden="true" className={`${dim} grid shrink-0 place-items-center rounded-full bg-sunken font-semibold text-muted`}>
      {pseudo.trim().charAt(0).toUpperCase() || '?'}
    </span>
  );
}

/**
 * Une ligne de la liste Membres (spec 012, US3 ; DESIGN.md « Hub Membres »).
 * Les cas d'un même type se regroupent en une étiquette (« Signalement ×3 »).
 *
 * Candidat (spec 014, US3) : le geste « Accueillir » est un bouton **frère**
 * de la ligne, pas un enfant — un bouton dans un bouton n'est pas du HTML
 * valide, et le geste ne doit pas ouvrir la fiche. Une fois appliqué, la
 * ligne garde « Accueilli » ou « Déjà accueilli » jusqu'au prochain
 * chargement de la liste, pour que le modérateur voie ce qui s'est passé.
 */
export default function MembreRow({
  m,
  courant,
  onOuvrir,
  maintenant,
  accueil,
}: {
  m: MembreListe;
  courant: boolean;
  onOuvrir: (id: string) => void;
  maintenant: Date;
  /** Le geste d'accueil, quand la page le propose. */
  accueil?: { etat: EtatAccueil; onAccueillir: () => void };
}) {
  const parType = new Map<TypeCas, { n: number; variant: CaseTagVariant }>();
  for (const c of m.cas) {
    const e = parType.get(c.type);
    parType.set(c.type, { n: (e?.n ?? 0) + 1, variant: c.gravite });
  }
  const premier = m.cas[0] ?? null;
  const candidat = parType.has('candidat');
  // Dans la file des candidats (la seule où la page passe le geste), toutes
  // les lignes sont candidates : l'étiquette ne dirait rien et prendrait une ligne.
  if (accueil) parType.delete('candidat');
  const fini = accueil?.etat === 'fait' || accueil?.etat === 'deja';

  return (
    <div className={`flex items-stretch border-b border-hairline ${courant ? 'bg-sunken' : 'bg-transparent'}`}>
    <button
      type="button"
      onClick={() => onOuvrir(m.id)}
      aria-current={courant ? 'true' : undefined}
      className="grid min-h-16 min-w-0 flex-1 grid-cols-[4px_40px_minmax(0,1fr)_auto] items-center gap-2.5 py-2 pl-0 pr-3.5 text-left hover:bg-sunken/60 focus-visible:outline-none focus-visible:shadow-[inset_var(--shadow-focus)]"
    >
      <SeverityStripe gravite={premier?.gravite ?? null} />
      <Avatar src={m.avatar} pseudo={m.pseudo} />
      <span className="min-w-0">
        <span className="flex min-w-0 items-center gap-1.5 text-sm font-semibold leading-snug text-content">
          <span className="truncate">{m.pseudo}</span>
          {m.verifie && <span className="text-xs font-semibold text-green-700 dark:text-green-400" aria-label="vérifié">✓</span>}
        </span>
        <span className="block truncate text-xs leading-snug text-muted">Inscrit {ilYa(m.inscritAt, maintenant)} · {vuLe(m.vuLe, maintenant)}</span>
        {m.pouces && (
          <span className="block text-xs leading-snug text-muted">{resumePassage(m.rencontres ?? 0, m.motsEcrits ?? 0, m.pouces)}</span>
        )}
        {(parType.size > 0 || m.statut !== 'actif' || m.fiabilite !== 'fiable' || !!m.pouces?.cooptation || !!m.pouces?.verifies) && (
          <span className="mt-1 flex flex-wrap gap-1">
            {[...parType].map(([type, { n, variant }]) => (
              <CaseTag key={type} variant={variant}>{LIBELLE_CAS[type]}{n > 1 ? ` ×${n}` : ''}</CaseTag>
            ))}
            <StatutTag statut={m.statut} />
            <FiabiliteTag niveau={m.fiabilite} />
            {/* Un pouce de vérifié est mis en valeur, sans être une part à côté de la cooptation. */}
            {!!m.pouces?.cooptation && <CaseTag variant="ok">Cooptation ×{m.pouces.cooptation}</CaseTag>}
            {!!m.pouces?.verifies && <CaseTag variant="ok">Vérifiés ×{m.pouces.verifies}</CaseTag>}
          </span>
        )}
      </span>
      <span className="whitespace-nowrap text-[11px] font-medium text-muted">{premier ? duree(premier.depuis, maintenant) : ''}</span>
    </button>
    {accueil && (candidat || fini) && (
      <span className="grid shrink-0 place-items-center pr-3.5">
        {fini ? (
          <CaseTag variant="ok">{accueil.etat === 'deja' ? 'Accès déjà ouvert' : 'Accès ouvert'}</CaseTag>
        ) : (
          <Button
            pill
            size="md"
            variant="success"
            disabled={accueil.etat === 'en_cours'}
            loading={accueil.etat === 'en_cours'}
            aria-label={`Accueillir ${m.pseudo}`}
            onClick={accueil.onAccueillir}
          >
            Accueillir
          </Button>
        )}
      </span>
    )}
    </div>
  );
}
