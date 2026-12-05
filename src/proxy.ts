import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getToken } from 'next-auth/jwt';
import { doitEcrirePresence, jourDePresence } from '@/lib/presence';
import { getDb } from '@/lib/db';
import { compteEstAdmin, journaliserRefusBaseInjoignable } from '@/lib/admin-role';
import { getFeatures } from '@/lib/features-server';
import { refusOrigineEcriture } from '@/lib/securite/origine';
import type { Feature } from '@/lib/features';
import { pageOuverteAuxCandidats } from '@/lib/passage/acces';
import {
  PREVIEW_COOKIE_NAME,
  buildPreviewCookieHeader,
  buildPreviewClearCookieHeader,
  resolvePreviewTheme,
} from '@/lib/site-theme-preview';

// ---------------------------------------------------------------------------
// Session guard for (main)/* and (admin)/* pages.
//
// Why: NextAuth signs JWTs with NEXTAUTH_SECRET. If the secret rotates (e.g.
// after a Vercel env-var reset) OR the user is deleted from the DB, the
// cookie remains cryptographically valid in the browser but every API call
// returns 401. Non-technical users see broken screens with no recovery path.
//
// This proxy decodes the JWT, checks that the user still exists in the DB,
// and redirects to /login?error=session_expiree otherwise. The login page
// surfaces a clear message and points users back to the app after re-auth.
//
// Next.js 16 renames middleware to proxy. Runtime is Node.js by default,
// which is required for Prisma.
// ---------------------------------------------------------------------------

const PROTECTED_PREFIXES = [
  '/discover',
  '/crossings',
  '/nearby',
  '/matches',
  '/messages',
  '/passage',
  '/chat',
  '/profile',
  '/settings',
  '/verify',
  '/admin',
];

function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(p + '/'),
  );
}

// ---------------------------------------------------------------------------
// Cache court du contrôle user (issue #146).
//
// Le proxy faisait un `user.findUnique` à CHAQUE navigation protégée (~50-100ms
// de round-trip DB par page view sur Vercel serverless). On mémoïse le résultat
// par userId pendant un TTL court. Runtime Node par instance chaude → Map par
// instance, éphémère (un cold start repart de zéro : c'est correct, pas un cache
// partagé). Un ban / une suppression / un changement de rôle se propage donc en
// <= TTL — délai borné explicitement accepté par le ticket (< 30 s).
//
// Fail-safe : on ne met en cache QUE les résultats DB aboutis (y compris `null`
// = user confirmé absent). Les erreurs DB ne sont pas mises en cache et sont
// gérées dans le bloc catch : on laisse passer, sauf en zone /admin où la
// garde se ferme (#547).
const FEATURE_PAR_PAGE: readonly [string, Feature][] = [
  ['/passage', 'passage'],
  ['/crossings', 'crossings'],
];

const USER_CHECK_TTL_MS = 30_000;
// Borne mémoire : ce cache tourne dans un middleware sur CHAQUE navigation. On
// plafonne le nombre d'entrées (éviction FIFO de la plus ancienne) pour qu'une
// instance chaude vue par beaucoup d'utilisateurs distincts ne fuie pas la
// mémoire, avec éviction de la plus ancienne entrée.
const USER_CHECK_MAX_ENTRIES = 10_000;

type UserCheck = { id: string; isBanned: boolean; role: string; lastSeenAt?: Date | null; accueilAt?: Date | null } | null;

const userCheckCache = new Map<string, { value: UserCheck; expiresAt: number }>();

function getCachedUserCheck(userId: string): UserCheck | undefined {
  const entry = userCheckCache.get(userId);
  if (!entry) return undefined; // miss
  if (Date.now() >= entry.expiresAt) {
    userCheckCache.delete(userId);
    return undefined; // expiré → miss
  }
  return entry.value; // hit (peut être null = user confirmé absent)
}

function setCachedUserCheck(userId: string, value: UserCheck): void {
  // Rafraîchit la position (Map préserve l'ordre d'insertion) : on supprime
  // avant de ré-insérer pour que l'entrée redevienne la plus récente.
  userCheckCache.delete(userId);
  if (userCheckCache.size >= USER_CHECK_MAX_ENTRIES) {
    const oldest = userCheckCache.keys().next().value;
    if (oldest !== undefined) userCheckCache.delete(oldest);
  }
  userCheckCache.set(userId, { value, expiresAt: Date.now() + USER_CHECK_TTL_MS });
}

/**
 * Présence au jour près (spec 011, #498) : au plus une écriture par jour et
 * par compte. Le `where` rend l'écriture unique entre instances ; le cache
 * l'évite sur celle-ci. Une panne ne bloque jamais la navigation et ne
 * journalise aucun identifiant.
 */
async function noterPresence(user: NonNullable<UserCheck>): Promise<void> {
  const now = new Date();
  if (!doitEcrirePresence(user.lastSeenAt, now)) return;
  const jour = jourDePresence(now);
  try {
    await getDb().user.updateMany({
      where: { id: user.id, OR: [{ lastSeenAt: null }, { lastSeenAt: { lt: jour } }] },
      data: { lastSeenAt: jour, preavisInactiviteAt: null },
    });
    setCachedUserCheck(user.id, { ...user, lastSeenAt: jour });
  } catch (err) {
    console.error('presence.failed', err instanceof Error ? err.message.slice(0, 80) : 'unknown');
  }
}

/** Exposé pour les tests — vide le cache mémoire. */
export function _resetProxyUserCache(): void {
  userCheckCache.clear();
}

/**
 * Strip the ?preview=... query param from the URL the user sees on the
 * NEXT request, by redirecting to the same URL without the query. The
 * cookie survives across navigations, but the URL should not — otherwise
 * every link click on the page would re-trigger the preview handling
 * (harmless but noisy) and the user could not share a normal URL.
 */
function redirectStrippingPreview(request: NextRequest): NextResponse {
  const cleanUrl = request.nextUrl.clone();
  cleanUrl.searchParams.delete('preview');
  return NextResponse.redirect(cleanUrl, { status: 303 });
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Écritures admin (spec 012, FR-S08) : une requête qu'un site tiers fait
  // envoyer au navigateur d'un modérateur porte l'origine de ce site. Refusée
  // ici, avant toute route, pour celles d'aujourd'hui comme pour les futures.
  if (pathname === '/api/admin' || pathname.startsWith('/api/admin/')) {
    const refus = refusOrigineEcriture(request);
    if (refus) return refus;
    return NextResponse.next();
  }

  // --- Preview theme handling (admin) -----------------------------------
  // ?preview=<theme-id> sets a 24h cookie that overrides the active theme
  // for this visitor only. ?preview=reset clears it. Unknown ids are
  // silently ignored. The cookie is then read by getCurrentSiteTheme().
  // We do this BEFORE the auth gate so admins can preview on the login
  // page or any public URL too.
  const previewParam = request.nextUrl.searchParams.get('preview');
  if (previewParam === 'reset') {
    // Clear the cookie and redirect to the same URL without ?preview so
    // the page renders with the persisted theme (and the URL is shareable).
    const response = redirectStrippingPreview(request);
    response.headers.append('Set-Cookie', buildPreviewClearCookieHeader());
    return response;
  }
  if (previewParam && resolvePreviewTheme(previewParam)) {
    // Set the cookie and redirect to the same URL without ?preview so the
    // page renders with the previewed theme (and the URL is shareable).
    const response = redirectStrippingPreview(request);
    response.headers.append('Set-Cookie', buildPreviewCookieHeader(previewParam));
    return response;
  }

  // La Place est devenue le Passage (spec 014, R10) : les anciens liens et
  // les favoris mènent au Passage, connecté ou non (le Passage fera le reste).
  if (pathname === '/square' || pathname.startsWith('/square/')) {
    return NextResponse.redirect(new URL('/passage', request.url));
  }

  if (!isProtectedPath(pathname)) {
    return NextResponse.next();
  }

  // Skip the NextAuth API route itself and any /api/* — those handle their
  // own auth via getServerSession and return 401 explicitly.
  if (pathname.startsWith('/api/')) {
    return NextResponse.next();
  }

  const token = await getToken({
    req: request,
    secret: process.env.NEXTAUTH_SECRET,
    // In production (HTTPS) NextAuth uses the __Secure- prefixed cookie.
    // Auto-detect by checking the request protocol.
    secureCookie: request.nextUrl.protocol === 'https:',
  });

  if (!token?.id) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('callbackUrl', pathname);
    loginUrl.searchParams.set('error', 'session_expiree');
    const response = NextResponse.redirect(loginUrl);
    // Clear the stale session cookie so the user actually gets a fresh
    // login form instead of a redirect loop. Without this, the cookie is
    // still cryptographically valid and the login page bounces straight
    // back to the protected route, which bounces back to /login, etc.
    response.cookies.delete('next-auth.session-token');
    response.cookies.delete('__Secure-next-auth.session-token');
    return response;
  }

  const zoneAdmin = pathname === '/admin' || pathname.startsWith('/admin/');

  // Verify the user still exists. This is the actual fix: a JWT can be valid
  // cryptographically while pointing at a deleted/rotated user.
  //
  // #146: on passe d'abord par un cache court (TTL 30 s) pour éviter un
  // findUnique par navigation. Sur cache miss (ou entrée expirée) on interroge
  // la DB et on mémorise le résultat.
  try {
    const userId = token.id as string;
    // Zone admin : jamais de cache (#547). Un rôle ADMIN mis en cache juste
    // avant une rétrogradation ou une panne ouvrirait /admin jusqu'à 30 s.
    let user = zoneAdmin ? undefined : getCachedUserCheck(userId);
    // Un candidat en cache a pu être accueilli depuis : on relit la base avant
    // de le renvoyer vers le Passage. Sinon le push d'accueil (vers Découvrir)
    // mènerait jusqu'à 30 s à « section fermée ». Les candidats sont peu
    // nombreux : ce coût de lecture reste borné.
    if (user && !user.accueilAt) user = undefined;
    if (user === undefined) {
      user = await getDb().user.findUnique({
        where: { id: userId },
        // `accueilAt` (spec 014) : le sas, lu en base, jamais dans le JWT.
        select: { id: true, isBanned: true, role: true, lastSeenAt: true, accueilAt: true },
      });
      setCachedUserCheck(userId, user);
    }

    if (!user) {
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('error', 'session_expiree');
      const response = NextResponse.redirect(loginUrl);
      // Clear the stale session cookie so the user actually gets a fresh
      // login form instead of a redirect loop.
      response.cookies.delete('next-auth.session-token');
      response.cookies.delete('__Secure-next-auth.session-token');
      return response;
    }

    // Enforce ban instantly: a banned user must not be able to use the app
    // until JWT expiry (30 days). We clear the cookies and redirect.
    if (user.isBanned) {
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('error', 'account_banned');
      const response = NextResponse.redirect(loginUrl);
      response.cookies.delete('next-auth.session-token');
      response.cookies.delete('__Secure-next-auth.session-token');
      return response;
    }

    // Defense-in-depth for admin pages: /admin/* pages are rendered server-
    // side and rely on admin API calls for data, but a non-admin who guesses
    // the URL could still load the page shell (and any client-side state).
    // Redirect non-admins to / so the admin surface is never exposed, even
    // transiently. The DB role is authoritative — the JWT may be stale after
    // a role change (#155).
    if (zoneAdmin && !compteEstAdmin(user)) {
      return NextResponse.redirect(new URL('/', request.url));
    }

    await noterPresence(user);

    // Le sas du Passage (spec 014, R3) : un candidat n'ouvre que le Passage,
    // son propre profil et ses réglages. Ailleurs, il est renvoyé vers le
    // Passage, avec la section demandée pour une phrase douce, jamais une
    // erreur sèche. La zone admin suit le rôle, pas le sas. Les API se gardent
    // elles-mêmes (`exigerAccueil`) : c'est là qu'est la vraie barrière.
    if (!zoneAdmin && !user.accueilAt && !pageOuverteAuxCandidats(pathname)) {
      const url = new URL('/passage', request.url);
      url.searchParams.set('ferme', pathname.split('/')[1] ?? '');
      return NextResponse.redirect(url);
    }
  } catch (err) {
    // Zone admin : garde fermée (#547). Sans réponse de la base, le rôle réel
    // est inconnu ; le jeton peut être périmé ou volé, on ne s'y fie pas. On
    // renvoie vers / comme pour un non-admin, et on trace le motif seul.
    if (zoneAdmin) {
      journaliserRefusBaseInjoignable('proxy', err);
      return NextResponse.redirect(new URL('/', request.url));
    }
    // Ailleurs, on laisse passer : la page en aval montrera sa propre erreur,
    // et un hoquet de base ne doit pas bloquer tout le monde.
    // Log error type only — do NOT include the userId (PII in Vercel logs).
    console.error('[proxy] DB check failed:', err instanceof Error ? err.message : 'unknown error');
  }

  // Interrupteurs admin (#418) : une page dont la fonctionnalité est coupée
  // renvoie vers « en pause » — jamais une 404 ni une page vide. Les API
  // correspondantes se gardent elles-mêmes (le proxy ne voit pas /api).
  const feature = FEATURE_PAR_PAGE.find(([prefixe]) => pathname === prefixe || pathname.startsWith(prefixe + '/'))?.[1];
  if (feature) {
    const features = await getFeatures();
    if (!features[feature]) {
      const url = new URL('/en-pause', request.url);
      url.searchParams.set('f', feature);
      return NextResponse.redirect(url);
    }
  }

  return NextResponse.next();
}

export const config = {
  // Match only HTML page navigations, not assets / API / static.
  matcher: [
    '/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)',
    // Les écritures admin passent par le contrôle d'origine (FR-S08).
    '/api/admin/:path*',
  ],
};
