// Moteur de calcul. Tous les montants sont des nombres entiers de centimes.
// Aucune dépendance : ce fichier est testé seul (tests/calc.test.mjs).
export const SLOTS = ['a', 'b'];
export const autre = s => (s === 'a' ? 'b' : 'a');

/* ---------- Montants ---------- */
// « 1 234,5 » → 123450 ; renvoie null si ce n'est pas un montant valable.
export function lireMontant(txt) {
  const t = String(txt).replace(/[\s\u00a0\u202f€]/g, '').replace('.', ',');
  const m = /^(\d{1,7})?(?:,(\d{0,2}))?$/.exec(t);
  if (!m || (!m[1] && !m[2])) return null;
  return Number(m[1] || 0) * 100 + Number((m[2] || '').padEnd(2, '0'));
}
export function euros(c, { signe = false, rond = false } = {}) {
  const abs = Math.abs(c), ent = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+$)/g, '\u202f');
  const cts = String(abs % 100).padStart(2, '0');
  const corps = rond && cts === '00' ? ent : `${ent},${cts}`;
  return `${c < 0 ? '−' : signe && c > 0 ? '+' : ''}${corps}\u00a0€`;
}
export const somme = (liste, f = x => x) => liste.reduce((t, x) => t + f(x), 0);
// Part de Camille/Morgane : bp = part de « a » en dix-millièmes (5000 = 50 %).
// « b » reçoit toujours le complément : la somme des deux parts est exacte.
export function partager(total, bp) {
  const neg = total < 0, a = Math.floor((Math.abs(total) * bp + 5000) / 10000);
  const pa = neg ? -a : a;
  return { a: pa || 0, b: total - pa };
}

/* ---------- Dates ---------- */
const p2 = n => String(n).padStart(2, '0');
export const isoJour = (d = new Date()) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const moisDe = iso => iso.slice(0, 7);
export function decaler(mois, n) {
  const [y, m] = mois.split('-').map(Number), t = y * 12 + m - 1 + n;
  return `${Math.floor(t / 12)}-${p2(t % 12 + 1)}`;
}
export const ecartMois = (de, a) => {
  const [y1, m1] = de.split('-').map(Number), [y2, m2] = a.split('-').map(Number);
  return (y2 - y1) * 12 + m2 - m1;
};
export const nbJours = mois => { const [y, m] = mois.split('-').map(Number); return new Date(y, m, 0).getDate(); };

/* ---------- Valeurs datées ----------
   { '2026-10': v1, '2026-12': v2 } : v1 vaut d'octobre à novembre, v2 dès décembre.
   Changer une valeur écrit au mois choisi, donc jamais dans le passé. */
export function valeurAu(versions, mois) {
  let k = null;
  for (const x of Object.keys(versions || {})) if (x <= mois && (k === null || x > k)) k = x;
  return k === null ? null : versions[k];
}
// Nouvelle table de versions après un changement.
export function changerDes(versions, mois, valeur, seulementCeMois) {
  const v = { ...(versions || {}) }, suivant = decaler(mois, 1);
  if (seulementCeMois) {
    if (!(suivant in v)) v[suivant] = valeurAu(versions, mois);
  } else for (const k of Object.keys(v)) if (k > mois) delete v[k];
  v[mois] = valeur;
  // Une entrée vide sans rien avant elle ne sert à rien.
  for (const k of Object.keys(v).sort()) { if (v[k] === null) delete v[k]; else break; }
  return v;
}

/* ---------- Lecture des documents ----------
   docs = { shared:{id:doc}, visible:{a:{},b:{}}, priv:{} } */
const liste = map => Object.entries(map || {}).map(([id, e]) => ({ id, ...e }));
export function canon(docs, c) {
  const cats = docs.shared.config?.cats || {};
  for (let n = 0; n < 9 && cats[c]?.vers; n++) c = cats[c].vers;
  return c;
}
const lire = (docs, map) => liste(map).map(e => ({ ...e, c: canon(docs, e.c) }));
export const communes = (docs, mois) => lire(docs, docs.shared['m-' + mois]?.e);
// Dépenses perso connues de ce téléphone (les miennes + celles que l'autre détaille).
export function perso(docs, moi, slot, mois) {
  const vis = lire(docs, docs.visible[slot]?.['m-' + mois]?.e).map(e => ({ ...e, perso: true, vis: true }));
  return slot === moi ? vis.concat(lire(docs, docs.priv['m-' + mois]?.e).map(e => ({ ...e, perso: true }))) : vis;
}
// Total des dépenses perso non détaillées d'une personne.
export function masque(docs, moi, slot, mois) {
  return slot === moi
    ? somme(liste(docs.priv['m-' + mois]?.e), e => e.m)
    : docs.visible[slot]?.['m-' + mois]?.hidden || 0;
}
export function reglagesDu(docs, mois) {
  return valeurAu(docs.shared.config?.settings, mois) || { inc: { a: 0, b: 0 }, bp: 5000, bud: {} };
}
export function chargesDu(docs, mois) {
  return liste(docs.shared.charges?.e).flatMap(({ id, v }) => {
    const x = valeurAu(v, mois);
    return x ? [{ id, ...x, d: `${mois}-${p2(Math.min(x.j, nbJours(mois)))}` }] : [];
  }).sort((x, y) => x.d.localeCompare(y.d) || x.n.localeCompare(y.n));
}

/* ---------- Épargne ---------- */
export function objectif(o, mois) {
  const vers = liste(o.c), avant = (o.i || 0) + somme(vers.filter(v => moisDe(v.d) < mois), v => v.m);
  const ceMois = vers.filter(v => moisDe(v.d) === mois), verse = somme(ceMois, v => v.m);
  const total = (o.i || 0) + somme(vers, v => v.m);
  let requis = 0;
  if (o.f && mois >= o.de) {
    const reste = Math.max(0, o.t - avant), n = Math.max(1, ecartMois(mois, o.f) + 1);
    requis = Math.ceil(reste / n);
  }
  return { total, verse, ceMois, requis, manque: Math.max(0, o.t - total) };
}
// Somme à réserver ce mois-ci : le prévu, ou le versé s'il est plus élevé.
// Pour un mois passé, seul ce qui a été réellement versé compte.
export function epargneDu(docs, mois, moisCourant, bp) {
  let total = 0, a = 0, b = 0;
  const par = [];
  for (const o of liste(docs.shared.objectifs?.e)) {
    const s = objectif(o, mois < moisCourant ? mois : moisCourant);
    const reel = mois > moisCourant ? { verse: 0, ceMois: [] } : s;
    const m = mois < moisCourant ? reel.verse : Math.max(s.requis, reel.verse);
    total += m; par.push({ id: o.id, n: o.n, m });
    a += somme(reel.ceMois.filter(v => v.p === 'a'), v => v.m);
    b += somme(reel.ceMois.filter(v => v.p === 'b'), v => v.m);
  }
  const r = partager(total - a - b, bp);
  return { total, a: a + r.a, b: b + r.b, par };
}

/* ---------- Synthèse d'un mois ---------- */
export function synthese(docs, moi, mois, jour) {
  const reg = reglagesDu(docs, mois), charges = chargesDu(docs, mois), com = communes(docs, mois);
  const passees = charges.filter(c => c.d <= jour), avenir = charges.filter(c => c.d > jour);
  const tCom = somme(com, e => e.m), tCharges = somme(charges, c => c.m);
  const ep = epargneDu(docs, mois, moisDe(jour), reg.bp);
  // Le compte joint est alimenté selon la répartition ; le reste sort du compte de la personne qui a payé.
  const tout = [...com, ...charges], joint = partager(somme(tout.filter(e => e.p === 'j'), e => e.m), reg.bp), propre = parPersonne(tout);
  const pers = {}, rest = {};
  for (const s of SLOTS) {
    pers[s] = somme(perso(docs, moi, s, mois).filter(e => e.vis), e => e.m) + masque(docs, moi, s, mois);
    rest[s] = (reg.inc[s] || 0) - joint[s] - propre[s] - pers[s] - ep[s];
  }
  const revenus = (reg.inc.a || 0) + (reg.inc.b || 0);
  const preleve = somme(passees, c => c.m), aVenir = somme(avenir, c => c.m);
  const depenses = tCom + pers.a + pers.b, depense = depenses + preleve;
  return {
    reg, charges, avenir, communes: com, revenus, tCom, tCharges, preleve, aVenir, depenses, depense,
    perso: pers, propre, epargne: ep, reste: revenus - depense - aVenir - ep.total, resteDe: rest,
    verser: partager(somme(charges.filter(c => c.p === 'j'), c => c.m), reg.bp),
  };
}

/* ---------- Qui a payé quoi ----------
   Dépenses communes réglées avec le compte de l'un ou de l'autre. Le compte joint et le perso n'y sont pas. */
export function payes(docs, mois, jour) {
  return [...communes(docs, mois).filter(e => e.p !== 'j'),
    ...chargesDu(docs, mois).filter(c => c.p !== 'j' && c.d <= jour).map(c => ({ ...c, c: '#charges', charge: true }))]
    .sort((x, y) => y.d.localeCompare(x.d) || (y.t || 0) - (x.t || 0));
}
export const parPersonne = l => ({ a: somme(l.filter(e => e.p === 'a'), e => e.m), b: somme(l.filter(e => e.p === 'b'), e => e.m) });

/* ---------- Arbre du budget ----------
   Des revenus vers les groupes, puis vers chaque poste. Les deux côtés ont toujours le même total. */
export function arbre(docs, moi, mois, jour) {
  const s = synthese(docs, moi, mois, jour), l = (o, f = k => k) => Object.entries(o).map(([k, m]) => ({ k: f(k), m }));
  const deux = s.resteDe.a >= 0 && s.resteDe.b >= 0;
  const groupes = [
    { k: 'charges', f: s.charges.map(c => ({ k: 'c:' + c.id, n: c.n, m: c.m })) },
    { k: 'commun', f: l(parCategorie(s.communes), k => 'd:' + k) },
    { k: 'perso', f: l(s.perso, k => 'p:' + k) },
    { k: 'epargne', f: s.epargne.par.map(o => ({ k: 'o:' + o.id, n: o.n, m: o.m })) },
    { k: 'reste', f: s.reste <= 0 ? [] : deux ? l(s.resteDe, k => 'r:' + k) : [{ k: 'r:', m: s.reste }] },
  ].map(g => ({ ...g, f: g.f.filter(x => x.m > 0).sort((x, y) => y.m - x.m) })).filter(g => g.f.length)
    .map(g => ({ ...g, m: somme(g.f, x => x.m) }));
  const sources = [{ k: 'a', m: s.reg.inc.a || 0 }, { k: 'b', m: s.reg.inc.b || 0 }, { k: 'trop', m: Math.max(0, -s.reste) }].filter(x => x.m > 0);
  return { revenus: s.revenus, total: somme(sources, x => x.m), sources, groupes };
}

/* ---------- Budgets et bilan ---------- */
export function niveau(depense, budget) {
  if (!budget) return 'aucun';
  return depense >= budget ? 'plein' : depense * 100 >= budget * 80 ? 'proche' : 'ok';
}
export function parCategorie(entrees) {
  const r = {};
  for (const e of entrees) r[e.c] = (r[e.c] || 0) + e.m;
  return r;
}
export function postes(docs, moi, mois) {
  const r = parCategorie([...communes(docs, mois), ...SLOTS.flatMap(s => perso(docs, moi, s, mois))]);
  const ch = somme(chargesDu(docs, mois), c => c.m), h = masque(docs, moi, autre(moi), mois);
  if (ch) r['#charges'] = ch;
  if (h) r['#masque'] = h;
  return r;
}

/* ---------- Catégories ---------- */
export const simple = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
// Répare les anciennes catégories recréées en double ou restées sans nom : leurs dépenses rejoignent
// la catégorie d'origine, qui revient avec son illustration et sa place.
export function reparerCategories(docs, origines) {
  const cats = docs.shared.config?.cats || {}, ops = [], pose = (i, k, val) => ops.push({ doc: ['shared', 'config'], champ: ['cats', i, k], val });
  for (const [i, c] of Object.entries(cats)) {
    if (c.vers || origines.some(o => o[0] === i)) continue;
    const o = c.n ? origines.find(x => simple(x[1]) === simple(c.n) && cats[x[0]]?.off) : ['courses'];
    if (!o) continue;
    pose(i, 'vers', o[0]);
    if (cats[o[0]]?.off) pose(o[0], 'off', undefined);
  }
  return ops;
}

/* ---------- Écritures ----------
   op = { doc:[…], champ:[…], val } ; val undefined = suppression.
   appliquer() renvoie les nouveaux documents et les opérations d'annulation. */
export function appliquer(docs, ops) {
  const neuf = structuredClone(docs), inverse = [];
  for (const { doc, champ, val } of ops) {
    let d = neuf;
    for (const k of doc) d = d[k] ??= {};
    for (const k of champ.slice(0, -1)) d = d[k] ??= {};
    const k = champ.at(-1);
    inverse.unshift({ doc, champ, val: k in d ? structuredClone(d[k]) : undefined });
    if (val === undefined) delete d[k]; else d[k] = structuredClone(val);
  }
  return { docs: neuf, inverse };
}
// Le total perso masqué, seul chiffre que l'autre reçoit, suit toujours mon détail privé.
export function majMasque(docs, moi) {
  const ops = [], ids = new Set([...Object.keys(docs.priv), ...Object.keys(docs.visible[moi] || {})]);
  for (const id of ids) if (id.startsWith('m-')) {
    const vrai = masque(docs, moi, moi, id.slice(2)), publie = docs.visible[moi]?.[id]?.hidden || 0;
    if (vrai !== publie) ops.push({ doc: ['visible', moi, id], champ: ['hidden'], val: vrai });
  }
  return ops;
}
export function csv(lignes) {
  const c = v => {
    let s = String(v ?? '');
    if (/^[=+@\t\r]|^-(?![\d])/.test(s)) s = "'" + s;
    return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '\ufeff' + lignes.map(l => l.map(c).join(';')).join('\r\n') + '\r\n';
}
