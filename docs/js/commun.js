// Ce que toutes les pages partagent : l'état, le vocabulaire, les catégories et la mise en forme.
import * as C from './calc.js';
import { icone, pastille } from './icones.js';

export const $ = s => document.querySelector(s);
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const nouvelId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
// Petites préférences gardées sur ce téléphone. Le stockage peut être refusé : on s'en passe.
export const souvenir = {
  lire: (cle, sinon = null) => { try { return JSON.parse(localStorage.getItem(cle)) ?? sinon; } catch { return sinon; } },
  garder: (cle, v) => { try { localStorage.setItem(cle, JSON.stringify(v)); } catch {} },
};

/* ---------- État ----------
   S : les données, données par le stockage. ui : ce que l'on regarde. */
export let S = { phase: 'chargement' }, store = null;
export const poserEtat = e => { S = e; }, brancher = s => { store = s; };
const auj = C.isoJour();
export const ui = { vue: 'accueil', mois: C.moisDe(auj), jour: auj, budget: null, filtre: 'tout', retour: 'accueil', choix: null, auth: 'connexion', neuf: null, coupe: false };
export const moisCourant = () => C.moisDe(ui.jour);
export const gens = () => [S.moi, C.autre(S.moi)];

/* ---------- Dates ---------- */
const mots = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }), jourF = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }), jourC = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' }), moisC = new Intl.DateTimeFormat('fr-FR', { month: 'short' });
const dt = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d || 1); };
export const maj1 = s => s[0].toUpperCase() + s.slice(1);
export const moisTxt = m => mots.format(dt(m)), moisSeul = m => moisTxt(m).split(' ')[0], moisCourt = m => moisC.format(dt(m)).replace('.', '');
export const deMois = m => (/^[ao]/.test(moisTxt(m)) ? 'd’' : 'de ') + moisSeul(m);
const hier = () => { const d = dt(ui.jour); d.setDate(d.getDate() - 1); return C.isoJour(d); };
const proche = d => d === ui.jour ? 'Aujourd’hui' : d === hier() ? 'Hier' : null;
export const jourTxt = d => proche(d) || maj1(jourF.format(dt(d))), jourCourt = d => proche(d) || jourC.format(dt(d));

/* ---------- Personnes ---------- */
export const nom = s => s === 'j' ? 'Compte joint' : S.noms[s] || (s === 'a' ? 'Moi' : 'L’autre');
export const deNom = s => (/^[aeiouyhéèê]/i.test(nom(s)) ? 'd’' : 'de ') + nom(s);
// Un point de couleur, puis le prénom : la couleur n'est jamais seule à dire qui c'est.
export const N = s => `<span class="qui"><i class="pt ${s}"></i>${esc(nom(s))}</span>`;

/* ---------- Montants ---------- */
export const E = C.euros;
// Dans une même section : soit tous les montants ont leurs centimes, soit aucun.
export const net = (...n) => { const rond = n.every(x => x % 100 === 0); return x => E(x, { rond }); };
// Grand chiffre : les centimes sont plus petits que les euros.
export const grand = (c, rond = c % 100 === 0) => { const [e, r] = E(c, { rond: false }).split(','); return `<span class="ent">${e}</span><span class="cts">${rond ? '\u00a0€' : ',' + r}</span>`; };

/* ---------- Catégories ----------
   Chaque personne a ses lignes : les catégories partagées, communes aux deux, et les siennes.
   Une ligne est repérée par « c:id » (partagée) ou « p:id » (à elle). Les siennes sont lues par les deux, écrites par elle seule. */
export const CATS = [['courses', 'Courses'], ['restos', 'Restos'], ['transport', 'Transport'], ['maison', 'Maison'], ['loisirs', 'Loisirs'], ['sante', 'Santé'], ['autres', 'Autres']];
export const BUDGETS = { courses: 40000, restos: 12000, transport: 10000, maison: 10000, loisirs: 10000, sante: 5000, autres: 8000 };
export const CONFIG = ['shared', 'config'], FICHE = () => ['visible', S.moi, 'budget'];
export const prefs = () => S.docs.priv.prefs || {}, fiche = s => S.docs.visible[s]?.budget || {};
export function categories(tout = false) {
  const conf = S.docs.shared.config || {}, cats = conf.cats || {}, place = i => (conf.ordre || []).indexOf(i);
  const l = [...CATS.map(([i, n]) => ({ id: i, n, ic: i, ...cats[i] })).filter(c => !c.vers),
    ...Object.entries(cats).filter(([i, c]) => c.n && !c.vers && !CATS.some(x => x[0] === i)).map(([i, c]) => ({ id: i, ic: 'cat', ...c })).sort((a, b) => a.n.localeCompare(b.n))];
  return l.map((c, k) => ({ c, k: place(c.id) < 0 ? 1000 + k : place(c.id) })).sort((x, y) => x.k - y.k).map(x => x.c).filter(c => tout || !c.off);
}
const propres = s => Object.entries(fiche(s).cats || {}).filter(([, c]) => c.n).map(([i, c]) => ({ id: i, ic: 'cat', ...c, k: 'p:' + i, part: false })).sort((x, y) => x.n.localeCompare(y.n));
export function lignesDe(s, tout) {
  const o = fiche(s).ordre || [], l = [...categories(true).map(c => ({ ...c, k: 'c:' + c.id, part: true })), ...propres(s)];
  return l.map((c, i) => ({ c, i: o.includes(c.k) ? o.indexOf(c.k) : 1000 + i })).sort((x, y) => x.i - y.i).map(x => x.c).filter(c => tout || !c.off);
}
const INCONNUE = { n: 'Autres', ic: 'autres' };
const cat = i => categories(true).find(x => x.id === i) || INCONNUE;
export const catPerso = (i, s) => { const c = [fiche(s).cats?.[i], s === S.moi && prefs().cats?.[i], S.docs.visible[s]?.noms?.cats?.[i]].find(x => x?.n); return c ? { id: i, ic: 'cat', ...c } : cat(i); };
export const catDe = e => e.perso ? catPerso(e.c, e.p) : cat(e.c);
export const cleDe = e => (e.perso ? 'p:' : 'c:') + e.c;
// Nom et icône d'un poste « personne|c ou p ou h|catégorie », ou « #personne » pour ses charges.
export function poste(k) {
  if (k[0] === '#') return { n: k === '#j' ? 'Charges communes' : `Charges ${deNom(k[1])}`, ic: 'charges' };
  const [x, t, c] = k.split('|');
  return t === 'h' ? { n: 'Perso caché', ic: 'oeil' } : t === 'p' ? catPerso(c, x) : cat(c);
}
export const opsCat = (part, i, patch) => Object.entries(patch).map(([k, val]) => ({ doc: part ? CONFIG : FICHE(), champ: ['cats', i, k], val }));
export function budgetDe(s, m = ui.mois) {
  const l = lignesDe(s), b = C.budgetDe(S.docs, S.moi, s, m, l.filter(c => c.part).map(c => c.id), l.filter(c => !c.part).map(c => c.id));
  return { ...b, l: l.map(c => ({ ...c, ...b.l.find(x => x.k === c.k) })) };
}

/* ---------- Dépenses ---------- */
export const synth = (m = ui.mois) => C.synthese(S.docs, S.moi, m);
export const toutes = m => [...C.communes(S.docs, m), ...C.SLOTS.flatMap(s => C.perso(S.docs, S.moi, s, m))].sort((x, y) => y.d.localeCompare(x.d) || (y.t || 0) - (x.t || 0));
// Mes catégories qui approchent ou dépassent leur budget.
export const alertes = m => budgetDe(S.moi, m).l.map(c => ({ c, niveau: C.niveau(c.d, c.b) })).filter(x => x.niveau === 'proche' || x.niveau === 'plein');
export const nb = n => `${n} dépense${n > 1 ? 's' : ''}`;
// Où une dépense est rangée, et où elle doit l'être.
export const zone = e => [...(e.perso ? ['visible', S.moi] : ['shared']), 'm-' + C.moisDe(e.d)];
const zoneActuelle = e => e.perso && !e.vis ? ['priv', 'm-' + C.moisDe(e.d)] : zone(e);
export const donnees = ({ m, c, p, d, n, t }) => ({ m, c, p, d, n: n || '', t: t || Date.now() });
export const opsRetrait = l => l.map(e => ({ doc: zoneActuelle(e), champ: ['e', e.id], val: undefined }));
export const opsReglages = (champs, mois, seul) => C.opsDes(CONFIG, 'settings', S.docs.shared.config?.settings, mois, champs, seul);
// Toutes les dépenses partagées, ou toutes les miennes, tous mois compris.
export function depenses(part) {
  const ms = new Set([S.docs.shared, S.docs.priv, S.docs.visible[S.moi]].flatMap(d => Object.keys(d)).filter(k => k.startsWith('m-')).map(k => k.slice(2)));
  return [...ms].flatMap(m => part ? C.communes(S.docs, m) : C.perso(S.docs, S.moi, S.moi, m));
}

/* ---------- Morceaux d'écran ---------- */
export const segments = (attr, l, v) => `<div class="seg">${l.map(([k, t, c = '']) => `<button type="button" ${attr(k)}${c && ` class="${c}"`} aria-pressed="${k === v}">${esc(t)}</button>`).join('')}</div>`;
/* Une valeur animée : « --v » va de l'ancienne valeur, retenue sous « cle », à la nouvelle (voir animer() dans app.js). */
export const anime = (cle, v) => `data-mem="${esc(cle)}" style="--v:${Math.max(0, Math.min(100, v)).toFixed(2)}"`;
// Jauge d'un budget : elle se remplit, puis change de couleur à 80 % et à 100 %.
export const jauge = (cle, d, b, classe = '') => `<span class="jauge" role="img" aria-label="${b ? Math.floor(d * 100 / b) : 0} %"><i class="${classe}" ${anime(cle, b ? d * 100 / b : 0)}></i></span>`;
export { icone, pastille, C };
