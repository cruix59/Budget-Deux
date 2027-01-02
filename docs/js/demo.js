// Données fictives de la démonstration, construites autour du mois en cours.
import { isoJour, moisDe, decaler } from './calc.js';
export function depart(noms = { a: 'Camille', b: 'Morgane' }) {
  const auj = isoJour(), M = moisDe(auj), P = decaler(M, -1), D = decaler(M, -5), J = Number(auj.slice(8));
  // En début de mois, les dépenses du mois se répartissent entre le 1er et aujourd'hui.
  const j = (m, n) => `${m}-${String(m === M && J < 21 ? Math.max(1, Math.round(n * J / 21)) : n).padStart(2, '0')}`;
  const x = (m, c, p, d, n = '') => ({ m, c, p, d, n, t: Date.parse(d) });
  const ch = (n, m, o) => ({ v: { [D]: { n, m, p: o || 'j', ...(o && { o }) } } });
  // Quatre mois plus anciens, pour que le bilan ait une histoire à raconter.
  const anciens = Object.fromEntries([[5, 12140, 9730, 18600, 14850], [4, 10420, 8260, 5400, 6000], [3, 15280, 9940, 12350, 8200], [2, 9860, 7420, 3950, 2600]].map(([n, a, b, r, t]) => {
    const m = decaler(M, -n); return ['m-' + m, { e: { h1: x(a, 'courses', 'a', j(m, 5)), h2: x(b, 'courses', 'b', j(m, 16)), h3: x(r, 'restos', 'b', j(m, 12)), h4: x(t, 'transport', 'a', j(m, 24)) } }];
  }));
  return { noms, vues: {
    shared: {
      config: { settings: { '2000-01': { inc: { a: 210000, b: 190000 }, bp: 5000,
        bud: { courses: 40000, restos: 12000, transport: 10000, maison: 10000 } } }, cats: { loisirs: { off: true }, sante: { off: true }, autres: { off: true } } },
      charges: { e: { loyer: ch('Loyer', 80000), elec: ch('Électricité', 7999), net: ch('Internet', 2999), assu: ch('Assurance', 4299), auto: ch('Crédit auto', 15000, 'a'), zik: ch('Musique', 1099, 'a'), mut: ch('Mutuelle', 3800, 'b') } },
      objectifs: { e: { vac: { n: 'Vacances', t: 120000, i: 15000, de: P, f: decaler(M, 6), c: { v1: { m: 15000, p: 'j', d: j(P, 6) } } } } },
      ...anciens,
      ['m-' + P]: { e: { q1: x(9120, 'courses', 'a', j(P, 3)), q2: x(8455, 'courses', 'b', j(P, 14)), q3: x(5600, 'restos', 'b', j(P, 20), 'Italien'), q4: x(3890, 'transport', 'a', j(P, 22), 'Essence') } },
      ['m-' + M]: { e: { c1: x(8640, 'courses', 'a', j(M, 2), 'Marché'), c2: x(6421, 'courses', 'b', j(M, 8)), c3: x(4800, 'restos', 'a', j(M, 13), 'Crêperie'),
        c4: x(6070, 'maison', 'j', j(M, 15), 'Lampe'), c5: x(5450, 'restos', 'b', j(M, 19), 'Anniversaire'), c6: x(3200, 'transport', 'a', j(M, 21), 'Train') } },
    },
    visible: {
      a: { budget: { v: 1, cats: { loisirs: { n: 'Loisirs', ic: 'loisirs' }, midi: { n: 'Déjeuners', ic: 'cafe' } }, bud: { [P]: { loisirs: 10000 } } },
        ['m-' + P]: { e: { p0: x(6200, 'loisirs', 'a', j(P, 9)) } }, ['m-' + M]: { e: { v1: x(1250, 'midi', 'a', j(M, 4)), p1: x(4000, 'loisirs', 'a', j(M, 6), 'Concert') } } },
      b: { budget: { v: 1, cats: { sante: { n: 'Santé', ic: 'sante' }, sport: { n: 'Sport', ic: 'sport' } }, bud: { [P]: { sante: 5000, sport: 3000 } } },
        ['m-' + P]: { e: { p0: x(3500, 'sante', 'b', j(P, 9)) } }, ['m-' + M]: { e: { v2: x(1845, 'sport', 'b', j(M, 11)), p2: x(5500, 'sante', 'b', j(M, 9), 'Ostéo') } } },
    },
    prive: { a: {}, b: {} },
  } };
}
