// Données fictives de la démonstration, construites autour du mois en cours.
import { isoJour, moisDe, decaler } from './calc.js';
export function depart(noms = { a: 'Camille', b: 'Morgane' }) {
  const auj = isoJour(), M = moisDe(auj), P = decaler(M, -1), J = Number(auj.slice(8));
  const j = (m, n) => `${m}-${String(m === M ? Math.min(n, J) : n).padStart(2, '0')}`;
  const x = (m, c, p, d, n = '') => ({ m, c, p, d, n, t: Date.parse(d) });
  const ch = (n, m, jour) => ({ v: { [P]: { n, m, j: jour, p: 'j' } } });
  return { noms, vues: {
    shared: {
      config: { settings: { '2000-01': { inc: { a: 210000, b: 190000 }, bp: 5000,
        bud: { courses: 40000, restos: 12000, transport: 10000, maison: 10000, loisirs: 10000, sante: 5000, autres: 8000 } } }, cats: {} },
      charges: { e: { loyer: ch('Loyer', 80000, 3), elec: ch('Électricité', 7999, 12), net: ch('Internet', 2999, 18), assu: ch('Assurance', 4299, 31) } },
      objectifs: { e: { vac: { n: 'Vacances', t: 120000, i: 15000, de: P, f: decaler(M, 6), c: { v1: { m: 15000, p: 'j', d: j(P, 6) } } } } },
      ['m-' + P]: { e: { q1: x(9120, 'courses', 'a', j(P, 3)), q2: x(8455, 'courses', 'b', j(P, 14)), q3: x(5600, 'restos', 'b', j(P, 20), 'Italien'), q4: x(3890, 'transport', 'a', j(P, 22), 'Essence') } },
      ['m-' + M]: { e: { c1: x(8640, 'courses', 'a', j(M, 2), 'Marché'), c2: x(6421, 'courses', 'b', j(M, 8)), c3: x(4800, 'restos', 'a', j(M, 13), 'Crêperie'),
        c4: x(6070, 'maison', 'j', j(M, 15), 'Lampe'), c5: x(5450, 'restos', 'b', j(M, 19), 'Anniversaire'), c6: x(3200, 'transport', 'a', j(M, 21), 'Train') } },
    },
    visible: {
      a: { ['m-' + P]: { e: {}, hidden: 6200 }, ['m-' + M]: { e: { v1: x(1250, 'courses', 'a', j(M, 4), 'Déjeuner') }, hidden: 4000 } },
      b: { ['m-' + P]: { e: {}, hidden: 3500 }, ['m-' + M]: { e: { v2: x(1845, 'courses', 'b', j(M, 11)) }, hidden: 5500 } },
    },
    prive: {
      a: { ['m-' + P]: { e: { p0: x(6200, 'loisirs', 'a', j(P, 9)) } }, ['m-' + M]: { e: { p1: x(4000, 'loisirs', 'a', j(M, 6), 'Concert') } } },
      b: { ['m-' + P]: { e: { p0: x(3500, 'sante', 'b', j(P, 9)) } }, ['m-' + M]: { e: { p2: x(5500, 'sante', 'b', j(M, 9), 'Ostéo') } } },
    },
  } };
}
