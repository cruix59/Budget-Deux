import * as C from './calc.js';
import { icone } from './icones.js';
import config from './config.js';
import { stockageDemo, stockageFirebase, enClair } from './store.js';
import { depart } from './demo.js';

const $ = s => document.querySelector(s), app = $('#app'), nav = $('#nav'), feuille = $('#feuille'), toast = $('#toast');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const E = C.euros, SLOTS = C.SLOTS;
const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
let store, S = { phase: 'chargement' };
const ui = { vue: 'accueil', mois: C.moisDe(C.isoJour()), budget: null, retour: 'accueil', feuille: null, jour: C.isoJour(), auth: 'connexion', filtre: 'tout' };

/* ---------- Vocabulaire ---------- */
const CATS = [['courses', 'Courses'], ['restos', 'Restos'], ['transport', 'Transport'], ['maison', 'Maison'], ['loisirs', 'Loisirs'], ['sante', 'Santé'], ['autres', 'Autres']];
const BUDGETS = { courses: 40000, restos: 12000, transport: 10000, maison: 10000, loisirs: 10000, sante: 5000, autres: 8000 };
const mots = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }), jourF = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
const dt = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d || 1); };
const moisTxt = m => mots.format(dt(m)), maj1 = s => s[0].toUpperCase() + s.slice(1);
const moisSeul = m => moisTxt(m).split(' ')[0], deMois = m => (/^[ao]/.test(moisTxt(m)) ? 'd’' : 'de ') + moisSeul(m);
const jourCourt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' });
const jourTxt = d => d === ui.jour ? 'Aujourd’hui' : maj1(jourF.format(dt(d)));
const nom = s => s === 'j' ? 'Compte joint' : S.noms[s] || (s === 'a' ? 'Moi' : 'L’autre');
const N = s => `<span class="${s}">${esc(nom(s))}</span>`;
const deNom = s => (/^[aeiouyhéèê]/i.test(nom(s)) ? 'd’' : 'de ') + nom(s);
const categories = (tout = false) => {
  const conf = S.docs.shared.config || {}, cats = conf.cats || {}, place = i => (conf.ordre || []).indexOf(i);
  const l = [...CATS.map(([i, n]) => ({ id: i, n, ic: i, ...cats[i] })).filter(c => !c.vers),
    ...Object.entries(cats).filter(([i, c]) => c.n && !c.vers && !CATS.some(x => x[0] === i)).map(([i, c]) => ({ id: i, ic: 'cat', ...c })).sort((a, b) => a.n.localeCompare(b.n))];
  return l.map((c, k) => ({ c, k: place(c.id) < 0 ? 1000 + k : place(c.id) })).sort((x, y) => x.k - y.k).map(x => x.c).filter(c => tout || !c.off);
};
/* Chaque personne a ses lignes : les catégories partagées, communes aux deux, et les siennes.
   Une ligne est repérée par « c:id » (partagée) ou « p:id » (à elle). Les siennes sont lues par les deux, écrites par elle seule. */
const prefs = () => S.docs.priv.prefs || {};
const fiche = s => S.docs.visible[s]?.budget || {};
const FICHE = () => ['visible', S.moi, 'budget'], CONFIG = ['shared', 'config'];
const propres = (s, tout) => Object.entries(fiche(s).cats || {}).filter(([, c]) => c.n && (tout || !c.off)).map(([i, c]) => ({ id: i, ic: 'cat', ...c, k: 'p:' + i, part: false })).sort((x, y) => x.n.localeCompare(y.n));
function lignesDe(s, tout) {
  const o = fiche(s).ordre || [], l = [...categories(true).map(c => ({ ...c, k: 'c:' + c.id, part: true })), ...propres(s, true)];
  return l.map((c, i) => ({ c, i: o.includes(c.k) ? o.indexOf(c.k) : 1000 + i })).sort((x, y) => x.i - y.i).map(x => x.c).filter(c => tout || !c.off);
}
const INCONNUE = { n: 'Autres', ic: 'autres' };
const cat = i => categories(true).find(x => x.id === i) || INCONNUE;
const catPerso = (i, s) => { const c = [fiche(s).cats?.[i], s === S.moi && prefs().cats?.[i], S.docs.visible[s]?.noms?.cats?.[i]].find(x => x?.n); return c ? { id: i, ic: 'cat', ...c } : cat(i); };
const catDe = e => e.perso ? catPerso(e.c, e.p) : cat(e.c);
const cleDe = e => (e.perso ? 'p:' : 'c:') + e.c;
// Nom d'un poste « personne|c ou p ou h|catégorie » de l'arbre et du bilan.
const nomPoste = k => { if (k[0] === '#') return k === '#j' ? 'Charges communes' : `Charges ${deNom(k[1])}`; const [x, t, c] = k.split('|'); return t === 'h' ? 'Perso caché' : t === 'p' ? catPerso(c, x).n : cat(c).n; };
const opsCat = (part, i, patch) => Object.entries(patch).map(([k, val]) => ({ doc: part ? CONFIG : FICHE(), champ: ['cats', i, k], val }));
const budgetDe = (s, m = ui.mois) => {
  const l = lignesDe(s), b = C.budgetDe(S.docs, S.moi, s, m, l.filter(c => c.part).map(c => c.id), l.filter(c => !c.part).map(c => c.id));
  return { ...b, l: l.map(c => ({ ...c, ...b.l.find(x => x.k === c.k) })) };
};
const synth = (m = ui.mois) => C.synthese(S.docs, S.moi, m, ui.jour);

/* ---------- Écritures et annulation ---------- */
function ecrire(ops, message, silencieux) {
  const inverse = store.ecrire(ops);
  if (!silencieux) dire(message, () => { store.ecrire(inverse); dire('Annulé.'); });
}
let minuteur;
function dire(message, annuler, modifier) {
  clearTimeout(minuteur);
  toast.innerHTML = `<div><span>${esc(message)}</span>${modifier ? '<button type="button" data-modif>Modifier</button>' : ''}${annuler ? '<button type="button" data-annul>Annuler</button>' : ''}</div>`;
  if (annuler) toast.querySelector('[data-annul]').onclick = annuler;
  if (modifier) toast.querySelector('[data-modif]').onclick = () => { toast.innerHTML = ''; modifier(); };
  // Une feuille modale passe au-dessus de tout : le message doit la rejoindre.
  (feuille.open ? feuille : document.body).append(toast);
  minuteur = setTimeout(() => { toast.innerHTML = ''; }, annuler ? 8000 : 4000);
}
const opsReglages = (champs, mois, seul) => C.opsDes(CONFIG, 'settings', S.docs.shared.config?.settings, mois, champs, seul);
const zone = e => !e.perso ? ['shared', 'm-' + C.moisDe(e.d)] : ['visible', S.moi, 'm-' + C.moisDe(e.d)];
const zoneActuelle = e => !e.perso ? ['shared', 'm-' + C.moisDe(e.d)] : e.vis ? ['visible', S.moi, 'm-' + C.moisDe(e.d)] : ['priv', 'm-' + C.moisDe(e.d)];
const donnees = ({ m, c, p, d, n, t }) => ({ m, c, p, d, n: n || '', t: t || Date.now() });

/* ---------- Morceaux ---------- */
const moisNav = (h = 'h2') => `<div class="moisnav"><button data-a="mois" data-x="-1" aria-label="Mois précédent">${icone('gauche')}</button><${h}>${esc(maj1(moisTxt(ui.mois)))}</${h}><button data-a="mois" data-x="1" aria-label="Mois suivant">${icone('droite')}</button></div>`;
const tete = (titre, dos, plus = '') => `<header class="tete">${dos ? `<div class="rang"><button class="dos" data-a="retour" data-x="${dos}" aria-label="Retour">${icone('retour')}</button></div>` : ''}${plus ? `<div class="th"><h1>${titre}</h1>${plus}</div>` : `<h1>${titre}</h1>`}</header>`;
const ligne = (e, quand) => {
  const c = catDe(e);
  return `<li><button class="lig" data-a="depense" data-x="${esc(e.id)}">${icone(c.ic)}<span><b>${esc(e.n || c.n)}</b><small>${N(e.p)}${e.n ? ', ' + esc(c.n) : ''}${quand ? ', ' + jourCourt.format(dt(e.d)) : ''}</small></span><span class="m">${E(e.m)}</span></button></li>`;
};
const aller = (t, d, a, i) => `<li><button class="lig" ${a}>${icone(i)}<span><b>${t}</b>${d ? `<small>${d}</small>` : ''}</span>${icone('droite')}</button></li>`;
const page = (...sections) => `<div class="acc budg">${sections.join('')}</div>`, sousTete = (...x) => `<section class="bloc" style="padding-top:0">${x.join('')}</section>`;
// « Camille 995 €   Morgane 1 020 € » : la part de chacun, sous un total.
const chacun = (v, F) => `<p class="duo">${gens().map(x => `<span>${N(x)} ${v[x] < 0 ? `<b class="plein">manque ${F(-v[x])}</b>` : F(v[x])}</span>`).join('')}</p>`;
const gens = () => [S.moi, C.autre(S.moi)];
const toutes = m => [...C.communes(S.docs, m), ...SLOTS.flatMap(s => C.perso(S.docs, S.moi, s, m))].sort((x, y) => y.d.localeCompare(x.d) || (y.t || 0) - (x.t || 0));
const alertes = m => budgetDe(S.moi, m).l.map(c => ({ c, d: c.d, b: c.b, n: C.niveau(c.d, c.b) })).filter(x => x.n === 'proche' || x.n === 'plein');

// Dans une même section : soit tous les montants ont leurs centimes, soit aucun.
const net = (...n) => n.every(x => x % 100 === 0) ? x => E(x, { rond: true }) : x => E(x);
const tete2 = (t, n, a = '') => `<div class="t2"><h2>${t}${a}</h2><b>${n}</b></div>`;
const op = (t, n, attr) => `<li><button class="op" ${attr}><span>${t}</span><span>${n}</span></button></li>`;

/* ---------- Vues ---------- */
const vues = {
  accueil() {
    const s = synth(), l = toutes(ui.mois), passe = ui.mois < C.moisDe(ui.jour), al = alertes(ui.mois);
    // Ce qui resterait si chaque ligne des deux budgets était dépensée en entier.
    const fin = s.mis - C.somme(gens().flatMap(x => budgetDe(x).l), c => Math.max(0, c.b - c.d));
    const R = net(s.revenus, ...gens().map(x => s.reg.inc[x] || 0)), H = net(...s.charges.map(c => c.m), s.verser.a), T = net(s.apres, s.depenses, s.mis, s.apresDe.a, s.epargneDe.a);
    const p = C.postes(S.docs, S.moi, ui.mois), ou3 = [...new Set(Object.keys(p).filter(k => k[0] !== '#').sort((x, y) => p[y] - p[x]).map(nomPoste))];
    const quoi = !ou3.length ? 'Aucune dépense ce mois-ci' : ou3.length < 4 ? ou3.join(', ') : `${ou3.slice(0, 3).join(', ')} et ${ou3.length - 3} autre${ou3.length > 4 ? 's' : ''}`;
    // Trois groupes de charges : les communes, les miennes, celles de l'autre. Chacun se replie.
    const groupe = x => {
      const c = C.chargesDe(s.charges, x), n = x === 'j' ? '<span>Communes</span>' : N(x), ouvert = !plis()[x];
      if (!c.length) return `<div class="grp"><button class="op" data-a="charge" data-x="+${x}"><b>${n}</b><span class="lien">Ajouter</span></button></div>`;
      return `<div class="grp"><button class="op" data-a="plier" data-x="${x}" aria-expanded="${ouvert}"><b>${n}${icone(ouvert ? 'plie' : 'droite')}</b><b>${H(C.somme(c, y => y.m))}</b></button>
        ${ouvert ? `<ul>${c.map(y => op(esc(y.n) + (x === 'j' && y.p !== 'j' ? ` <small>payée par ${esc(nom(y.p))}</small>` : ''), H(y.m), `data-a="charge" data-x="${esc(y.id)}"`)).join('')}</ul>${x === 'j' && s.verser.a + s.verser.b ? `<p class="note">À verser sur le compte joint</p>${chacun(s.verser, H)}` : ''}` : ''}</div>`;
    };
    return `${tete('Accueil', '', `<button class="roue" data-a="vue" data-x="reglages" aria-label="Réglages">${icone('reglages')}</button>`)}${sousTete(moisNav())}${page(`
      <section id="revenus">${tete2('Revenus', R(s.revenus), `<button data-a="revenus" aria-label="Modifier les revenus">${icone('crayon')}</button>`)}
        <ul>${gens().map(x => op(N(x), R(s.reg.inc[x] || 0), 'data-a="revenus"')).join('')}</ul></section>
      <section id="charges">${tete2('Charges fixes', H(s.tCharges), `<button data-a="charge" aria-label="Ajouter une charge fixe">${icone('plus')}</button>`)}${['j', ...gens()].map(groupe).join('')}</section>
      <div class="apres"><div class="t2"><h2>Reste après charges</h2><b${s.apres < 0 ? ' class="plein"' : ''}>${s.apres < 0 ? 'manque ' : ''}${T(Math.abs(s.apres))}</b></div>${chacun(s.apresDe, T)}</div>
      <section><button id="autres" data-a="vue" data-x="depenses">${tete2('Dépenses', T(s.depenses))}<p class="note">${esc(quoi)}</p>${al.map(x => `<p class="${x.n}">${esc(x.c.n)} à ${Math.floor(x.d * 100 / x.b)} % de ton budget</p>`).join('')}</button></section>
      <section class="epar"><div class="t2"><h2>${s.mis < 0 ? 'Il manque' : passe ? 'Épargné' : 'Épargne'}</h2><b class="gros${s.mis < 0 ? ' plein' : ''}">${T(Math.abs(s.mis))}</b></div>${chacun(s.epargneDe, T)}
        ${passe || s.mis < 0 || fin === s.mis ? '' : `<p class="note">${fin < 0 ? `Vos budgets dépassent de ${E(-fin, { rond: true })} ce que vous avez.` : `${E(fin, { rond: true })} si vous dépensez tous vos budgets`}</p>`}</section>
      <section class="histo"><div class="t2"><h2>Dernières dépenses</h2>${l.length ? '<button class="lien" data-a="vue" data-x="depenses">Toutes</button>' : ''}</div>
        ${l.length ? `<ul>${l.slice(0, 5).map(e => ligne(e, true)).join('')}</ul>` : '<p class="note">Le bouton + ajoute une première dépense.</p>'}</section>
      <section><ul>${aller(`Bilan ${esc(deMois(ui.mois))}`, `Comparé à ${esc(moisSeul(C.decaler(ui.mois, -1)))}`, `data-a="bilan" data-x="${ui.mois}"`, 'bilan')}</ul></section>
      ${S.code ? `<p class="invite">${esc(nom('b'))} n’a pas encore rejoint le budget. <button class="lien" data-a="inviter">Inviter</button></p>` : ''}`)}`;
  },

  depenses() {
    const lui = C.autre(S.moi), q = ui.filtre, l = toutes(ui.mois).filter(e => q === 'tout' || (q === 'part' ? !e.perso : e.p === q));
    const masq = q === 'tout' || q === lui ? C.masque(S.docs, S.moi, lui, ui.mois) : 0;
    let j = '';
    return `${tete('Dépenses')}${sousTete(moisNav(), `<div class="seg">${[['tout', 'Toutes'], ['part', 'Partagées'], [S.moi, nom(S.moi)], [lui, nom(lui)]].map(([k, t]) => `<button data-a="filtre" data-x="${k}" aria-pressed="${q === k}">${esc(t)}</button>`).join('')}</div>`)}${page(
      q === 'part' ? quiPaie() : '',
      `<section id="liste">${tete2(q === 'part' ? 'Achats partagés' : q === 'tout' ? 'Total' : `Payé par ${esc(nom(q))}`, E(C.somme(l, e => e.m) + masq))}
        <ul>${l.map(e => (e.d !== j ? `<li class="jour">${jourTxt(j = e.d)}</li>` : '') + ligne(e)).join('') || `<li class="note">${masq ? '' : 'Aucune dépense ce mois-ci. Le bouton + en ajoute une.'}</li>`}</ul>
        ${masq ? `<p class="note">Avec ${E(masq)} de dépenses perso cachées ${esc(deNom(lui))}, sans détail.</p>` : ''}</section>`,
      l.length ? `<button class="btn s l" data-a="export" data-x="mois">${icone('export')}Exporter ${esc(moisSeul(ui.mois))}</button>` : '')}`;
  },

  budget() {
    if (!ui.budget) ui.budget = S.moi;
    if (ui.budget === 'arbre') return `${tete('Budget')}<section class="bloc" style="padding-top:0">${moisNav()}${segBudget()}${dessinerArbre()}</section>`;
    const x = ui.budget, mien = x === S.moi, b = budgetDe(x);
    const D = net(b.d, b.vieux, b.cache, ...b.l.flatMap(c => [c.d, c.b]));
    const rang = c => {
      const n = C.niveau(c.d, c.b), r = c.b - c.d;
      return `<li class="lc"><button class="bud" data-a="lignecat" data-x="${esc(c.k)}"><span class="h">${icone(c.ic)}<span>${esc(c.n)}${c.part ? ' <small>partagée</small>' : ''}</span><span>${D(c.d)}</span></span>
        ${c.b ? `<span class="jauge" style="display:block" role="img" aria-label="${Math.floor(c.d * 100 / c.b)} %"><i class="${n}" style="width:${Math.min(100, c.d * 100 / c.b)}%"></i></span><span class="f"><span class="${n}">${r < 0 ? `Dépassé de ${D(-r)}` : r ? `Reste ${D(r)}` : 'Budget atteint'}</span><span>sur ${D(c.b)}</span></span>` : '<span class="f">Pas de montant fixé</span>'}</button>
        ${mien || c.part ? `<button class="fl" data-a="categorie" data-x="${esc(c.k)}" aria-label="Modifier ${esc(c.n)}">${icone('crayon')}</button>` : ''}</li>`;
    };
    return `${tete('Budget')}<section class="bloc" style="padding-top:0">${moisNav()}${segBudget()}</section>
      <div class="acc budg"><section id="lignes">${tete2('Dépensé', D(b.d))}
        <ul>${b.l.map(rang).join('') || '<li class="note">Aucune catégorie pour le moment.</li>'}
        ${b.vieux ? `<li class="lc"><${mien ? 'button data-a="vieux"' : 'div'} class="bud"><span class="h">${icone('cat')}<span>Catégories supprimées</span><span>${D(b.vieux)}</span></span>${mien ? '<span class="f">Touche pour supprimer ou ranger ces dépenses</span>' : ''}</${mien ? 'button' : 'div'}></li>` : ''}
        ${b.cache ? `<li class="lc"><${mien ? 'button data-a="partage"' : 'div'} class="bud"><span class="h">${icone('oeil')}<span>Perso caché</span><span>${D(b.cache)}</span></span><span class="f">${mien ? `${esc(nom(C.autre(x)))} n’en voit que le total. Touche pour le montrer.` : 'Anciennes dépenses, sans détail'}</span></${mien ? 'button' : 'div'}></li>` : ''}</ul></section>
      ${mien ? `<button class="btn l" data-a="categorie">${icone('plus')}Ajouter une catégorie</button>` : `<p class="note" style="padding:0 18px">C’est à ${esc(nom(x))} de modifier ses propres catégories. Celles qui sont partagées se règlent à deux.</p>`}</div>`;
  },

  epargne() {
    const cour = C.moisDe(ui.jour), s = synth(cour), l = Object.entries(S.docs.shared.objectifs?.e || {}), prevu = s.epargne.total, T = net(s.mis, s.epargneDe.a);
    // Les mois précédents, depuis la première dépense saisie.
    const debut = [S.docs.shared, S.docs.priv, ...SLOTS.map(x => S.docs.visible[x])].flatMap(d => Object.keys(d).filter(k => k.startsWith('m-') && (d[k].hidden || Object.keys(d[k].e || {}).length)).map(k => k.slice(2))).sort()[0] || cour, avant = [];
    for (let m = C.decaler(cour, -1); m >= debut && avant.length < 12; m = C.decaler(m, -1)) avant.push(m);
    return `${tete('Épargne')}${page(
      `<section class="epar"><div class="t2"><h2>${s.mis < 0 ? 'Il manque' : maj1(esc(moisSeul(cour)))}</h2><b class="gros${s.mis < 0 ? ' plein' : ''}">${T(Math.abs(s.mis))}</b></div>${chacun(s.epargneDe, T)}
        <p class="note">${prevu ? `Dont ${E(prevu, { rond: true })} pour vos objectifs` : 'Ce qui reste après les charges et les dépenses'}</p></section>`,
      `<section id="objectifs"><div class="t2"><h2>Objectifs</h2></div><ul>${l.map(([i, o]) => {
        const v = C.objectif(o, cour), pc = Math.min(100, v.total * 100 / o.t);
        return `<li class="obj"><button class="bud" data-a="objectif" data-x="${esc(i)}"><span class="h"><span>${esc(o.n)}</span><span>${Math.floor(pc)} %</span></span>
          <span class="jauge" style="display:block"><i class="sa" style="width:${pc}%"></i></span><span class="f"><span>${E(v.total, { rond: true })} sur ${E(o.t, { rond: true })}</span><span>${o.f ? 'pour ' + esc(moisTxt(o.f)) : ''}</span></span></button>
          <div class="inter"><span class="note">${v.manque === 0 ? 'Objectif atteint' : o.f ? (v.verse >= v.requis ? `C’est fait pour ${esc(moisSeul(cour))}` : `${E(v.requis - v.verse)} à verser en ${esc(moisSeul(cour))}`) : `Il manque ${E(v.manque, { rond: true })}`}</span><button class="btn s p" data-a="verser" data-x="${esc(i)}">Verser</button></div></li>`;
      }).join('') || '<li class="note">Vacances, canapé, matelas de sécurité : ajoute un objectif, l’app calcule combien verser chaque mois.</li>'}</ul></section>`,
      `<button class="btn l" data-a="objectif">${icone('plus')}Ajouter un objectif</button>`,
      avant.length ? `<section id="avant"><div class="t2"><h2>Mois précédents</h2></div><ul>${avant.map(m => { const x = synth(m).mis; return op(esc(maj1(moisTxt(m))), x < 0 ? `<span class="plein">manque ${E(-x)}</span>` : E(x), `data-a="bilan" data-x="${m}"`); }).join('')}</ul></section>` : '')}`;
  },

  bilan() {
    const p = C.decaler(ui.mois, -1), x = synth(), y = synth(p), px = C.postes(S.docs, S.moi, ui.mois), py = C.postes(S.docs, S.moi, p);
    const lib = k => k[0] === '#' || k[2] === 'c' ? nomPoste(k) : `${nomPoste(k)} (${nom(k[0])})`;
    const l = [...new Set([...Object.keys(px), ...Object.keys(py)])].map(k => ({ k, u: px[k] || 0, v: py[k] || 0 })).sort((a, b) => b.u - a.u || b.v - a.v), max = l[0]?.u || 1;
    const tx = x.depenses + x.tCharges, ty = y.depenses + y.tCharges;
    const dif = (u, v) => u === v ? `Comme en ${moisSeul(p)}` : `${E(Math.abs(u - v))} de ${u > v ? 'plus' : 'moins'}`;
    const rang = (t, u, v) => `<li class="op"><span>${t}<small>${dif(u, v)}</small></span><b>${E(u)}</b></li>`;
    return `${tete('Bilan', ui.retour)}${sousTete(moisNav())}${page(
      `<section>${tete2('Dépenses et charges', E(tx))}<p>${ty ? (tx === ty ? `Autant qu’en ${esc(moisSeul(p))}` : `${E(Math.abs(tx - ty))} de ${tx > ty ? 'plus' : 'moins'} qu’en ${esc(moisSeul(p))}`) : `Rien de saisi en ${esc(moisSeul(p))}`}</p>${ui.mois === C.moisDe(ui.jour) ? '<p class="note">Le mois est encore en cours.</p>' : ''}</section>`,
      l.length ? `<section id="postes"><div class="t2"><h2>Où est parti l’argent</h2></div><ul>${l.map(({ k, u, v }) => `<li class="poste"><div><span>${esc(lib(k))}</span><b>${E(u)}</b></div><div class="jauge"><i style="width:${u * 100 / max}%"></i></div><small>${dif(u, v)}</small></li>`).join('')}</ul></section>` : '',
      `<section id="solde"><ul>${rang('Revenus', x.revenus, y.revenus)}${rang('Épargne', x.mis, y.mis)}</ul></section>`)}`;
  },

  categories() {
    const l = lignesDe(S.moi), off = lignesDe(S.moi, true).filter(c => c.off);
    return `${tete('Mes catégories', 'reglages')}${page(
      `<section><p class="note">Touche une catégorie pour la modifier, les flèches pour changer l’ordre de ta liste.</p>
        <ul>${l.map((c, i) => `<li class="rangee"><button class="lig" data-a="categorie" data-x="${esc(c.k)}">${icone(c.ic)}<span><b>${esc(c.n)}</b>${c.part ? '<small>partagée</small>' : ''}</span></button>
        <button class="fl" data-a="monter" data-x="${esc(c.k)}" aria-label="Monter ${esc(c.n)}" ${i ? '' : 'disabled'}>${icone('haut')}</button><button class="fl" data-a="descendre" data-x="${esc(c.k)}" aria-label="Descendre ${esc(c.n)}" ${i < l.length - 1 ? '' : 'disabled'}>${icone('bas')}</button></li>`).join('')}</ul></section>`,
      `<button class="btn l" data-a="categorie">${icone('plus')}Ajouter une catégorie</button>`,
      off.length ? `<section><div class="t2"><h2>Supprimées</h2></div><ul>${off.map(c => `<li class="inter"><span class="note">${esc(c.n)}${c.part ? ' (partagée)' : ''}</span><button class="lien" data-a="remettre" data-x="${esc(c.k)}">Remettre</button></li>`).join('')}</ul></section>` : '')}`;
  },

  reglages() {
    const s = synth(), bp = s.reg.bp / 100, pour = x => x === 'a' ? bp : 100 - bp;
    return `${tete('Réglages', 'accueil')}${page(
      S.code ? `<section><ul>${aller(`Inviter ${esc(nom('b'))}`, 'Lui donner le code pour rejoindre le budget', 'data-a="inviter"', 'joint')}</ul></section>` : '',
      `<section><ul>${aller('Revenus', `${E(s.revenus, { rond: true })} à deux`, 'data-a="revenus"', 'banque')}
        ${aller('Partage des charges communes', gens().map(x => `${esc(nom(x))} ${pour(x)} %`).join(', '), 'data-a="partcharges"', 'equilibre')}
        ${aller('Mes catégories', 'Changer l’ordre, remettre une catégorie', 'data-a="vue" data-x="categories"', 'cat')}
        ${aller('Prénoms', gens().map(x => esc(nom(x))).join(' et '), 'data-a="prenoms"', 'joint')}
        ${aller('Exporter tout l’historique', 'Un fichier pour Numbers ou Excel', 'data-a="export" data-x="tout"', 'export')}</ul></section>`,
      S.demo ? `<section><p class="note">Démonstration : rien n’est envoyé, tout reste sur cet appareil.</p></section><button class="btn s l" data-a="reinit">Remettre les données de démonstration</button>`
        : `<section><p>${esc(S.email)}</p><p class="note">${etatSynchro()}</p></section><button class="btn d l" data-a="sortir">${icone('sortir')}Se déconnecter</button>`)}`;
  },
};
const etatSynchro = () => S.horsLigne ? (S.attente ? 'Hors ligne : tes ajouts partiront dès le retour du réseau.' : 'Hors ligne : dernières données connues.') : S.attente ? 'Synchronisation en cours…' : 'Synchronisé.';
// Groupes de charges repliés sur ce téléphone.
const plis = () => { try { return JSON.parse(localStorage.getItem('budget-plis')) || {}; } catch { return {}; } };
// Achats partagés et charges communes réglés avec le compte de l'un ou de l'autre.
function quiPaie() {
  const tout = C.payes(S.docs, ui.mois, ui.jour), t = C.parPersonne(tout), ec = t.a - t.b, g = gens(), lib = k => k === '#charges' ? 'Charges communes' : cat(k).n;
  const joint = C.somme(C.communes(S.docs, ui.mois).filter(e => e.p === 'j'), e => e.m);
  return `<section id="qui"><div class="t2"><h2>Qui a payé quoi</h2></div>${!tout.length ? '<p class="note">Rien de partagé payé avec vos comptes ce mois-ci.</p>' : `<p>${ec ? `${N(ec > 0 ? 'a' : 'b')} a payé <b>${E(Math.abs(ec))}</b> de plus.` : 'Vous avez payé autant l’un que l’autre.'}</p>
    <table><tr><th></th>${g.map(x => `<th>${N(x)}</th>`).join('')}</tr>${[...new Set(tout.map(e => e.c))].map(k => [k, C.parPersonne(tout.filter(e => e.c === k))]).sort((u, v) => v[1].a + v[1].b - u[1].a - u[1].b).map(([k, v]) => `<tr><td>${esc(lib(k))}</td>${g.map(x => `<td>${E(v[x])}</td>`).join('')}</tr>`).join('')}<tr class="t"><td>Total</td>${g.map(x => `<td>${E(t[x])}</td>`).join('')}</tr></table>`}
    ${joint ? `<p class="note">Le compte joint a aussi payé ${E(joint)}.</p>` : ''}</section>`;
}

/* ---------- Arbre du budget ---------- */
const segBudget = () => `<div class="seg">${[[S.moi, nom(S.moi)], [C.autre(S.moi), nom(C.autre(S.moi))], ['arbre', 'Arbre']].map(([k, t]) => `<button data-a="budget" data-x="${k}" aria-pressed="${ui.budget === k}">${esc(t)}</button>`).join('')}</div>`;
const GROUPES = { charges: 'Charges communes', commun: 'Compte joint', epargne: 'Épargne' }, groupe = k => GROUPES[k] || (k.startsWith('ch-') ? `Charges ${nom(k.slice(3))}` : nom(k));
function dessinerArbre() {
  const t = C.arbre(S.docs, S.moi, ui.mois, ui.jour);
  if (!t.revenus) return `<p class="vide" style="margin-top:14px">Indique vos revenus ${esc(deMois(ui.mois))} pour voir où part l’argent.</p><button class="btn l" data-a="revenus">Indiquer nos revenus</button>`;
  const W = Math.min(innerWidth, 560) - 40, L = 8, X = [0, Math.round(W * .27), Math.round(W * .65)], MIN = 40, k = 330 / t.total;
  const lib = x => x.n || (x.k.includes('|') ? nomPoste(x.k) : x.k === 'r:' ? 'Reste' : nom(x.k.slice(2)));
  // Colonne de droite : une place d'au moins 40 px par poste, pour que chaque nom reste lisible.
  let y = 0;
  const g = t.groupes.map(x => { const f = x.f.map(e => { const h = Math.max(2, e.m * k), p = Math.max(h, MIN), r = { ...e, h, y: y + (p - h) / 2, c: y + p / 2 }; y += p + 4; return r; }); y += 10; return { ...x, f }; });
  // Colonne du milieu : chaque groupe est centré sur ses postes, sans se chevaucher.
  let bas = 0;
  for (const x of g) { x.h = Math.max(2, x.m * k); const p = Math.max(x.h, MIN), c = (x.f[0].c + x.f.at(-1).c) / 2; x.haut = Math.max(bas, c - p / 2); bas = x.haut + p + 6; x.y = x.haut + (p - x.h) / 2; }
  const H = Math.max(y - 14, bas - 6, 330 + 2 * t.sources.length); let y0 = (H - 330 - 2 * (t.sources.length - 1)) / 2, ys = y0;
  const ruban = (x1, a, h1, x2, b, h2, c, on) => { const m = (x1 + x2) / 2; return `<path class="${on ? '' : 'pale'}" style="fill:var(${c})" d="M${x1} ${a}C${m} ${a} ${m} ${b} ${x2} ${b}V${b + h2}C${m} ${b + h2} ${m} ${a + h1} ${x1} ${a + h1}Z"/>`; };
  const barre = (x, a, h, c) => `<rect x="${x}" y="${a}" width="${L}" height="${h}" rx="2" style="fill:var(${c})"/>`;
  const mot = (x, c, l, n, m, cle) => `<${cle ? `button data-a="feuille" data-x="${esc(cle)}" aria-pressed="${ui.feuille === cle}"` : 'div'} class="mot" style="left:${x}px;top:${c - 20}px;width:${l}px"><span>${esc(n)}</span><b>${E(m, { rond: true })}</b></${cle ? 'button' : 'div'}>`;
  let r = '', b = '', mots = '', bs = 0, choisi = null;
  for (const x of t.sources) { const h = x.m * k, c = x.k === 'trop' ? '--plein' : `--${x.k}-f`; b += barre(X[0], ys, h, c); x.c = ys + h / 2; bs = Math.max(x.c, bs + (bs ? MIN : 0)); mots += mot(X[0] + L + 6, bs, X[1] - L - 10, x.k === 'trop' ? 'Dépassement' : nom(x.k), x.m); ys += h + 2; }
  for (const x of g) {
    const c = '--g-' + x.k.replace('ch-', ''), dans = ui.feuille === x.k || x.f.some(e => ui.feuille === e.k), libre = !ui.feuille;
    if (ui.feuille === x.k) choisi = [GROUPES[x.k] || (x.k.startsWith('ch-') ? `Charges ${deNom(x.k.slice(3))}` : `Dépenses ${deNom(x.k)}`), x.m];
    r += ruban(X[0] + L, y0, x.m * k, X[1], x.y, x.h, c, libre || dans); y0 += x.m * k;
    b += barre(X[1], x.y, x.h, c); mots += mot(X[1] + L + 6, x.haut + Math.max(x.h, MIN) / 2, X[2] - X[1] - L - 7, groupe(x.k), x.m, x.k);
    let yg = x.y;
    for (const e of x.f) {
      const hg = x.h * e.m / x.m, ce = /^r:[ab]$/.test(e.k) ? `--${e.k[2]}-f` : c;
      if (ui.feuille === e.k) choisi = [/^r:[ab]$/.test(e.k) ? `Épargne ${deNom(e.k[2])}` : GROUPES[x.k] ? lib(e) : `${lib(e)}, ${nom(x.k.replace('ch-', ''))}`, e.m];
      r += ruban(X[1] + L, yg, hg, X[2], e.y, e.h, c, libre || ui.feuille === x.k || ui.feuille === e.k); yg += hg;
      b += barre(X[2], e.y, e.h, ce); mots += mot(X[2] + L + 6, e.c, W - X[2] - L - 6, lib(e), e.m, e.k);
    }
  }
  const pc = m => (Math.round(m * 1000 / t.revenus) / 10).toLocaleString('fr-FR');
  return `<p class="dit" aria-live="polite">${choisi ? `<b>${esc(choisi[0])}</b> : ${E(choisi[1])}, soit ${pc(choisi[1])} % de vos revenus` : `<b>${E(t.revenus, { rond: true })}</b> de revenus. Touche un poste pour voir sa part.`}</p>
    <div class="arbre" style="height:${H}px"><svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true">${r}${b}</svg>${mots}</div>
    <p class="note" style="margin-top:14px">Charges du mois entier et dépenses déjà saisies. L’épargne est ce qu’il reste.</p>
    <button class="btn s l" style="margin-top:12px" data-a="charge">${icone('plus')}Ajouter une charge fixe</button>`;
}
let largeur = innerWidth;
addEventListener('resize', () => { if (innerWidth !== largeur) { largeur = innerWidth; if (S.phase === 'pret') afficher(); } });

/* ---------- Écrans avant le budget ---------- */
const champ = (n, l, a = '') => `<label class="ch">${l}<input name="${n}" id="f-${n}" ${a}></label>`;
const avant = {
  connexion: () => `<section class="accueil0"><h1>Budget à deux</h1><p>${ui.auth === 'inscription' ? 'Crée ton compte. Un e-mail et un mot de passe propres à cette app suffisent : ne réutilise pas celui de ta banque.' : 'Connecte-toi pour retrouver votre budget.'}</p>
    <form data-f="auth" novalidate>${champ('mail', 'E-mail', 'type="email" autocomplete="username" inputmode="email" autocapitalize="none"')}${champ('mdp', ui.auth === 'inscription' ? 'Mot de passe (12 caractères minimum)' : 'Mot de passe', `type="password" autocomplete="${ui.auth === 'inscription' ? 'new' : 'current'}-password"`)}<p class="err" hidden></p>
    <button class="btn l">${ui.auth === 'inscription' ? 'Créer mon compte' : 'Se connecter'}</button></form>
    <button class="lien" data-a="auth">${ui.auth === 'inscription' ? 'J’ai déjà un compte' : 'Première fois ? Créer mon compte'}</button>${ui.auth === 'inscription' ? '' : '<button class="lien" data-a="oublie">Mot de passe oublié</button>'}</section>`,
  foyer: () => `<section class="accueil0"><h1>Votre budget</h1><form data-f="creer"><p>Tu es la première personne à t’inscrire ?</p><div class="cote">${champ('moi', 'Ton prénom', 'required maxlength="20" autocomplete="off"')}${champ('autre', 'Son prénom', 'required maxlength="20" autocomplete="off"')}</div><p class="err" hidden></p><button class="btn l">Créer notre budget</button></form>
    <form data-f="rejoindre" style="border-top:1px solid var(--trait);padding-top:18px"><p>Ta moitié l’a déjà créé ?</p>${champ('code', 'Code d’invitation', 'required autocapitalize="characters" autocomplete="off" placeholder="XXXX XXXX XXXX"')}<p class="err" hidden></p><button class="btn s l">Rejoindre avec ce code</button></form>
    <button class="lien" data-a="sortir">Changer de compte</button></section>`,
  depart: () => `<section class="accueil0"><h1>Les bases</h1><p>Tout se modifie plus tard, mois par mois.</p><form data-f="depart"><div class="cote">${champ('ra', `Revenu net ${esc(deNom('a'))}`, 'required inputmode="decimal" placeholder="0,00"')}${champ('rb', `Revenu net ${esc(deNom('b'))}`, 'required inputmode="decimal" placeholder="0,00"')}</div>
    ${champ('loyer', 'Loyer par mois', 'inputmode="decimal" placeholder="0,00"')}
    <p class="note">Le loyer est payé par le compte joint, que vous alimentez moitié-moitié.</p><p class="err" hidden></p><button class="btn l">Commencer</button></form></section>`,
};

/* ---------- Affichage ---------- */
let ecran = '';
function afficher() {
  let e = S.phase;
  if (e === 'pret' && !S.docs.shared.config?.settings) e = S.serveur ? 'depart' : 'chargement';
  nav.hidden = e !== 'pret';
  const accueil = e === 'pret' && ui.vue === 'accueil';
  document.body.dataset.vue = accueil ? 'accueil' : 'autre';
  document.body.toggleAttribute('data-demo', !!S.demo);
  document.querySelectorAll('meta[name=theme-color]').forEach((m, i) => { m.content = ['#ffffff', '#191210'][i]; });
  if (e !== 'pret') {
    // Ne pas effacer une saisie en cours quand la synchronisation rafraîchit l'état.
    const cle = e + ui.auth; if (cle === ecran) return; ecran = cle;
    app.innerHTML = e === 'chargement' ? '<p class="attente">Ouverture du budget…</p>' : avant[e]();
    return;
  }
  ecran = '';
  const y = scrollY, act = document.activeElement, foc = act?.dataset?.a && app.contains(act) ? [act.dataset.a, act.dataset.x] : null;
  app.innerHTML = (S.demo ? `<div class="demo"><span>Démo : téléphone ${esc(deNom(S.moi))}</span><button data-a="telephone">Voir celui ${esc(deNom(C.autre(S.moi)))}</button></div>` : '') + vues[ui.vue]();
  const parent = ui.vue === 'bilan' ? ui.retour : ['reglages', 'categories'].includes(ui.vue) ? 'accueil' : ui.vue;
  nav.innerHTML = [['accueil', 'accueil', 'Accueil'], ['budget', 'budget', 'Budget'], null, ['depenses', 'liste', 'Dépenses'], ['epargne', 'epargne', 'Épargne']].map(n => n
    ? `<button data-a="vue" data-x="${n[0]}" ${parent === n[0] ? 'aria-current="page"' : ''}>${icone(n[1])}${n[2]}</button>`
    : `<button class="plus" data-a="depense" aria-label="Ajouter une dépense">${icone('plus')}</button>`).join('');
  scrollTo(0, y);
  if (foc) [...app.querySelectorAll(`[data-a="${foc[0]}"]`)].find(b => b.dataset.x === foc[1])?.focus({ preventScroll: true });
}

/* ---------- Feuilles ---------- */
function ouvrir(titre, corps, classe = '') {
  feuille.className = classe;
  feuille.innerHTML = `<form novalidate autocomplete="off"><div class="ftete"><h2 id="titre-feuille">${titre}</h2><button type="button" data-fermer aria-label="Fermer">${icone('fermer')}</button></div>${corps}<p class="err" hidden></p></form>`;
  if (!feuille.open) feuille.showModal();
  feuille.scrollTop = 0;
  return feuille.querySelector('form');
}
const fermer = () => { document.body.append(toast); if (feuille.open) feuille.close(); };
feuille.addEventListener('click', e => { if (e.target === feuille || e.target.closest('[data-fermer]')) fermer(); });
// L'événement arrive un peu après la fermeture : si une autre feuille s'est déjà ouverte, on n'y touche pas.
feuille.addEventListener('close', () => { if (feuille.open) return; document.body.append(toast); feuille.innerHTML = ''; });
const erreur = (f, t) => { const p = f.querySelector('.err:last-of-type') || f.querySelector('.err'); p.textContent = t; p.hidden = false; p.scrollIntoView({ block: 'nearest' }); };
const valeur = c => C.euros(c).replace(/[^\d,−]/g, '');
const chMontant = (n, l, v) => champ(n, l, `inputmode="decimal" placeholder="0,00" value="${v ? valeur(v) : ''}"`);
const portee = m => m < C.moisDe(ui.jour) ? `<p class="note">Mois passé : le changement ne concernera que ${esc(moisTxt(m))}.</p>`
  : `<label class="ch">Appliquer<select name="portee"><option value="suite">À partir ${esc(deMois(m))}, puis tous les mois</option><option value="seul">En ${esc(moisSeul(m))} seulement</option></select></label>`;
const seulement = (f, m) => m < C.moisDe(ui.jour) || f.portee.value === 'seul';
const segm = (n, opts, v) => `<div class="seg" data-seg="${n}">${opts.map(([k, t, c = '']) => `<button type="button" class="${c}" value="${k}" aria-pressed="${k === v}">${esc(t)}</button>`).join('')}</div>`;
const payeurs = () => [['a', nom('a'), 'pa'], ['b', nom('b'), 'pb'], ['j', 'Compte joint', 'pj']];
function brancherSeg(f, etat, apres = () => {}) {
  f.addEventListener('click', e => {
    const b = e.target.closest('[data-seg] button'); if (!b) return;
    const g = b.closest('[data-seg]'); etat[g.dataset.seg] = b.value;
    g.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); apres(g.dataset.seg);
  });
}

function feuilleDepense(e, pre) {
  const lui = C.autre(S.moi);
  if (e?.perso && e.p !== S.moi) return dire(`Seul le téléphone ${deNom(e.p)} peut modifier cette dépense.`);
  // Une dépense payée par l'autre reste dans une catégorie partagée : ses catégories à elle ne sont pas les miennes.
  const l = lignesDe(S.moi).filter(c => c.part || e?.p !== lui);
  if (e && !l.some(c => c.k === cleDe(e))) l.push({ ...catDe(e), id: e.c, k: cleDe(e), part: !e.perso });
  if (!l.length) return feuilleCategorie();
  const lcat = k => l.find(c => c.k === k);
  let der; try { der = localStorage.getItem('budget-ligne'); } catch {}
  const st = { k: e ? cleDe(e) : (lcat(pre) || lcat(der) || l[0]).k, p: e?.p || S.moi };
  let txt = e ? valeur(e.m).replace(/,00$/, '') : '', neuf = !!e;
  const touches = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', '<'];
  const f = ouvrir(e ? 'Modifier la dépense' : 'Nouvelle dépense', `<p class="montant" aria-live="polite"></p>
    <div class="cats" data-seg="k">${l.map(c => `<button type="button" value="${esc(c.k)}" aria-pressed="${c.k === st.k}">${icone(c.ic)}<span>${esc(c.n)}</span></button>`).join('')}</div>
    <div class="qui"></div>
    <div class="cote" style="gap:8px"><input class="in" type="date" name="d" id="f-d" aria-label="Date" value="${e?.d || ui.jour}" required><input class="in" name="n" id="f-n" aria-label="Note (facultatif)" placeholder="Note" maxlength="40" value="${esc(e?.n)}"></div>
    <div class="touches">${touches.map(t => `<button type="button" data-t="${t}" aria-label="${t === '<' ? 'Effacer' : t}">${t === '<' ? icone('effacer') : t}</button>`).join('')}</div>
    <div style="display:grid;grid-template-columns:${e ? 'auto 1fr' : '1fr'};gap:8px">${e ? `<button type="button" class="btn d" data-suppr aria-label="Supprimer">${icone('suppr')}</button>` : ''}<button class="btn l">Enregistrer</button></div>`, 'fdep');
  const aff = f.querySelector('.montant'), qui = f.querySelector('.qui');
  const montrer = () => { aff.textContent = (txt || '0') + ' €'; aff.classList.toggle('zero', !C.lireMontant(txt)); };
  const payeur = () => {
    if (!lcat(st.k).part) st.p = S.moi;
    qui.innerHTML = lcat(st.k).part ? segm('p', payeurs().slice(0, e?.p === 'j' ? 3 : 2), st.p)
      : `<p class="note" style="min-height:48px;display:grid;align-content:center">Payée par toi, dans une catégorie à toi.</p>`;
  };
  const taper = t => {
    if (neuf) { txt = t === '<' ? txt : ''; neuf = false; }
    if (t === '<') txt = txt.slice(0, -1);
    else if (t === ',') { if (!txt.includes(',')) txt = (txt || '0') + ','; }
    else { const v = (txt === '0' ? '' : txt) + t; if (/^\d{1,6}(,\d{0,2})?$/.test(v)) txt = v; }
    montrer();
  };
  brancherSeg(f, st, k => { if (k === 'k') payeur(); });
  f.querySelector('.touches').addEventListener('click', ev => { const b = ev.target.closest('[data-t]'); if (b) taper(b.dataset.t); });
  f.addEventListener('keydown', ev => {
    if (ev.target.matches('input')) return;
    const t = ev.key === 'Backspace' ? '<' : ev.key === '.' ? ',' : ev.key;
    if (touches.includes(t)) { ev.preventDefault(); taper(t); }
  });
  f.querySelector('[data-suppr]')?.addEventListener('click', () => {
    fermer(); ecrire([{ doc: zoneActuelle(e), champ: ['e', e.id], val: undefined }], `${E(e.m)} supprimés.`);
  });
  f.onsubmit = ev => {
    ev.preventDefault();
    const m = C.lireMontant(txt), d = f.d.value;
    if (!m) return erreur(f, 'Indique un montant.');
    if (!/^20\d\d-\d\d-\d\d$/.test(d)) return erreur(f, 'Choisis une date.');
    const c = lcat(st.k), n = { perso: !c.part, m, c: c.id, p: st.p, d, n: f.n.value.trim(), t: e?.t };
    const cle = e?.id || id(), ops = e ? opsRetrait([e]) : [];
    ops.push({ doc: zone(n), champ: ['e', cle], val: donnees(n) });
    try { localStorage.setItem('budget-ligne', st.k); } catch {}
    const mo = C.moisDe(d), av = alertes(mo).find(x => x.c.k === st.k)?.n;
    fermer();
    const inverse = store.ecrire(ops), ap = alertes(mo).find(x => x.c.k === st.k);
    const seuil = ap && ap.n !== av ? ` ${ap.c.n} : ${ap.n === 'plein' ? 'budget atteint' : 'plus de 80 % du budget'}.` : '';
    dire(`${E(m)} ${e ? 'modifiés' : 'ajoutés'}${mo !== ui.mois ? ` en ${moisSeul(mo)}` : ''}.${seuil}`, () => { store.ecrire(inverse); dire('Annulé.'); },
      () => { const x = toutes(mo).find(y => y.id === cle); if (x) feuilleDepense(x); });
  };
  payeur(); montrer(); f.querySelector('.cats [aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
}

function feuilleRevenus() {
  const r = C.reglagesDu(S.docs, ui.mois), m = ui.mois;
  const f = ouvrir(`Revenus ${esc(deMois(m))}`, `<div class="cote">${gens().map(x => chMontant('r' + x, `Net ${esc(deNom(x))}`, r.inc[x])).join('')}</div>${portee(m)}<button class="btn l">Enregistrer</button>`);
  f.onsubmit = ev => {
    ev.preventDefault();
    const a = C.lireMontant(f.ra.value || '0'), b = C.lireMontant(f.rb.value || '0');
    if (a === null || b === null) return erreur(f, 'Un des revenus n’est pas un montant valable.');
    const seul = seulement(f, m); fermer(); ecrire(opsReglages([[['inc'], { a, b }]], m, seul), 'Revenus enregistrés.');
  };
}
function feuillePartCharges() {
  const m = ui.mois, s = synth(), t = s.verser.a + s.verser.b, mienne = (S.moi === 'a' ? s.reg.bp : 10000 - s.reg.bp) / 100, lui = C.autre(S.moi);
  const f = ouvrir('Partage des charges communes', `<p class="note">Ce que chacun verse sur le compte joint pour les charges communes. Vos charges personnelles ne sont jamais partagées.</p>
    <div class="parts"><p class="rep"></p><label class="ch">Ma part<input type="range" name="pc" min="0" max="100" step="1" value="${mienne}" style="border:0;padding:0"></label></div>
    <div class="cote"><button type="button" class="btn s p" data-moitie>Moitié-moitié</button><button type="button" class="btn s p" data-prorata>Selon les revenus</button></div>${portee(m)}<button class="btn l">Enregistrer</button>`);
  const bp = () => (S.moi === 'a' ? Number(f.pc.value) : 100 - f.pc.value) * 100;
  const rep = () => { const q = C.partager(t, bp()), p = Number(f.pc.value); f.querySelector('.rep').innerHTML = [[S.moi, p], [lui, 100 - p]].map(([x, n]) => `<span>${N(x)} <b>${n} %</b>${t ? `<small class="note" style="display:block">${E(q[x], { rond: true })}</small>` : ''}</span>`).join(''); };
  const mettre = v => { f.pc.value = v; rep(); }, inc = s.reg.inc, tot = s.revenus;
  f.pc.oninput = rep; rep();
  f.querySelector('[data-moitie]').onclick = () => mettre(50);
  f.querySelector('[data-prorata]').onclick = () => tot ? mettre(Math.round(inc[S.moi] * 100 / tot)) : erreur(f, 'Indique d’abord vos revenus.');
  f.onsubmit = ev => { ev.preventDefault(); const seul = seulement(f, m), v = bp(); fermer(); ecrire(opsReglages([[['bp'], v]], m, seul), 'Partage enregistré.'); };
}

function feuilleCharge(c, pour) {
  const m = ui.mois, v = c && S.docs.shared.charges.e[c.id].v, st = { o: c ? c.o || 'j' : pour || 'j', p: c && !c.o ? c.p : 'j' }, bp = C.reglagesDu(S.docs, m).bp;
  const f = ouvrir(c ? 'Modifier la charge' : 'Nouvelle charge fixe', `<div><p class="ch">Cette charge est</p>${segm('o', [['j', 'Commune'], ...gens().map(x => [x, `À ${nom(x)}`, 'p' + x])], st.o)}</div>
    ${champ('n', 'Nom', `maxlength="30" value="${esc(c?.n)}"`)}${chMontant('m', 'Montant par mois', c?.m)}
    <div class="joint"><p class="ch">Payée avec</p>${segm('p', [['j', 'Compte joint', 'pj'], ...gens().map(x => [x, nom(x), 'p' + x])], st.p)}</div><p class="dite" aria-live="polite"></p>
    ${portee(m)}<button class="btn l">Enregistrer</button>${c ? '<button type="button" class="btn d l" data-arret>Supprimer cette charge</button>' : ''}`);
  const dite = () => {
    const x = C.lireMontant(f.m.value) || 0, q = C.partager(x, bp), com = st.o === 'j';
    f.n.placeholder = com ? 'Électricité' : 'Crédit, abonnement…'; f.querySelector('.joint').hidden = !com;
    f.querySelector('.dite').innerHTML = !com ? `<span>Compte seulement pour ${N(st.o)}</span>` : st.p !== 'j' ? `<span>Sort en entier du compte ${esc(deNom(st.p))}</span>`
      : gens().map(y => `<span>${N(y)} ${x ? E(q[y], { rond: true }) : (y === 'a' ? bp : 10000 - bp) / 100 + ' %'}</span>`).join('');
  };
  brancherSeg(f, st, dite); f.addEventListener('input', dite); dite();
  const poser = (cle, val, msg) => ecrire([{ doc: ['shared', 'charges'], champ: ['e', cle], val: Object.keys(val).length ? { v: val } : undefined }], msg);
  f.querySelector('[data-arret]')?.addEventListener('click', () => { const seul = seulement(f, m); fermer(); poser(c.id, C.changerDes(v, m, null, seul), `${c.n} supprimée ${seul ? 'en ' + moisSeul(m) : 'à partir ' + deMois(m)}.`); });
  f.onsubmit = ev => {
    ev.preventDefault();
    const n = f.n.value.trim(), x = C.lireMontant(f.m.value);
    if (!n) return erreur(f, 'Donne un nom à la charge.');
    if (!x) return erreur(f, 'Indique un montant.');
    const seul = seulement(f, m); fermer();
    poser(c?.id || id(), C.changerDes(v, m, st.o === 'j' ? { n, m: x, p: st.p } : { n, m: x, p: st.o, o: st.o }, seul), `${n} : ${st.o === 'j' ? 'charge commune' : `charge ${deNom(st.o)}`} enregistrée.`);
  };
}

function feuilleObjectif(i) {
  const o = i && S.docs.shared.objectifs.e[i], cour = C.moisDe(ui.jour);
  const f = ouvrir(o ? 'Modifier l’objectif' : 'Nouvel objectif', `${champ('n', 'Nom', `maxlength="30" value="${esc(o?.n)}" placeholder="Vacances"`)}<div class="cote">${chMontant('t', 'Somme visée', o?.t)}${chMontant('i', 'Déjà de côté', o?.i)}</div>
    ${champ('f', 'Pour quand (facultatif)', `type="month" min="${cour}" placeholder="${C.decaler(cour, 6)}" value="${o?.f || ''}"`)}<button class="btn l">Enregistrer</button>
    ${o ? `<ul class="lignes">${Object.entries(o.c || {}).sort((x, y) => y[1].d.localeCompare(x[1].d)).map(([k, v]) => `<li class="inter"><span>${E(v.m)}<br><small class="note">${N(v.p)}, ${jourTxt(v.d)}</small></span><button type="button" class="lien" data-v="${esc(k)}">Supprimer</button></li>`).join('')}</ul><button type="button" class="btn d l" data-suppr>Supprimer l’objectif</button>` : ''}`);
  const doc = ['shared', 'objectifs'];
  f.querySelector('[data-suppr]')?.addEventListener('click', () => { fermer(); ecrire([{ doc, champ: ['e', i], val: undefined }], `Objectif ${o.n} supprimé.`); });
  f.querySelectorAll('[data-v]').forEach(b => { b.onclick = () => { fermer(); ecrire([{ doc, champ: ['e', i, 'c', b.dataset.v], val: undefined }], 'Versement supprimé.'); }; });
  f.onsubmit = ev => {
    ev.preventDefault();
    const n = f.n.value.trim(), t = C.lireMontant(f.t.value), d = C.lireMontant(f.i.value || '0'), q = f.f.value;
    if (!n) return erreur(f, 'Donne un nom à l’objectif.');
    if (!t) return erreur(f, 'Indique la somme visée.');
    if (d === null) return erreur(f, 'La somme déjà de côté n’est pas valable.');
    if (q && !/^20\d\d-(0[1-9]|1[0-2])$/.test(q)) return erreur(f, 'Écris la date sous la forme 2027-06.');
    if (q && q < cour && q !== o?.f) return erreur(f, 'Choisis un mois à venir.');
    fermer();
    const cle = i || id(), ch = { n, t, i: d, f: q || null, de: o?.de || cour };
    ecrire(Object.entries(ch).map(([k, val]) => ({ doc, champ: ['e', cle, k], val })), `Objectif ${n} enregistré.`);
  };
}
function feuilleVerser(i) {
  const o = S.docs.shared.objectifs.e[i], s = C.objectif(o, C.moisDe(ui.jour)), st = { p: 'j' };
  const f = ouvrir(`Verser pour ${esc(o.n)}`, `${chMontant('m', 'Montant', Math.max(0, s.requis - s.verse))}${segm('p', payeurs(), st.p)}<p class="note">L’app note le versement, elle ne déplace pas d’argent.</p><button class="btn l">Enregistrer</button>`);
  brancherSeg(f, st);
  f.onsubmit = ev => {
    ev.preventDefault(); const m = C.lireMontant(f.m.value); if (!m) return erreur(f, 'Indique un montant.');
    fermer(); ecrire([{ doc: ['shared', 'objectifs'], champ: ['e', i, 'c', id()], val: { m, p: st.p, d: ui.jour } }], `${E(m)} versés pour ${o.n}.`);
  };
}
const ILLUSTRATIONS = [...CATS.map(c => c[0]), 'animaux', 'enfant', 'cadeau', 'voyage', 'voiture', 'essence', 'vetements', 'sport', 'etudes', 'telephone', 'tele', 'cafe', 'beaute', 'jeux', 'musique', 'plante', 'travaux', 'cat'];
const nb = n => `${n} dépense${n > 1 ? 's' : ''}`;
// Toutes les dépenses partagées, ou toutes les miennes, pour un mois ou pour tous.
function depenses(part, mois) {
  const ms = mois ? [mois] : [...new Set([...Object.keys(S.docs.shared), ...Object.keys(S.docs.priv), ...Object.keys(S.docs.visible[S.moi])].filter(k => k.startsWith('m-')).map(k => k.slice(2)))];
  return ms.flatMap(m => part ? C.communes(S.docs, m) : C.perso(S.docs, S.moi, S.moi, m));
}
const opsRetrait = l => l.map(e => ({ doc: zoneActuelle(e), champ: ['e', e.id], val: undefined }));
// Range des dépenses dans une autre ligne. Dans une catégorie à moi, elles sont forcément payées par moi.
const opsDeplacer = (l, part, c) => l.flatMap(e => { const n = { ...e, c, perso: !part, p: part ? e.p : S.moi }; return [...opsRetrait([e]), { doc: zone(n), champ: ['e', e.id], val: donnees(n) }]; });

// Ce qu'une ligne contient ce mois-ci : c'est là qu'on corrige une dépense.
function feuilleLigne(k) {
  const x = ui.budget, mien = x === S.moi, m = ui.mois, c = budgetDe(x).l.find(y => y.k === k); if (!c) return;
  const tt = toutes(m).filter(e => cleDe(e) === k && (c.part || e.p === x)), l = tt.filter(e => e.p === x || e.p === 'j'), v = C.parPersonne(tt);
  const f = ouvrir(esc(c.n), `<p style="font-size:19px"><b>${E(c.d)}</b>${c.b ? ` sur ${E(c.b, { rond: true })}` : ''} en ${esc(moisSeul(m))}</p>
    ${c.part ? `<p class="note">Partagée : ${c.t ? `${E(c.t, { rond: true })} à deux, ` : ''}déjà payé ${E(v.a)} par ${esc(nom('a'))} et ${E(v.b)} par ${esc(nom('b'))}.</p>` : ''}
    ${l.length ? `<ul class="lignes">${l.map(e => `<li><button type="button" class="lig corr" data-dep="${esc(e.id)}"><span><b>${esc(e.n || c.n)}</b><small>${esc(maj1(jourTxt(e.d)))}</small></span><span class="m">${E(e.m)}</span>${mien || c.part ? icone('crayon') : ''}</button></li>`).join('')}</ul>` : `<p class="note">Aucune dépense ${mien ? '' : esc(deNom(x)) + ' '}ici pour le moment.</p>`}
    ${mien ? `<button type="button" class="btn l" data-plus>${icone('plus')}Ajouter une dépense</button>` : ''}${mien || c.part ? '<button type="button" class="btn s l" data-mod>Modifier la catégorie</button>' : ''}`);
  f.onsubmit = ev => ev.preventDefault();
  f.querySelectorAll('[data-dep]').forEach(b => b.addEventListener('click', () => feuilleDepense(l.find(e => e.id === b.dataset.dep))));
  f.querySelector('[data-plus]')?.addEventListener('click', () => feuilleDepense(null, k));
  f.querySelector('[data-mod]')?.addEventListener('click', () => feuilleCategorie(k));
}

function feuilleVieux() {
  const mois = ui.mois, cs = lignesDe(S.moi), l = toutes(mois).filter(e => (e.p === S.moi || (e.p === 'j' && !e.perso)) && (!e.perso || e.vis) && !cs.some(c => c.k === cleDe(e))); if (!l.length) return;
  const t = C.somme(l, e => e.m), un = l.length === 1;
  const f = ouvrir('Catégories supprimées', `<p class="note">${nb(l.length)} en ${esc(moisTxt(mois))}, dans des catégories que tu n’as plus.</p>
    <ul class="lignes vieux">${l.map(e => `<li class="inter"><span>${esc(e.n || catDe(e).n)}<small class="note" style="display:block;font-weight:400">${esc(catDe(e).n)}, le ${Number(e.d.slice(8))}</small></span><span>${E(e.m)}</span></li>`).join('')}</ul>
    <button type="button" class="btn d l" data-suppr>Supprimer ${un ? 'cette dépense' : `ces ${nb(l.length)}`} (${E(t)})</button>
    <p class="note">${un ? 'Elle ne sera plus comptée' : 'Elles ne seront plus comptées'} nulle part. À utiliser pour un essai ou une erreur.</p>
    <div><p class="note" style="margin-bottom:6px">Ou ${un ? 'la garder et la' : 'les garder et les'} ranger dans :</p><div class="cats">${cs.map(c => `<button type="button" data-vers="${esc(c.k)}">${icone(c.ic)}<span>${esc(c.n)}</span></button>`).join('')}</div></div>`);
  f.onsubmit = ev => ev.preventDefault();
  f.querySelector('[data-suppr]').addEventListener('click', () => { fermer(); ecrire(opsRetrait(l), `${E(t)} supprimés.`); });
  f.querySelectorAll('[data-vers]').forEach(b => b.addEventListener('click', () => {
    const c = cs.find(x => x.k === b.dataset.vers); fermer(); ecrire(opsDeplacer(l, c.part, c.id), `${E(t)} rangés dans ${c.n}.`);
  }));
}

function feuilleCategorie(k) {
  const lui = C.autre(S.moi), m = ui.mois, r = C.reglagesDu(S.docs, m), mb = C.valeurAu(fiche(S.moi).bud, m) || {};
  const c = k && lignesDe(S.moi, true).find(x => x.k === k), avant = c ? c.part : null, st = { ic: c?.ic || 'cat' };
  const v = !c ? 0 : avant ? r.bud?.[c.id] : mb[c.id], pa = avant ? r.par?.[c.id] ?? 5000 : 5000, mienne = (S.moi === 'a' ? pa : 10000 - pa) / 100;
  const siennes = c ? depenses(avant).filter(e => cleDe(e) === k) : [];
  const f = ouvrir(c ? 'Modifier la catégorie' : 'Nouvelle catégorie', `${champ('n', 'Nom', `maxlength="18" value="${esc(c?.n)}" placeholder="Courses"`)}
    ${chMontant('m', 'Montant par mois', v)}
    <label class="inter"><span>Partager avec ${esc(nom(lui))}</span><input type="checkbox" role="switch" name="part" ${avant ? 'checked' : ''}></label>
    <div class="parts" ${avant ? '' : 'hidden'}><p class="rep"></p><label class="ch">Ma part<input type="range" name="pc" min="0" max="100" step="5" value="${mienne}" style="border:0;padding:0"></label></div>
    ${portee(m)}
    <details><summary>Illustration <span class="choix">${icone(st.ic)}</span></summary><div class="illus" data-seg="ic">${ILLUSTRATIONS.map(i => `<button type="button" value="${i}" aria-label="${i}" aria-pressed="${i === st.ic}">${icone(i)}</button>`).join('')}</div></details>
    <button class="btn l">Enregistrer</button>
    ${c ? `${siennes.length ? `<label class="inter"><span>Supprimer aussi ses dépenses<small class="note" style="display:block;font-weight:400">${nb(siennes.length)}${avant ? ' à vous deux' : ''}, ${E(C.somme(siennes, e => e.m))}, tous les mois compris</small></span><input type="checkbox" role="switch" name="avec"></label>` : ''}<button type="button" class="btn d l" data-suppr>Supprimer la catégorie</button>${avant ? '<p class="note">Elle est partagée : elle disparaît chez vous deux.</p>' : ''}` : ''}`);
  const parts = () => {
    f.querySelector('.parts').hidden = !f.part.checked;
    const x = C.lireMontant(f.m.value) || 0, p = Number(f.pc.value), q = C.partager(x, (S.moi === 'a' ? p : 100 - p) * 100);
    f.querySelector('.rep').innerHTML = [[S.moi, p], [lui, 100 - p]].map(([s, n]) => `<span>${N(s)} <b>${x ? E(q[s], { rond: true }) : n + ' %'}</b></span>`).join('');
    f.querySelector('[for=f-m], label:has([name=m])').firstChild.textContent = f.part.checked ? 'Montant à deux par mois' : 'Montant par mois';
  };
  f.addEventListener('input', parts); parts();
  brancherSeg(f, st, () => { f.querySelector('.choix').innerHTML = icone(st.ic); });
  f.querySelector('[data-suppr]')?.addEventListener('click', () => {
    if (lignesDe(S.moi).length < 2) return erreur(f, 'Garde au moins une catégorie.');
    const avec = f.avec?.checked; fermer();
    ecrire([...opsCat(avant, c.id, { off: true }), ...(avec ? opsRetrait(siennes) : [])], `${c.n} : supprimée${avec ? ', avec ses dépenses' : ''}.`);
  });
  f.onsubmit = ev => {
    ev.preventDefault();
    const n = f.n.value.trim(), x = C.lireMontant(f.m.value || '0'), part = f.part.checked, p = Number(f.pc.value) * 100, a = S.moi === 'a' ? p : 10000 - p;
    if (!n) return erreur(f, 'Donne un nom à la catégorie.');
    if (x === null) return erreur(f, 'Ce montant n’est pas valable.');
    const bouge = c && part !== avant, memes = lignesDe(S.moi, true).filter(y => y.k !== k && C.simple(y.n) === C.simple(n)), nouveau = !c || C.simple(c.n) !== C.simple(n);
    if (nouveau && memes.some(y => !y.off)) return erreur(f, 'Tu as déjà une catégorie de ce nom. Touche son crayon pour la modifier ou la partager.');
    // Même nom qu'une catégorie supprimée du même genre : elle revient, avec ses anciennes dépenses.
    const revient = (!c || bouge) && memes.find(y => y.off && y.part === part);
    if (bouge && memes.some(y => !y.off && y.part === part)) return erreur(f, 'Une autre catégorie porte déjà ce nom.');
    const cible = c && !bouge ? c.id : revient?.id || id(), seul = seulement(f, m); fermer();
    const ops = opsCat(part, cible, { n, ic: st.ic === 'cat' && revient ? revient.ic : st.ic, off: undefined });
    ops.push(...(part ? opsReglages([[['bud', cible], x], [['par', cible], a]], m, seul) : C.opsDes(FICHE(), 'bud', fiche(S.moi).bud, m, [[[cible], x]], seul)));
    // Partager, ou reprendre pour moi : mes dépenses suivent la catégorie, celles de l'autre restent les siennes.
    if (bouge) ops.push(...opsCat(avant, c.id, { off: true }), ...opsDeplacer(siennes.filter(e => e.p === S.moi && (part ? e.vis : true)), part, cible));
    ecrire(ops, `${n} : ${bouge ? (part ? `partagée avec ${nom(lui)}` : 'rien qu’à toi') : c ? 'modifiée' : revient ? 'remise' : 'ajoutée'}.`);
  };
}
function deplacer(k, sens) {
  const act = lignesDe(S.moi).map(c => c.k), voisin = act[act.indexOf(k) + sens]; if (!voisin) return;
  const l = lignesDe(S.moi, true).map(c => c.k).filter(x => x !== k); l.splice(l.indexOf(voisin) + (sens > 0 ? 1 : 0), 0, k);
  ecrire([{ doc: FICHE(), champ: ['ordre'], val: l }], '', true);
}

/* ---------- Passage aux budgets visibles à deux ----------
   Avant, le perso était caché. Rien de ce qui était privé n'est montré sans l'accord de la personne, sur son téléphone. */
const secrets = () => {
  const vus = S.docs.visible[S.moi].noms?.cats || {}, caches = depenses(false).filter(e => !e.vis);
  const noms = Object.entries(prefs().cats || {}).filter(([i, c]) => c.n && !vus[i] && !categories(true).some(x => C.simple(x.n) === C.simple(c.n)));
  return { caches, autres: noms.length + Object.values(prefs().bud || {}).filter(Boolean).length };
};
function opsPassage(montrer) {
  const mes = depenses(false).filter(e => montrer || e.vis), pris = new Set(mes.map(e => e.c)), bud = montrer ? prefs().bud || {} : {}, f = fiche(S.moi);
  const actives = categories().map(c => C.simple(c.n)), ops = [{ doc: FICHE(), champ: ['v'], val: 1 }], vus = S.docs.visible[S.moi].noms?.cats || {};
  const cats = { ...Object.fromEntries([...pris].map(i => [i, { n: catPerso(i, S.moi).n, ic: catPerso(i, S.moi).ic }])), ...prefs().cats };
  for (const [i, c] of Object.entries(cats)) {
    const utile = pris.has(i) || bud[i] > 0;
    if (!c.n || f.cats?.[i] || (!utile && (c.off || actives.includes(C.simple(c.n))))) continue;
    if (!montrer && !utile && !vus[i] && !CATS.some(x => x[0] === i && x[1] === c.n)) continue;
    ops.push({ doc: FICHE(), champ: ['cats', i], val: { n: c.n, ic: c.ic || 'cat', ...(c.off && { off: true }) } });
  }
  if (Object.values(bud).some(Boolean)) ops.push({ doc: FICHE(), champ: ['bud'], val: Object.fromEntries(Object.entries({ '2000-01': {}, ...f.bud }).map(([m, v]) => [m, { ...bud, ...v }])) });
  if (montrer) for (const e of mes.filter(x => !x.vis)) ops.push(...opsRetrait([e]), { doc: zone(e), champ: ['e', e.id], val: donnees(e) });
  return ops;
}
function feuillePartage() {
  const { caches } = secrets(), lui = esc(nom(C.autre(S.moi)));
  const f = ouvrir('Vos budgets se voient à deux', `<p>Chacun a maintenant sa page Budget, et l’autre peut la consulter : catégories, montants et dépenses.</p>
    <p>${caches.length ? `Tu as <b>${nb(caches.length)} perso</b> (${E(C.somme(caches, e => e.m))}) que ${lui} ne voyait pas en détail.` : `Tu as des catégories ou des budgets perso que ${lui} ne voyait pas.`} Tu veux les montrer ?</p>
    <button type="button" class="btn l" data-oui>Les montrer</button><button type="button" class="btn s l" data-non>Les garder cachés</button>
    <p class="note">Dans les deux cas, tes nouvelles dépenses seront visibles. Ce qui reste caché compte toujours dans ton total, sans détail.</p>`);
  f.onsubmit = ev => ev.preventDefault();
  f.querySelector('[data-oui]').onclick = () => { fermer(); store.ecrire(opsPassage(true)); dire('Ton budget est visible à deux.'); };
  f.querySelector('[data-non]').onclick = () => { fermer(); store.ecrire(opsPassage(false)); dire('Ces dépenses restent cachées.'); };
}

function feuillePrenoms() {
  const f = ouvrir('Prénoms', `<div class="cote">${champ('a', 'Première personne', `maxlength="20" value="${esc(S.noms.a)}"`)}${champ('b', 'Deuxième personne', `maxlength="20" value="${esc(S.noms.b)}"`)}</div><button class="btn l">Enregistrer</button>`);
  f.onsubmit = ev => { ev.preventDefault(); const a = f.a.value.trim(), b = f.b.value.trim(); if (!a || !b) return erreur(f, 'Il faut les deux prénoms.'); fermer(); store.renommer({ a, b }); dire('Prénoms enregistrés.'); };
}
function feuilleInviter() {
  const code = S.code.match(/.{4}/g).join(' ');
  const f = ouvrir(`Inviter ${esc(nom('b'))}`, `<p>Sur son iPhone : ouvrir la même adresse, créer son compte, puis saisir ce code.</p><p class="code">${code}</p><p class="note">Il ne sert qu’une fois. Ensuite, plus personne ne peut entrer.</p><button class="btn l">Copier le code</button>`);
  f.onsubmit = async ev => { ev.preventDefault(); try { await navigator.clipboard.writeText(code); dire('Code copié.'); } catch { dire('Copie impossible : appuie longuement sur le code.'); } };
}

/* ---------- Export ---------- */
async function exporter(quoi) {
  const eur = c => (c < 0 ? '-' : '') + Math.floor(Math.abs(c) / 100) + ',' + String(Math.abs(c) % 100).padStart(2, '0'), cour = C.moisDe(ui.jour);
  const L = [], fr = d => d.split('-').reverse().join('/'), remb = Object.values(S.docs.shared.reglements?.e || {});
  const cles = [...Object.keys(S.docs.shared), ...Object.keys(S.docs.priv), ...SLOTS.flatMap(s => Object.keys(S.docs.visible[s]))].filter(k => k.startsWith('m-')).map(k => k.slice(2))
    .concat(Object.values(S.docs.shared.charges?.e || {}).flatMap(c => Object.keys(c.v))).sort();
  const mois = quoi === 'mois' ? [ui.mois] : [];
  if (quoi !== 'mois') for (let m = cles[0] || cour, f = [cour, cles.at(-1) || cour].sort()[1]; m <= f; m = C.decaler(m, 1)) mois.push(m);
  for (const m of mois) {
    for (const e of toutes(m)) L.push([e.d, e.perso ? 'Dépense perso' : 'Dépense partagée', e.n, catDe(e).n, eur(e.m), nom(e.p)]);
    if (m <= cour) for (const c of C.chargesDu(S.docs, m)) L.push([m, c.o ? 'Charge perso' : 'Charge commune', c.n, 'Charges fixes', eur(c.m), nom(c.p)]);
    const o = C.autre(S.moi), h = C.masque(S.docs, S.moi, o, m);
    if (h) L.push([`${m}-${C.nbJours(m)}`, 'Total perso sans détail', '', '', eur(h), nom(o)]);
    for (const r of remb) if (C.moisDe(r.d) === m) L.push([r.d, 'Remboursement', `à ${nom(C.autre(r.p))}`, '', eur(r.m), nom(r.p)]);
    for (const x of Object.values(S.docs.shared.objectifs?.e || {})) for (const v of Object.values(x.c || {})) if (C.moisDe(v.d) === m) L.push([v.d, 'Épargne', x.n, '', eur(v.m), nom(v.p)]);
  }
  L.sort((x, y) => x[0].localeCompare(y[0]));
  const texte = C.csv([['Date', 'Type', 'Libellé', 'Catégorie', 'Montant', 'Payé par'], ...L.map(([d, ...r]) => [fr(d), ...r])]);
  const nomF = `budget-${quoi === 'mois' ? ui.mois : 'complet-' + ui.jour}.csv`, fichier = new File([texte], nomF, { type: 'text/csv' });
  if (window.claude) return dire('L’export fonctionne dans l’app installée, pas dans cet aperçu.');
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [fichier] })) {
    try { await navigator.share({ files: [fichier] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(fichier); a.download = nomF; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000); dire(`${L.length} lignes exportées.`);
}

/* ---------- Actions ---------- */
const actions = {
  // La barre du bas ramène au mois en cours sur l'accueil ; le bouton Retour garde le mois affiché.
  vue: x => { if (x === 'accueil') ui.mois = C.moisDe(ui.jour); if (x === 'depenses' && ui.vue !== x) ui.filtre = 'tout'; actions.retour(x); },
  retour: x => { toast.innerHTML = ''; if (x === 'budget' && ui.vue !== 'budget') ui.budget = S.moi; ui.vue = x; afficher(); scrollTo(0, 0); },
  bilan: x => { ui.retour = ui.vue; ui.mois = x; actions.retour('bilan'); },
  plier: x => { const p = { ...plis(), [x]: !plis()[x] }; try { localStorage.setItem('budget-plis', JSON.stringify(p)); } catch {} afficher(); },
  mois: x => { ui.mois = C.decaler(ui.mois, Number(x)); afficher(); },
  budget: x => { ui.budget = x; scrollTo(0, 0); ui.feuille = null; afficher(); }, filtre: x => { ui.filtre = x; afficher(); },
  depense: x => feuilleDepense(x ? toutes(ui.mois).find(e => e.id === x) : null),
  charge: x => x?.[0] === '+' ? feuilleCharge(null, x[1]) : feuilleCharge(x ? C.chargesDu(S.docs, ui.mois).find(c => c.id === x) : null),
  revenus: feuilleRevenus, partcharges: feuillePartCharges, objectif: feuilleObjectif, verser: feuilleVerser,
  categorie: feuilleCategorie, lignecat: feuilleLigne, partage: feuillePartage, prenoms: feuillePrenoms, inviter: feuilleInviter, export: exporter,
  feuille: x => { ui.feuille = ui.feuille === x ? null : x; afficher(); },
  vieux: feuilleVieux, monter: x => deplacer(x, -1), descendre: x => deplacer(x, 1),
  remettre: x => { const c = lignesDe(S.moi, true).find(y => y.k === x); ecrire(opsCat(c.part, c.id, { off: undefined }), `${c.n} : remise.`); },
  telephone: () => { store.changerTelephone(); if (ui.budget !== 'arbre') ui.budget = S.moi; afficher(); }, reinit: () => { store.reinitialiser(); dire('Données de démonstration remises.'); },
  auth: () => { ui.auth = ui.auth === 'inscription' ? 'connexion' : 'inscription'; afficher(); },
  async oublie() {
    const f = app.querySelector('form'); if (!f.mail.value) return erreur(f, 'Écris d’abord ton e-mail.');
    try { await store.oublie(f.mail.value.trim()); dire('Si ce compte existe, un e-mail vient de partir.'); } catch (e) { erreur(f, enClair(e)); }
  },
  sortir: () => {
    if (S.attente) return dire('Des ajouts ne sont pas encore envoyés. Reconnecte-toi au réseau d’abord.');
    store.deconnecter();
  },
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (b && !feuille.contains(b)) actions[b.dataset.a](b.dataset.x);
});
app.addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, b = f.querySelector('button.btn'); f.querySelector('.err').hidden = true;
  const v = n => f[n].value.trim();
  if (f.dataset.f === 'depart') {
    const a = C.lireMontant(v('ra')), c = C.lireMontant(v('rb')), l = C.lireMontant(v('loyer') || '0');
    if (a === null || c === null || l === null) return erreur(f, 'Un des montants n’est pas valable.');
    const ops = [{ doc: ['shared', 'config'], champ: ['settings'], val: { '2000-01': { inc: { a, b: c }, bp: 5000, bud: BUDGETS } } }];
    if (l) ops.push({ doc: ['shared', 'charges'], champ: ['e', 'loyer'], val: { v: { [C.moisDe(ui.jour)]: { n: 'Loyer', m: l, p: 'j' } } } });
    return void store.ecrire(ops);
  }
  b.disabled = true;
  try {
    // L'adresse de l'app est publique : le mot de passe est la vraie barrière.
    if (f.dataset.f === 'auth' && ui.auth === 'inscription' && f.mdp.value.length < 12) throw { code: 'court' };
    if (f.dataset.f === 'auth') await store[ui.auth === 'inscription' ? 'inscrire' : 'connecter'](v('mail'), f.mdp.value);
    if (f.dataset.f === 'creer') { if (!v('moi') || !v('autre')) throw { message: 'il manque un prénom' }; await store.creer({ a: v('moi'), b: v('autre') }); }
    if (f.dataset.f === 'rejoindre') await store.rejoindre(v('code'));
  } catch (x) { erreur(f, enClair(x)); }
  b.disabled = false;
});

/* ---------- Démarrage ---------- */
let repare = false, pose = ''; const passage = {};
const changer = e => {
  S = e;
  if (!repare && store && S.phase === 'pret' && S.serveur && S.docs.shared.config) {
    repare = true;
    const ops = C.reparerCategories(S.docs, CATS); if (ops.length) return void store.ecrire(ops);
  }
  if (repare && S.serveur && S.phase === 'pret' && S.docs.shared.config?.settings && !fiche(S.moi).v && !passage[S.moi]) {
    passage[S.moi] = true;
    const x = secrets();
    if (!x.caches.length && !x.autres) return void store.ecrire(opsPassage(true));
    afficher(); if (!feuille.open) feuillePartage(); return;
  }
  // Le mois en cours a toujours sa propre copie des réglages : ensuite, chaque téléphone n'y écrit que ce qu'il change.
  const regl = S.phase === 'pret' && S.serveur && S.docs.shared.config?.settings, m = C.moisDe(C.isoJour());
  if (store && regl && !(m in regl) && pose !== m) { pose = m; return void store.ecrire([{ doc: CONFIG, champ: ['settings', m], val: C.valeurAu(regl, m) }]); }
  afficher();
};
document.addEventListener('visibilitychange', () => {
  const j = C.isoJour();
  if (!document.hidden && j !== ui.jour) { if (ui.mois === C.moisDe(ui.jour)) ui.mois = C.moisDe(j); ui.jour = j; afficher(); }
});
let conf = config; try { conf = window.BUDGET_CONFIG || config; } catch {}
if (conf) {
  stockageFirebase(changer, conf, dire).then(s => { store = s; }).catch(e => { app.innerHTML = `<p class="attente">${esc(enClair(e))}</p>`; });
  if (!conf.emulateur && 'serviceWorker' in navigator) {
    // Une nouvelle version s'affiche dès qu'elle est prête, sauf pendant une saisie.
    const deja = navigator.serviceWorker.controller; let fait = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (deja && !fait && !feuille.open && S.phase === 'pret') { fait = true; location.reload(); } });
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
} else {
  let noms; try { noms = window.BUDGET_NOMS; } catch {}
  store = stockageDemo(changer, depart(noms));
}
