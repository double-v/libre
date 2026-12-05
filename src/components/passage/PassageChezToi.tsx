'use client';

import { useEffect, useId, useRef } from 'react';
import Avatar from '@/components/ui/Avatar';
import { MENTION_PASSAGE } from '@/lib/passage/mention';
import type { VoisinScene } from '@/hooks/usePassage';

/**
 * « Chez toi » (spec 014, US1, T035) : ce qu'on trouve en ouvrant sa porte,
 * la boîte à mots puis l'atelier de son avatar.
 *
 * La boîte liste les personnes qui t'ont laissé un mot, sans les compter.
 * Un mot dont l'auteur n'est pas dans ta rue ce jour-là (au-delà des voisins
 * servis) est dit en une phrase, sans nom : il se lira quand cette personne
 * repassera.
 */
export interface PassageChezToiProps {
  moiAvatar: unknown;
  /** Les voisins dont un mot t'attend, dans l'ordre de la rue. */
  auteurs: readonly VoisinScene[];
  /** Un mot attend, mais son auteur n'est pas dans la rue servie. */
  motHorsRue: boolean;
  onLire: (voisinId: string) => void;
  onAtelier: () => void;
  onFermer: () => void;
}

const bouton =
  'inline-flex min-h-11 items-center justify-center rounded-full px-4 text-[15px] font-semibold focus-visible:shadow-focus focus-visible:outline-none';

export default function PassageChezToi({ moiAvatar, auteurs, motHorsRue, onLire, onAtelier, onFermer }: PassageChezToiProps) {
  const titreId = useId();
  const fermerRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    fermerRef.current?.focus({ preventScroll: true });
    const echap = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onFermer();
    };
    window.addEventListener('keydown', echap);
    return () => window.removeEventListener('keydown', echap);
  }, [onFermer]);

  const vide = auteurs.length === 0 && !motHorsRue;

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-labelledby={titreId}
      data-testid="passage-chez-toi"
      className="ps-panneau absolute inset-x-0 bottom-0 z-30 flex max-h-[88%] flex-col overflow-hidden rounded-t-3xl bg-surface text-content shadow-pop min-[900px]:inset-y-3 min-[900px]:left-auto min-[900px]:right-3 min-[900px]:max-h-none min-[900px]:w-[370px] min-[900px]:rounded-[22px]"
    >
      <div className="flex items-center gap-2.5 border-b border-hairline py-2 pl-3.5 pr-2">
        <strong id={titreId} className="flex-1 font-head text-[19px] leading-tight">Chez toi</strong>
        <button ref={fermerRef} type="button" onClick={onFermer} aria-label="Fermer" className="grid h-11 w-11 flex-none place-items-center rounded-xl text-muted focus-visible:shadow-focus focus-visible:outline-none">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
        </button>
      </div>
      <div className="flex flex-1 flex-col gap-3 overflow-auto p-3.5">
        <h3 className="font-head text-lg leading-tight">Ta boîte à mots</h3>
        {vide && <p className="text-sm text-muted">Ta boîte est vide pour l’instant. Les mots qu’on te laisse arriveront ici.</p>}
        {auteurs.map((v) => (
          <div key={v.id} className="flex items-center gap-2.5 border-b border-hairline pb-3 last:border-b-0">
            <span className="h-9 w-9 flex-none overflow-hidden rounded-full bg-sand" aria-hidden="true">
              <Avatar config={v.avatar} cadre="portrait" fige className="h-9 w-9" />
            </span>
            <p className="min-w-0 flex-1 text-[15px]">{v.pseudo} t’a laissé un mot.</p>
            <button type="button" onClick={() => onLire(v.id)} className={`${bouton} bg-coral text-white hover:bg-terracotta`}>
              Lire son mot
            </button>
          </div>
        ))}
        {motHorsRue && (
          <p className="text-sm text-muted">
            Un autre mot t’attend, de quelqu’un qui n’est pas dans ta rue aujourd’hui. Tu pourras le lire quand cette personne repassera.
          </p>
        )}
        <section className="mt-1 flex items-center gap-3 rounded-[18px] bg-fill-subtle p-3" aria-labelledby={`${titreId}-av`}>
          <span className="h-[76px] w-[76px] flex-none overflow-hidden rounded-[18px] bg-sand" aria-hidden="true">
            <Avatar config={moiAvatar} cadre="portrait" fige className="h-[76px] w-[76px]" />
          </span>
          <div>
            <h3 id={`${titreId}-av`} className="font-head text-lg leading-tight">Ton avatar</h3>
            <p className="mb-2 text-[13.5px] text-muted">C’est lui qu’on croise au Passage, avant toute photo. Tu peux le composer quand tu veux.</p>
            <button type="button" onClick={onAtelier} className={`${bouton} bg-coral text-white hover:bg-terracotta`}>
              Ouvrir l’atelier
            </button>
          </div>
        </section>
        <p className="text-center text-[12.5px] leading-snug text-muted">{MENTION_PASSAGE}</p>
      </div>
    </div>
  );
}
