'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';

type Cle = 'seuilPouce' | 'quotaCooptation';
type Bornes = Record<Cle, readonly [number, number]>;

/** Défauts affichés avant la réponse ; le serveur reste seul juge des bornes. */
const BORNES_DEFAUT: Bornes = { seuilPouce: [1, 50], quotaCooptation: [0, 20] };

const CHAMPS: Array<{ cle: Cle; label: string; hint: string }> = [
  {
    cle: 'seuilPouce',
    label: 'Messages avant le pouce',
    hint: 'Nombre de messages d’une rencontre, avec au moins un de chaque côté, avant que « Cette rencontre m’a fait du bien » apparaisse.',
  },
  {
    cle: 'quotaCooptation',
    label: 'Cooptations par semaine',
    hint: 'Pouces d’un même membre qui comptent pour une candidature, sur sept jours glissants. Au-delà, le pouce est gardé mais ne compte pas.',
  },
];

/**
 * Réglages du Passage (spec 014, US5, R9) sur /admin/features : seuil du
 * pouce et quota de cooptation. La saisie est contrôlée sur place (bornes
 * reçues du serveur), puis enregistrée d'un geste ; un refus le dit et garde
 * la saisie. Le serveur journalise `SET_PASSAGE_REGLAGES`.
 */
export default function PassageReglages() {
  const [valeurs, setValeurs] = useState<Record<Cle, string> | null>(null);
  const [bornes, setBornes] = useState<Bornes>(BORNES_DEFAUT);
  const [erreurs, setErreurs] = useState<Partial<Record<Cle, string>>>({});
  const [occupe, setOccupe] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);

  useEffect(() => {
    let annule = false;
    fetch('/api/admin/passage/reglages')
      .then(async (r) => (r.ok ? ((await r.json()) as { reglages: Record<Cle, number>; bornes: Bornes }) : null))
      .catch(() => null)
      .then((d) => {
        if (annule) return;
        if (d) setBornes(d.bornes);
        const r = d?.reglages ?? { seuilPouce: 5, quotaCooptation: 3 };
        setValeurs({ seuilPouce: String(r.seuilPouce), quotaCooptation: String(r.quotaCooptation) });
      });
    return () => {
      annule = true;
    };
  }, []);

  async function enregistrer(e: FormEvent) {
    e.preventDefault();
    if (!valeurs || occupe) return;
    const nombres = {} as Record<Cle, number>;
    const fautes: Partial<Record<Cle, string>> = {};
    for (const { cle } of CHAMPS) {
      const [min, max] = bornes[cle];
      const n = Number(valeurs[cle]);
      if (valeurs[cle].trim() === '' || !Number.isInteger(n) || n < min || n > max) fautes[cle] = `Choisis un nombre entier entre ${min} et ${max}.`;
      else nombres[cle] = n;
    }
    setErreurs(fautes);
    setMessage(null);
    if (Object.keys(fautes).length > 0) return;
    setOccupe(true);
    try {
      const res = await fetch('/api/admin/passage/reglages', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(nombres),
      });
      if (!res.ok) throw new Error(String(res.status));
      setMessage({ ok: true, texte: 'Réglages enregistrés.' });
    } catch {
      setMessage({ ok: false, texte: 'Les réglages n’ont pas été enregistrés. Réessaie dans un instant.' });
    } finally {
      setOccupe(false);
    }
  }

  return (
    <section className="rounded-xl border border-hairline bg-surface p-4 sm:p-5" aria-labelledby="passage-reglages-titre">
      <h2 id="passage-reglages-titre" className="text-lg font-semibold text-content">
        Le pouce du Passage
      </h2>
      <p className="mt-1 text-sm text-muted">
        Le pouce n’est jamais une clé : il éclaire une candidature, l’accueil reste un geste de l’équipe.
      </p>
      <form className="mt-4 space-y-4" onSubmit={enregistrer} noValidate>
        {CHAMPS.map(({ cle, label, hint }) => (
          <Input
            key={cle}
            label={label}
            hint={hint}
            type="number"
            inputMode="numeric"
            min={bornes[cle][0]}
            max={bornes[cle][1]}
            step={1}
            value={valeurs?.[cle] ?? ''}
            disabled={valeurs === null}
            error={erreurs[cle]}
            onChange={(e) => setValeurs((v) => (v ? { ...v, [cle]: e.target.value } : v))}
          />
        ))}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" loading={occupe} disabled={valeurs === null}>
            Enregistrer les réglages
          </Button>
          {message &&
            (message.ok ? (
              <p className="m-0 text-sm text-muted" role="status">{message.texte}</p>
            ) : (
              <p className="m-0 text-sm text-error" role="alert">{message.texte}</p>
            ))}
        </div>
      </form>
    </section>
  );
}
