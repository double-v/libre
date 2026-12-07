'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import Avatar from '@/components/ui/Avatar';
import { MENTION_PASSAGE } from '@/lib/passage/mention';
import { MOTIFS_SIGNALEMENT } from '@/lib/passage/copie';
import type { RencontreOuverte, Resultat, VoisinScene } from '@/hooks/usePassage';

/**
 * Le panneau de rencontre (spec 014, US1, T035 ; pouce T061).
 *
 * Une feuille en bas de la scène sous 900 px, une carte à côté au-delà. On y
 * lit les mots échangés, on en laisse un (280 caractères au plus), on signale
 * ou on décide de ne plus se croiser.
 *
 * La mention FR-025 est une **ligne fixe**, affichée à chaque ouverture, et
 * rendue telle quelle depuis `MENTION_PASSAGE` : c'est la seule phrase du
 * Passage qui parle de la confidentialité des mots, et elle suit la règle de
 * purge (garde : `promesse-chiffrement.test.ts`).
 *
 * Le pouce (« Cette rencontre m'a fait du bien ») ne s'affiche que si le
 * serveur l'ouvre ; sa confirmation ne dit rien d'autre que « c'est noté » :
 * aucun nombre, et rien qui laisse deviner s'il compte pour l'accueil.
 */
export interface PassageRencontreProps {
  voisin: VoisinScene;
  eveil: boolean;
  rencontre: RencontreOuverte;
  onFermer: () => void;
  onEnvoyer: (texte: string) => Promise<Resultat>;
  onSignaler: (motif: string, description: string) => Promise<Resultat>;
  onEcarter: () => Promise<Resultat>;
  onPouce: () => Promise<Resultat>;
}

export const LONGUEUR_MAX_MOT = 280;

type Vue = 'fil' | 'signaler' | 'signale' | 'ecarter';

const bouton =
  'inline-flex min-h-11 items-center justify-center rounded-full px-4 text-[15px] font-semibold focus-visible:shadow-focus focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50';
const principal = `${bouton} bg-coral text-white hover:bg-terracotta`;
const secondaire = `${bouton} border border-hairline-strong text-content hover:border-coral`;
const discret =
  'inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-[13.5px] text-muted hover:text-coral-dark focus-visible:shadow-focus focus-visible:outline-none dark:hover:text-coral-light';

export default function PassageRencontre({ voisin, eveil, rencontre, onFermer, onEnvoyer, onSignaler, onEcarter, onPouce }: PassageRencontreProps) {
  const titreId = useId();
  const champId = useId();
  const [vue, setVue] = useState<Vue>('fil');
  const [texte, setTexte] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const [refus, setRefus] = useState<string | null>(null);
  const [motif, setMotif] = useState<string | null>(null);
  const [description, setDescription] = useState('');
  const [pouceNote, setPouceNote] = useState(false);
  const champRef = useRef<HTMLTextAreaElement>(null);
  const filRef = useRef<HTMLDivElement>(null);
  const panneauRef = useRef<HTMLDivElement>(null);

  // À l'ouverture et à chaque vue, le focus va au geste attendu.
  useEffect(() => {
    if (vue === 'fil') champRef.current?.focus({ preventScroll: true });
    else panneauRef.current?.querySelector<HTMLElement>('input, button[data-premier]')?.focus({ preventScroll: true });
  }, [vue, voisin.id]);

  useEffect(() => {
    const el = filRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [rencontre.messages.length]);

  useEffect(() => {
    const echap = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onFermer();
    };
    window.addEventListener('keydown', echap);
    return () => window.removeEventListener('keydown', echap);
  }, [onFermer]);

  const envoyer = async (e: FormEvent) => {
    e.preventDefault();
    const propre = texte.trim();
    if (!propre || envoi) {
      champRef.current?.focus();
      return;
    }
    setEnvoi(true);
    setRefus(null);
    const r = await onEnvoyer(propre);
    setEnvoi(false);
    if (r.ok) setTexte('');
    else setRefus(r.phrase);
  };

  const signaler = async () => {
    if (!motif || envoi) return;
    setEnvoi(true);
    setRefus(null);
    const r = await onSignaler(motif, description.trim());
    setEnvoi(false);
    if (r.ok) setVue('signale');
    else setRefus(r.phrase);
  };

  const ecarter = async () => {
    if (envoi) return;
    setEnvoi(true);
    setRefus(null);
    const r = await onEcarter();
    setEnvoi(false);
    if (!r.ok) setRefus(r.phrase);
  };

  const pouce = async () => {
    setRefus(null);
    const r = await onPouce();
    if (r.ok) setPouceNote(true);
    else setRefus(r.phrase);
  };

  const { pseudo } = voisin;
  const aEchange = rencontre.messages.length > 0;

  return (
    <div
      ref={panneauRef}
      role="dialog"
      aria-modal="false"
      aria-labelledby={titreId}
      data-testid="passage-rencontre"
      className="ps-panneau absolute inset-x-0 bottom-0 z-30 flex max-h-[88%] flex-col overflow-hidden rounded-t-3xl bg-surface text-content shadow-pop min-[900px]:inset-y-3 min-[900px]:left-auto min-[900px]:right-3 min-[900px]:max-h-none min-[900px]:w-[370px] min-[900px]:rounded-[22px]"
    >
      <div className="flex items-center gap-2.5 border-b border-hairline py-2 pl-3.5 pr-2">
        <span className="h-12 w-12 flex-none overflow-hidden rounded-full bg-sand" aria-hidden="true">
          <Avatar config={voisin.avatar} cadre="portrait" fige className="h-12 w-12" />
        </span>
        <div className="min-w-0 flex-1">
          <strong id={titreId} className="block truncate font-head text-[19px] leading-tight">{pseudo}</strong>
          {eveil ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-gold/25 px-2 py-1 text-xs font-medium text-coral-dark dark:text-gold">
              <i className="h-[7px] w-[7px] rounded-full bg-gold" aria-hidden="true" />Là en ce moment
            </span>
          ) : (
            <span className="inline-flex rounded-full bg-fill-subtle px-2 py-1 text-xs font-medium text-muted">Se repose</span>
          )}
        </div>
        <button type="button" onClick={onFermer} aria-label="Fermer" className="grid h-11 w-11 flex-none place-items-center rounded-xl text-muted focus-visible:shadow-focus focus-visible:outline-none">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
        </button>
      </div>

      {vue === 'fil' && (
        <>
          <div className="flex flex-wrap gap-x-0.5 border-b border-hairline px-1.5">
            <button type="button" className={discret} onClick={() => { setRefus(null); setVue('signaler'); }}>
              <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M5 21V4m0 0h11l-2 4 2 4H5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
              Signaler
            </button>
            <button type="button" className={discret} onClick={() => { setRefus(null); setVue('ecarter'); }}>
              <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M3 12s3.5-6 9-6c1.7 0 3.2.6 4.5 1.4M21 12s-3.5 6-9 6c-1.7 0-3.2-.6-4.5-1.4M4 20L20 4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
              Ne plus croiser
            </button>
          </div>

          {/* Les mots et la saisie défilent ensemble : sur une scène basse, rien ne sort du panneau. */}
          <div ref={filRef} className="flex min-h-0 flex-1 flex-col overflow-auto">
          <div className="flex flex-1 flex-col gap-2.5 p-3.5">
            {!aEchange && !rencontre.chargement && (
              <p className={`rounded-2xl px-3 py-2 text-center text-[13.5px] ${eveil ? 'bg-gold/15 text-coral-dark dark:text-gold' : 'text-muted'}`}>
                {eveil ? 'Vous êtes là en même temps. Dis bonjour, simplement.' : `${pseudo} se repose. Ton mot l’attendra ici, devant sa porte, pendant un mois au plus.`}
              </p>
            )}
            {voisin.phrase && !aEchange && <p className="text-center text-[13px] text-muted">« {voisin.phrase} »</p>}
            {rencontre.chargement && <p className="text-center text-[13.5px] text-muted" role="status">Les mots arrivent…</p>}
            {rencontre.refus && <p className="text-center text-[13.5px] text-muted" role="status">{rencontre.refus}</p>}
            {rencontre.messages.map((m) => (
              <div
                key={m.id}
                className={`max-w-[82%] whitespace-pre-wrap break-words rounded-[18px] px-3 py-2 text-[15px] leading-snug ${m.deMoi ? 'self-end rounded-br-md bg-coral text-white' : 'self-start rounded-bl-md bg-sand text-content dark:bg-fill-subtle'}`}
                data-de-moi={m.deMoi ? 'true' : 'false'}
              >
                <span className="sr-only">{m.deMoi ? 'Toi : ' : `${pseudo} : `}</span>
                {m.texte}
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-2 border-t border-hairline px-3.5 pb-3.5 pt-2.5">
            {rencontre.peutDonnerPouce && !pouceNote && (
              <button type="button" onClick={pouce} className={`${secondaire} self-center font-medium`}>
                <svg viewBox="0 0 24 24" width="18" height="18" className="mr-2 text-coral" aria-hidden="true"><path d="M7 10.5V20H4.5a1 1 0 01-1-1v-7.5a1 1 0 011-1H7zm0 0l3.6-6.3c.4-.7 1.3-1 2-.5.8.4 1.1 1.3.9 2.1L12.7 9H18a2 2 0 012 2.3l-1.1 6.6A2.5 2.5 0 0116.4 20H7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg>
                Cette rencontre m’a fait du bien
              </button>
            )}
            {pouceNote && (
              <p role="status" className="rounded-2xl bg-coral/10 px-3.5 py-2 text-center text-sm">C’est noté, merci. Ce geste reste entre toi et l’équipe.</p>
            )}
            <form onSubmit={envoyer} className="flex flex-col gap-2">
              <label htmlFor={champId} className="text-sm font-medium">{eveil ? `Ton message à ${pseudo}` : 'Ton mot'}</label>
              <textarea
                ref={champRef}
                id={champId}
                value={texte}
                onChange={(e) => setTexte(e.target.value.slice(0, LONGUEUR_MAX_MOT))}
                maxLength={LONGUEUR_MAX_MOT}
                rows={2}
                placeholder="Un mot court et gentil, sans numéro ni lien."
                aria-describedby={refus ? `${champId}-refus` : undefined}
                className="min-h-[46px] resize-none rounded-2xl border border-hairline-strong bg-surface px-3.5 py-2.5 text-base text-content placeholder:italic placeholder:text-placeholder focus-visible:border-transparent focus-visible:shadow-focus focus-visible:outline-none"
              />
              {refus && <p id={`${champId}-refus`} role="alert" className="text-sm text-error">{refus}</p>}
              <button type="submit" className={principal} disabled={envoi}>
                {eveil ? 'Envoyer' : 'Déposer mon mot'}
              </button>
            </form>
            <p className="text-center text-[12.5px] leading-snug text-muted" data-testid="mention-passage">{MENTION_PASSAGE}</p>
          </div>
          </div>
        </>
      )}

      {vue === 'signaler' && (
        <div className="flex flex-1 flex-col gap-3 overflow-auto p-3.5">
          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1 font-semibold">Que se passe-t-il avec {pseudo} ?</legend>
            {MOTIFS_SIGNALEMENT.map((m) => (
              <label key={m.value} className="flex min-h-11 items-center gap-2.5 rounded-xl border border-hairline px-3 text-[15px]">
                <input type="radio" name="motif" value={m.value} checked={motif === m.value} onChange={() => setMotif(m.value)} className="h-[18px] w-[18px] accent-coral" />
                {m.label}
              </label>
            ))}
          </fieldset>
          <label htmlFor={`${champId}-sig`} className="text-sm font-medium">Ce que tu veux ajouter (facultatif)</label>
          <textarea
            id={`${champId}-sig`}
            value={description}
            onChange={(e) => setDescription(e.target.value.slice(0, 1000))}
            rows={2}
            className="resize-none rounded-2xl border border-hairline-strong bg-surface px-3.5 py-2.5 text-base focus-visible:shadow-focus focus-visible:outline-none"
          />
          {refus && <p role="alert" className="text-sm text-error">{refus}</p>}
          <button type="button" className={principal} disabled={!motif || envoi} onClick={signaler}>Envoyer le signalement</button>
          <button type="button" className={secondaire} onClick={() => { setRefus(null); setVue('fil'); }}>Annuler</button>
          <p className="text-center text-[12.5px] text-muted">
            {rencontre.rencontreId ? `Vos derniers échanges sont joints au signalement. ${pseudo} ne saura pas que c’est toi.` : `${pseudo} ne saura pas que c’est toi.`}
          </p>
        </div>
      )}

      {vue === 'signale' && (
        <div className="flex flex-1 flex-col gap-3 overflow-auto p-3.5">
          <p role="status" className="text-center">Merci. Ton signalement est bien parti : une personne de l’équipe va le lire.</p>
          <p className="text-center text-sm text-muted">Tu peux aussi choisir de ne plus croiser {pseudo} au Passage.</p>
          {refus && <p role="alert" className="text-sm text-error">{refus}</p>}
          <button type="button" data-premier className={principal} disabled={envoi} onClick={ecarter}>Ne plus croiser {pseudo}</button>
          <button type="button" className={secondaire} onClick={onFermer}>Continuer ma promenade</button>
        </div>
      )}

      {vue === 'ecarter' && (
        <div className="flex flex-1 flex-col gap-3 overflow-auto p-3.5">
          <p className="text-center">Tu ne croiseras plus {pseudo} au Passage, et {pseudo} ne te croisera plus non plus. Personne n’en est averti.</p>
          <p className="text-center text-sm text-muted">Si quelque chose s’est mal passé, tu peux aussi le signaler à l’équipe.</p>
          {refus && <p role="alert" className="text-sm text-error">{refus}</p>}
          <button type="button" data-premier className={principal} disabled={envoi} onClick={ecarter}>Ne plus croiser {pseudo}</button>
          <button type="button" className={secondaire} onClick={() => { setRefus(null); setVue('fil'); }}>Annuler</button>
        </div>
      )}
    </div>
  );
}
