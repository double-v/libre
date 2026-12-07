import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import type { Prisma } from '@/generated/client/client';
import { authOptions } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { gardeFeature } from '@/lib/features-server';
import { rateLimit, limits } from '@/lib/rate-limit';
import { checkContent } from '@/lib/moderation/mots-bannis';
import { contientUnContact } from '@/lib/contact';
import { VERSION_CATALOGUE } from '@/lib/passage/avatar/catalogue';
import { validerAvatar } from '@/lib/passage/avatar/valider';

/** La phrase de rue tient en 80 caractères (colonne `avatars.phrase`). */
export const PHRASE_MAX = 80;

/** Les seules clés du corps. Un champ en trop est une config forgée. */
const CLES_CORPS = new Set(['config', 'phrase']);

const avatarInvalide = () => NextResponse.json({ error: 'avatar_invalide' }, { status: 400 });
const phraseRefusee = () => NextResponse.json({ error: 'phrase_refusee' }, { status: 400 });

/**
 * La phrase normalisée : `undefined` si le corps n'en dit rien (on garde
 * l'ancienne), `null` pour l'effacer, la chaîne sinon. `false` si elle est
 * refusée. Le refus ne dit pas pourquoi : le motif apprendrait à contourner
 * le filtre.
 */
async function lirePhrase(corps: Record<string, unknown>): Promise<string | null | undefined | false> {
  if (!('phrase' in corps)) return undefined;
  const brute = corps.phrase;
  if (brute === null) return null;
  if (typeof brute !== 'string') return false;
  const phrase = brute.trim();
  if (phrase.length === 0) return null;
  if (phrase.length > PHRASE_MAX) return false;
  if (contientUnContact(phrase, 'texte')) return false;
  const moderation = await checkContent(phrase);
  if (!moderation.allowed) return false;
  // Sévérité `censor` : la phrase est gardée, l'expression masquée.
  return moderation.censored;
}

/**
 * PUT /api/passage/avatar — enregistrer son avatar et sa phrase de rue
 * (spec 014, US2, FR-010, FR-015).
 *
 * Ordre voulu : la garde de la fonctionnalité, la session, le plafond (avant
 * de lire le corps), puis la liste blanche stricte de la config, puis la
 * phrase, et seulement ensuite l'écriture. Rien n'est écrit tant que tout
 * n'est pas valide : un refus laisse l'avatar enregistré tel quel. On écrit
 * la config **rendue par le validateur**, jamais l'objet reçu, avec la
 * version du catalogue qui donne le sens de ses index.
 *
 * Ouverte aux candidats (`passage/**` dans `OUVERTES_AUX_CANDIDATS`) :
 * composer son avatar est leur premier geste dans le Passage. La réponse ne
 * renvoie que ce que le membre vient d'envoyer.
 */
export async function PUT(request: Request) {
  const refus = await gardeFeature('passage');
  if (refus) return refus;
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const moi = session.user.id;

    const l = limits.passageAvatar;
    const plafond = await rateLimit(`passageAvatar:${moi}`, l.limit, l.windowMs);
    if (!plafond.success) return NextResponse.json({ error: 'rate_limited' }, { status: 429 });

    let corps: unknown;
    try {
      corps = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
    }
    if (typeof corps !== 'object' || corps === null || Array.isArray(corps)) return avatarInvalide();
    const champs = corps as Record<string, unknown>;
    if (Object.keys(champs).some((cle) => !CLES_CORPS.has(cle))) return avatarInvalide();

    const config = validerAvatar(champs.config);
    if (!config) return avatarInvalide();

    const phrase = await lirePhrase(champs);
    if (phrase === false) return phraseRefusee();

    const json = config as unknown as Prisma.InputJsonValue;
    const enregistre = await getDb().avatar.upsert({
      where: { userId: moi },
      create: { userId: moi, config: json, version: VERSION_CATALOGUE, phrase: phrase ?? null },
      update: { config: json, version: VERSION_CATALOGUE, ...(phrase !== undefined ? { phrase } : {}) },
      select: { config: true, phrase: true },
    });

    return NextResponse.json({ avatar: enregistre.config, phrase: enregistre.phrase });
  } catch (error) {
    console.error('passage.avatar.failed', error instanceof Error ? error.message.slice(0, 80) : 'inconnu');
    return NextResponse.json({ error: 'Une erreur est survenue, veuillez réessayer' }, { status: 500 });
  }
}
