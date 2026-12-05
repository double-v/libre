'use client';

import { useId, useMemo, type CSSProperties, type ReactElement } from 'react';
import { dessiner, traitsDe, type Cadre, type Ids, type Noeud, type Pose } from '@/lib/passage/avatar/affiche';

export type { Pose, Cadre };

export interface AvatarProps {
  /**
   * La config enregistrée (`AvatarConfig`, catalogue v2), telle que l'API la
   * renvoie. Typée `unknown` exprès : elle est revalidée ici par la même liste
   * blanche que le serveur, et une config inconnue ou corrompue donne le
   * rendu par défaut, sans erreur.
   */
  config: unknown;
  /** `perron` : assis sur sa marche, éveillé ; `sommeil` : assis, tête inclinée. */
  pose?: Pose;
  /** `pied` : en pied ; `portrait` : tête et épaules, pour 48 et 96 px. */
  cadre?: Cadre;
  /** Fige toute animation (vignettes, listes). Le mouvement réduit fige déjà tout. */
  fige?: boolean;
  /** Décalage des animations, en secondes, pour qu'une rue ne respire pas d'un seul souffle. */
  delai?: number;
  className?: string;
}

function rendre(n: Noeud, cle: number): ReactElement {
  switch (n.t) {
    case 'path':
      return (
        <path
          key={cle}
          d={n.d}
          fill={n.fill ?? 'none'}
          stroke={n.stroke}
          strokeWidth={n.sw}
          opacity={n.op}
          strokeLinecap={n.rond ? 'round' : undefined}
          strokeLinejoin={n.rond ? 'round' : undefined}
          data-part={n.part}
        />
      );
    case 'circle':
      return <circle key={cle} cx={n.cx} cy={n.cy} r={n.r} fill={n.fill} stroke={n.stroke} strokeWidth={n.sw} opacity={n.op} data-part={n.part} />;
    case 'ellipse':
      return <ellipse key={cle} cx={n.cx} cy={n.cy} rx={n.rx} ry={n.ry} fill={n.fill} data-part={n.part} />;
    case 'rect':
      return <rect key={cle} x={n.x} y={n.y} width={n.w} height={n.h} rx={n.rx} fill={n.fill} stroke={n.stroke} strokeWidth={n.sw} />;
    case 'line':
      return <line key={cle} x1={n.x1} y1={n.y1} x2={n.x2} y2={n.y2} stroke={n.stroke} strokeWidth={n.sw} opacity={n.op} />;
    case 'g': {
      // Le pivot de chaque partie animée est exprimé dans le repère du dessin.
      const style: CSSProperties | undefined = n.origine
        ? { transformBox: 'view-box', transformOrigin: `${n.origine[0]}px ${n.origine[1]}px` }
        : undefined;
      return (
        <g key={cle} className={n.cls} style={style} transform={n.transform} data-part={n.part}>
          {n.enfants.map(rendre)}
        </g>
      );
    }
  }
}

/**
 * Avatar du Passage, rendu « Affiche » (spec 014, DESIGN.md § Le Passage).
 *
 * Une silhouette adulte en aplats, sans contour ni visage : un profil de nez,
 * une ombre d'un seul côté. La posture, la coiffure et les couleurs disent qui
 * l'on est. Le dessin vient de `dessiner()` (géométrie pure) et chaque forme
 * devient un élément React : aucun `innerHTML`, et seuls des index validés
 * entrent dans le SVG. Décoratif : le nom accessible est porté par le bouton
 * ou la carte qui l'entoure.
 */
export default function Avatar({ config, pose = 'debout', cadre = 'pied', fige = false, delai = 0, className }: AvatarProps) {
  const base = useId().replace(/[^A-Za-z0-9_-]/g, '');
  const traits = useMemo(() => traitsDe(config), [config]);
  const { viewBox, noeuds } = useMemo(() => {
    const ids: Ids = { ombre: `av-ombre-${base}`, rayures: `av-rayures-${base}`, pois: `av-pois-${base}`, lueur: `av-lueur-${base}` };
    return dessiner(traits, { pose, cadre, ids });
  }, [traits, pose, cadre, base]);

  const classes = ['av', pose === 'marche' && 'av-marche', pose === 'sommeil' && 'av-sommeil', fige && 'av-fige', className].filter(Boolean).join(' ');
  const style = { '--d': `${Number.isFinite(delai) ? delai : 0}s` } as CSSProperties;

  return (
    <svg className={classes} viewBox={viewBox} xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false" data-pose={pose} style={style}>
      <defs>
        {/* L'ombre d'un seul côté, héritée de la direction Douce. */}
        <linearGradient id={`av-ombre-${base}`} x1="0" x2="1" y1="0" y2="0">
          <stop offset=".45" stopColor="var(--av-ombre)" stopOpacity="0" />
          <stop offset="1" stopColor="var(--av-ombre)" stopOpacity=".16" />
        </linearGradient>
        <pattern id={`av-rayures-${base}`} width="4" height="4" patternUnits="userSpaceOnUse">
          <rect width="4" height="1.6" fill="var(--av-motif)" />
        </pattern>
        <pattern id={`av-pois-${base}`} width="4.4" height="4.4" patternUnits="userSpaceOnUse">
          <circle cx="2.2" cy="2.2" r=".9" fill="var(--av-motif)" />
        </pattern>
        {/* La lueur de porte, transparente le jour : elle éclaire le perron et ses abords la nuit. */}
        <radialGradient id={`av-lueur-${base}`}>
          <stop offset="0" stopColor="var(--passage-perron-lueur)" />
          <stop offset="1" stopColor="var(--passage-perron-lueur)" stopOpacity="0" />
        </radialGradient>
      </defs>
      {noeuds.map(rendre)}
    </svg>
  );
}
