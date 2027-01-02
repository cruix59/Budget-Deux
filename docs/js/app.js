// Point de départ : affiche la page voulue, répond aux boutons, branche le stockage.
import { $, S, ui, store, poserEtat, brancher, esc, C, nom, deNom, icone, grand, souvenir, moisCourant, toutes, lignesDe,
  BUDGETS, CATS, CONFIG, FICHE, opsCat } from './commun.js';
import { vues, avant } from './vues.js';
import { feuille, toast, occupe, dire, taire, ecrire, erreur } from './fenetre.js';
import * as F from './feuilles.js';
import { aPasser, secrets, opsPassage, feuillePartage } from './passage.js';
import { exporter } from './export.js';
import { stockageDemo, stockageFirebase, enClair } from './store.js';
import { depart } from './demo.js';
import config from './config.js';

const app = $('#app'), nav = $('#nav'), calme = matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- Barre du bas : dessinée une seule fois ---------- */
const ONGLETS = [['accueil', 'Accueil'], ['budget', 'Budget'], null, ['depenses', 'Dépenses'], ['epargne', 'Épargne']];
nav.innerHTML = `<div class="barre"><span class="glisseur"></span>${ONGLETS.map(o => o ? `<button data-a="onglet" data-x="${o[0]}">${icone(o[0])}<span>${o[1]}</span></button>`
  : `<button class="plus" data-a="depense" aria-label="Ajouter une dépense">${icone('plus')}</button>`).join('')}</div>`;
function situer() {
  const ou = ui.vue === 'bilan' ? ui.retour : ['reglages', 'categories'].includes(ui.vue) ? 'accueil' : ui.vue;
  nav.style.setProperty('--i', ONGLETS.findIndex(o => o?.[0] === ou));
  nav.querySelectorAll('[data-x]').forEach(b => { if (b.dataset.x === ou) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
}

/* ---------- Affichage ----------
   La page est réécrite à chaque changement, et laissée tranquille si rien n'a bougé.
   entree = 'vue' (autre page), 'avant' ou 'apres' (autre mois) : petite animation d'arrivée. */
// La lumière du fond suit ce que l'on regarde : une personne, les deux, ou l'épargne.
const lueur = () => ({ accueil: 'duo', budget: ui.budget === 'arbre' ? 'duo' : ui.budget || S.moi, depenses: ui.filtre.length === 1 ? ui.filtre : 'j', epargne: 'or', bilan: 'j' })[ui.vue] || '';
let dernier = '';
function afficher(entree = '') {
  let e = S.phase;
  if (e === 'pret' && !S.docs.shared.config?.settings) e = S.serveur ? 'depart' : 'chargement';
  const pret = e === 'pret';
  nav.hidden = !pret;
  // Avant le budget : ne pas effacer une saisie en cours quand la synchronisation rafraîchit l'état.
  const html = pret ? (S.demo ? `<div class="demo"><span>Démo, vue ${esc(deNom(S.moi))}</span><button data-a="telephone">Passer à ${esc(nom(C.autre(S.moi)))}</button></div>` : '') + vues[ui.vue]() : e + ui.auth;
  if (pret) situer();
  if (html === dernier) { if (entree === 'vue') scrollTo({ top: 0, behavior: calme.matches ? 'auto' : 'smooth' }); return; }
  dernier = html; app.dataset.entree = entree; app.dataset.lueur = pret ? lueur() : 'duo';
  if (!pret) { app.innerHTML = avant[e](); return; }
  const y = scrollY, act = document.activeElement, dedans = act !== document.body && app.contains(act), foc = dedans && act.dataset.a ? [act.dataset.a, act.dataset.x] : null;
  app.innerHTML = html;
  scrollTo(0, entree === 'vue' ? 0 : y);
  if (foc) [...app.querySelectorAll(`[data-a="${foc[0]}"]`)].find(b => b.dataset.x === foc[1])?.focus({ preventScroll: true });
  animer();
}

/* ---------- Mouvement ----------
   Jauges, arcs et grand chiffre partent de leur ancienne valeur pour rejoindre la nouvelle. */
const memoire = new Map();
function animer() {
  const l = [...app.querySelectorAll('[data-mem]')].map(el => ({ el, k: el.dataset.mem, v: el.style.getPropertyValue('--v') }));
  const bougent = calme.matches ? [] : l.filter(x => (memoire.get(x.k) ?? '0.00') !== x.v);
  for (const x of bougent) x.el.style.setProperty('--v', memoire.get(x.k) ?? 0);
  if (bougent.length) { void app.offsetWidth; for (const x of bougent) x.el.style.setProperty('--v', x.v); }
  for (const x of l) memoire.set(x.k, x.v);
  const n = app.querySelector('[data-nombre]'); if (!n) return;
  const a = Number(n.dataset.nombre), de = memoire.get('nombre') ?? 0; memoire.set('nombre', a);
  if (calme.matches || de === a || document.hidden) return;
  const t0 = performance.now(), rond = a % 100 === 0;
  requestAnimationFrame(function pas(t) {
    if (!n.isConnected) return;
    const p = Math.min(1, Math.max(0, (t - t0) / 700)), v = Math.round(de + (a - de) * (1 - (1 - p) ** 4));
    n.innerHTML = grand(p === 1 ? a : rond ? Math.round(v / 100) * 100 : v, rond);
    if (p < 1) requestAnimationFrame(pas);
  });
}

/* ---------- Actions des boutons ---------- */
function aller(x) {
  taire();
  if (x === 'budget' && ui.vue !== 'budget') ui.budget = S.moi;
  ui.vue = x; ui.choix = null; afficher('vue');
}
function ranger(k, sens) {
  const actives = lignesDe(S.moi).map(c => c.k), voisine = actives[actives.indexOf(k) + sens]; if (!voisine) return;
  const l = lignesDe(S.moi, true).map(c => c.k).filter(x => x !== k); l.splice(l.indexOf(voisine) + (sens > 0 ? 1 : 0), 0, k);
  store.ecrire([{ doc: FICHE(), champ: ['ordre'], val: l }]);
}
const actions = {
  aller,
  // La barre du bas : l'accueil montre toujours le mois en cours ; toucher l'onglet déjà ouvert y revient aussi.
  onglet(x) { if (x === 'accueil' || x === ui.vue) ui.mois = moisCourant(); if (x === 'depenses' && ui.vue !== x) ui.filtre = 'tout'; aller(x); },
  bilan(x) { const autre = ui.vue !== 'bilan'; if (autre) ui.retour = ui.vue; const sens = x && x < ui.mois ? 'avant' : 'apres'; if (x) ui.mois = x; if (autre) aller('bilan'); else afficher(sens); },
  mois(x) { ui.mois = C.decaler(ui.mois, Number(x)); ui.choix = null; afficher(x < 0 ? 'avant' : 'apres'); },
  // Les charges se déplient sur place, sans redessiner la page.
  plier() {
    const bloc = $('.bloc-charges'), oui = bloc.classList.toggle('ouvert');
    bloc.querySelector('[data-a=plier]').setAttribute('aria-expanded', oui); souvenir.garder('budget-charges', oui); dernier = '';
  },
  budget(x) { ui.budget = x; ui.choix = null; afficher('onglet'); },
  filtre(x) { ui.filtre = x; afficher('onglet'); },
  choix(x) { ui.choix = ui.choix === x ? null : x; afficher(); },
  depense: x => F.feuilleDepense(x ? toutes(ui.mois).find(e => e.id === x) : null),
  charge: x => F.feuilleCharge(x),
  lignecat: x => F.feuilleLigne(x, ui.vue === 'budget' ? ui.budget || S.moi : S.moi),
  revenus: F.feuilleRevenus, partcharges: F.feuillePartCharges, objectif: F.feuilleObjectif, verser: F.feuilleVerser, categorie: F.feuilleCategorie, vieux: F.feuilleVieux,
  prenoms: F.feuillePrenoms, inviter: F.feuilleInviter, partage: feuillePartage, export: exporter,
  monter: x => ranger(x, -1), descendre: x => ranger(x, 1),
  remettre(x) { const c = lignesDe(S.moi, true).find(y => y.k === x); ecrire(opsCat(c.part, c.id, { off: undefined }), `${c.n} : remise.`); },
  telephone() { if (ui.budget !== 'arbre') ui.budget = null; store.changerTelephone(); },
  reinit() { store.reinitialiser(); dire('Données de démonstration remises.'); },
  auth() { ui.auth = ui.auth === 'inscription' ? 'connexion' : 'inscription'; afficher(); },
  async oublie() {
    const f = app.querySelector('form'); if (!f.mail.value.trim()) return erreur(f, 'Écris d’abord ton e-mail.');
    try { await store.oublie(f.mail.value.trim()); dire('Si ce compte existe, un e-mail vient de partir.'); } catch (e) { erreur(f, enClair(e)); }
  },
  sortir() {
    if (S.attente) return dire('Des ajouts ne sont pas encore envoyés. Reconnecte-toi au réseau d’abord.');
    store.deconnecter();
  },
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (b && !feuille.contains(b)) actions[b.dataset.a](b.dataset.x);
});
// Sans écouteur tactile, l'iPhone n'affiche pas l'état « appuyé » des boutons.
document.addEventListener('touchstart', () => {}, { passive: true });

/* ---------- Formulaires d'avant le budget ---------- */
app.addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, b = f.querySelector('button.btn'), v = n => f[n].value.trim(); f.querySelector('.err').hidden = true;
  if (f.dataset.f === 'depart') {
    const a = C.lireMontant(v('ra')), c = C.lireMontant(v('rb')), l = C.lireMontant(v('loyer') || '0');
    if (a === null || c === null) return erreur(f, 'Indique les deux revenus.');
    if (l === null) return erreur(f, 'Le loyer n’est pas un montant valable.');
    const ops = [{ doc: CONFIG, champ: ['settings'], val: { '2000-01': { inc: { a, b: c }, bp: 5000, bud: BUDGETS } } }];
    if (l) ops.push({ doc: ['shared', 'charges'], champ: ['e', 'loyer'], val: { v: { [moisCourant()]: { n: 'Loyer', m: l, p: 'j' } } } });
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

/* ---------- Ce que le stockage nous apprend ---------- */
let repare = false, copie = '', coupure = 0; const passes = {};
function changer(etat) {
  poserEtat(etat);
  const pret = S.phase === 'pret' && S.serveur && S.docs.shared.config;
  if (pret && store && !repare) {
    repare = true;
    const ops = C.reparerCategories(S.docs, CATS); if (ops.length) return void store.ecrire(ops);
  }
  if (pret?.settings && repare && aPasser() && !passes[S.moi]) {
    passes[S.moi] = true;
    const x = secrets(); if (!x.caches.length && !x.autres) return void store.ecrire(opsPassage(true));
    afficher(); if (!occupe()) feuillePartage(); return;
  }
  // Le mois en cours a toujours sa propre copie des réglages : ensuite, chaque téléphone n'y écrit que ce qu'il change.
  const m = C.moisDe(C.isoJour());
  if (pret?.settings && store && !(m in pret.settings) && copie !== m) { copie = m; return void store.ecrire([{ doc: CONFIG, champ: ['settings', m], val: C.valeurAu(pret.settings, m) }]); }
  // « Hors ligne » ne s'affiche que si la coupure dure.
  if (!S.horsLigne) { clearTimeout(coupure); coupure = 0; ui.coupe = false; }
  else if (!coupure) coupure = setTimeout(() => { ui.coupe = true; afficher(); }, 4000);
  afficher(); relancer();
}

/* ---------- Nouvelle version, nouveau jour ---------- */
// Une nouvelle version s'affiche dès qu'elle est prête, sur la même page, sauf pendant une saisie ou tant qu'un ajout n'est pas parti.
let nouvelle = false, robot = null;
function relancer() {
  if (!nouvelle || occupe() || S.attente || toast.innerHTML || S.phase !== 'pret') return;
  nouvelle = false; const { vue, mois, budget, filtre, retour } = ui;
  try { sessionStorage.setItem('budget-ici', JSON.stringify({ vue, mois, budget, filtre, retour })); } catch {}
  location.reload();
}
try { const ici = JSON.parse(sessionStorage.getItem('budget-ici')); sessionStorage.removeItem('budget-ici'); if (ici?.vue in vues) Object.assign(ui, ici); } catch {}
document.addEventListener('libre', relancer);
document.addEventListener('visibilitychange', () => {
  relancer(); if (document.hidden) return;
  const j = C.isoJour(); if (j === ui.jour) return;
  if (ui.mois === moisCourant()) ui.mois = C.moisDe(j);
  ui.jour = j; afficher(); robot?.update().catch(() => {});
});
let largeur = innerWidth;
addEventListener('resize', () => { if (innerWidth === largeur) return; largeur = innerWidth; if (S.phase === 'pret') afficher(); });

/* ---------- Démarrage ---------- */
let conf = config, noms; try { conf = window.BUDGET_CONFIG || config; noms = window.BUDGET_NOMS; } catch {}
if (conf) {
  stockageFirebase(changer, conf, dire).then(brancher).catch(e => { app.innerHTML = `<p class="note c vide">${esc(enClair(e))}</p>`; });
  if (!conf.emulateur && 'serviceWorker' in navigator) {
    const deja = navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (deja) { nouvelle = true; relancer(); } });
    navigator.serviceWorker.register('sw.js').then(r => { robot = r; }).catch(() => {});
  }
} else brancher(stockageDemo(changer, depart(noms)));
