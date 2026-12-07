'use client';

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import Avatar, { type Pose } from './Avatar';
import Button from './Button';
import Input from './Input';
import { OPTIONS, NB_PEAU, VERSION_CATALOGUE, MAX_PINS, type AvatarConfig, type NomListe } from '@/lib/passage/avatar/catalogue';
import { validerAvatar } from '@/lib/passage/avatar/valider';
import { tirerAvatar } from '@/lib/passage/avatar/tirage';

/** La phrase de rue tient en 80 caractères (colonne `avatars.phrase`). */
const PHRASE_MAX = 80;

export interface AvatarAtelierProps {
  /** L'avatar enregistré. Une config corrompue ouvre l'atelier sur un tirage au hasard. */
  config: unknown;
  /** La phrase de rue enregistrée. */
  phrase?: string | null;
  /** Appelé après un enregistrement réussi, avec ce que le serveur a gardé. */
  onEnregistre?: (r: { avatar: AvatarConfig; phrase: string | null }) => void;
}

// ── Nuanciers : des classes écrites en entier, pour que Tailwind les voie ──

const BG_PEAU = [
  'bg-av-peau-1', 'bg-av-peau-2', 'bg-av-peau-3', 'bg-av-peau-4', 'bg-av-peau-5', 'bg-av-peau-6', 'bg-av-peau-7',
  'bg-av-peau-8', 'bg-av-peau-9', 'bg-av-peau-10', 'bg-av-peau-11', 'bg-av-peau-12', 'bg-av-peau-13', 'bg-av-peau-14',
];
const BG_CHEVEUX: Record<string, string> = {
  noir: 'bg-av-ch-noir', brun: 'bg-av-ch-brun', chatain: 'bg-av-ch-chatain', roux: 'bg-av-ch-roux', blondfonce: 'bg-av-ch-blondfonce',
  blond: 'bg-av-ch-blond', gris: 'bg-av-ch-gris', blanc: 'bg-av-ch-blanc', corail: 'bg-av-ch-corail', prune: 'bg-av-ch-prune',
  menthe: 'bg-av-ch-menthe', encre: 'bg-av-ch-encre',
};
const BG_TISSU: Record<string, string> = {
  corail: 'bg-av-t-corail', abricot: 'bg-av-t-abricot', miel: 'bg-av-t-miel', rose: 'bg-av-t-rose', sauge: 'bg-av-t-sauge',
  canard: 'bg-av-t-canard', prune: 'bg-av-t-prune', nuit: 'bg-av-t-nuit', creme: 'bg-av-t-creme', olive: 'bg-av-t-olive',
  brique: 'bg-av-t-brique', jean: 'bg-av-t-jean', anthracite: 'bg-av-t-anthracite',
};
const BG_MAQUILLAGE: Record<string, string> = {
  corail: 'bg-av-mq-corail', prune: 'bg-av-mq-prune', rose: 'bg-av-mq-rose', brique: 'bg-av-mq-brique', nude: 'bg-av-mq-nude', or: 'bg-av-mq-or',
};

const FOCUS = 'focus-visible:outline-none focus-visible:shadow-focus';
const PUCE =
  `min-h-[44px] rounded-full border px-3 text-sm transition-colors duration-[var(--motion-fast)] ${FOCUS} ` +
  'border-hairline-strong bg-surface text-content hover:border-coral ' +
  'aria-pressed:border-coral aria-pressed:bg-coral aria-pressed:text-white';
/** Les poses tiennent sur une ligne dans la colonne de 340 px : moins de marge, pas de retour. */
const PUCE_POSE = PUCE.replace('px-3', 'px-1.5 whitespace-nowrap');
const PASTILLE =
  `size-11 rounded-full border-2 border-surface ring-1 ring-hairline-strong ${FOCUS} ` +
  'aria-pressed:ring-3 aria-pressed:ring-coral';

type Onglet = 'corps' | 'allure' | 'peau' | 'cheveux' | 'visage' | 'tenue' | 'acc' | 'pins';
const ONGLETS: [Onglet, string][] = [
  ['corps', 'Corps'], ['allure', 'Allure'], ['peau', 'Peau'], ['cheveux', 'Cheveux'], ['visage', 'Visage'],
  ['tenue', 'Tenue'], ['acc', 'Accessoires'], ['pins', 'Pin’s'],
];
const POSES: [Pose, string][] = [['debout', 'Debout'], ['marche', 'En marche'], ['sommeil', 'Sur le perron']];

const MESSAGES: Record<string, string> = {
  phrase_refusee: 'Ta phrase ne peut pas être publiée. Elle ne doit contenir ni moyen de contact ni mot interdit.',
  avatar_invalide: 'Cet avatar n’a pas pu être enregistré. Recharge la page, puis réessaie.',
  rate_limited: 'Tu as beaucoup modifié ton avatar ces derniers temps. Réessaie dans une heure.',
};
const ECHEC = 'L’enregistrement n’a pas abouti. Réessaie dans un instant.';

type Etat = { t: 'repos' } | { t: 'envoi' } | { t: 'ok' } | { t: 'refus'; message: string };

/** La forme compacte du format d'échange : zéros et listes vides omis. */
function compacte(c: Record<string, unknown>): AvatarConfig {
  const out: AvatarConfig = { v: VERSION_CATALOGUE };
  for (const [cle, v] of Object.entries(c)) {
    if (cle === 'v') continue;
    if (Array.isArray(v) ? v.length > 0 : typeof v === 'number' && v !== 0) out[cle] = v as number | number[];
  }
  return out;
}

/**
 * L'atelier d'avatar du Passage (spec 014, US2, DESIGN.md § Le Passage).
 *
 * Les onglets et l'aperçu reprennent le prototype adulte : une scène de
 * trottoir avec trois poses, et trois tailles réelles. L'état est la config
 * elle-même (des index), si bien que l'aperçu dessine exactement ce qui sera
 * enregistré. Aucun libellé n'est genré et aucun préréglage n'existe. La
 * barbe, le maquillage, la jupe et les cheveux longs sont offerts à tout le
 * monde. L'enregistrement passe par `PUT /api/passage/avatar`, et chaque refus
 * se dit en phrase complète, sans détail technique.
 */
export default function AvatarAtelier({ config, phrase: phraseInitiale = null, onEnregistre }: AvatarAtelierProps) {
  const base = useId();
  const [cfg, setCfg] = useState<AvatarConfig>(() => validerAvatar(config) ?? tirerAvatar());
  const [phrase, setPhrase] = useState(phraseInitiale ?? '');
  const [onglet, setOnglet] = useState<Onglet>('corps');
  const [pose, setPose] = useState<Pose>('debout');
  const [etat, setEtat] = useState<Etat>({ t: 'repos' });
  const refsOnglets = useRef<Record<string, HTMLButtonElement | null>>({});

  const val = (cle: string) => (cfg[cle] as number | undefined) ?? 0;
  const liste = (cle: string) => (cfg[cle] as number[] | undefined) ?? [];
  const changer = (suite: Record<string, unknown>) => {
    setCfg(compacte(suite));
    setEtat({ t: 'repos' });
  };
  const choisir = (cle: string, i: number) => changer({ ...cfg, [cle]: i });
  const basculer = (cle: string, i: number, max?: number) => {
    const l = liste(cle);
    if (l.includes(i)) return changer({ ...cfg, [cle]: l.filter((x) => x !== i) });
    const suite = max !== undefined && l.length >= max ? l.slice(1) : l;
    changer({ ...cfg, [cle]: [...suite, i] });
  };

  // ── Blocs d'options ──
  const groupe = (titre: string, cle: string, nomListe: NomListe, note?: string) => (
    <Groupe titre={titre} note={note}>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={titre}>
        {OPTIONS[nomListe].map((o, i) => (
          <button key={o.id} type="button" className={PUCE} aria-pressed={val(cle) === i} onClick={() => choisir(cle, i)}>
            {o.nom}
          </button>
        ))}
      </div>
    </Groupe>
  );
  const multi = (titre: string, cle: string, nomListe: NomListe, note?: string, max?: number) => (
    <Groupe titre={titre} note={note}>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={titre}>
        {OPTIONS[nomListe].map((o, i) => (
          <button key={o.id} type="button" className={PUCE} aria-pressed={liste(cle).includes(i)} onClick={() => basculer(cle, i, max)}>
            {o.nom}
          </button>
        ))}
      </div>
    </Groupe>
  );
  const nuancier = (titre: string, cle: string, items: { nom: string; classe: string }[]) => (
    <Groupe titre={titre}>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={titre}>
        {items.map((it, i) => (
          <button key={it.nom} type="button" className={`${PASTILLE} ${it.classe}`} aria-pressed={val(cle) === i} aria-label={it.nom} title={it.nom} onClick={() => choisir(cle, i)} />
        ))}
      </div>
    </Groupe>
  );
  const tissus = (titre: string, cle: string) => nuancier(titre, cle, OPTIONS.tx.map((o) => ({ nom: o.nom, classe: BG_TISSU[o.id] })));

  let options: ReactNode = null;
  if (onglet === 'corps') options = <>
    {groupe('Silhouette', 'mo', 'mo')}
    {groupe('Taille', 'ta', 'ta')}
    {groupe('Âge', 'ag', 'ag', 'La couleur des cheveux se choisit à part : rien n’est imposé par l’âge.')}
    {groupe('Façon de se déplacer', 'mb', 'mb')}
  </>;
  if (onglet === 'allure') options = <>
    {groupe('Allure', 'al', 'al', 'C’est ta façon de te tenir quand tu es debout dans le Passage.')}
    {groupe('Dans la main', 'ob', 'ob', 'L’objet se tient d’une main libre. Il disparaît quand tes mains sont dans tes poches ou dans ton dos, et un livre se garde contre soi, bras croisés.')}
  </>;
  if (onglet === 'peau') options = <>
    {nuancier('Teinte de peau', 'pe', Array.from({ length: NB_PEAU }, (_, i) => ({ nom: OPTIONS.pe[i].nom, classe: BG_PEAU[i] })))}
    {multi('Particularités', 'pd', 'pd', 'Tu peux en choisir plusieurs.')}
  </>;
  if (onglet === 'cheveux') options = <>
    {groupe('Coiffure, texture et longueur', 'ch', 'ch')}
    {nuancier('Couleur des cheveux', 'cc', OPTIONS.cc.map((o) => ({ nom: o.nom, classe: BG_CHEVEUX[o.id] })))}
  </>;
  if (onglet === 'visage') options = <>
    <div className="rounded-xl bg-sunken px-3 py-2.5 text-sm text-content">
      Le dessin du Passage ne montre pas les visages. Tes yeux, ta bouche, ton fard à paupières, ton eye-liner et ton fard à joues
      restent enregistrés, mais ils ne se voient pas. La pilosité, le rouge à lèvres, les lunettes et les particularités de peau se voient.
    </div>
    {groupe('Yeux', 'ye', 'ye')}
    {groupe('Bouche', 'bo', 'bo')}
    {groupe('Pilosité du visage', 'pi', 'pi', 'Elle est libre pour tout le monde, comme le maquillage.')}
    {multi('Maquillage', 'mq', 'mq', 'Tu peux en choisir plusieurs.')}
    {nuancier('Couleur du maquillage', 'mc', OPTIONS.mc.map((o) => ({ nom: o.nom, classe: BG_MAQUILLAGE[o.id] })))}
  </>;
  if (onglet === 'tenue') options = <>
    {groupe('Haut', 'ha', 'ha', 'La robe remplace le bas. La salopette prend la couleur du bas.')}
    {groupe('Bas', 'ba', 'ba')}
    {tissus('Couleur du haut', 'c1')}
    {tissus('Couleur du bas', 'c2')}
    {groupe('Motif du haut', 'mf', 'mf')}
  </>;
  if (onglet === 'acc') options = <>
    {groupe('Couvre-chef', 'co', 'co')}
    {groupe('Lunettes', 'lu', 'lu')}
    {multi('Accessoires', 'ac', 'ac', 'Tu peux en choisir plusieurs.')}
    {tissus('Couleur des accessoires', 'c3')}
  </>;
  if (onglet === 'pins') options = multi('Pin’s', 'pn', 'pn', `Tu peux en choisir jusqu’à ${MAX_PINS === 3 ? 'trois' : MAX_PINS}. Ils sont purement décoratifs.`, MAX_PINS);

  // ── Onglets au clavier (motif « tabs » de l'ARIA APG) ──
  const auClavier = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const n = ONGLETS.length;
    const cible = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
    if (cible < 0) return;
    e.preventDefault();
    const id = ONGLETS[cible][0];
    setOnglet(id);
    refsOnglets.current[id]?.focus();
  };

  const enregistrer = async () => {
    setEtat({ t: 'envoi' });
    try {
      const res = await fetch('/api/passage/avatar', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config: cfg, phrase: phrase.trim() === '' ? null : phrase.trim() }),
      });
      const corps = (await res.json().catch(() => ({}))) as { error?: string; avatar?: AvatarConfig; phrase?: string | null };
      if (!res.ok) {
        setEtat({ t: 'refus', message: MESSAGES[corps.error ?? ''] ?? ECHEC });
        return;
      }
      setEtat({ t: 'ok' });
      onEnregistre?.({ avatar: corps.avatar ?? cfg, phrase: corps.phrase ?? null });
    } catch {
      setEtat({ t: 'refus', message: ECHEC });
    }
  };

  const idOnglet = (o: Onglet) => `${base}-onglet-${o}`;
  const idPanneau = `${base}-panneau`;

  return (
    <section className="rounded-card bg-surface p-3 shadow-soft sm:p-4" aria-label="Atelier d’avatar">
      <div className="grid items-start gap-4 md:grid-cols-[minmax(0,340px)_minmax(0,1fr)] xl:grid-cols-[minmax(0,440px)_minmax(0,1fr)] xl:gap-6">
        <div>
          <div
            data-testid="atelier-apercu"
            className="relative flex h-[300px] items-end justify-center overflow-hidden rounded-[20px] bg-gradient-to-b from-passage-ciel-haut via-passage-ciel-bas via-70% to-passage-horizon md:h-[360px]"
          >
            <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-11 border-t-2 border-passage-sol-joint bg-passage-sol" />
            <Avatar config={cfg} pose={pose} className="relative mb-[30px] h-[270px] w-auto overflow-visible md:h-[330px]" />
          </div>
          <div className="mt-2 flex gap-1.5" role="group" aria-label="Pose de l’aperçu">
            {POSES.map(([p, nom]) => (
              <button key={p} type="button" className={`${PUCE_POSE} flex-1`} aria-pressed={pose === p} onClick={() => setPose(p)}>
                {nom}
              </button>
            ))}
          </div>
          <div className="mt-3 flex items-end justify-around gap-2 rounded-2xl bg-fill-subtle p-2.5" aria-label="Tailles réelles" role="group">
            <figure className="m-0 flex flex-col items-center gap-1">
              <span className="block size-24 overflow-hidden rounded-full bg-blush dark:bg-sunken">
                <Avatar config={cfg} cadre="portrait" fige className="size-full" />
              </span>
              <figcaption className="text-xs text-muted">Grand portrait</figcaption>
            </figure>
            <figure className="m-0 flex flex-col items-center gap-1">
              <span className="block size-12 overflow-hidden rounded-full bg-blush dark:bg-sunken">
                <Avatar config={cfg} cadre="portrait" fige className="size-full" />
              </span>
              <figcaption className="text-xs text-muted">Petit portrait</figcaption>
            </figure>
            <figure className="m-0 flex flex-col items-center gap-1">
              <Avatar config={cfg} pose={pose} fige className="h-[147px] w-auto overflow-visible" />
              <figcaption className="text-xs text-muted">Taille dans la rue</figcaption>
            </figure>
          </div>
        </div>

        <div className="min-w-0">
          <div className="flex gap-0.5 overflow-x-auto border-b border-hairline" role="tablist" aria-label="Parties de l’avatar">
            {ONGLETS.map(([o, nom], i) => (
              <button
                key={o}
                ref={(el) => { refsOnglets.current[o] = el; }}
                id={idOnglet(o)}
                type="button"
                role="tab"
                aria-selected={onglet === o}
                aria-controls={idPanneau}
                tabIndex={onglet === o ? 0 : -1}
                onClick={() => setOnglet(o)}
                onKeyDown={(e) => auClavier(e, i)}
                className={`min-h-[44px] flex-none whitespace-nowrap rounded-t-[10px] border-b-3 px-3 text-[14.5px] font-medium ${FOCUS} ` +
                  'border-transparent text-muted hover:text-content aria-selected:border-coral aria-selected:text-content'}
              >
                {nom}
              </button>
            ))}
          </div>
          <div id={idPanneau} role="tabpanel" aria-labelledby={idOnglet(onglet)} className="flex flex-col gap-3.5 px-0.5 py-3">
            {options}
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-col gap-3">
        <Input
          label="Ta phrase de rue"
          hint="Elle est facultative et tient en 80 caractères. Elle s’affiche à côté de ton avatar."
          value={phrase}
          maxLength={PHRASE_MAX}
          onChange={(e) => { setPhrase(e.target.value); setEtat({ t: 'repos' }); }}
        />
      </div>
      {/* Au-delà de 900 px, collée en bas de la feuille qui défile (ticket 580) : sur
          un écran peu haut, « Enregistrer » reste visible quel que soit
          l'onglet. Sur mobile, elle suit le contenu, comme avant. */}
      <div className="mt-3 flex flex-col gap-2 min-[900px]:sticky min-[900px]:bottom-0 min-[900px]:z-10 min-[900px]:-mx-4 min-[900px]:border-t min-[900px]:border-hairline min-[900px]:bg-surface min-[900px]:px-4 min-[900px]:pt-3 min-[900px]:pb-1">
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="secondary" onClick={() => changer(tirerAvatar())}>Tirer un avatar au hasard</Button>
          <Button onClick={enregistrer} loading={etat.t === 'envoi'}>Enregistrer mon avatar</Button>
        </div>
        {etat.t === 'ok' && <p role="status" className="text-sm text-content">Ton avatar est enregistré.</p>}
        {etat.t === 'refus' && <p role="alert" className="text-sm text-error">{etat.message}</p>}
      </div>
    </section>
  );
}

function Groupe({ titre, note, children }: { titre: string; note?: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="mb-1.5 text-sm font-semibold text-content">{titre}</h3>
      {/* Une div, pas un <p> : la marge globale des paragraphes l'emporte sur `mb-*`. */}
      {note && <div className="-mt-0.5 mb-1.5 text-[13px] text-muted">{note}</div>}
      {children}
    </div>
  );
}
