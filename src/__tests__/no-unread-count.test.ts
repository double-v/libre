/**
 * Garde de charte — aucun nombre de non-lus côté membre (#389, spec 003 FR-006).
 *
 * `PRODUCT.md` bannit « tu as 3 likes non lus » comme appât. La spec en fait un
 * invariant : la pastille dit qu'il y a du nouveau, jamais combien. Ce test
 * échoue si une surface membre se met à rendre `conversationIds.length`, un
 * `.length` de non-lus dans du JSX, ou un libellé « N non lu(s) ».
 * Les surfaces admin (`(admin)`, `components/admin`) sont hors champ : le chiffre
 * y est légitime (`CountChip`), c'est une file de travail.
 */
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOTS = ['src/app/(main)', 'src/components', 'src/hooks'];
const EXCLUDE = [/__tests__/, /src\/components\/admin\//, /\.test\.tsx?$/];

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.tsx?$/.test(entry)) out.push(full);
  }
  return out;
}

const FORBIDDEN: Array<{ re: RegExp; why: string }> = [
  { re: /conversationIds\.length\s*[^>=!]/, why: 'rend le nombre de conversations non lues' },
  { re: /\{\s*unread(?:Count|Total|s)?\s*\}/i, why: 'interpole un compteur de non-lus dans du JSX' },
  { re: /\d+\s+non[- ]lus?/i, why: 'libellé « N non lu(s) »' },
  { re: /(?:\$\{[^}]+\}|\{[^}]+\})\s+non[- ]lus?/i, why: 'libellé « N non lu(s) » avec compteur interpolé' },
  { re: /\{[^}]*\bunread[^}]*\.length\s*\}/i, why: 'interpole une longueur de non-lus dans du JSX' },
  // Spec 014 (US5, FR-034, P9) : le pouce ne se compte jamais côté membre, et
  // ses données d'admin (cooptation, sociabilité) n'y entrent pas du tout.
  { re: /\d+\s+pouces?\b/i, why: 'libellé « N pouce(s) »' },
  { re: /(?:\$\{[^}]+\}|\{[^}]+\})\s+pouces?\b/i, why: 'libellé « N pouce(s) » avec compteur interpolé' },
  { re: /\bpouces?(?:Recus|Donnes|Count|Total)\b|\{[^}]*\bpouces?[^}]*\.length\s*\}/i, why: 'rend un nombre de pouces' },
  { re: /\bcooptation\b|\bsociabilite\b/i, why: 'donnée d’admin du pouce (cooptation, sociabilité) sur une surface membre' },
];

describe('charte — aucun nombre de non-lus côté membre', () => {
  const files = ROOTS.flatMap((r) => walk(r)).filter((f) => !EXCLUDE.some((re) => re.test(f)));

  it('parcourt bien les surfaces membre', () => {
    expect(files.length).toBeGreaterThan(20);
  });

  // Une garde qui ne mord sur rien passe toujours : on vérifie qu'elle attrape
  // chaque forme interdite, et qu'elle laisse passer la présence (booléen, `> 0`).
  it('mord sur chaque forme interdite, pas sur la présence', () => {
    const violations = [
      '<span>{conversationIds.length}</span>',
      '<Badge>{unreadCount}</Badge>',
      "aria-label={`${n} non lus`}",
      '<b>3 non lu</b>',
      '<span>{unread.length}</span>',
      '<p>3 pouces reçus</p>',
      'aria-label={`${n} pouces`}',
      '<b>{poucesRecus}</b>',
      '<b>{pouces.length}</b>',
      'if (data.cooptation) {',
      'const s = sociabilite(agregats);',
    ];
    for (const v of violations) {
      expect(FORBIDDEN.some(({ re }) => re.test(v)), v).toBe(true);
    }
    const allowed = [
      'hasUnread: current.length > 0', 'if (ids.length === 0) return', '{hasUnread && <NotificationDot />}',
      '{peutDonnerPouce && <Button>Cette rencontre m’a fait du bien</Button>}', 'pouceDonne: boolean',
    ];
    for (const a of allowed) {
      expect(FORBIDDEN.some(({ re }) => re.test(a)), a).toBe(false);
    }
  });

  for (const file of files) {
    it(`${file} ne rend aucun compteur de non-lus`, () => {
      const src = readFileSync(file, 'utf8');
      for (const { re, why } of FORBIDDEN) {
        expect(src, `${file} : ${why} (${re})`).not.toMatch(re);
      }
    });
  }
});
