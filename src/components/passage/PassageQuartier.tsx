import { memo } from 'react';
import { FORMES_TRACES, HAUTEUR_FACADES, type Arbre, type Batiment, type Lampe, type QuartierRue, type Trace } from '@/lib/passage/scene';
import { NOMS_QUARTIERS } from '@/lib/passage/copie';

/**
 * Un quartier de la rue (spec 014, US1, T034) : son trottoir, ses façades,
 * ses lampadaires, ses traces à la craie et le panneau qui le nomme.
 *
 * Décor pur : tout est `aria-hidden`, la scène dit le quartier en clair dans
 * son HUD et sa région vivante. Seules les familles `--passage-*` et `--av-*`
 * colorent le dessin, posées par le `data-ciel` de la scène.
 */
export interface PassageQuartierProps {
  quartier: QuartierRue;
  premier: boolean;
  batiments: readonly Batiment[];
  arbres: readonly Arbre[];
  lampes: readonly Lampe[];
  traces: readonly Trace[];
}

const H = HAUTEUR_FACADES;
const TEINTES = ['var(--passage-facade-1)', 'var(--passage-facade-2)', 'var(--passage-facade-3)'] as const;

function Fenetres({ b }: { b: Batiment }) {
  return (
    <>
      {b.fenetres.map((f, i) => (
        <g key={i}>
          <rect x={f.x} y={f.y} width={f.w} height={f.h} rx={2.5} fill={f.allumee ? 'var(--passage-fenetre-allumee)' : 'var(--passage-fenetre)'} stroke="var(--passage-porte)" strokeWidth={2} />
          <path d={`M${f.x + f.w / 2} ${f.y + 1}V${f.y + f.h - 1}M${f.x + 1} ${f.y + f.h * 0.45}H${f.x + f.w - 1}`} stroke="var(--passage-porte)" strokeWidth={1.4} />
        </g>
      ))}
    </>
  );
}

function Batisse({ b, debut }: { b: Batiment; debut: number }) {
  const x = b.x - debut;
  const decale = { ...b, x, fenetres: b.fenetres.map((f) => ({ ...f, x: f.x - debut })) };
  const teinte = TEINTES[b.teinte - 1];
  if (b.forme === 'maison') {
    return (
      <g>
        <path d={`M${x - 10} ${b.y}L${x + b.w / 2} ${b.y - 46}L${x + b.w + 10} ${b.y}Z`} fill="var(--passage-toit)" />
        <rect x={x} y={b.y} width={b.w} height={b.h} fill={teinte} />
        <Fenetres b={decale} />
        <rect x={b.porte.x - debut} y={H - b.porte.h} width={b.porte.w} height={b.porte.h} rx={3} fill="var(--passage-porte)" />
      </g>
    );
  }
  return (
    <g>
      <rect x={x} y={b.y} width={b.w} height={b.h} rx={b.forme === 'immeuble' ? 3 : 0} fill={teinte} />
      <rect x={x + b.w - 10} y={b.y} width={10} height={b.h} fill="var(--passage-silhouette-loin)" />
      <rect x={x - 3} y={b.y - 8} width={b.w + 6} height={10} rx={2} fill="var(--passage-toit)" />
      <Fenetres b={decale} />
      <rect x={b.porte.x - debut} y={H - b.porte.h} width={b.porte.w} height={b.porte.h} rx={b.forme === 'immeuble' ? 14 : 3} fill="var(--passage-porte)" />
    </g>
  );
}

function ArbreDessin({ a, debut }: { a: Arbre; debut: number }) {
  const x = a.x - debut;
  if (a.forme === 'sapin') {
    return (
      <g>
        <path d={`M${x - a.r} ${H - 16}L${x} ${H - 16 - a.h}L${x + a.r} ${H - 16}Z`} fill="var(--passage-silhouette-proche)" />
        <rect x={x - 3} y={H - 18} width={6} height={18} fill="var(--passage-lampe)" />
      </g>
    );
  }
  return (
    <g>
      <rect x={x - 3} y={H - a.h} width={6} height={a.h} fill="var(--passage-lampe)" />
      <circle cx={x} cy={H - a.h - a.r * 0.7} r={a.r} fill="var(--passage-silhouette-proche)" />
    </g>
  );
}

function PassageQuartierBrut({ quartier, premier, batiments, arbres, lampes, traces }: PassageQuartierProps) {
  const { debut, fin, palier } = quartier;
  const largeur = fin - debut;
  return (
    <div className="absolute inset-y-0" style={{ left: debut, width: largeur + 1 }} aria-hidden="true" data-quartier={palier}>
      <div className="ps-sol" style={{ width: largeur + 1 }}>
        <div className="ps-trottoir" />
        <div className="ps-bordure" />
        <div className="ps-chaussee" />
      </div>
      <svg className="ps-facades" width={largeur} height={H} viewBox={`0 0 ${largeur} ${H}`}>
        {batiments.map((b, i) => <Batisse key={i} b={b} debut={debut} />)}
        {arbres.map((a, i) => <ArbreDessin key={i} a={a} debut={debut} />)}
      </svg>
      {lampes.map((l, i) => (
        <div key={i} className="ps-lampe" style={{ left: l.x - debut - 20 }}>
          <svg width="40" height="190" viewBox="0 0 40 190">
            <rect x="17" y="24" width="6" height="166" rx="3" fill="var(--passage-lampe)" />
            <path d="M20 26 Q20 8 32 8" fill="none" stroke="var(--passage-lampe)" strokeWidth="5" strokeLinecap="round" />
            <path d="M24 10 h16 l-3 10 h-10 z" fill="var(--passage-lampe)" />
            <ellipse cx="32" cy="21" rx="5" ry="3" fill="var(--passage-lampe-tete)" />
            <rect x="12" y="176" width="16" height="14" rx="3" fill="var(--passage-lampe)" />
          </svg>
        </div>
      ))}
      {traces.map((t, i) => (
        <div key={i} className="ps-trace" style={{ left: t.x - debut - 26, bottom: t.bas }}>
          <svg width="52" height="32" viewBox="-26 -16 52 32">
            <path d={FORMES_TRACES[t.forme]} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" transform={`rotate(${t.rotation}) scale(1.6,1)`} />
          </svg>
        </div>
      ))}
      <div className="ps-plaque" style={{ left: premier ? 330 : 40 }}>
        <span>{NOMS_QUARTIERS[palier]}</span>
        <span />
      </div>
    </div>
  );
}

/** Le décor ne change pas pendant la visite : il ne se redessine pas à chaque pas. */
const PassageQuartier = memo(PassageQuartierBrut);
export default PassageQuartier;
