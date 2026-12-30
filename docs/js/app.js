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
const ui = { vue: 'accueil', mois: C.moisDe(C.isoJour()), budget: 'commun', cats: 'commun', qui: 'tout', feuille: null, jour: C.isoJour(), auth: 'connexion', filtre: 'tout' };

/* ---------- Vocabulaire ---------- */
const CATS = [['courses', 'Courses'], ['restos', 'Restos'], ['transport', 'Transport'], ['maison', 'Maison'], ['loisirs', 'Loisirs'], ['sante', 'Santé'], ['autres', 'Autres']];
const BUDGETS = { courses: 40000, restos: 12000, transport: 10000, maison: 10000, loisirs: 10000, sante: 5000, autres: 8000 };
const mots = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }), jourF = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
const dt = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d || 1); };
const moisTxt = m => mots.format(dt(m)), maj1 = s => s[0].toUpperCase() + s.slice(1);
const moisSeul = m => moisTxt(m).split(' ')[0], deMois = m => (/^[ao]/.test(moisTxt(m)) ? 'd’' : 'de ') + moisSeul(m);
const jourTxt = d => d === ui.jour ? 'Aujourd’hui' : maj1(jourF.format(dt(d)));
const quantieme = d => (n => n === 1 ? '1er' : n)(Number(d.slice(8)));
const nom = s => s === 'j' ? 'Compte joint' : S.noms[s] || (s === 'a' ? 'Moi' : 'L’autre');
const N = s => `<span class="${s}">${esc(nom(s))}</span>`;
const deNom = s => (/^[aeiouyhéèê]/i.test(nom(s)) ? 'd’' : 'de ') + nom(s);
const categories = (tout = false) => {
  const conf = S.docs.shared.config || {}, cats = conf.cats || {}, place = i => (conf.ordre || []).indexOf(i);
  const l = [...CATS.map(([i, n]) => ({ id: i, n, ic: i, ...cats[i] })).filter(c => !c.vers),
    ...Object.entries(cats).filter(([i, c]) => c.n && !c.vers && !CATS.some(x => x[0] === i)).map(([i, c]) => ({ id: i, ic: 'cat', ...c })).sort((a, b) => a.n.localeCompare(b.n))];
  return l.map((c, k) => ({ c, k: place(c.id) < 0 ? 1000 + k : place(c.id) })).sort((x, y) => x.k - y.k).map(x => x.c).filter(c => tout || !c.off);
};
/* Le perso a sa propre liste, privée, indépendante de la liste commune.
   Au premier lancement elle part d'une copie de la liste commune, puis chacune vit sa vie. */
const heritees = () => Object.fromEntries(categories(true).map(c => [c.id, { n: c.n, ic: c.ic, ...(c.off && { off: true }) }]));
const mesCats = () => prefs().cats || heritees();
function catsPerso(tout = false) {
  const o = prefs().ordre || categories(true).map(c => c.id), k = i => (o.indexOf(i) < 0 ? 1000 : o.indexOf(i));
  return Object.entries(mesCats()).filter(([, c]) => c.n && (tout || !c.off)).map(([i, c]) => ({ id: i, ic: 'cat', ...c })).sort((x, y) => k(x.id) - k(y.id) || x.n.localeCompare(y.n));
}
const listeCats = (perso, tout) => perso ? catsPerso(tout) : categories(tout);
const nomsDe = s => S.docs.visible[s]?.noms?.cats || {};
const catPerso = (i, s) => { const c = s === S.moi ? mesCats()[i] : nomsDe(s)[i]; return c?.n ? { id: i, ic: 'cat', ...c } : cat(i); };
const cat = i => { const c = categories(true).find(x => x.id === i); if (c) return c; const p = mesCats()[i] || nomsDe(C.autre(S.moi))[i]; return p?.n ? { id: i, ic: 'cat', ...p } : { n: 'Autres', ic: 'autres' }; };
const catDe = e => e.perso ? catPerso(e.c, e.p) : cat(e.c);
const PREFS = ['priv', 'prefs'];
function opsCopie() {
  if (prefs().cats) return [];
  const m = heritees(), v = visibles();
  return [{ doc: PREFS, champ: ['cats'], val: m }, { doc: PREFS, champ: ['ordre'], val: categories(true).map(c => c.id) },
    ...Object.keys(m).filter(i => v[i]).map(i => ({ doc: ['visible', S.moi, 'noms'], champ: ['cats', i], val: { n: m[i].n, ic: m[i].ic } }))];
}
// Change une catégorie dans une seule des deux listes.
function opsCat(perso, i, patch) {
  if (!perso) return Object.entries(patch).map(([k, val]) => ({ doc: ['shared', 'config'], champ: ['cats', i, k], val }));
  const ops = [...opsCopie(), ...Object.entries(patch).map(([k, val]) => ({ doc: PREFS, champ: ['cats', i, k], val }))], c = { ...mesCats()[i], ...patch };
  if (visibles()[i] && ('n' in patch || 'ic' in patch)) ops.push({ doc: ['visible', S.moi, 'noms'], champ: ['cats', i], val: { n: c.n, ic: c.ic } });
  return ops;
}
const prefs = () => S.docs.priv.prefs || {};
const visibles = () => ({ courses: true, ...prefs().vis });
const synth = (m = ui.mois) => C.synthese(S.docs, S.moi, m, ui.jour);

/* ---------- Écritures et annulation ---------- */
function ecrire(ops, message, silencieux) {
  const inverse = store.ecrire(ops);
  if (!silencieux) dire(message, () => { store.ecrire(inverse); dire('Annulé.'); });
}
let minuteur;
function dire(message, annuler) {
  clearTimeout(minuteur);
  toast.innerHTML = `<div><span>${esc(message)}</span>${annuler ? '<button type="button">Annuler</button>' : ''}</div>`;
  if (annuler) toast.querySelector('button').onclick = annuler;
  // Une feuille modale passe au-dessus de tout : le message doit la rejoindre.
  (feuille.open ? feuille : document.body).append(toast);
  minuteur = setTimeout(() => { toast.innerHTML = ''; }, annuler ? 8000 : 4000);
}
const opReglages = (reg, mois, seul) => {
  const conf = S.docs.shared.config || {};
  return { doc: ['shared', 'config'], champ: ['settings'], val: C.changerDes(conf.settings, mois, reg, seul) };
};
const zone = e => !e.perso ? ['shared', 'm-' + C.moisDe(e.d)] : visibles()[e.c] ? ['visible', S.moi, 'm-' + C.moisDe(e.d)] : ['priv', 'm-' + C.moisDe(e.d)];
const zoneActuelle = e => !e.perso ? ['shared', 'm-' + C.moisDe(e.d)] : e.vis ? ['visible', S.moi, 'm-' + C.moisDe(e.d)] : ['priv', 'm-' + C.moisDe(e.d)];
const donnees = ({ m, c, p, d, n, t }) => ({ m, c, p, d, n: n || '', t: t || Date.now() });

/* ---------- Morceaux ---------- */
const moisNav = (h = 'h2') => `<div class="moisnav"><button data-a="mois" data-x="-1" aria-label="Mois précédent">${icone('gauche')}</button><${h}>${esc(maj1(moisTxt(ui.mois)))}</${h}><button data-a="mois" data-x="1" aria-label="Mois suivant">${icone('droite')}</button></div>`;
const tete = (titre, dos) => `<header class="tete">${dos ? `<div class="rang"><button class="dos" data-a="vue" data-x="${dos}" aria-label="Retour">${icone('retour')}</button></div>` : ''}<h1>${titre}</h1></header>`;
const ligne = e => {
  const c = catDe(e), sous = [e.n ? c.n : '', e.perso ? `perso ${esc(deNom(e.p))}` : ''].filter(Boolean);
  return `<li><button class="lig" data-a="depense" data-x="${esc(e.id)}"><span class="rond">${icone(c.ic)}</span><span><b>${esc(e.n || c.n)}</b><small>${e.perso ? '' : N(e.p) + (sous.length ? ' · ' : '')}${sous.join(' · ')}</small></span><span class="m">${E(e.m)}</span></button></li>`;
};
const toutes = m => [...C.communes(S.docs, m), ...SLOTS.flatMap(s => C.perso(S.docs, S.moi, s, m))].sort((x, y) => y.d.localeCompare(x.d) || (y.t || 0) - (x.t || 0));
const alertes = m => {
  const d = C.parCategorie(C.communes(S.docs, m)), b = C.reglagesDu(S.docs, m).bud || {};
  return categories().map(c => ({ c, d: d[c.id] || 0, b: b[c.id] || 0, n: C.niveau(d[c.id] || 0, b[c.id]) })).filter(x => x.n === 'proche' || x.n === 'plein');
};

/* ---------- Vues ---------- */
const vues = {
  accueil() {
    const s = synth(), qui = C.parPersonne(C.payes(S.docs, ui.mois, ui.jour)), cour = C.moisDe(ui.jour), passe = ui.mois < cour, present = ui.mois === cour;
    const j = C.nbJours(ui.mois) - Number(ui.jour.slice(8)) + 1, l = toutes(ui.mois), al = alertes(ui.mois);
    const seg = [['--s1', s.tCharges], ['--s2', s.depenses], ['--s3', s.epargne.total], ['--s4', Math.max(0, s.reste)]].filter(x => x[1] > 0);
    const bud = C.somme(categories(), c => s.reg.bud?.[c.id] || 0), libre = s.apres - bud - s.epargne.total;
    const rang = (t, n, a, x) => `<li><button class="rl" data-a="${a}" data-x="${esc(x)}"><span>${t}</span><span>${E(n)}</span></button></li>`;
    const chif = (v, t, n) => `<div><i class="pt" style="background:var(${v})"></i>${t}<b>${E(n)}</b></div>`;
    return `<section class="champ">${moisNav('h1')}
      <p>${s.reste < 0 ? 'Nous dépassons de' : passe ? 'Il nous restait' : 'Il nous reste'}</p>
      <p class="gros">${E(Math.abs(s.reste))}</p>
      <p>${s.reste > 0 && present ? (j > 1 ? `soit ${E(Math.floor(s.reste / j / 100) * 100, { rond: true })} par jour jusqu’au ${C.nbJours(ui.mois)}` : 'pour ce dernier jour du mois') : `sur ${E(s.revenus)} de revenus`}</p>
      <div class="barre" aria-hidden="true">${seg.map(([v, n]) => `<i style="flex:${n} 0 0;background:var(${v})"></i>`).join('')}</div>
      <div class="chiffres">${chif('--s1', 'Charges fixes', s.tCharges)}${chif('--s2', 'Autres dépenses', s.depenses)}${chif('--s3', passe ? 'Épargné' : 'Épargne prévue', s.epargne.total)}${chif('--s4', passe ? 'Restait' : 'Reste', s.reste)}</div>
    </section>
    <section class="deux">${SLOTS.map(x => `<div>${esc(nom(x))}, reste<strong>${E(s.resteDe[x])}</strong></div>`).join('')}</section>
    ${S.code ? `<div class="avis"><p>${esc(nom('b'))} n’a pas encore rejoint le budget.</p><button class="btn p" data-a="inviter">Inviter</button></div>` : ''}
    ${al.map(x => `<div class="avis"><p><b class="${x.n}">${esc(x.c.n)} : ${Math.floor(x.d * 100 / x.b)} % du budget</b><br>${E(x.d)} dépensés sur ${E(x.b, { rond: true })}</p><button class="lien" data-a="vue" data-x="budget">Voir</button></div>`).join('')}
    <section class="bloc" id="charges"><h2>Charges fixes <button class="lien" data-a="charge">Ajouter</button></h2>
      ${s.charges.length ? `<ul class="lignes">${s.charges.map(c => rang(esc(c.n), c.m, 'charge', c.id)).join('')}</ul><p class="rl tot"><span>Total</span><span>${E(s.tCharges)}</span></p>` : '<p class="vide">Ajoute loyer, électricité, abonnements… pour voir ce qu’il vous reste ensuite.</p>'}</section>
    <section class="bloc" id="repartir"><h2>Après les charges fixes</h2>
      <p class="grand">${E(s.apres)}</p><p class="note">${E(s.revenus)} de revenus moins ${E(s.tCharges)} de charges${passe ? '.' : ', à répartir entre vos catégories et l’épargne.'}</p>
      ${passe ? '' : `<ul class="lignes" style="margin-top:6px">${rang('Budgets des catégories communes', bud, 'vue', 'budget')}${rang('Épargne prévue', s.epargne.total, 'vue', 'epargne')}</ul>
      <p class="rl tot"><span>${libre < 0 ? 'Réparti en trop' : 'Encore à répartir'}</span><span${libre < 0 ? ' class="plein"' : ''}>${E(Math.abs(libre))}</span></p>${libre > 0 ? '<p class="note">Vos dépenses perso sont à prendre dans cette somme.</p>' : ''}`}</section>
    <button class="solde" style="border-top:1px solid var(--trait);margin-top:10px" data-a="vue" data-x="qui"><span><small>Dépenses communes payées par</small>${SLOTS.map(x => `<span class="paye"><i class="pt ${x}"></i>${esc(nom(x))} <b>${E(qui[x])}</b></span>`).join('')}</span>${icone('droite')}</button>
    <section class="bloc"><h2>Dernières dépenses <button class="lien" data-a="vue" data-x="depenses">Toutes</button></h2>
      ${l.length ? `<ul class="lignes">${l.slice(0, 6).map(ligne).join('')}</ul>` : '<p class="vide">Rien ce mois-ci. Le bouton + ajoute une première dépense.</p>'}</section>`;
  },

  depenses() {
    const f = { tout: () => true, commun: e => !e.perso, perso: e => e.perso }[ui.filtre], l = toutes(ui.mois).filter(f), masq = C.masque(S.docs, S.moi, C.autre(S.moi), ui.mois);
    let j = '';
    return `${tete('Dépenses', 'plus')}<section class="bloc" style="padding-top:0">${moisNav()}
      <div class="seg">${[['tout', 'Toutes'], ['commun', 'Communes'], ['perso', 'Perso']].map(([k, t]) => `<button data-a="filtre" data-x="${k}" aria-pressed="${ui.filtre === k}">${t}</button>`).join('')}</div>
      <ul class="lignes">${l.map(e => (e.d !== j ? `<li class="jour">${jourTxt(j = e.d)}</li>` : '') + ligne(e)).join('') || '<li class="vide">Aucune dépense ce mois-ci.</li>'}</ul>
      ${masq && ui.filtre !== 'commun' ? `<p class="note">Et ${E(masq)} de dépenses perso ${esc(deNom(C.autre(S.moi)))}, sans détail.</p>` : ''}
      <button class="btn s l" style="margin-top:16px" data-a="export" data-x="mois">${icone('export')}Exporter ce mois en CSV</button></section>`;
  },

  budget() {
    if (ui.budget === 'arbre') return `${tete('Budget')}<section class="bloc" style="padding-top:0">${moisNav()}${segBudget()}${dessinerArbre()}</section>`;
    const com = ui.budget === 'commun', d = C.parCategorie(com ? C.communes(S.docs, ui.mois) : C.perso(S.docs, S.moi, S.moi, ui.mois));
    const b = (com ? C.reglagesDu(S.docs, ui.mois).bud : prefs().bud) || {}, cs = listeCats(!com);
    const tb = C.somme(cs, c => b[c.id] || 0), td = C.somme(Object.values(d)), vieux = td - C.somme(cs, c => d[c.id] || 0);
    return `${tete('Budget')}<section class="bloc" style="padding-top:0">${moisNav()}
      ${segBudget()}
      <p style="margin:16px 0 4px;font-size:19px"><b>${E(td)}</b> dépensés${tb ? ` sur ${E(tb, { rond: true })}` : ''}</p>
      <p class="note">${com ? 'Hors charges fixes. Touche une ligne pour changer son montant ou supprimer la catégorie du commun.' : 'Visible de toi seul. Touche une ligne pour fixer un montant ou supprimer la catégorie de ton perso.'}</p>
      <ul class="lignes">${cs.map(c => {
        const x = d[c.id] || 0, m = b[c.id] || 0, n = C.niveau(x, m), r = m - x;
        return `<li><button class="bud" data-a="montantbudget" data-x="${esc(c.id)}"><span class="h">${icone(c.ic)}<span>${esc(c.n)}</span><span>${E(x)}</span></span>
          ${m ? `<span class="jauge" style="display:block" role="img" aria-label="${Math.floor(x * 100 / m)} %"><i class="${n}" style="width:${Math.min(100, x * 100 / m)}%"></i></span><span class="f"><span class="${n}">${n === 'plein' ? (r < 0 ? `Dépassé de ${E(-r)}` : 'Budget atteint') : n === 'proche' ? `Attention, reste ${E(r)}` : `Reste ${E(r)}`}</span><span>${Math.floor(x * 100 / m)} % de ${E(m, { rond: true })}</span></span>` : '<span class="f">Pas de budget fixé</span>'}</button></li>`;
      }).join('')}${vieux ? `<li><button class="bud" data-a="vieux"><span class="h">${icone('cat')}<span>Catégories supprimées</span><span>${E(vieux)}</span></span><span class="f">Touche pour supprimer ou ranger ces dépenses</span></button></li>` : ''}</ul>
      <button class="btn s l" data-a="categorie">${icone('plus')}Ajouter une catégorie</button><button class="btn s l" style="margin-top:8px" data-a="ordre">Changer l’ordre des catégories</button></section>`;
  },

  qui() {
    const tout = C.payes(S.docs, ui.mois, ui.jour), par = C.parCategorie(tout), cs = Object.keys(par).sort((u, v) => par[v] - par[u]), f = cs.includes(ui.qui) ? ui.qui : 'tout';
    const lib = k => k === '#charges' ? 'Charges fixes' : cat(k).n, l = tout.filter(e => f === 'tout' || e.c === f), t = C.parPersonne(l), ec = t.a - t.b, s = synth();
    const nb = x => { const n = l.filter(e => e.p === x).length; return n > 1 ? `${n} paiements` : n ? '1 paiement' : 'aucun paiement'; };
    return `${tete('Qui a payé quoi')}<section class="bloc" style="padding-top:0">${moisNav()}
      ${cs.length > 1 ? `<div class="puces">${['tout', ...cs].map(k => `<button data-a="qui" data-x="${esc(k)}" aria-pressed="${k === f}">${k === 'tout' ? 'Tout' : esc(lib(k))}</button>`).join('')}</div>` : ''}</section>
    <section class="deux" style="margin-top:12px">${SLOTS.map(x => `<div>${esc(nom(x))} a payé<strong>${E(t[x])}</strong><small>${nb(x)}</small></div>`).join('')}</section>
    <section class="bloc" style="padding-top:14px"><p style="font-size:18px">${!l.length ? 'Aucune dépense commune payée avec vos comptes ce mois-ci.' : ec ? `${N(ec > 0 ? 'a' : 'b')} a payé <b>${E(Math.abs(ec))}</b> de plus.` : 'Vous avez payé autant l’un que l’autre.'}</p>
      ${f === 'tout' && cs.length > 1 ? `<table style="margin-top:8px"><tr><th></th>${SLOTS.map(x => `<th>${N(x)}</th>`).join('')}</tr>${cs.map(k => [k, C.parPersonne(tout.filter(e => e.c === k))]).sort((u, v) => v[1].a + v[1].b - u[1].a - u[1].b).map(([k, v]) => `<tr><td>${esc(lib(k))}</td><td>${E(v.a)}</td><td>${E(v.b)}</td></tr>`).join('')}</table>` : ''}</section>
    ${l.length ? `<section class="bloc"><h2>${f === 'tout' ? 'Paiements' : esc(lib(f))} ${esc(deMois(ui.mois))}</h2><ul class="lignes">${l.map(e => `<li><button class="lig" data-a="${e.charge ? 'charge' : 'depense'}" data-x="${esc(e.id)}"><span class="date ${e.p}">${e.charge ? icone('charges') : quantieme(e.d)}</span><span><b>${esc(e.n || lib(e.c))}</b><small>${N(e.p)}${e.n ? ' · ' + esc(lib(e.c)) : ''}</small></span><span class="m">${E(e.m)}</span></button></li>`).join('')}</ul></section>` : ''}
    <section class="bloc"><h2>À verser sur le compte joint <button class="lien" data-a="vue" data-x="charges">Charges</button></h2>
      ${s.verser.a + s.verser.b ? `<p style="font-size:18px">${N('a')} <b>${E(s.verser.a)}</b> et ${N('b')} <b>${E(s.verser.b)}</b></p><p class="note">Le total des charges fixes ${esc(deMois(ui.mois))} payées par le compte joint : loyer, énergie, assurances, abonnements…</p>` : '<p class="note">Ajoute vos charges fixes pour calculer le virement de début de mois.</p>'}</section>`;
  },

  plus() {
    const it = [['depenses', 'liste', 'Toutes les dépenses', 'Modifier, supprimer, exporter'], ['charges', 'charges', 'Charges fixes', `${E(synth().tCharges)} ce mois-ci`],
      ['epargne', 'epargne', 'Objectifs d’épargne', 'Progression et mensualité'], ['bilan', 'bilan', 'Bilan mensuel', 'Comparé au mois précédent'],
      ['#revenus', 'banque', 'Revenus et compte joint', 'Salaires et part de chacun'], ['categories', 'cat', 'Catégories', `Ajouter, supprimer, ce que ${esc(nom(C.autre(S.moi)))} voit`], ['compte', 'reglages', 'Compte et données', 'Prénoms, invitation, export complet']];
    return `${tete('Plus')}<section class="bloc" style="padding-top:4px"><ul class="lignes">${it.map(([v, i, t, d]) => `<li><button class="lig" data-a="${v[0] === '#' ? v.slice(1) : 'vue'}" data-x="${v}"><span class="rond">${icone(i)}</span><span><b>${t}</b><small>${d}</small></span>${icone('droite')}</button></li>`).join('')}</ul></section>`;
  },

  charges() {
    const s = synth();
    return `${tete('Charges fixes', 'plus')}<section class="bloc" style="padding-top:0">${moisNav()}
      <p style="font-size:19px"><b>${E(s.tCharges)}</b> par mois, il reste <b>${E(s.apres)}</b></p>
      ${s.verser.a + s.verser.b ? `<p class="note">À verser sur le compte joint : ${N('a')} ${E(s.verser.a)}, ${N('b')} ${E(s.verser.b)}.</p>` : ''}
      <ul class="lignes">${s.charges.map(c => ligneCharge(c)).join('') || '<li class="vide">Aucune charge fixe ce mois-ci.</li>'}</ul>
      <button class="btn l" style="margin-top:12px" data-a="charge">${icone('plus')}Ajouter une charge</button></section>`;
  },

  epargne() {
    const cour = C.moisDe(ui.jour), l = Object.entries(S.docs.shared.objectifs?.e || {});
    return `${tete('Objectifs d’épargne', 'plus')}<section class="bloc" style="padding-top:4px"><ul class="lignes">${l.map(([i, o]) => {
      const s = C.objectif(o, cour), pc = Math.min(100, s.total * 100 / o.t);
      return `<li style="padding:14px 0"><button class="bud" style="padding:0" data-a="objectif" data-x="${esc(i)}"><span class="h" style="font-size:19px"><span>${esc(o.n)}</span><span>${Math.floor(pc)} %</span></span>
        <span class="jauge" style="display:block"><i class="sa" style="width:${pc}%"></i></span><span class="f"><span>${E(s.total)} sur ${E(o.t, { rond: true })}</span><span>${o.f ? 'pour ' + esc(moisTxt(o.f)) : 'sans date'}</span></span></button>
        <p style="margin:8px 0">${s.manque === 0 ? 'Objectif atteint.' : o.f ? `<b>${E(s.requis)}</b> à mettre de côté ce mois-ci${s.verse ? `, dont ${E(s.verse)} déjà versés` : ''}.` : `Il manque ${E(s.manque)}. Ajoute une date pour calculer la mensualité.`}</p>
        <button class="btn s p" data-a="verser" data-x="${esc(i)}">${icone('plus')}Verser</button></li>`;
    }).join('') || '<li class="vide">Un voyage, un matelas de sécurité, un canapé ? Crée un premier objectif : l’app calcule la somme à mettre de côté chaque mois et la retire du reste à dépenser.</li>'}</ul>
      <button class="btn l" style="margin-top:12px" data-a="objectif">${icone('plus')}Nouvel objectif</button></section>`;
  },

  bilan() {
    const p = C.decaler(ui.mois, -1), x = synth(), y = synth(p), cour = ui.mois === C.moisDe(ui.jour);
    const px = C.postes(S.docs, S.moi, ui.mois), py = C.postes(S.docs, S.moi, p);
    const lib = k => k === '#charges' ? 'Charges fixes' : k === '#masque' ? `Perso ${deNom(C.autre(S.moi))}` : cat(k).n;
    const tri = Object.entries(px).sort((u, v) => v[1] - u[1]), tot = C.somme(tri, v => v[1]), max = tri[0]?.[1] || 1;
    const dif = (u, v) => u === v ? '=' : E(u - v, { signe: true });
    const li = (t, u, v, c = '') => `<tr class="${c}"><td>${t}</td><td>${E(v)}</td><td>${E(u)}</td><td>${dif(u, v)}</td></tr>`;
    const tx = x.depenses + x.tCharges, ty = y.depenses + y.tCharges, ec = tx - ty;
    return `${tete('Bilan mensuel', 'plus')}<section class="bloc" style="padding-top:0">${moisNav()}
      <p style="font-size:24px;line-height:1.25;font-weight:650;margin:4px 0">${!ty ? `${E(tx)} dépensés, charges comprises.` : ec === 0 ? `Autant dépensé qu’en ${moisSeul(p)}.` : `${E(Math.abs(ec))} de ${ec > 0 ? 'plus' : 'moins'} qu’en ${moisSeul(p)}.`}</p>
      ${cour ? '<p class="note">Le mois est encore en cours : les chiffres vont évoluer.</p>' : ''}</section>
    <section class="bloc"><h2>Les 3 plus gros postes</h2><ul class="podium">${tri.slice(0, 3).map(([k, v]) => `<li><div class="h"><span>${esc(lib(k))}</span><span>${E(v)}</span></div><div class="jauge"><i style="width:${v * 100 / max}%"></i></div><p class="note">${Math.round(v * 100 / tot)} % des dépenses</p></li>`).join('') || '<li class="vide">Aucune dépense ce mois-ci.</li>'}</ul></section>
    <section class="bloc"><h2>Mois par mois</h2><table style="font-size:14px"><tr><th></th><th>${maj1(moisSeul(p))}</th><th>${maj1(moisSeul(ui.mois))}</th><th>Écart</th></tr>
      ${li('Revenus', x.revenus, y.revenus)}${[...new Set([...Object.keys(px), ...Object.keys(py)])].sort((u, v) => (px[v] || 0) - (px[u] || 0)).map(k => li(esc(lib(k)), px[k] || 0, py[k] || 0)).join('')}${li('Épargne', x.epargne.total, y.epargne.total)}${li('Reste', x.reste, y.reste, 't')}</table></section>`;
  },

  categories() {
    const p = ui.cats === 'perso', v = visibles(), l = listeCats(p), off = listeCats(p, true).filter(c => c.off), l2 = catsPerso();
    return `${tete('Catégories', 'plus')}<section class="bloc" style="padding-top:4px"><div class="seg">${[['commun', 'Commun'], ['perso', 'Mes perso']].map(([k, t]) => `<button data-a="cats" data-x="${k}" aria-pressed="${ui.cats === k}">${t}</button>`).join('')}</div>
      <p class="note" style="margin-top:12px">${p ? 'Ta liste à toi : la modifier ne change rien au commun.' : 'Votre liste à deux : la modifier ne change rien à vos catégories perso.'} Touche une catégorie pour la modifier ou la supprimer, les flèches changent sa place.</p>
      <ul class="lignes">${l.map((c, i) => `<li class="rangee"><button class="lig" data-a="categorie" data-x="${esc(c.id)}"><span class="rond">${icone(c.ic)}</span><b>${esc(c.n)}</b></button>
        <button class="fl" data-a="monter" data-x="${esc(c.id)}" aria-label="Monter ${esc(c.n)}" ${i ? '' : 'disabled'}>${icone('haut')}</button><button class="fl" data-a="descendre" data-x="${esc(c.id)}" aria-label="Descendre ${esc(c.n)}" ${i < l.length - 1 ? '' : 'disabled'}>${icone('bas')}</button></li>`).join('')}</ul>
      <button class="btn l" data-a="categorie">${icone('plus')}Ajouter ${p ? 'à mes perso' : 'au commun'}</button></section>
    ${off.length ? `<section class="bloc"><h2>Supprimées ${ou(p)}</h2><ul class="lignes">${off.map(c => `<li class="inter"><span class="note">${esc(c.n)}</span><button class="lien" data-a="remettre" data-x="${esc(c.id)}">Remettre</button></li>`).join('')}</ul></section>` : ''}
    ${p ? `<section class="bloc"><h2>Ce que ${esc(nom(C.autre(S.moi)))} voit de ton perso</h2>
      <p class="note">Coché : le détail de chaque dépense perso de la catégorie. Décoché : seulement son montant, fondu dans ton total perso. Le réglage vaut aussi pour les dépenses déjà saisies.</p>
      <ul class="lignes">${l2.map(c => `<li><label class="inter"><span style="display:flex;gap:12px;align-items:center">${icone(c.ic)}${esc(c.n)}</span><input type="checkbox" role="switch" data-c="visible" data-x="${esc(c.id)}" ${v[c.id] ? 'checked' : ''}></label></li>`).join('')}</ul></section>` : ''}`;
  },

  compte() {
    return `${tete('Compte et données', 'plus')}<section class="bloc" style="padding-top:4px;display:grid;gap:12px">
      ${S.demo ? '<p class="note">Démonstration : rien n’est envoyé, tout reste sur cet appareil.</p>' : `<p>Connecté avec ${esc(S.email)}.<br><span class="note">${etatSynchro()}</span></p>`}
      ${S.code ? `<button class="btn l" data-a="inviter">Inviter ${esc(nom('b'))}</button>` : ''}
      <button class="btn s l" data-a="prenoms">Changer les prénoms</button>
      <button class="btn s l" data-a="export" data-x="tout">${icone('export')}Exporter tout l’historique en CSV</button>
      ${S.demo ? '<button class="btn s l" data-a="reinit">Remettre les données de démonstration</button>' : `<button class="btn d l" data-a="sortir">${icone('sortir')}Se déconnecter</button>`}</section>`;
  },
};
const etatSynchro = () => S.horsLigne ? (S.attente ? 'Hors ligne : tes ajouts partiront dès le retour du réseau.' : 'Hors ligne : dernières données connues.') : S.attente ? 'Synchronisation en cours…' : 'Synchronisé.';
const ligneCharge = c => `<li><button class="lig" data-a="charge" data-x="${esc(c.id)}"><span class="rond">${icone('charges')}</span><span><b>${esc(c.n)}</b><small>${N(c.p)}</small></span><span class="m">${E(c.m)}</span></button></li>`;

/* ---------- Arbre du budget ---------- */
const segBudget = () => `<div class="seg">${[['commun', 'Commun'], ['perso', 'Mes perso'], ['arbre', 'Arbre']].map(([k, t]) => `<button data-a="budget" data-x="${k}" aria-pressed="${ui.budget === k}">${t}</button>`).join('')}</div>`;
const GROUPES = { charges: 'Charges fixes', commun: 'En commun', perso: 'Perso', epargne: 'Épargne', reste: 'Reste' };
function dessinerArbre() {
  const t = C.arbre(S.docs, S.moi, ui.mois, ui.jour);
  if (!t.revenus) return `<p class="vide" style="margin-top:14px">Indique vos revenus ${esc(deMois(ui.mois))} pour voir où part l’argent.</p><button class="btn l" data-a="revenus">Indiquer nos revenus</button>`;
  const W = Math.min(innerWidth, 560) - 40, L = 8, X = [0, Math.round(W * .3), Math.round(W * .64)], MIN = 40, k = 330 / t.total;
  const lib = x => x.n || (x.k[0] === 'd' ? cat(x.k.slice(2)).n : x.k === 'r:' ? 'Reste' : nom(x.k.slice(2)));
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
    const c = '--g-' + x.k, dans = ui.feuille === x.k || x.f.some(e => ui.feuille === e.k), libre = !ui.feuille;
    if (ui.feuille === x.k) choisi = [GROUPES[x.k], x.m];
    r += ruban(X[0] + L, y0, x.m * k, X[1], x.y, x.h, c, libre || dans); y0 += x.m * k;
    b += barre(X[1], x.y, x.h, c); mots += mot(X[1] + L + 6, x.haut + Math.max(x.h, MIN) / 2, X[2] - X[1] - L - 10, GROUPES[x.k], x.m, x.k);
    let yg = x.y;
    for (const e of x.f) {
      const hg = x.h * e.m / x.m, ce = /^[pr]:[ab]$/.test(e.k) ? `--${e.k[2]}-f` : c;
      if (ui.feuille === e.k) choisi = [(x.k === 'perso' ? 'Perso ' : x.k === 'reste' && e.k !== 'r:' ? 'Reste ' : '') + (x.k === 'perso' || (x.k === 'reste' && e.k !== 'r:') ? deNom(e.k[2]) : lib(e)), e.m];
      r += ruban(X[1] + L, yg, hg, X[2], e.y, e.h, c, libre || ui.feuille === x.k || ui.feuille === e.k); yg += hg;
      b += barre(X[2], e.y, e.h, ce); mots += mot(X[2] + L + 6, e.c, W - X[2] - L - 6, lib(e), e.m, e.k);
    }
  }
  const pc = m => (Math.round(m * 1000 / t.revenus) / 10).toLocaleString('fr-FR');
  return `<p class="dit" aria-live="polite">${choisi ? `<b>${esc(choisi[0])}</b> : ${E(choisi[1])}, soit ${pc(choisi[1])} % de vos revenus` : `<b>${E(t.revenus, { rond: true })}</b> de revenus. Touche un poste pour voir sa part.`}</p>
    <div class="arbre" style="height:${H}px"><svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true">${r}${b}</svg>${mots}</div>
    <p class="note" style="margin-top:14px">Charges du mois entier, dépenses déjà saisies et épargne prévue.</p>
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
  document.querySelectorAll('meta[name=theme-color]').forEach((m, i) => { m.content = (accueil ? ['#ffd3aa', '#43291a'] : ['#ffffff', '#191210'])[i]; });
  if (e !== 'pret') {
    // Ne pas effacer une saisie en cours quand la synchronisation rafraîchit l'état.
    const cle = e + ui.auth; if (cle === ecran) return; ecran = cle;
    app.innerHTML = e === 'chargement' ? '<p class="attente">Ouverture du budget…</p>' : avant[e]();
    return;
  }
  ecran = '';
  const y = scrollY, act = document.activeElement, foc = act?.dataset?.a && app.contains(act) ? [act.dataset.a, act.dataset.x] : null;
  app.innerHTML = (S.demo ? `<div class="demo"><span>Démo : téléphone ${esc(deNom(S.moi))}</span><button data-a="telephone">Voir celui ${esc(deNom(C.autre(S.moi)))}</button></div>` : '') + vues[ui.vue]();
  const parent = ['accueil', 'budget', 'qui'].includes(ui.vue) ? ui.vue : 'plus';
  nav.innerHTML = [['accueil', 'accueil', 'Accueil'], ['budget', 'budget', 'Budget'], null, ['qui', 'joint', 'Qui paie'], ['plus', 'menu', 'Plus']].map(n => n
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
feuille.addEventListener('close', () => { document.body.append(toast); feuille.innerHTML = ''; });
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

function feuilleDepense(e) {
  if (e?.perso && e.p !== S.moi) return dire(`Seule la personne concernée peut modifier son perso.`);
  const CLE = { commun: 'budget-cat', perso: 'budget-cat-perso' }, sc0 = e?.perso ? 'perso' : 'commun';
  const choix = sc => { const l = listeCats(sc === 'perso'); return e && sc === sc0 && !l.some(c => c.id === e.c) ? [...l, { ...catDe(e), id: e.c }] : l; };
  const defaut = sc => { let d; try { d = localStorage.getItem(CLE[sc]); } catch {} const l = choix(sc); return l.some(c => c.id === d) ? d : l[0].id; };
  const st = { sc: sc0, p: e && !e.perso ? e.p : S.moi, c: e?.c || defaut(sc0) };
  let txt = e ? valeur(e.m).replace(/,00$/, '') : '', neuf = !!e;
  const touches = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', '<'];
  const f = ouvrir(e ? 'Modifier la dépense' : 'Nouvelle dépense', `<p class="montant" aria-live="polite"></p>
    <div class="cats" data-seg="c"></div>
    ${segm('sc', [['commun', 'Commune'], ['perso', 'Perso']], st.sc)}
    <div class="qui"></div>
    <div class="cote" style="gap:8px"><input class="in" type="date" name="d" id="f-d" aria-label="Date" value="${e?.d || ui.jour}" required><input class="in" name="n" id="f-n" aria-label="Note (facultatif)" placeholder="Note" maxlength="40" value="${esc(e?.n)}"></div>
    <div class="touches">${touches.map(t => `<button type="button" data-t="${t}" aria-label="${t === '<' ? 'Effacer' : t}">${t === '<' ? icone('effacer') : t}</button>`).join('')}</div>
    <div style="display:grid;grid-template-columns:${e ? 'auto 1fr' : '1fr'};gap:8px">${e ? `<button type="button" class="btn d" data-suppr aria-label="Supprimer">${icone('suppr')}</button>` : ''}<button class="btn l">Enregistrer</button></div>`, 'fdep');
  const aff = f.querySelector('.montant'), qui = f.querySelector('.qui');
  const montrer = () => { aff.textContent = (txt || '0') + ' €'; aff.classList.toggle('zero', !C.lireMontant(txt)); };
  const payeur = () => {
    qui.innerHTML = st.sc === 'commun' ? segm('p', payeurs(), st.p)
      : `<p class="note" style="min-height:48px;display:grid;align-content:center">Payée par toi et pour toi. ${esc(nom(C.autre(S.moi)))} en verra ${visibles()[st.c] ? 'le détail' : 'seulement le montant, dans ton total perso'}.</p>`;
  };
  const taper = t => {
    if (neuf) { txt = t === '<' ? txt : ''; neuf = false; }
    if (t === '<') txt = txt.slice(0, -1);
    else if (t === ',') { if (!txt.includes(',')) txt = (txt || '0') + ','; }
    else { const v = (txt === '0' ? '' : txt) + t; if (/^\d{1,6}(,\d{0,2})?$/.test(v)) txt = v; }
    montrer();
  };
  const grille = () => { f.querySelector('.cats').innerHTML = choix(st.sc).map(c => `<button type="button" value="${esc(c.id)}" aria-pressed="${c.id === st.c}">${icone(c.ic)}<span>${esc(c.n)}</span></button>`).join(''); };
  let avant = st.sc, touche = !!e;
  brancherSeg(f, st, k => {
    if (k === 'c') touche = true;
    if (k === 'sc' && st.sc !== avant) {
      // Garde la catégorie choisie si l'autre liste a la même, sinon prend la dernière utilisée.
      const n = C.simple((avant === 'perso' ? catPerso(st.c, S.moi) : cat(st.c)).n), l = choix(st.sc), m = l.find(c => c.id === st.c) || l.find(c => C.simple(c.n) === n);
      st.c = touche && m ? m.id : defaut(st.sc); avant = st.sc; grille();
    }
    if (k !== 'p') payeur();
  });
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
    const perso = st.sc === 'perso', n = { perso, m, c: st.c, p: perso ? S.moi : st.p, d, n: f.n.value.trim(), t: e?.t };
    const cle = e?.id || id(), ops = [];
    if (e) ops.push({ doc: zoneActuelle(e), champ: ['e', e.id], val: undefined });
    ops.push({ doc: zone(n), champ: ['e', cle], val: donnees(n) });
    try { localStorage.setItem(CLE[st.sc], st.c); } catch {}
    const mo = C.moisDe(d), av = alertes(mo).find(x => x.c.id === st.c)?.n;
    fermer();
    const inverse = store.ecrire(ops), ap = alertes(mo).find(x => x.c.id === st.c);
    const seuil = !perso && ap && ap.n !== av ? ` ${ap.c.n} : ${ap.n === 'plein' ? 'budget atteint' : 'plus de 80 % du budget'}.` : '';
    dire(`${E(m)} ${e ? 'modifiés' : 'ajoutés'}${mo !== ui.mois ? ` en ${moisSeul(mo)}` : ''}.${seuil}`, () => { store.ecrire(inverse); dire('Annulé.'); });
  };
  grille(); payeur(); montrer();
}

function feuilleRevenus() {
  const r = C.reglagesDu(S.docs, ui.mois), m = ui.mois;
  const f = ouvrir(`Revenus ${esc(deMois(m))}`, `<div class="cote">${chMontant('ra', `Net ${esc(deNom('a'))}`, r.inc.a)}${chMontant('rb', `Net ${esc(deNom('b'))}`, r.inc.b)}</div>
    <label class="ch">Part de chacun sur le compte joint<input type="range" name="bp" min="0" max="100" step="1" value="${r.bp / 100}" style="border:0;padding:0"></label><p class="rep" style="font-size:18px;font-weight:650"></p>
    <button type="button" class="btn s p" data-prorata>Au prorata des revenus</button>${portee(m)}<button class="btn l">Enregistrer</button>`);
  const rep = () => { f.querySelector('.rep').innerHTML = `${N('a')} ${f.bp.value} % · ${N('b')} ${100 - f.bp.value} %`; };
  f.bp.oninput = rep; rep();
  f.querySelector('[data-prorata]').onclick = () => { const a = C.lireMontant(f.ra.value) || 0, b = C.lireMontant(f.rb.value) || 0; if (a + b) { f.bp.value = Math.round(a * 100 / (a + b)); rep(); } };
  f.onsubmit = ev => {
    ev.preventDefault();
    const a = C.lireMontant(f.ra.value || '0'), b = C.lireMontant(f.rb.value || '0');
    if (a === null || b === null) return erreur(f, 'Un des revenus n’est pas un montant valable.');
    const seul = seulement(f, m), bp = Number(f.bp.value) * 100; fermer();
    ecrire([opReglages({ ...r, inc: { a, b }, bp }, m, seul)], 'Revenus et part de chacun enregistrés.');
  };
}

function feuilleBudget(c) {
  const com = ui.budget === 'commun', r = C.reglagesDu(S.docs, ui.mois), v = com ? r.bud?.[c] : prefs().bud?.[c], m = ui.mois;
  const f = ouvrir(`Budget ${esc((com ? cat(c) : catPerso(c, S.moi)).n)}`, `${chMontant('m', com ? 'Montant commun par mois' : 'Mon montant perso par mois', v)}${com ? portee(m) : ''}<button class="btn l">Enregistrer</button>${(com ? cat(c) : catPerso(c, S.moi)).off ? '' : '<button type="button" class="btn s l" data-cat>Renommer ou supprimer la catégorie</button>'}`);
  f.querySelector('[data-cat]')?.addEventListener('click', () => feuilleCategorie(c, !com));
  f.onsubmit = ev => {
    ev.preventDefault();
    const x = C.lireMontant(f.m.value || '0'); if (x === null) return erreur(f, 'Ce montant n’est pas valable.');
    const seul = com && seulement(f, m); fermer();
    ecrire([com ? opReglages({ ...r, bud: { ...r.bud, [c]: x } }, m, seul) : { doc: ['priv', 'prefs'], champ: ['bud', c], val: x }], 'Budget enregistré.');
  };
}

function feuilleCharge(c) {
  const m = ui.mois, v = c && S.docs.shared.charges.e[c.id].v, st = { p: c?.p || 'j' };
  const f = ouvrir(c ? 'Modifier la charge' : 'Nouvelle charge fixe', `${champ('n', 'Nom', `maxlength="30" value="${esc(c?.n)}" placeholder="Électricité"`)}${chMontant('m', 'Montant par mois', c?.m)}
    ${segm('p', payeurs(), st.p)}${portee(m)}<button class="btn l">Enregistrer</button>${c ? '<button type="button" class="btn d l" data-arret>Supprimer cette charge</button>' : ''}`);
  brancherSeg(f, st);
  const poser = (cle, val, msg) => ecrire([{ doc: ['shared', 'charges'], champ: ['e', cle], val: Object.keys(val).length ? { v: val } : undefined }], msg);
  f.querySelector('[data-arret]')?.addEventListener('click', () => { const seul = seulement(f, m); fermer(); poser(c.id, C.changerDes(v, m, null, seul), `${c.n} supprimée ${seul ? 'en ' + moisSeul(m) : 'à partir ' + deMois(m)}.`); });
  f.onsubmit = ev => {
    ev.preventDefault();
    const n = f.n.value.trim(), x = C.lireMontant(f.m.value);
    if (!n) return erreur(f, 'Donne un nom à la charge.');
    if (!x) return erreur(f, 'Indique un montant.');
    const seul = seulement(f, m); fermer();
    poser(c?.id || id(), C.changerDes(v, m, { n, m: x, p: st.p }, seul), `${n} enregistrée.`);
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
const enPerso = () => (ui.vue === 'budget' ? ui.budget : ui.cats) === 'perso';
const ou = p => p ? 'de ton perso' : 'du commun';
const nb = n => `${n} dépense${n > 1 ? 's' : ''}`;
// Mes dépenses d'une liste (commune ou perso), pour un mois ou pour tous.
function depenses(p, mois) {
  const ms = mois ? [mois] : [...new Set([...Object.keys(S.docs.shared), ...Object.keys(S.docs.priv), ...Object.keys(S.docs.visible[S.moi])].filter(k => k.startsWith('m-')).map(k => k.slice(2)))];
  return ms.flatMap(m => p ? C.perso(S.docs, S.moi, S.moi, m) : C.communes(S.docs, m));
}
const opsRetrait = l => l.map(e => ({ doc: zoneActuelle(e), champ: ['e', e.id], val: undefined }));
function feuilleVieux() {
  const p = enPerso(), mois = ui.mois, cs = listeCats(p), l = depenses(p, mois).filter(e => !cs.some(c => c.id === e.c)).sort((x, y) => y.d.localeCompare(x.d)); if (!l.length) return;
  const t = C.somme(l, e => e.m), un = l.length === 1;
  const f = ouvrir('Catégories supprimées', `<p class="note">${nb(l.length)} ${ou(p)} en ${esc(moisTxt(mois))}, dans des catégories que tu n’as plus.</p>
    <ul class="lignes vieux">${l.map(e => `<li class="inter"><span>${esc(e.n || catDe(e).n)}<small class="note" style="display:block;font-weight:400">${esc(catDe(e).n)}, le ${Number(e.d.slice(8))}${p ? '' : `, payé par ${esc(nom(e.p))}`}</small></span><span>${E(e.m)}</span></li>`).join('')}</ul>
    <button type="button" class="btn d l" data-suppr>Supprimer ${un ? 'cette dépense' : `ces ${nb(l.length)}`} (${E(t)})</button>
    <p class="note">${un ? 'Elle ne sera plus comptée' : 'Elles ne seront plus comptées'} nulle part${p ? '' : ', chez vous deux'}. À utiliser pour un essai ou une erreur.</p>
    <div><p class="note" style="margin-bottom:6px">Ou ${un ? 'la garder et la' : 'les garder et les'} ranger dans :</p><div class="cats">${cs.map(c => `<button type="button" data-vers="${esc(c.id)}">${icone(c.ic)}<span>${esc(c.n)}</span></button>`).join('')}</div></div>`);
  f.onsubmit = ev => ev.preventDefault();
  f.querySelector('[data-suppr]').addEventListener('click', () => { fermer(); ecrire(opsRetrait(l), `${E(t)} supprimés.`); });
  f.querySelectorAll('[data-vers]').forEach(b => b.addEventListener('click', () => {
    fermer();
    ecrire(l.flatMap(e => { const n = { ...e, c: b.dataset.vers }; return [...opsRetrait([e]), { doc: zone(n), champ: ['e', e.id], val: donnees(n) }]; }), `${E(t)} rangés dans ${cs.find(c => c.id === b.dataset.vers).n}.`);
  }));
}
function feuilleCategorie(i, p) {
  const c = i && (p ? catPerso(i, S.moi) : cat(i)), siennes = c ? depenses(p).filter(e => e.c === i) : [], st = { ic: c?.ic || 'cat' }, dans = p ? 'dans ton perso' : 'dans le commun';
  const f = ouvrir(c ? `Modifier ${dans}` : p ? 'Nouvelle catégorie perso' : 'Nouvelle catégorie commune', `${champ('n', 'Nom', `maxlength="18" value="${esc(c?.n)}" placeholder="Animaux"`)}
    <div><p class="note" style="margin-bottom:6px">Illustration</p><div class="illus" data-seg="ic">${ILLUSTRATIONS.map(k => `<button type="button" value="${k}" aria-label="${k}" aria-pressed="${k === st.ic}">${icone(k)}</button>`).join('')}</div></div>
    <button class="btn l">Enregistrer</button>${c ? `${siennes.length ? `<label class="inter"><span>Supprimer aussi ses dépenses<small class="note" style="display:block;font-weight:400">${nb(siennes.length)}, ${E(C.somme(siennes, e => e.m))}, tous les mois compris</small></span><input type="checkbox" role="switch" name="avec"></label>` : ''}<button type="button" class="btn d l" data-suppr>Supprimer ${ou(p)}</button><p class="note">${p ? 'Seule ta liste perso change, le commun garde la sienne.' : 'Elle disparaît du commun chez vous deux. Vos catégories perso ne changent pas.'}${siennes.length ? ' Sans cocher la case, ses dépenses restent comptées.' : ''}</p>` : ''}`);
  brancherSeg(f, st);
  f.querySelector('[data-suppr]')?.addEventListener('click', () => {
    if (listeCats(p).length < 2) return erreur(f, 'Garde au moins une catégorie.');
    const avec = f.avec?.checked; fermer();
    ecrire([...opsCat(p, i, { off: true }), ...(avec ? opsRetrait(siennes) : [])], `${c.n} : supprimée ${ou(p)}${avec ? ', avec ses dépenses' : ''}.`);
  });
  f.onsubmit = ev => {
    ev.preventDefault(); const n = f.n.value.trim(); if (!n) return erreur(f, 'Donne un nom à la catégorie.');
    const meme = listeCats(p, true).find(x => x.id !== i && C.simple(x.n) === C.simple(n));
    if (meme && !meme.off) return erreur(f, 'Cette catégorie existe déjà.');
    if (meme && c) return erreur(f, `${meme.n} est dans les catégories supprimées. Remets-la depuis Plus, Catégories.`);
    fermer();
    // Même nom qu'une catégorie supprimée : elle revient avec ses dépenses, son illustration et sa place.
    if (meme) return ecrire(opsCat(p, meme.id, { off: undefined, ...(st.ic !== 'cat' && { ic: st.ic }) }), `${meme.n} : remise ${ou(p)}.`);
    if (c) return ecrire(opsCat(p, i, { n, ic: st.ic }), `${n} : enregistrée ${dans}.`);
    const val = { n, ic: st.ic };
    ecrire(p ? [...opsCopie(), { doc: PREFS, champ: ['cats', id()], val }] : [{ doc: ['shared', 'config'], champ: ['cats', id()], val }], `${n} : ajoutée ${dans}.`);
  };
}
function deplacer(i, sens) {
  const p = enPerso(), act = listeCats(p).map(c => c.id), voisin = act[act.indexOf(i) + sens]; if (!voisin) return;
  const l = listeCats(p, true).map(c => c.id).filter(x => x !== i); l.splice(l.indexOf(voisin) + (sens > 0 ? 1 : 0), 0, i);
  ecrire([...(p ? opsCopie() : []), { doc: p ? PREFS : ['shared', 'config'], champ: ['ordre'], val: l }], '', true);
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

/* ---------- Visibilité du perso ---------- */
function changerVisible(c, oui) {
  const ops = [{ doc: ['priv', 'prefs'], champ: ['vis', c], val: oui }], src = oui ? S.docs.priv : S.docs.visible[S.moi];
  for (const [k, d] of Object.entries(src)) if (k.startsWith('m-')) for (const [i, e] of Object.entries(d.e || {})) if (C.canon(S.docs, e.c) === c) {
    const pr = ['priv', k], vi = ['visible', S.moi, k];
    ops.push({ doc: oui ? pr : vi, champ: ['e', i], val: undefined }, { doc: oui ? vi : pr, champ: ['e', i], val: e });
  }
  const def = catPerso(c, S.moi);
  ops.push(...opsCopie(), { doc: ['visible', S.moi, 'noms'], champ: ['cats', c], val: oui ? { n: def.n, ic: def.ic } : undefined });
  ecrire(ops, `${def.n} : ${oui ? 'détail visible' : 'total seulement'} pour ${nom(C.autre(S.moi))}.`);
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
    for (const e of toutes(m)) L.push([e.d, e.perso ? 'Dépense perso' : 'Dépense commune', e.n, catDe(e).n, eur(e.m), nom(e.p)]);
    if (m <= cour) for (const c of C.chargesDu(S.docs, m)) L.push([m, 'Charge fixe', c.n, 'Charges fixes', eur(c.m), nom(c.p)]);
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
  vue: x => { toast.innerHTML = ''; if (x === 'budget' && ui.vue !== 'budget') ui.budget = 'commun'; ui.vue = x; if (x === 'accueil') ui.mois = C.moisDe(ui.jour); afficher(); scrollTo(0, 0); },
  mois: x => { ui.mois = C.decaler(ui.mois, Number(x)); afficher(); },
  budget: x => { ui.budget = x; ui.feuille = null; afficher(); }, filtre: x => { ui.filtre = x; afficher(); },
  depense: x => feuilleDepense(x ? toutes(ui.mois).find(e => e.id === x) : null),
  charge: x => feuilleCharge(x ? C.chargesDu(S.docs, ui.mois).find(c => c.id === x) : null),
  montantbudget: feuilleBudget, revenus: feuilleRevenus, objectif: feuilleObjectif, verser: feuilleVerser,
  categorie: x => feuilleCategorie(x, enPerso()), cats: x => { ui.cats = x; afficher(); }, ordre: () => { ui.cats = ui.budget; actions.vue('categories'); }, prenoms: feuillePrenoms, inviter: feuilleInviter, export: exporter,
  qui: x => { ui.qui = x; afficher(); }, feuille: x => { ui.feuille = ui.feuille === x ? null : x; afficher(); },
  vieux: feuilleVieux, monter: x => deplacer(x, -1), descendre: x => deplacer(x, 1),
  remettre: x => { const p = enPerso(); ecrire(opsCat(p, x, { off: undefined }), `${(p ? catPerso(x, S.moi) : cat(x)).n} : remise ${ou(p)}.`); },
  telephone: () => store.changerTelephone(), reinit: () => { store.reinitialiser(); dire('Données de démonstration remises.'); },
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
document.addEventListener('change', e => { if (e.target.dataset.c === 'visible') changerVisible(e.target.dataset.x, e.target.checked); });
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
let repare = false; const copie = {};
const changer = e => {
  S = e;
  if (!repare && store && S.phase === 'pret' && S.serveur && S.docs.shared.config) {
    repare = true;
    const ops = C.reparerCategories(S.docs, CATS); if (ops.length) return void store.ecrire(ops);
  }
  if (repare && S.serveur && S.phase === 'pret' && S.docs.shared.config?.settings && !prefs().cats && !copie[S.moi]) { copie[S.moi] = true; return void store.ecrire(opsCopie()); }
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
