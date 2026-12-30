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

// Change quelques champs d'une valeur datée sans toucher aux autres, ni à ce qui est déjà prévu pour plus tard.
// champs = [[chemin, valeur], …]. Renvoie des opérations précises : deux téléphones peuvent régler deux choses en même temps.
export function opsDes(doc, racine, versions, mois, champs, seulementCeMois) {
  const v = versions || {}, ops = [], suivant = decaler(mois, 1), base = () => structuredClone(valeurAu(v, mois)) || {};
  if (seulementCeMois && !(suivant in v)) ops.push({ doc, champ: [racine, suivant], val: base() });
  if (!(mois in v)) ops.push({ doc, champ: [racine, mois], val: base() });
  for (const k of [mois, ...(seulementCeMois ? [] : Object.keys(v).filter(k => k > mois).sort())])
    for (const [chemin, val] of champs) ops.push({ doc, champ: [racine, k, ...chemin], val });
  return ops;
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
// Une charge fixe vaut pour tout le mois, sans date : elle est déduite dès le premier jour.
// p = qui la paie. o = à qui elle est, quand elle est personnelle ; sans « o », elle est commune.
export function chargesDu(docs, mois) {
  return liste(docs.shared.charges?.e).flatMap(({ id, v }) => {
    const x = valeurAu(v, mois);
    return x ? [{ id, n: x.n, m: x.m, p: x.o || x.p, ...(x.o && { o: x.o }) }] : [];
  }).sort((x, y) => y.m - x.m || x.n.localeCompare(y.n));
}

export const chargesDe = (charges, qui) => charges.filter(c => (c.o || 'j') === qui);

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
  const tCom = somme(com, e => e.m), tCharges = somme(charges, c => c.m);
  const ep = epargneDu(docs, mois, moisDe(jour), reg.bp);
  // Le compte joint est alimenté selon la répartition ; le reste sort du compte de la personne qui a payé.
  // Un achat payé par le compte joint suit le partage de sa catégorie, comme dans le budget de chacun.
  const tout = [...com, ...charges], propre = parPersonne(tout), verser = partager(somme(charges.filter(c => c.p === 'j'), c => c.m), reg.bp), joint = { ...verser };
  for (const e of com) if (e.p === 'j') { const q = partager(e.m, reg.par?.[e.c] ?? 5000); joint.a += q.a; joint.b += q.b; }
  const pers = {}, rest = {};
  for (const s of SLOTS) {
    pers[s] = somme(perso(docs, moi, s, mois).filter(e => e.vis), e => e.m) + masque(docs, moi, s, mois);
    rest[s] = (reg.inc[s] || 0) - joint[s] - propre[s] - pers[s] - ep[s];
  }
  const revenus = (reg.inc.a || 0) + (reg.inc.b || 0);
  const depenses = tCom + pers.a + pers.b, apres = revenus - tCharges;
  // L'épargne est propre à chacun : son revenu, moins sa part des charges communes, moins ses charges, moins ses dépenses.
  const detailDe = {}, epargneDe = {}, communs = parPersonne(chargesDe(charges, 'j'));
  for (const s of SLOTS) {
    epargneDe[s] = rest[s] + ep[s];
    const revenu = reg.inc[s] || 0, communes = verser[s] + communs[s], siennes = somme(chargesDe(charges, s), c => c.m);
    detailDe[s] = { revenu, communes, siennes, depenses: revenu - communes - siennes - epargneDe[s] };
  }
  return {
    reg, charges, communes: com, revenus, tCom, tCharges, apres, depenses,
    perso: pers, propre, epargne: ep, reste: apres - depenses - ep.total, resteDe: rest,
    verser, detailDe, epargneDe,
  };
}

/* ---------- Budget d'une personne ----------
   Ses lignes : sa part de chaque catégorie partagée, puis ses catégories à elle.
   Une ligne ne baisse que de ce que la personne a payé. Ce qui est payé par le compte joint suit le partage. */
export function budgetDe(docs, moi, x, mois, communs, persos) {
  const reg = reglagesDu(docs, mois), part = c => reg.par?.[c] ?? 5000;
  const dc = {}, dp = {}, bp = valeurAu(docs.visible[x]?.budget?.bud, mois) || {};
  for (const e of communes(docs, mois)) if (e.p === x || e.p === 'j') dc[e.c] = (dc[e.c] || 0) + (e.p === 'j' ? partager(e.m, part(e.c))[x] : e.m);
  for (const e of perso(docs, moi, x, mois)) if (e.vis) dp[e.c] = (dp[e.c] || 0) + e.m;
  const l = [
    ...communs.map(c => ({ k: 'c:' + c, part: true, t: reg.bud?.[c] || 0, b: partager(reg.bud?.[c] || 0, part(c))[x], d: dc[c] || 0 })),
    ...persos.map(c => ({ k: 'p:' + c, part: false, b: bp[c] || 0, d: dp[c] || 0 }))];
  const cache = masque(docs, moi, x, mois), vus = somme(Object.values(dc)) + somme(Object.values(dp));
  return { l, b: somme(l, e => e.b), d: vus + cache, cache, vieux: vus - somme(l, e => e.d) };
}

/* ---------- Qui a payé quoi ----------
   Dépenses communes réglées avec le compte de l'un ou de l'autre. Le compte joint, le perso et les charges personnelles n'y sont pas. */
export function payes(docs, mois, jour) {
  return [...communes(docs, mois).filter(e => e.p !== 'j'),
    ...(mois > moisDe(jour) ? [] : chargesDe(chargesDu(docs, mois), 'j')).filter(c => c.p !== 'j').map(c => ({ ...c, c: '#charges', charge: true }))]
    .sort((x, y) => (y.d || '').localeCompare(x.d || '') || (y.t || 0) - (x.t || 0));
}
export const parPersonne = l => ({ a: somme(l.filter(e => e.p === 'a'), e => e.m), b: somme(l.filter(e => e.p === 'b'), e => e.m) });

/* ---------- Arbre du budget ----------
   Des revenus vers les groupes, puis vers chaque poste. Les deux côtés ont toujours le même total. */
export function arbre(docs, moi, mois, jour) {
  const s = synthese(docs, moi, mois, jour), l = (o, f = k => k) => Object.entries(o).map(([k, m]) => ({ k: f(k), m }));
  const groupes = [
    ...['j', moi, autre(moi)].map(x => ({ k: x === 'j' ? 'charges' : 'ch-' + x, f: chargesDe(s.charges, x).map(c => ({ k: 'c:' + c.id, n: c.n, m: c.m })) })),
    { k: 'commun', f: l(parCategorie(s.communes.filter(e => e.p === 'j')), k => 'j|c|' + k) },
    ...[moi, autre(moi)].map(x => ({ k: x, f: [
      ...l(parCategorie(s.communes.filter(e => e.p === x)), k => `${x}|c|${k}`),
      ...l(parCategorie(perso(docs, moi, x, mois).filter(e => e.vis)), k => `${x}|p|${k}`),
      { k: x + '|h|', m: masque(docs, moi, x, mois) }] })),
    // L'épargne de chacun : ce qui n'est ni charge ni dépense.
    ...[moi, autre(moi)].map(x => ({ k: 'ep-' + x, f: [{ k: 'r:' + x, m: s.epargneDe[x] }] })),
  ].map(g => ({ ...g, f: g.f.filter(x => x.m > 0).sort((x, y) => y.m - x.m) })).filter(g => g.f.length)
    .map(g => ({ ...g, m: somme(g.f, x => x.m) }));
  const sources = [{ k: 'a', m: s.reg.inc.a || 0 }, { k: 'b', m: s.reg.inc.b || 0 }, { k: 'trop', m: somme(SLOTS, x => Math.max(0, -s.epargneDe[x])) }].filter(x => x.m > 0);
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
  const r = parCategorie([...communes(docs, mois).map(e => ({ m: e.m, c: 'j|c|' + e.c })),
    ...SLOTS.flatMap(s => perso(docs, moi, s, mois).filter(e => e.vis).map(e => ({ m: e.m, c: `${s}|p|${e.c}` })))]);
  for (const x of ['j', ...SLOTS]) { const ch = somme(chargesDe(chargesDu(docs, mois), x), c => c.m); if (ch) r['#' + x] = ch; }
  for (const s of SLOTS) { const h = masque(docs, moi, s, mois); if (h) r[s + '|h|'] = h; }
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
