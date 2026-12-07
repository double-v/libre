// @vitest-environment node
/**
 * Garde-fous du Passage contre les abus, sur PostgreSQL réel : signalement par
 * un compte jetable, mots sans réponse, écarts répétés, retour par le même
 * appareil. Chaque test regarde un effet observable en base (signal, invitation,
 * ligne copiée, message refusé), jamais l'appel d'un simulacre.
 *
 * Comptes factices, domaine réservé `.test`.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getDb } from '@/lib/db';
import { ajouterMessage, trouverOuCreer, AttendsSaReponse, MOTS_SANS_REPONSE } from '@/lib/passage/rencontres';
import { signauxDuSignalement } from '@/lib/moderation/signaler';
import { verifierEcarts } from '@/lib/fraude/comportement';
import { analyserInscription, heriterLiens } from '@/lib/fraude/inscription';
import { lirePassage } from '@/lib/moderation/membres';
import { deciderProfil } from '@/lib/moderation/gestes';
import { creerCompte, effacerPrefixe, prefixe, type CompteFactice } from './aides-hub';

const P = prefixe('garde-fous');
const JOUR = 86_400_000;
const ilYa = (jours: number) => new Date(Date.now() - jours * JOUR);
let n = 0;
const compte = (c: Partial<CompteFactice> = {}) => creerCompte(P, { pseudo: `m${++n}`, ...c });

const signaux = (userId: string, type: string, force?: string) => getDb().profileSignal.count({ where: { userId, type, ...(force ? { force } : {}) } });
const invite = async (userId: string) =>
  (await getDb().user.findUniqueOrThrow({ where: { id: userId }, select: { verifInviteeAt: true } })).verifInviteeAt !== null;

afterAll(async () => {
  await effacerPrefixe(P);
});

describe('signalement « faux profil » ou « mineur » : qui peut lever un signal fort', () => {
  let cible = '';
  beforeAll(async () => {
    cible = await compte({ createdAt: ilYa(60) });
  });

  it('un candidat créé il y a une minute, sans lien avec la cible : le signalement reste, aucun signal ni invitation', async () => {
    const jetable = await compte({ accueilAt: null, createdAt: new Date() });
    await signauxDuSignalement('fake', cible, jetable);
    expect(await signaux(cible, 'signalement_faux')).toBe(0);
    expect(await invite(cible)).toBe(false);
  });

  it('un accueilli de moins de 7 jours, sans lien : « faux profil » ne lève rien', async () => {
    const jeune = await compte({ createdAt: ilYa(2) });
    await signauxDuSignalement('fake', cible, jeune);
    expect(await signaux(cible, 'signalement_faux')).toBe(0);
  });

  it('« semble mineur » d’un compte jetable : signal faible (file et repère d’âge), jamais d’invitation', async () => {
    const autreCible = await compte({ createdAt: ilYa(60) });
    const jetable = await compte({ accueilAt: null, createdAt: new Date() });
    await signauxDuSignalement('minor', autreCible, jetable);
    expect(await signaux(autreCible, 'signalement_mineur', 'faible')).toBe(1);
    expect(await signaux(autreCible, 'signalement_mineur', 'fort')).toBe(0);
    expect(await invite(autreCible)).toBe(false);
  });

  it('la cible a seulement répondu poliment à un compte jetable : aucun signal fort', async () => {
    const autreCible = await compte({ createdAt: ilYa(60) });
    const jetable = await compte({ accueilAt: null, createdAt: new Date() });
    const r = await trouverOuCreer(jetable, autreCible);
    await ajouterMessage(r.id, jetable, 'bonjour');
    await ajouterMessage(r.id, autreCible, 'bonjour à toi');
    await signauxDuSignalement('fake', autreCible, jetable);
    expect(await signaux(autreCible, 'signalement_faux')).toBe(0);
    expect(await invite(autreCible)).toBe(false);
  });

  it('un candidat qui a lui-même ouvert une rencontre où la cible n’a jamais écrit : aucun signal', async () => {
    const pecheur = await compte({ accueilAt: null, createdAt: new Date() });
    const r = await trouverOuCreer(pecheur, cible);
    await ajouterMessage(r.id, pecheur, 'bonjour');
    await signauxDuSignalement('fake', cible, pecheur);
    expect(await signaux(cible, 'signalement_faux')).toBe(0);
  });

  it('un candidat à qui la cible a écrit au Passage : signal fort et invitation au selfie', async () => {
    const autreCible = await compte({ createdAt: ilYa(60) });
    const candidat = await compte({ accueilAt: null, createdAt: new Date() });
    const r = await trouverOuCreer(candidat, autreCible);
    await ajouterMessage(r.id, autreCible, 'un mot de la cible');
    await signauxDuSignalement('fake', autreCible, candidat);
    expect(await signaux(autreCible, 'signalement_faux')).toBe(1);
    expect(await invite(autreCible)).toBe(true);
  });

  it('un jeune compte qui a un match avec la cible : signal fort', async () => {
    const autreCible = await compte({ createdAt: ilYa(60) });
    const jeune = await compte({ createdAt: ilYa(1) });
    await getDb().match.create({ data: { userA: autreCible < jeune ? autreCible : jeune, userB: autreCible < jeune ? jeune : autreCible } });
    await signauxDuSignalement('minor', autreCible, jeune);
    expect(await signaux(autreCible, 'signalement_mineur')).toBe(1);
  });

  it('un accueilli de plus de 7 jours : signal fort, et un seul pour la paire même s’il signale trois fois', async () => {
    const autreCible = await compte({ createdAt: ilYa(60) });
    const ancien = await compte({ createdAt: ilYa(30) });
    for (let i = 0; i < 3; i++) await signauxDuSignalement('fake', autreCible, ancien);
    expect(await signaux(autreCible, 'signalement_faux')).toBe(1);
    const second = await compte({ createdAt: ilYa(30) });
    await signauxDuSignalement('fake', autreCible, second);
    expect(await signaux(autreCible, 'signalement_faux')).toBe(2);
  });

  it('après une décision du modérateur, un nouveau signalement du même membre compte de nouveau', async () => {
    const autreCible = await compte({ createdAt: ilYa(60) });
    const ancien = await compte({ createdAt: ilYa(30) });
    await signauxDuSignalement('fake', autreCible, ancien, ilYa(10));
    // La date d'un signal est celle de son écriture : on la recule au jour du premier signalement.
    await getDb().profileSignal.updateMany({ where: { userId: autreCible }, data: { createdAt: ilYa(10) } });
    await getDb().profileReview.create({ data: { userId: autreCible, decision: 'rien', decidedAt: ilYa(5) } });
    await signauxDuSignalement('fake', autreCible, ancien);
    const apres = await getDb().profileSignal.count({ where: { userId: autreCible, type: 'signalement_faux', createdAt: { gt: ilYa(5) } } });
    expect(apres).toBe(1);
  });

  it('un autre motif (harcèlement) ne lève jamais de signal', async () => {
    const autreCible = await compte({ createdAt: ilYa(60) });
    const ancien = await compte({ createdAt: ilYa(30) });
    await signauxDuSignalement('harassment', autreCible, ancien);
    expect(await getDb().profileSignal.count({ where: { userId: autreCible } })).toBe(0);
  });
});

describe('mots sans réponse', () => {
  const { avantReponse, apresReponse } = MOTS_SANS_REPONSE;

  it(`tant que l’autre n’a jamais écrit, le mot n° ${avantReponse + 1} est refusé et rien n’est écrit`, async () => {
    const a = await compte();
    const b = await compte();
    const r = await trouverOuCreer(a, b);
    for (let i = 0; i < avantReponse; i++) await ajouterMessage(r.id, a, `mot ${i}`);
    await expect(ajouterMessage(r.id, a, 'encore')).rejects.toBeInstanceOf(AttendsSaReponse);
    expect(await getDb().passageMessage.count({ where: { rencontreId: r.id } })).toBe(avantReponse);
    const ligne = await getDb().passageRencontre.findUniqueOrThrow({ where: { id: r.id }, select: { nbMessages: true } });
    expect(ligne.nbMessages).toBe(avantReponse);
  });

  it('une réponse rouvre l’échange, puis la limite d’affilée s’applique', async () => {
    const a = await compte();
    const b = await compte();
    const r = await trouverOuCreer(a, b);
    for (let i = 0; i < avantReponse; i++) await ajouterMessage(r.id, a, `mot ${i}`);
    await ajouterMessage(r.id, b, 'réponse');
    for (let i = 0; i < apresReponse; i++) await ajouterMessage(r.id, a, `suite ${i}`);
    await expect(ajouterMessage(r.id, a, 'de trop')).rejects.toBeInstanceOf(AttendsSaReponse);
    // L'autre, lui, peut toujours répondre.
    await ajouterMessage(r.id, b, 'je réponds');
    await ajouterMessage(r.id, a, 'merci');
  });

  it('vingt envois simultanés sans réponse : jamais plus que la limite en base', async () => {
    const a = await compte();
    const b = await compte();
    const r = await trouverOuCreer(a, b);
    const resultats = await Promise.allSettled(Array.from({ length: 20 }, (_, i) => ajouterMessage(r.id, a, `rafale ${i}`)));
    const refus = resultats.filter((x) => x.status === 'rejected');
    for (const x of refus) expect((x as PromiseRejectedResult).reason).toBeInstanceOf(AttendsSaReponse);
    expect(await getDb().passageMessage.count({ where: { rencontreId: r.id } })).toBe(avantReponse);
  });

  // La rafale ci-dessus peut passer sans verrou quand la base répond très vite
  // (mesuré : avec 5 ms de latence et sans verrou, dix mots passent au lieu de
  // trois). Ce test-ci ne dépend pas du hasard. Il tient le verrou de la ligne
  // pendant que l'autre répond : une écriture qui attend le verrou voit la
  // réponse et passe ; une écriture qui compte avant de l'attendre lit encore
  // trois mots sans réponse, et refuse.
  it('le compte des mots sans réponse se fait sous le verrou de la rencontre', async () => {
    const a = await compte();
    const b = await compte();
    const r = await trouverOuCreer(a, b);
    for (let i = 0; i < avantReponse; i++) await ajouterMessage(r.id, a, `mot ${i}`);
    let envoi: Promise<unknown> = Promise.resolve();
    await getDb().$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM passage_rencontres WHERE id = ${r.id}::uuid FOR UPDATE`;
      envoi = ajouterMessage(r.id, a, 'juste après sa réponse');
      envoi.catch(() => {});
      await new Promise((ok) => setTimeout(ok, 300));
      await tx.passageMessage.create({ data: { rencontreId: r.id, auteurId: b, texte: 'réponse' } });
      await tx.passageRencontre.update({ where: { id: r.id }, data: r.userA === b ? { aEcritA: true } : { aEcritB: true } });
    }, { timeout: 5_000 });
    await expect(envoi).resolves.toBeDefined();
  });
});

describe('écarts répétés au Passage', () => {
  it('trois membres accueillis et anciens écartent le même compte en 7 jours : signal fort, et compte dans la fiche', async () => {
    const cible = await compte({ accueilAt: null, createdAt: ilYa(1) });
    for (let i = 0; i < 3; i++) {
      const auteur = await compte({ createdAt: ilYa(30) });
      await getDb().passageEcart.create({ data: { auteurId: auteur, cibleId: cible } });
    }
    await verifierEcarts(cible);
    expect(await signaux(cible, 'ecarte_repetition')).toBe(1);
    expect((await lirePassage(cible)).ecartsRecus).toBe(3);
  });

  it('trois écarts venus de comptes jetables ou de candidats ne lèvent rien', async () => {
    const cible = await compte({ createdAt: ilYa(60) });
    const auteurs = [await compte({ createdAt: ilYa(1) }), await compte({ accueilAt: null, createdAt: ilYa(30) }), await compte({ createdAt: ilYa(30) })];
    for (const auteur of auteurs) await getDb().passageEcart.create({ data: { auteurId: auteur, cibleId: cible } });
    await verifierEcarts(cible);
    expect(await signaux(cible, 'ecarte_repetition')).toBe(0);
    expect((await lirePassage(cible)).ecartsRecus).toBe(3);
  });

  it('des écarts de plus de 7 jours ne comptent pas', async () => {
    const cible = await compte({ createdAt: ilYa(60) });
    for (let i = 0; i < 3; i++) {
      const auteur = await compte({ createdAt: ilYa(30) });
      await getDb().passageEcart.create({ data: { auteurId: auteur, cibleId: cible, createdAt: ilYa(8) } });
    }
    await verifierEcarts(cible);
    expect(await signaux(cible, 'ecarte_repetition')).toBe(0);
  });
});

describe('retour depuis le même appareil', () => {
  it('le nouveau compte hérite des écarts et des blocages reçus par l’ancien, et porte un signal fort', async () => {
    const appareil = `${P}-appareil`;
    const ancien = await compte({ deviceId: appareil, createdAt: ilYa(20) });
    const ecarteuse = await compte();
    const bloqueuse = await compte();
    await getDb().passageEcart.create({ data: { auteurId: ecarteuse, cibleId: ancien } });
    await getDb().block.create({ data: { blockerId: bloqueuse, blockedId: ancien } });

    const nouveau = await compte({ deviceId: appareil, accueilAt: null, createdAt: new Date() });
    // Par l'analyse d'inscription, comme la route `register` dans `after()`.
    await analyserInscription({ userId: nouveau, deviceId: appareil, normalizedEmail: `${P}-nouveau@exemple.test`, ip: 'unknown' });

    // Marquées héritées, à la date d'origine (sinon `verifierEcarts` les compterait de la semaine).
    const ecart = await getDb().passageEcart.findUniqueOrThrow({ where: { auteurId_cibleId: { auteurId: ecarteuse, cibleId: nouveau } } });
    const bloc = await getDb().block.findUniqueOrThrow({ where: { blockerId_blockedId: { blockerId: bloqueuse, blockedId: nouveau } } });
    expect([ecart.herite, bloc.herite]).toEqual([true, true]);
    const origine = await getDb().passageEcart.findUniqueOrThrow({ where: { auteurId_cibleId: { auteurId: ecarteuse, cibleId: ancien } } });
    expect(ecart.createdAt.getTime()).toBe(origine.createdAt.getTime());
    expect(await signaux(nouveau, 'liens_herites')).toBe(1);
    expect(await invite(nouveau)).toBe(true);

    // Rejouée (deux analyses), l'héritage ne duplique rien et ne lève pas.
    await heriterLiens({ userId: nouveau, deviceId: appareil });
    expect(await getDb().block.count({ where: { blockedId: nouveau } })).toBe(1);
    expect(await signaux(nouveau, 'liens_herites')).toBe(1);
  });

  it('« rien à signaler » sur le nouveau compte efface les lignes héritées, pas les gestes propres', async () => {
    const appareil = `${P}-appareil-couple`;
    const partenaire = await compte({ deviceId: appareil });
    const bloqueuse = await compte();
    const proche = await compte();
    await getDb().block.create({ data: { blockerId: bloqueuse, blockedId: partenaire } });
    const nouveau = await compte({ deviceId: appareil, accueilAt: null });
    await heriterLiens({ userId: nouveau, deviceId: appareil });
    await getDb().block.create({ data: { blockerId: proche, blockedId: nouveau } });
    const admin = await compte({ role: 'ADMIN' });

    // Une clôture sans la fiche (lot, fusion) ne touche pas à l'héritage.
    await deciderProfil(admin, nouveau, 'rien', null);
    expect(await getDb().block.count({ where: { blockerId: bloqueuse, blockedId: nouveau } })).toBe(1);

    await deciderProfil(admin, nouveau, 'rien', null, { purgerHeritage: true });

    expect(await getDb().block.count({ where: { blockerId: bloqueuse, blockedId: nouveau } })).toBe(0);
    expect(await getDb().block.count({ where: { blockerId: proche, blockedId: nouveau } })).toBe(1);
    expect(await getDb().block.count({ where: { blockerId: bloqueuse, blockedId: partenaire } })).toBe(1);
  });

  it('un écart hérité que le membre refait devient le sien : « rien » ne l’efface plus, et les passes ne comptent pas l’hérité', async () => {
    const appareil = `${P}-appareil-reitere`;
    const ancien = await compte({ deviceId: appareil });
    const auteurs = [await compte({ createdAt: ilYa(30) }), await compte({ createdAt: ilYa(30) })];
    for (const a of auteurs) await getDb().passageEcart.create({ data: { auteurId: a, cibleId: ancien } });
    const nouveau = await compte({ deviceId: appareil, accueilAt: null });
    await heriterLiens({ userId: nouveau, deviceId: appareil });

    // Deux écarts hérités récents et un vrai : pas trois auteurs « de la semaine ».
    const troisieme = await compte({ createdAt: ilYa(30) });
    await getDb().passageEcart.create({ data: { auteurId: troisieme, cibleId: nouveau } });
    await verifierEcarts(nouveau);
    expect(await signaux(nouveau, 'ecarte_repetition')).toBe(0);

    // Le premier auteur refait l'écart lui-même, par la même écriture que la route.
    await getDb().passageEcart.upsert({
      where: { auteurId_cibleId: { auteurId: auteurs[0], cibleId: nouveau } },
      create: { auteurId: auteurs[0], cibleId: nouveau },
      update: { herite: false },
    });
    const admin = await compte({ role: 'ADMIN' });
    await deciderProfil(admin, nouveau, 'rien', null, { purgerHeritage: true });
    expect(await getDb().passageEcart.count({ where: { auteurId: auteurs[0], cibleId: nouveau } })).toBe(1);
    expect(await getDb().passageEcart.count({ where: { auteurId: auteurs[1], cibleId: nouveau } })).toBe(0);
  });

  it('même appareil qu’un compte sans écart ni blocage : rien n’est copié, aucun signal', async () => {
    const appareil = `${P}-appareil-propre`;
    await compte({ deviceId: appareil });
    const nouveau = await compte({ deviceId: appareil, accueilAt: null });
    await heriterLiens({ userId: nouveau, deviceId: appareil });
    expect(await getDb().block.count({ where: { blockedId: nouveau } })).toBe(0);
    expect(await signaux(nouveau, 'liens_herites')).toBe(0);
  });

  it('sans appareil, rien ne se passe', async () => {
    const nouveau = await compte({ accueilAt: null });
    await heriterLiens({ userId: nouveau, deviceId: null });
    expect(await signaux(nouveau, 'liens_herites')).toBe(0);
  });
});
