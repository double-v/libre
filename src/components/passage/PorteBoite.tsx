import { X_BOITE, X_PORTE } from '@/lib/passage/scene';

/**
 * Ta porte et ta boîte aux lettres (spec 014, US1, T035, FR-023).
 *
 * La maison étroite au début de la rue, et la boîte devant. Quand un mot
 * attend, le drapeau se lève et la boîte s'éclaire : **jamais de nombre**,
 * même règle que `NotificationDot`. Décor pur (`aria-hidden`) : c'est le
 * bouton d'action de la scène qui dit, en phrase, qu'un mot t'attend.
 */
export interface PorteBoiteProps {
  levee: boolean;
}

const HM = 260;

export default function PorteBoite({ levee }: PorteBoiteProps) {
  const porte = X_PORTE;
  return (
    <>
      <svg
        className="ps-facades"
        style={{ left: 0 }}
        width={176}
        height={HM}
        viewBox={`-4 0 180 ${HM}`}
        aria-hidden="true"
        data-testid="ta-maison"
      >
        <rect x="0" y="10" width="168" height={HM - 10} fill="var(--passage-facade-2)" />
        <rect x="158" y="10" width="10" height={HM - 10} fill="var(--passage-silhouette-loin)" />
        <rect x="-4" y="2" width="176" height="10" rx="2" fill="var(--passage-toit)" />
        {[[30, 34, true], [104, 34, false], [30, 100, false]].map(([x, y, allumee], i) => (
          <g key={i}>
            <rect x={x as number} y={y as number} width="30" height="38" rx="2.5" fill={allumee ? 'var(--passage-fenetre-allumee)' : 'var(--passage-fenetre)'} stroke="var(--passage-porte)" strokeWidth="2" />
            <path d={`M${(x as number) + 15} ${(y as number) + 1}V${(y as number) + 37}M${(x as number) + 1} ${(y as number) + 17}H${(x as number) + 29}`} stroke="var(--passage-porte)" strokeWidth="1.4" />
          </g>
        ))}
        <path d={`M${porte} ${HM} V${HM - 64} a22 22 0 0 1 44 0 V${HM} Z`} fill="var(--passage-porte)" stroke="var(--av-encre)" strokeWidth="2" strokeOpacity=".35" />
        <circle cx={porte + 36} cy={HM - 34} r="2.6" fill="var(--av-or)" />
        <path
          d={`M${porte + 22} ${HM - 78} c-4 -3 -4 -7 -1 -7.5 c1.2 -.2 1.8 .6 2 1.2 c.2 -.6 .8 -1.4 2 -1.2 c3 .5 3 4.5 -1 7.5z`}
          fill="var(--coral)"
        />
      </svg>
      <div
        className={`ps-boite${levee ? ' ps-boite-levee' : ''}`}
        style={{ left: X_BOITE - 22 }}
        aria-hidden="true"
        data-testid="ta-boite"
        data-levee={levee ? 'true' : 'false'}
      >
        <svg width="44" height="70" viewBox="0 0 44 70" overflow="visible">
          <rect x="19" y="30" width="6" height="40" rx="2" fill="var(--passage-lampe)" />
          {levee && <path d="M13 8 l2 -8 l14 2 l-2 7" fill="var(--passage-fenetre-allumee)" stroke="var(--av-encre)" strokeWidth="1.6" strokeLinejoin="round" />}
          <path d="M4 33 V16 Q4 6 15 6 H29 Q40 6 40 16 V33 Z" fill="var(--coral)" stroke="var(--av-encre)" strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M12 17 H28" stroke="var(--av-encre)" strokeWidth="2.6" strokeLinecap="round" />
          <g className="ps-drapeau">
            <rect x="38" y="4" width="3" height="22" rx="1" fill="var(--av-encre)" />
            <path d="M41 4 h10 l-3 4 l3 4 h-10z" fill="var(--av-or)" stroke="var(--av-encre)" strokeWidth="1.4" strokeLinejoin="round" />
          </g>
        </svg>
      </div>
    </>
  );
}
