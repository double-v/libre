'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import OnlineIndicator from '@/components/OnlineIndicator';
import VerificationBadge from '@/components/VerificationBadge';
import { PublicTrustBadge } from '@/components/PublicTrustBadge';
import { isOnline, formatLastSeen } from '@/lib/time';
import SensitivePhoto from '@/components/ui/SensitivePhoto';
import ReportUserModal from '@/components/ui/ReportUserModal';
import IntentionLine from '@/components/IntentionLine';
import AnswerBlock from '@/components/AnswerBlock';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import type { SerializedAnswer } from '@/lib/answers';

interface PublicProfile {
  id: string;
  displayName: string;
  isVerified: boolean;
  lastActive: string;
  bio?: string | null;
  birthDate?: string | null;
  genderIdentity?: string | null;
  orientation?: string | null;
  interests?: string[];
  practices?: string[];
  photos?: string[];
  /** Clés servies floutées à ce lecteur (#330), calculées côté serveur. */
  veiledPhotos?: string[];
  relationshipType?: string[] | null;
  /** Intention voilée pour la lectrice (spec 008) : la valeur n'est pas envoyée. */
  relationshipTypeVeiled?: boolean;
  /** Réponses aux questions, déjà passées au miroir par le serveur (spec 009). */
  answers?: SerializedAnswer[];
  publicKey?: string | null;
  /** Band du user, si dispo côté API (cf. #59 — TODO enrichir /api/users/[id] ). */
  trustBand?: 'newcomer' | 'member' | 'trusted' | 'anchor' | null;
}

interface ProfileModalProps {
  userId: string;
  open: boolean;
  onClose: () => void;
  /**
   * Band de l'utilisateur qui regarde (viewer). Requis pour PublicTrustBadge
   * (logique anti-stalk). Si null, on considère l'user comme newcomer.
   */
  viewerBand?: 'newcomer' | 'member' | 'trusted' | 'anchor' | null;
  /**
   * Appelé après un blocage réussi. L'API exclut déjà les personnes bloquées,
   * mais la liste déjà chargée côté client, elle, ne le sait pas : sans ce
   * signal la carte resterait affichée jusqu'au prochain fetch (#322).
   */
  onBlocked?: (userId: string) => void;
}

function calculateAge(birthDate: string): number {
  const today = new Date();
  const birth = new Date(birthDate);
  let age = today.getFullYear() - birth.getFullYear();
  const monthDiff = today.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
    age--;
  }
  return age;
}

function Spinner() {
  return (
    <div className="flex h-48 items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-hairline-strong border-t-coral" />
    </div>
  );
}

export default function ProfileModal({ userId, open, onClose, viewerBand = null, onBlocked }: ProfileModalProps) {
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedPhoto, setSelectedPhoto] = useState(0);
  const [safetyOpen, setSafetyOpen] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  // Un seul piège à la fois : la fenêtre signaler/bloquer a le sien. Deux
  // pièges actifs se renverraient le focus à chaque Tab.
  useFocusTrap(dialogRef, open && !safetyOpen);

  // Après une réponse donnée sur la fiche (spec 009) : relire la fiche sans
  // repasser par l'état de chargement, pour que la réponse de l'autre
  // apparaisse sur place. Le serveur reste seul juge du voile.
  // La fiche affichée à cet instant : une relecture qui arrive après un
  // changement de fiche (ou une fermeture) est ignorée (revue PR #466).
  const ficheCourante = useRef<{ userId: string; open: boolean }>({ userId, open });
  useEffect(() => {
    ficheCourante.current = { userId, open };
  }, [userId, open]);

  const reloadProfile = useCallback(async () => {
    const demande = userId;
    try {
      const res = await fetch(`/api/users/${demande}`);
      if (!res.ok) return;
      const data = await res.json();
      const { userId: actuel, open: ouverte } = ficheCourante.current;
      if (ouverte && actuel === demande) setProfile(data);
    } catch {
      // La fiche reste telle quelle ; la prochaine ouverture relira tout.
    }
  }, [userId]);

  useEffect(() => {
    let cancelled = false;
    // Tout le corps (reset à la fermeture + fetch à l'ouverture) vit dans une
    // IIFE async : aucun setState synchrone dans le corps de l'effet
    // (react-hooks/set-state-in-effect, cf. #179/#193).
    void (async () => {
      if (!open) {
        setProfile(null);
        setError(null);
        setSelectedPhoto(0);
        setSafetyOpen(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/users/${userId}`);
        if (!res.ok) {
          if (res.status === 404) throw new Error('Utilisateur introuvable');
          throw new Error('Une erreur est survenue');
        }
        const data = await res.json();
        if (!cancelled) {
          setProfile(data);
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Une erreur est survenue');
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, userId]);

  // Close on Escape. Quand la modale signaler/bloquer est ouverte par-dessus,
  // Escape lui revient : les deux écoutent `document`, sans cette garde la
  // fiche se refermerait aussi et on perdrait le contexte d'un coup.
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !safetyOpen) onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose, safetyOpen]);

  // Prevent body scroll when modal is open
  useEffect(() => {
    if (open) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  const handleBackdropClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (e.target === e.currentTarget) onClose();
    },
    [onClose],
  );

  if (!open) return null;

  const online = profile ? isOnline(new Date(profile.lastActive)) : false;
  const lastSeenText = profile ? formatLastSeen(new Date(profile.lastActive)) : '';
  const age = profile?.birthDate ? calculateAge(profile.birthDate) : null;
  const photos = profile?.photos ?? [];
  const veiled = new Set(profile?.veiledPhotos ?? []);
  const mainPhoto = photos[selectedPhoto] ?? null;
  const initials = profile?.displayName?.charAt(0).toUpperCase() ?? '?';

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm"
      onClick={handleBackdropClick}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal={!safetyOpen}
        aria-label={profile ? `Fiche de ${profile.displayName}` : 'Fiche du membre'}
        className="mx-4 w-full max-w-md max-h-[85vh] overflow-y-auto rounded-2xl bg-surface shadow-xl"
      >
        {/* Close button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-black/30 text-white transition-colors hover:bg-black/50"
          aria-label="Fermer"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
            <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
          </svg>
        </button>

        {loading && <Spinner />}

        {error && (
          <div className="flex flex-col items-center justify-center px-6 py-12">
            <div className="mb-3 text-4xl">😕</div>
            <p className="text-center text-muted">{error}</p>
            <button
              type="button"
              onClick={onClose}
              className="mt-4 rounded-full bg-coral px-6 py-2 text-sm font-medium text-white transition-colors hover:bg-coral-dark"
            >
              Fermer
            </button>
          </div>
        )}

        {profile && !loading && !error && (
          <div>
            {/* Photo section — entière, jamais rognée (#456). Les photos gardent
                leur format d'origine : un cadre à hauteur fixe en `cover`
                coupait le haut et le bas d'autant plus que la fenêtre était
                large. Cadre portrait (le format courant), plafonné pour que le
                nom reste visible ; un autre format laisse des bandes `sunken`. */}
            <div className="relative aspect-[4/5] max-h-[60vh] w-full overflow-hidden rounded-t-2xl bg-sunken">
              {mainPhoto ? (
                <SensitivePhoto
                  photoKey={mainPhoto}
                  alt={profile.displayName}
                  size="fill"
                  fit="contain"
                  veiled={veiled.has(mainPhoto)}
                  className="rounded-t-2xl bg-sunken"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center rounded-t-2xl bg-gradient-to-br from-blush to-coral/20">
                  <span className="text-7xl font-bold text-coral">{initials}</span>
                </div>
              )}

              {/* Online indicator overlay */}
              <div className="absolute bottom-3 left-3 flex items-center gap-1.5 rounded-full bg-black/40 px-2.5 py-1 text-xs text-white">
                <OnlineIndicator online={online} />
                <span>{lastSeenText}</span>
              </div>
            </div>

            {/* Photo thumbnails */}
            {photos.length > 1 && (
              <div className="flex gap-2 overflow-x-auto px-4 py-2">
                {photos.map((photo, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setSelectedPhoto(i)}
                    className={`relative h-14 w-14 flex-shrink-0 overflow-hidden rounded-lg border-2 transition-colors ${
                      i === selectedPhoto
                        ? 'border-coral'
                        : 'border-transparent hover:border-hairline-strong'
                    }`}
                  >
                    {/* Vignette de 56 px : trop petite pour une cible de 44 px,
                        donc pas de bouton ici. La sélectionner affiche la
                        grande image, qui porte la révélation. */}
                    <SensitivePhoto
                      photoKey={photo}
                      alt={`Photo de ${profile.displayName} - ${i + 1}`}
                      size="fill"
                      veiled={veiled.has(photo)}
                      revealable={false}
                    />
                  </button>
                ))}
              </div>
            )}

            {/* Name, age, verified */}
            <div className="px-4 pt-3 pb-2">
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold text-content">
                  {profile.displayName}
                </h2>
                {age !== null && (
                  <span className="text-muted">{age}</span>
                )}
                <VerificationBadge isVerified={profile.isVerified} />
                <PublicTrustBadge
                  viewerBand={viewerBand}
                  targetBand={profile.trustBand ?? null}
                  size="sm"
                />
              </div>

              <IntentionLine
                relationshipType={profile.relationshipType}
                veiled={profile.relationshipTypeVeiled}
              />
            </div>

            {/* Bio */}
            {profile.bio && (
              <div className="px-4 pb-3">
                <p className="whitespace-pre-line text-sm text-muted">
                  {profile.bio}
                </p>
              </div>
            )}

            {/* Réponses aux questions, en miroir (spec 009) */}
            {profile.answers && profile.answers.length > 0 && (
              <div className="px-4 pb-4">
                <AnswerBlock answers={profile.answers} onAnswered={() => void reloadProfile()} />
              </div>
            )}

            {/* Tags */}
            <div className="px-4 pb-6">
              {profile.genderIdentity && (
                <div className="mb-3">
                  <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted">
                    Genre
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    <span className="inline-block rounded-full bg-blue-100 px-3 py-1 text-xs font-medium text-blue-800 dark:bg-blue-900/40 dark:text-blue-300">
                      {/* La valeur stockée est en bas de casse (« femme ») :
                          la fiche la montre capitalisée, comme partout. */}
                      {profile.genderIdentity.charAt(0).toUpperCase() + profile.genderIdentity.slice(1)}
                    </span>
                  </div>
                </div>
              )}

              {profile.orientation && profile.orientation.length > 0 && (
                <div className="mb-3">
                  <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted">
                    Orientation
                  </h3>
                  {/* Tableau (String[]) : rendu joint, un tag par valeur —
                      un `.map` rend séparé, un seul span le collerait. */}
                  <div className="flex flex-wrap gap-1.5">
                    {Array.isArray(profile.orientation) ? profile.orientation.map((o) => (
                      <span key={o} className="inline-block rounded-full bg-pink-100 px-3 py-1 text-xs font-medium text-pink-800 dark:bg-pink-900/40 dark:text-pink-300">
                        {/* Même règle que le genre juste au-dessus : la
                            valeur stockée en bas de casse, la fiche la
                            capitalise. */}
                        {o.charAt(0).toUpperCase() + o.slice(1)}
                      </span>
                    )) : (
                      <span className="inline-block rounded-full bg-pink-100 px-3 py-1 text-xs font-medium text-pink-800 dark:bg-pink-900/40 dark:text-pink-300">
                        {profile.orientation}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {profile.interests && profile.interests.length > 0 && (
                <div className="mb-3">
                  <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted">
                    Centres d&apos;intérêt
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {profile.interests.map((interest) => (
                      <span
                        key={interest}
                        className="inline-block rounded-full bg-fill-subtle px-3 py-1 text-xs font-medium text-muted"
                      >
                        {interest}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {profile.practices && profile.practices.length > 0 && (
                <div className="mb-3">
                  <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted">
                    Pratiques
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {profile.practices.map((practice) => (
                      <span
                        key={practice}
                        className="inline-block rounded-full bg-purple-100 px-3 py-1 text-xs font-medium text-purple-800 dark:bg-purple-900/40 dark:text-purple-300"
                      >
                        {practice}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Sécurité — discret et toujours atteignable. Ce point d'entrée
                  est le seul du produit : ProfileModal est la fiche commune à
                  Découvrir, Croisements, Messages et Chat (#322). */}
              <div className="mt-2 border-t border-hairline pt-3">
                <button
                  type="button"
                  onClick={() => setSafetyOpen(true)}
                  className="min-h-11 text-sm text-muted underline underline-offset-2 hover:text-content"
                >
                  Signaler ou bloquer
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {safetyOpen && profile && (
        <ReportUserModal
          userId={profile.id}
          displayName={profile.displayName}
          onClose={() => setSafetyOpen(false)}
          onBlocked={() => {
            onBlocked?.(profile.id);
            onClose();
          }}
        />
      )}
    </div>
  );
}