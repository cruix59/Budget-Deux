// Les pages. Chacune renvoie son contenu à partir de l'état ; ce que font les boutons est dans app.js.
import { S, ui, esc, E, N, C, net, grand, gens, nom, deNom, icone, pastille, souvenir, moisCourant, moisSeul, moisTxt, moisCourt, deMois, maj1, jourTxt, jourCourt,
  segments, jauge, anime, poste, catDe, lignesDe, budgetDe, synth, toutes, alertes } from './commun.js';
import { deviner } from './icones.js';
import { dessinerArbre } from './arbre.js';

/* ---------- Morceaux communs ---------- */
const rond = c => E(c, { rond: true }), droite = icone('droite');
const carte = (dedans, classe = '') => `<section class="carte${classe && ' ' + classe}">${dedans}</section>`;
const fleches = () => `<div class="fleches"><button data-a="mois" data-x="-1" aria-label="Mois précédent">${icone('gauche')}</button><button data-a="mois" data-x="1" aria-label="Mois suivant">${droite}</button></div>`;
function tete(titre, { dos = '', mois = true, plus = '' } = {}) {
  const [m, a] = maj1(moisTxt(ui.mois)).split(' ');
  return `<header class="tete">${dos ? `<button class="rond" data-a="aller" data-x="${dos}" aria-label="Retour">${icone('retour')}</button>` : ''}
    <h1>${mois ? `${titre ? `<small>${titre}</small>` : ''}${m} <i>${a}</i>` : titre}</h1>${ui.coupe ? `<span class="coupe" role="img" aria-label="Hors ligne">${icone('nuage')}</span>` : ''}${mois ? fleches() : ''}${plus}</header>`;
}
const page = (entete, ...blocs) => entete + `<div class="page">${blocs.join('')}</div>`;
// Une ligne qui s'ouvre : pastille, titre et détail, montant.
const rangee = (attr, ic, titre, sous, val = droite) => `<button class="rang" ${attr}>${ic}<span class="txt"><b>${titre}</b>${sous ? `<small>${sous}</small>` : ''}</span><span class="val">${val}</span></button>`;
const ligneDepense = (e, quand) => {
  const c = catDe(e);
  return `<li${e.id === ui.neuf ? ' class="neuf"' : ''}>${rangee(`data-a="depense" data-x="${esc(e.id)}"`, pastille(c.ic), esc(e.n || c.n), `${N(e.p)}${quand ? `, ${jourCourt(e.d).toLowerCase()}` : e.n ? `, ${esc(c.n)}` : ''}`, E(e.m))}</li>`;
};
// Un montant qui peut manquer.
const solde = (v, F) => v < 0 ? `<span class="plein"><small>manque</small> ${F(-v)}</span>` : F(v);
const ajouter = (a, t, x = '') => `<button class="btn l" data-a="${a}"${x && ` data-x="${x}"`}>${icone('plus')}${t}</button>`;
const moins = (c, F) => (c ? '−\u00a0' : '') + F(c);

/* ---------- Accueil ---------- */
// L'anneau : ma moitié à gauche, celle de l'autre à droite. Chaque arc montre ce qu'il reste du revenu de la personne.
const R = 118, J = 7, pt = a => { const r = a * Math.PI / 180; return `${(140 + R * Math.cos(r)).toFixed(2)} ${(140 + R * Math.sin(r)).toFixed(2)}`; };
const ARCS = [`M${pt(90 + J)}A${R} ${R} 0 0 1 ${pt(270 - J)}`, `M${pt(90 - J)}A${R} ${R} 0 0 0 ${pt(J - 90)}`];
// Quelques paillettes autour de l'anneau : x, y, taille, retard.
const PAILLETTES = [[22, 58, 3, 0], [4, 128, 2, 1.7], [30, 214, 2.4, 3.1], [66, 20, 2, 2.3], [258, 52, 2.4, .9], [277, 138, 3, 2.7], [250, 222, 2, 1.2], [216, 18, 2, 3.6], [140, 2, 2.6, .5], [92, 268, 1.8, 2], [190, 270, 2, 4]];
function heros(s) {
  const cour = moisCourant(), v = s.reste, g = gens(), passe = ui.mois < cour, V = net(s.epargneDe.a, s.epargneDe.b);
  const titre = v < 0 ? (passe ? 'Il vous a manqué' : 'Il vous manque') : passe ? `Épargné en ${moisSeul(ui.mois)}` : ui.mois > cour ? 'Il vous restera' : 'Il vous reste';
  const long = E(v, { rond: v % 100 === 0 }).length, part = x => s.reg.inc[x] ? s.epargneDe[x] * 100 / s.reg.inc[x] : 0;
  // Un mois passé où rien n'a été noté n'a rien « épargné » : on ne sait pas.
  const inconnu = passe && !s.tCharges && !s.depenses;
  const arcs = (classe, trait) => ARCS.map((d, i) => !inconnu && part(g[i]) > 0 ? `<path class="${classe}" pathLength="100" ${trait(g[i])} ${anime(classe + g[i], part(g[i]))} d="${d}"/>` : '').join('');
  return `<section class="heros"><div class="anneau">
      <svg class="halo" viewBox="0 0 280 280" aria-hidden="true">${arcs('arc', x => `stroke="var(--${x})"`)}</svg>
      <svg viewBox="0 0 280 280" aria-hidden="true">
        <defs>${g.map(x => `<linearGradient id="an-${x}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="258" y2="22"><stop stop-color="var(--${x}2)"/><stop offset="1" stop-color="var(--${x})"/></linearGradient>`).join('')}</defs>
        ${PAILLETTES.map(([x, y, r, d]) => `<path class="brin ${x === 140 ? 'or' : x < 140 ? g[0] : g[1]}" style="animation-delay:-${d}s" d="M${x} ${y - r * 1.6}q${r * .25} ${r * 1.35} ${r * 1.6} ${r * 1.6}q${-r * 1.35} ${r * .25} ${-r * 1.6} ${r * 1.6}q${-r * .25} ${-r * 1.35} ${-r * 1.6} ${-r * 1.6}q${r * 1.35} ${-r * .25} ${r * 1.6} ${-r * 1.6}z"/>`).join('')}
        ${ARCS.map(d => `<path class="bord" d="${d}"/><path class="creux" d="${d}"/>`).join('')}${arcs('arc', x => `stroke="url(#an-${x})"`)}${arcs('tete-arc', () => 'stroke="#fff"')}</svg>
      ${inconnu ? `<p class="centre rien"><span>${maj1(moisSeul(ui.mois))}</span><b>Rien de saisi</b></p></div></section>` : `<p class="centre"><span>${titre}</span><b class="${v < 0 ? 'plein' : ''}" data-nombre="${Math.abs(v)}" style="--l:${Math.max(8, long)}">${grand(Math.abs(v))}</b></p></div>
    <div class="duo">${g.map(x => `<button data-a="aller" data-x="epargne">${N(x)}<b>${solde(s.epargneDe[x], V)}</b></button>`).join('')}</div></section>`}`;
}
// Trois groupes de charges : les communes, les miennes, celles de l'autre.
function charges(s, H) {
  return ['j', ...gens()].map(x => {
    const c = C.chargesDe(s.charges, x); if (!c.length) return '';
    return `<div class="grp"><p class="tgrp"><span>${x === 'j' ? 'Communes' : N(x)}</span><span>${H(C.somme(c, y => y.m))}</span></p>
      <ul>${c.map(y => `<li>${rangee(`data-a="charge" data-x="${esc(y.id)}"`, pastille(deviner(C.simple(y.n), 'charges'), 'p'), esc(y.n), x === 'j' && y.p !== 'j' ? `payée par ${esc(nom(y.p))}` : '', H(y.m))}</li>`).join('')}</ul>
      ${x === 'j' && s.verser.a + s.verser.b ? `<div class="verser"><p>À verser sur le compte joint</p>${gens().map(y => `<p>${N(y)} <b>${H(s.verser[y])}</b></p>`).join('')}</div>` : ''}</div>`;
  }).join('') + ajouter('charge', 'Ajouter une charge');
}
function accueil() {
  const s = synth(), l = toutes(ui.mois), al = alertes(ui.mois), inc = x => s.reg.inc[x] || 0, ouvert = !!souvenir.lire('budget-charges');
  const F = net(s.revenus, s.tCharges, s.depenses, s.apres), H = net(...s.charges.map(c => c.m), s.verser.a, s.verser.b);
  const p = C.postes(S.docs, S.moi, ui.mois), ou = [...new Set(Object.keys(p).filter(k => k[0] !== '#').sort((x, y) => p[y] - p[x]).map(k => poste(k).n))];
  return page(tete('', { plus: `<button class="rond" data-a="aller" data-x="reglages" aria-label="Réglages">${icone('reglages')}</button>` }),
    heros(s),
    S.code ? carte(rangee('data-a="inviter"', pastille('joint'), `Inviter ${esc(nom('b'))}`, 'Votre budget l’attend'), 'invite') : '',
    carte(`${rangee('data-a="revenus"', pastille('revenus'), 'Revenus', gens().map(x => `<i class="pt ${x}"></i><span class="sr">${esc(nom(x))} </span>${rond(inc(x))}`).join('<i class="esp"></i>'), F(s.revenus))}
      <div class="bloc-charges${ouvert ? ' ouvert' : ''}">${rangee(`data-a="plier" aria-expanded="${ouvert}"`, pastille('charges'), 'Charges fixes', s.charges.length ? esc(s.charges.map(c => c.n).join(', ')) : 'Loyer, électricité, abonnements…', `${moins(s.tCharges, F)}${icone('plie')}`)}<div class="pli"><div>${charges(s, H)}</div></div></div>
      <p class="apres"><span>Reste après charges</span><b>${solde(s.apres, F)}</b></p>
      ${rangee('data-a="onglet" data-x="depenses"', pastille('depenses'), 'Dépenses', esc(ou.join(', ')) || 'Aucune ce mois-ci', moins(s.depenses, F))}
      ${al.length ? `<div class="alertes">${al.map(x => `<button class="${x.niveau}" data-a="lignecat" data-x="${esc(x.c.k)}">${esc(x.c.n)} à ${Math.floor(x.c.d * 100 / x.c.b)} %</button>`).join('')}</div>` : ''}`, 'calcul'),
    carte(`<header><h2>Dernières dépenses</h2>${l.length > 5 ? '<button class="lien" data-a="onglet" data-x="depenses">Toutes</button>' : ''}</header>${l.length ? `<ul>${l.slice(0, 5).map(e => ligneDepense(e, true)).join('')}</ul>` : '<p class="note">Le bouton + ajoute la première.</p>'}`),
    carte(rangee('data-a="bilan"', pastille('bilan'), `Bilan ${esc(deMois(ui.mois))}`, `Comparé à ${esc(moisSeul(C.decaler(ui.mois, -1)))}`)));
}

/* ---------- Budget ---------- */
function budget() {
  const moi = S.moi, lui = C.autre(moi), x = ui.budget || moi, mien = x === moi;
  const choix = segments(k => `data-a="budget" data-x="${k}"`, [[moi, nom(moi), moi], [lui, nom(lui), lui], ['arbre', 'Arbre', 'or']], x);
  if (x === 'arbre') return page(tete('Budget'), choix, dessinerArbre(), ajouter('charge', 'Ajouter une charge'));
  const b = budgetDe(x), D = net(b.d, b.vieux, b.cache, ...b.l.map(c => c.d)), reste = b.b - b.d, jours = C.nbJours(ui.mois) - Number(ui.jour.slice(8)) + 1;
  // Ce qu'on peut encore dépenser chaque jour, en euros ronds : inutile le dernier jour, ou s'il ne reste presque rien.
  const parJour = ui.mois === moisCourant() && jours > 1 ? Math.floor(Math.max(0, reste) / jours / 100) * 100 : 0;
  const ligne = (attr, ic, n, sous, d, g = '') => `<li><${attr ? `button ${attr}` : 'div'} class="rang ligne-budget">${ic}<span class="txt"><span class="h"><b>${n}</b>${sous}<span class="val">${D(d)}</span></span>${g}</span></${attr ? 'button' : 'div'}></li>`;
  const rang = c => {
    const n = C.niveau(c.d, c.b), r = c.b - c.d;
    return ligne(`data-a="lignecat" data-x="${esc(c.k)}"`, pastille(c.ic), esc(c.n), c.part ? '<small>partagée</small>' : '', c.d,
      c.b ? `${jauge(`${x}${c.k}`, c.d, c.b, `${x} ${n}`)}<span class="f"><span class="${n}">${r < 0 ? `Dépassé de ${rond(-r)}` : r ? `Reste ${rond(r)}` : 'Budget atteint'}</span><span>sur ${rond(c.b)}</span></span>` : '<span class="f">Sans budget</span>');
  };
  return page(tete('Budget'), choix,
    carte(`<p class="note">${mien ? 'Tu as dépensé' : `${esc(nom(x))} a dépensé`}</p><p class="gros">${grand(b.d)}${b.b ? `<small>sur ${rond(b.b)}</small>` : ''}</p>
      ${b.b ? `${jauge('total' + x, b.d, b.b, `${x} ${C.niveau(b.d, b.b)}`)}<p class="note">${reste < 0 ? `Dépassé de ${E(-reste)}` : `Reste ${E(reste)}${parJour ? `, soit ${rond(parJour)} par jour` : ''}`}</p>` : ''}`, 'total'),
    carte(`<ul>${b.l.map(rang).join('') || '<li class="note">Aucune catégorie pour le moment.</li>'}
      ${b.vieux ? ligne(mien && 'data-a="vieux"', pastille('cat'), 'Catégories supprimées', '', b.vieux, mien ? '<span class="f">À ranger ou à supprimer</span>' : '') : ''}
      ${b.cache ? ligne(mien && 'data-a="partage"', pastille('oeil'), 'Perso caché', '', b.cache, `<span class="f">${mien ? `${esc(nom(lui))} n’en voit que le total` : 'Sans détail'}</span>`) : ''}</ul>`),
    mien ? ajouter('categorie', 'Ajouter une catégorie') : `<p class="note c">C’est à ${esc(nom(x))} de modifier ses propres catégories.</p>`);
}

/* ---------- Dépenses ---------- */
function depenses() {
  const lui = C.autre(S.moi), q = ui.filtre, l = toutes(ui.mois).filter(e => q === 'tout' || (q === 'part' ? !e.perso : e.p === q));
  const masq = q === 'tout' || q === lui ? C.masque(S.docs, S.moi, lui, ui.mois) : 0, jours = [...new Set(l.map(e => e.d))];
  return page(tete('Dépenses'),
    segments(k => `data-a="filtre" data-x="${k}"`, [['tout', 'Toutes'], ['part', 'Partagées'], [S.moi, nom(S.moi), S.moi], [lui, nom(lui), lui]], q),
    carte(`<p class="note">${q === 'part' ? 'Achats partagés' : q === 'tout' ? 'Total du mois' : `Payé par ${esc(nom(q))}`}</p><p class="gros">${grand(C.somme(l, e => e.m) + masq)}</p>${masq ? `<p class="note">Dont ${E(masq)} de dépenses perso cachées ${esc(deNom(lui))}, sans détail.</p>` : ''}`, 'total'),
    q === 'part' ? quiPaie() : '',
    jours.map(d => { const j = l.filter(e => e.d === d); return `<section class="jour"><h2><span>${jourTxt(d)}</span>${j.length > 1 ? `<span>${E(C.somme(j, e => e.m))}</span>` : ''}</h2>${carte(`<ul>${j.map(e => ligneDepense(e)).join('')}</ul>`)}</section>`; }).join('') || (masq ? '' : '<p class="note c vide">Aucune dépense ce mois-ci.<br>Le bouton + en ajoute une.</p>'),
    l.length ? `<button class="btn l" data-a="export" data-x="mois">${icone('export')}Exporter ${esc(moisSeul(ui.mois))}</button>` : '');
}
// Achats partagés et charges communes réglés avec le compte de l'un ou de l'autre.
function quiPaie() {
  const tout = C.payes(S.docs, ui.mois, ui.jour), t = C.parPersonne(tout), ec = t.a - t.b, g = gens(), nomDe = k => k === '#charges' ? 'Charges communes' : poste('j|c|' + k).n;
  const joint = C.somme(C.communes(S.docs, ui.mois).filter(e => e.p === 'j'), e => e.m), F = net(...tout.map(e => e.m));
  const cats = [...new Set(tout.map(e => e.c))].map(k => [k, C.parPersonne(tout.filter(e => e.c === k))]).sort((u, v) => v[1].a + v[1].b - u[1].a - u[1].b);
  return carte(`<header><h2>Qui a payé quoi</h2></header>${!tout.length ? '<p class="note">Rien de partagé payé avec vos comptes ce mois-ci.</p>' : `<p class="ecart">${ec ? `${N(ec > 0 ? 'a' : 'b')} a payé <b>${E(Math.abs(ec))}</b> de plus` : 'Vous avez payé autant l’un que l’autre'}</p>
    <span class="balance" aria-hidden="true">${g.map(x => t[x] ? `<i class="${x}" style="flex-grow:${t[x]}"></i>` : '').join('')}</span>
    <table><thead><tr><td></td>${g.map(x => `<th scope="col">${N(x)}</th>`).join('')}</tr></thead><tbody>${cats.map(([k, v]) => `<tr><th scope="row">${esc(nomDe(k))}</th>${g.map(x => `<td>${v[x] ? F(v[x]) : '<span class="rien">0</span>'}</td>`).join('')}</tr>`).join('')}</tbody><tfoot><tr><th scope="row">Total</th>${g.map(x => `<td>${F(t[x])}</td>`).join('')}</tr></tfoot></table>`}
    ${joint ? `<p class="note">Le compte joint a aussi payé ${E(joint)}.</p>` : ''}`);
}

/* ---------- Épargne ---------- */
function epargne() {
  const cour = moisCourant(), s = synth(), l = Object.entries(S.docs.shared.objectifs?.e || {});
  // Ce qu'il resterait à chacun si tout son budget était dépensé.
  const prevu = x => {
    const v = s.epargneDe[x] - C.somme(budgetDe(x).l, c => Math.max(0, c.b - c.d)); if (ui.mois < cour || s.epargneDe[x] < 0 || v === s.epargneDe[x]) return '';
    return `<p class="note">${v < 0 ? 'Il manquera ' : ''}${rond(Math.abs(v))} si tout ${x === S.moi ? 'ton' : 'son'} budget est dépensé</p>`;
  };
  // Le calcul de chacun, sous les yeux : ce qui rentre, ce qui sort, ce qui reste.
  const personne = x => {
    const d = s.detailDe[x], F = net(d.revenu, d.communes, d.siennes, d.depenses), e = s.epargneDe[x];
    const l = [['Charges communes', d.communes, 'j'], ['Charges personnelles', d.siennes, x + ' fonce'], ['Dépenses', d.depenses, x]];
    return carte(`<header><h2>${N(x)}</h2></header><p class="gros ${e < 0 ? 'plein' : 'sep'}">${e < 0 ? '<small>manque</small>' : ''}${grand(Math.abs(e))}</p>
      <span class="balance" aria-hidden="true">${[...l, ['', Math.max(0, e), 'or']].map(([, m, c]) => m ? `<i class="${c}" style="flex-grow:${m}"></i>` : '').join('')}</span>
      <ul class="calc"><li><span>Revenu</span><span>${F(d.revenu)}</span></li>${l.map(([t, m, c]) => `<li><span><i class="pt ${c}"></i>${t}</span><span>${moins(m, F)}</span></li>`).join('')}</ul>${prevu(x)}`, 'personne');
  };
  const objectif = ([i, o]) => {
    const v = C.objectif(o, cour), pc = Math.min(100, v.total * 100 / o.t), fait = v.verse >= v.requis;
    return carte(`${`<button class="rang ligne-budget" data-a="objectif" data-x="${esc(i)}">${pastille(deviner(C.simple(o.n), 'cible'))}<span class="txt"><span class="h"><b>${esc(o.n)}</b><span class="val">${Math.floor(pc)} %</span></span>${jauge('obj' + i, Math.min(v.total, o.t), o.t, 'or')}<span class="f"><span>${rond(v.total)} sur ${rond(o.t)}</span><span>${o.f ? 'pour ' + esc(moisTxt(o.f)) : ''}</span></span></span></button>`}
      <div class="versement"><span class="note">${v.manque === 0 ? 'Objectif atteint' : o.f ? (fait ? `C’est fait pour ${esc(moisSeul(cour))}` : `${E(v.requis - v.verse)} à verser en ${esc(moisSeul(cour))}`) : `Il manque ${rond(v.manque)}`}</span><button class="btn p${v.manque && o.f && !fait ? ' or' : ''}" data-a="verser" data-x="${esc(i)}">Verser</button></div>`);
  };
  return page(tete('Épargne'), ...gens().map(personne), '<h2 class="inter">Objectifs</h2>',
    l.map(objectif).join('') || '<p class="note c">Vacances, canapé, matelas de sécurité…<br>L’app calcule combien verser chaque mois.</p>', ajouter('objectif', 'Ajouter un objectif'));
}

/* ---------- Bilan ---------- */
function bilan() {
  const p = C.decaler(ui.mois, -1), x = synth(), y = synth(p), px = C.postes(S.docs, S.moi, ui.mois), py = C.postes(S.docs, S.moi, p);
  const l = [...new Set([...Object.keys(px), ...Object.keys(py)])].map(k => ({ k, u: px[k] || 0, v: py[k] || 0 })).sort((a, b) => b.u - a.u || b.v - a.v), max = Math.max(1, ...l.map(z => z.u));
  const tx = x.depenses + x.tCharges, ty = y.depenses + y.tCharges, cour = moisCourant();
  // Les barres s'arrêtent au mois en cours : en toucher une ne les déplace pas.
  const evo = C.evolution(S.docs, S.moi, ui.mois <= cour && C.ecartMois(ui.mois, cour) < 6 ? cour : ui.mois), haut = Math.max(1, ...evo.map(e => e.total));
  const ecart = (u, v, egal = `comme en ${moisSeul(p)}`) => u === v ? egal : `${E(Math.abs(u - v))} de ${u > v ? 'plus' : 'moins'}`;
  const qui = k => k[0] === '#' || k[2] === 'c' ? '' : ` ${N(k[0])}`;
  const ligne = (t, u, v) => `<li><span class="txt"><b>${t}</b><small>${maj1(ecart(u, v))}</small></span><span class="val">${solde(u, E)}</span></li>`;
  return page(tete('Bilan', { dos: ui.retour }),
    carte(`<p class="note">Dépenses et charges${ui.mois === cour ? ', mois en cours' : ''}</p><p class="gros">${grand(tx)}</p><p class="note">${ty ? `${maj1(ecart(tx, ty, 'autant'))} qu’en ${esc(moisSeul(p))}` : `Rien de saisi en ${esc(moisSeul(p))}`}</p>
      ${evo.length > 1 ? `<div class="evo">${evo.map(e => `<button data-a="bilan" data-x="${e.mois}" ${e.mois === ui.mois ? 'aria-current="true"' : ''}><i ${anime('evo' + e.mois, e.total * 100 / haut)}></i><span>${moisCourt(e.mois)}<span class="sr">, ${esc(moisTxt(e.mois))} : ${E(e.total)}</span></span></button>`).join('')}</div>` : ''}`, 'total'),
    l.length ? carte(`<header><h2>Où est parti l’argent</h2></header><ul>${l.map(({ k, u, v }) => `<li class="rang ligne-budget">${pastille(poste(k).ic)}<span class="txt"><span class="h"><b>${esc(poste(k).n)}</b>${qui(k) && `<small>${qui(k)}</small>`}<span class="val">${E(u)}</span></span>${jauge('bilan' + k, u, max, k[0] === '#' ? k[1] : k[0])}<span class="f">${maj1(ecart(u, v))}</span></span></li>`).join('')}</ul>`) : '',
    carte(`<ul class="compare">${ligne('Revenus', x.revenus, y.revenus)}${gens().map(g => ligne(`Épargne ${esc(deNom(g))}`, x.epargneDe[g], y.epargneDe[g])).join('')}</ul>`));
}

/* ---------- Mes catégories, réglages ---------- */
function mesCategories() {
  const l = lignesDe(S.moi), off = lignesDe(S.moi, true).filter(c => c.off);
  return page(tete('Mes catégories', { mois: false, dos: 'reglages' }),
    carte(`<ul>${l.map((c, i) => `<li class="rangee">${rangee(`data-a="categorie" data-x="${esc(c.k)}"`, pastille(c.ic), esc(c.n), c.part ? 'partagée' : '', '')}
      <button class="rond" data-a="monter" data-x="${esc(c.k)}" aria-label="Monter ${esc(c.n)}" ${i ? '' : 'disabled'}>${icone('haut')}</button><button class="rond" data-a="descendre" data-x="${esc(c.k)}" aria-label="Descendre ${esc(c.n)}" ${i < l.length - 1 ? '' : 'disabled'}>${icone('bas')}</button></li>`).join('')}</ul>`),
    ajouter('categorie', 'Ajouter une catégorie'),
    off.length ? `<h2 class="inter">Supprimées</h2>${carte(`<ul>${off.map(c => `<li class="ligne"><span class="txt"><b>${esc(c.n)}</b>${c.part ? '<small>partagée</small>' : ''}</span><button class="lien" data-a="remettre" data-x="${esc(c.k)}">Remettre</button></li>`).join('')}</ul>`)}` : '');
}
const synchro = () => S.horsLigne ? (S.attente ? 'Hors ligne : tes ajouts partiront dès le retour du réseau.' : 'Hors ligne : dernières données connues.') : S.attente ? 'Synchronisation en cours…' : 'Synchronisé.';
function reglages() {
  const s = synth(), bp = s.reg.bp / 100, pour = x => x === 'a' ? bp : 100 - bp;
  return page(tete('Réglages', { mois: false, dos: 'accueil' }),
    S.code ? carte(rangee('data-a="inviter"', pastille('joint'), `Inviter ${esc(nom('b'))}`, 'Lui donner le code'), 'invite') : '',
    carte(`${rangee('data-a="revenus"', pastille('revenus'), 'Revenus', `${rond(s.revenus)} à deux`)}
      ${rangee('data-a="partcharges"', pastille('equilibre'), 'Partage des charges communes', gens().map(x => `${N(x)} ${pour(x)} %`).join('<i class="esp"></i>'))}
      ${rangee('data-a="aller" data-x="categories"', pastille('cat'), 'Mes catégories', 'Ordre, ajout, retour d’une catégorie')}
      ${rangee('data-a="prenoms"', pastille('joint'), 'Prénoms', gens().map(x => esc(nom(x))).join(' et '))}
      ${rangee('data-a="export" data-x="tout"', pastille('export'), 'Exporter tout l’historique', 'Pour Numbers ou Excel')}`),
    S.demo ? '<p class="note c">Démonstration : tout reste sur cet appareil.</p><button class="btn l" data-a="reinit">Remettre les données de départ</button>'
      : `<p class="note c"><b>${esc(S.email)}</b><br>${synchro()}</p><button class="btn rouge l" data-a="sortir">${icone('sortir')}Se déconnecter</button>`);
}

export const vues = { accueil, budget, depenses, epargne, bilan, categories: mesCategories, reglages };

/* ---------- Écrans avant le budget ---------- */
const LOGO = '<svg class="logo" viewBox="0 0 64 64" aria-hidden="true"><path class="a" d="M26.8 53.4A22 22 0 0 1 26.8 10.6"/><path class="b" d="M37.2 53.4A22 22 0 0 0 37.2 10.6"/><circle cx="32" cy="32" r="5"/></svg>';
const champ = (n, l, a = '') => `<label class="champ"><span>${l}</span><input name="${n}" id="f-${n}" ${a}></label>`;
const montant = (n, l, a = '') => `<label class="champ euro"><span>${l}</span><input name="${n}" id="f-${n}" inputmode="decimal" placeholder="0" ${a}></label>`;
const ecran = (titre, texte, ...blocs) => `<div class="seuil">${LOGO}<h1>${titre}</h1><p class="note">${texte}</p>${blocs.join('')}</div>`;
const ERR = '<p class="err" role="alert" hidden></p>';
export const avant = {
  chargement: () => `<div class="seuil attente">${LOGO}<p class="sr">Ouverture du budget…</p></div>`,
  connexion() {
    const neuf = ui.auth === 'inscription';
    return ecran('Budget à deux', neuf ? 'Choisis un mot de passe rien que pour cette app, pas celui de ta banque.' : 'Connecte-toi pour retrouver votre budget.',
      `<form class="carte" data-f="auth" novalidate>${champ('mail', 'E-mail', 'type="email" autocomplete="username" inputmode="email" autocapitalize="none" spellcheck="false"')}${champ('mdp', neuf ? 'Mot de passe (12 caractères minimum)' : 'Mot de passe', `type="password" autocomplete="${neuf ? 'new' : 'current'}-password"`)}${ERR}<button class="btn or l">${neuf ? 'Créer mon compte' : 'Se connecter'}</button></form>`,
      `<button class="lien" data-a="auth">${neuf ? 'J’ai déjà un compte' : 'Première fois ? Créer mon compte'}</button>`, neuf ? '' : '<button class="lien" data-a="oublie">Mot de passe oublié</button>');
  },
  foyer: () => ecran('Votre budget', 'La première personne inscrite crée le budget, l’autre le rejoint avec un code.',
    `<form class="carte" data-f="creer" novalidate><h2>Créer notre budget</h2><div class="cote">${champ('moi', 'Ton prénom', 'maxlength="20" autocomplete="off"')}${champ('autre', 'Son prénom', 'maxlength="20" autocomplete="off"')}</div>${ERR}<button class="btn or l">Créer</button></form>`,
    `<form class="carte" data-f="rejoindre" novalidate><h2>Rejoindre ma moitié</h2>${champ('code', 'Code d’invitation', 'autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="XXXX XXXX XXXX"')}${ERR}<button class="btn l">Rejoindre</button></form>`,
    '<button class="lien" data-a="sortir">Changer de compte</button>'),
  depart: () => ecran('Les bases', 'Tout se modifie plus tard, mois par mois.',
    `<form class="carte" data-f="depart" novalidate><div class="cote">${montant('ra', `Revenu net ${esc(deNom('a'))}`)}${montant('rb', `Revenu net ${esc(deNom('b'))}`)}</div>${montant('loyer', 'Loyer par mois')}<p class="note">Payé par le compte joint, alimenté moitié-moitié.</p>${ERR}<button class="btn or l">Commencer</button></form>`),
};
