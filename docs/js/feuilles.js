// Toutes les fenêtres de saisie : dépense, revenus, charges, objectifs, catégories, prénoms, invitation.
import { S, ui, store, esc, E, N, C, nom, deNom, gens, icone, pastille, nouvelId, souvenir, moisCourant, moisSeul, deMois, jourTxt, jourCourt, nb,
  CATS, FICHE, fiche, lignesDe, catDe, cleDe, budgetDe, toutes, alertes, synth, zone, donnees, depenses, opsCat, opsRetrait, opsReglages } from './commun.js';
import { ouvrir, fermer, dire, ecrire, erreur, valeur, champ, chMontant, choix, bascule, bouton, corbeille, portee, seulement } from './fenetre.js';

const rond = c => E(c, { rond: true });
const surClic = (f, s, action) => f.querySelector(s)?.addEventListener('click', action);
const sansEnvoi = f => { f.onsubmit = e => e.preventDefault(); return f; };

/* ---------- Dépense ---------- */
const TOUCHES = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', '<'];
const payeurs = () => [...gens().map(x => [x, nom(x), x]), ['j', 'Compte joint', 'j']];

export function feuilleDepense(e, pre) {
  const lui = C.autre(S.moi);
  if (e?.perso && e.p !== S.moi) return dire(`Seul le téléphone ${deNom(e.p)} peut modifier cette dépense.`);
  // Une dépense payée par l'autre reste dans une catégorie partagée : ses catégories à elle ne sont pas les miennes.
  const l = lignesDe(S.moi).filter(c => c.part || e?.p !== lui), ligne = k => l.find(c => c.k === k);
  if (e && !ligne(cleDe(e))) l.push({ ...catDe(e), id: e.c, k: cleDe(e), part: !e.perso });
  if (!l.length) return feuilleCategorie();
  const k0 = (e ? ligne(cleDe(e)) : ligne(pre) || ligne(souvenir.lire('budget-ligne')) || l[0]).k;
  let txt = e ? valeur(e.m) : '', neuf = !!e;
  const f = ouvrir(e ? 'Modifier la dépense' : 'Nouvelle dépense', `<div class="somme"><p class="montant" aria-live="polite"></p><p class="reste" aria-live="polite"></p></div>
    <div class="cats${l.length > 8 ? ' defile' : ''}" role="radiogroup" aria-label="Catégorie">${l.map(c => `<label><input type="radio" name="k" value="${esc(c.k)}" ${c.k === k0 ? 'checked' : ''}>${pastille(c.ic)}<span>${esc(c.n)}</span></label>`).join('')}</div>
    <div class="payeur">${choix('p', payeurs().slice(0, e?.p === 'j' ? 3 : 2), e?.p || S.moi, 'Payée par')}<p class="note">Catégorie à toi, payée par toi</p></div>
    <div class="cote"><label class="in date">${icone('calendrier')}<span></span><input type="date" name="d" id="f-d" aria-label="Date" value="${e?.d || ui.jour}" required></label><input class="in" name="n" id="f-n" aria-label="Note (facultatif)" placeholder="Note" maxlength="40" enterkeyhint="done" value="${esc(e?.n)}"></div>
    <div class="touches">${TOUCHES.map(t => `<button type="button" data-t="${t}" aria-label="${t === '<' ? 'Effacer' : t === ',' ? 'Virgule' : t}">${t === '<' ? icone('effacer') : t}</button>`).join('')}</div>`,
  `<div class="actions">${e ? corbeille('Supprimer la dépense') : ''}${bouton(e ? 'Enregistrer' : 'Ajouter')}</div>`, 'fdep');
  const aff = f.querySelector('.montant'), reste = f.querySelector('.reste'), date = f.querySelector('.date');

  // Sous le montant : ce qu'il restera dans cette catégorie une fois la dépense ajoutée.
  const suivre = () => {
    const c = ligne(f.k.value), m = C.lireMontant(txt) || 0, mois = C.moisDe(f.d.value || ui.jour), p = c.part ? f.p.value : S.moi, x = p === 'j' ? S.moi : p;
    const b = budgetDe(x, mois).l.find(y => y.k === c.k), part = C.reglagesDu(S.docs, mois).par?.[c.id] ?? 5000;
    const pour = (q, n) => q === 'j' ? C.partager(n, part)[x] : q === x ? n : 0;
    const deja = b ? b.d - (e && cleDe(e) === c.k && C.moisDe(e.d) === mois ? pour(e.p, e.m) : 0) : 0, r = b?.b ? b.b - deja - pour(p, m) : null;
    f.classList.toggle('perso', !c.part);
    aff.innerHTML = `${esc(txt || '0')}<small>\u00a0€</small>`; aff.classList.toggle('zero', !m);
    reste.textContent = r === null ? '' : `${x === S.moi ? '' : nom(x) + ' : '}${r < 0 ? `dépasse de ${E(-r)}` : `reste ${E(r)}`}`.replace(/^./, y => y.toUpperCase());
    reste.className = 'reste ' + (r === null ? '' : C.niveau(b.b - r, b.b));
    date.querySelector('span').textContent = f.d.value ? jourCourt(f.d.value) : 'Date';
  };
  const taper = t => {
    if (neuf) { txt = t === '<' ? txt : ''; neuf = false; }
    if (t === '<') txt = txt.slice(0, -1);
    else if (t === ',') { if (!txt.includes(',')) txt = (txt || '0') + ','; }
    else { const v = (txt === '0' ? '' : txt) + t; if (/^\d{1,6}(,\d{0,2})?$/.test(v)) txt = v; }
    f.querySelector('.err').hidden = true; suivre();
  };
  f.addEventListener('change', suivre); f.addEventListener('input', suivre);
  surClic(f, '.touches', ev => { const b = ev.target.closest('[data-t]'); if (b) taper(b.dataset.t); });
  // Sur un ordinateur, un clic n'importe où sur la date ouvre le calendrier ; sur iPhone, c'est déjà le cas.
  if (matchMedia('(pointer: fine)').matches) f.d.addEventListener('click', () => { try { f.d.showPicker(); } catch {} });
  f.addEventListener('keydown', ev => {
    if (ev.target.matches('input:not([type=radio])') || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    const t = ev.key === 'Backspace' ? '<' : ev.key === '.' ? ',' : ev.key;
    if (TOUCHES.includes(t)) { ev.preventDefault(); taper(t); }
    else if (t === 'Enter' && !ev.target.matches('button, input')) f.requestSubmit();
  });
  surClic(f, '[data-suppr]', () => { fermer(); ecrire(opsRetrait([e]), `${E(e.m)} supprimés.`); });
  f.onsubmit = ev => {
    ev.preventDefault();
    const m = C.lireMontant(txt), d = f.d.value;
    if (!m) return erreur(f, 'Indique un montant.');
    if (!/^20\d\d-\d\d-\d\d$/.test(d)) return erreur(f, 'Choisis une date.');
    const c = ligne(f.k.value), n = { perso: !c.part, m, c: c.id, p: c.part ? f.p.value : S.moi, d, n: f.n.value.trim(), t: e?.t };
    const cle = e?.id || nouvelId(), ops = [...(e ? opsRetrait([e]) : []), { doc: zone(n), champ: ['e', cle], val: donnees(n) }];
    souvenir.garder('budget-ligne', c.k);
    const mois = C.moisDe(d), avant = alertes(mois).find(x => x.c.k === c.k)?.niveau;
    fermer(); ui.neuf = cle; setTimeout(() => { if (ui.neuf === cle) ui.neuf = null; }, 2000);
    const inverse = store.ecrire(ops), apres = alertes(mois).find(x => x.c.k === c.k);
    const seuil = apres && apres.niveau !== avant ? ` ${c.n} : ${apres.niveau === 'plein' ? 'budget atteint' : 'plus de 80 % du budget'}.` : '';
    dire(`${E(m)} ${e ? 'modifiés' : 'ajoutés'}${mois !== ui.mois ? ` en ${moisSeul(mois)}` : ''}.${seuil}`, () => { store.ecrire(inverse); dire('Annulé.'); },
      () => { const x = toutes(mois).find(y => y.id === cle); if (x) feuilleDepense(x); });
  };
  suivre(); f.querySelector('.cats :checked').closest('label').scrollIntoView({ block: 'nearest', inline: 'center' });
}

/* ---------- Revenus et charges ---------- */
export function feuilleRevenus() {
  const m = ui.mois, r = C.reglagesDu(S.docs, m);
  const f = ouvrir(`Revenus ${esc(deMois(m))}`, `<div class="cote">${gens().map(x => chMontant('r' + x, `Net ${esc(deNom(x))}`, r.inc[x])).join('')}</div>${portee(m)}`, bouton('Enregistrer'));
  f.onsubmit = ev => {
    ev.preventDefault();
    const a = C.lireMontant(f.ra.value || '0'), b = C.lireMontant(f.rb.value || '0');
    if (a === null || b === null) return erreur(f, 'Un des revenus n’est pas un montant valable.');
    const seul = seulement(f, m); fermer(); ecrire(opsReglages([[['inc'], { a, b }]], m, seul), 'Revenus enregistrés.');
  };
}

// Deux parts qui font toujours 100 %. « dire » affiche ce que chaque part représente.
const parts = (titre, mienne, pas) => `<div class="parts" style="--g1:var(--${S.moi});--g2:var(--${C.autre(S.moi)})"><p class="rep"></p><label><span class="sr">${titre}</span><input type="range" name="pc" min="0" max="100" step="${pas}" value="${mienne}"></label></div>`;
const direParts = (f, texte) => { const p = Number(f.pc.value); f.pc.style.setProperty('--v', p + '%'); f.querySelector('.rep').innerHTML = [[S.moi, p], [C.autre(S.moi), 100 - p]].map(([x, n]) => `<span>${N(x)} ${texte(x, n)}</span>`).join(''); };
const partDeA = f => (S.moi === 'a' ? Number(f.pc.value) : 100 - f.pc.value) * 100;

export function feuillePartCharges() {
  const m = ui.mois, s = synth(), t = s.verser.a + s.verser.b, mienne = (S.moi === 'a' ? s.reg.bp : 10000 - s.reg.bp) / 100;
  const f = ouvrir('Partage des charges communes', `<p class="note">Ce que chacun verse sur le compte joint. Les charges personnelles ne sont jamais partagées.</p>${parts('Ma part', mienne, 1)}
    <div class="cote"><button type="button" class="btn p" data-moitie>Moitié-moitié</button><button type="button" class="btn p" data-prorata>Selon les revenus</button></div>${portee(m)}`, bouton('Enregistrer'));
  const rep = () => { const q = C.partager(t, partDeA(f)); direParts(f, (x, n) => `<b>${n} %</b>${t ? `<small>${rond(q[x])}</small>` : ''}`); };
  const mettre = v => { f.pc.value = v; rep(); };
  f.pc.oninput = rep; rep();
  surClic(f, '[data-moitie]', () => mettre(50));
  surClic(f, '[data-prorata]', () => {
    if (!s.revenus) return erreur(f, 'Indique d’abord vos revenus.');
    const a = Math.round(s.reg.inc.a * 100 / s.revenus); mettre(S.moi === 'a' ? a : 100 - a);
  });
  f.onsubmit = ev => { ev.preventDefault(); const seul = seulement(f, m), v = partDeA(f); fermer(); ecrire(opsReglages([[['bp'], v]], m, seul), 'Partage enregistré.'); };
}

export function feuilleCharge(i, pour = 'j') {
  const m = ui.mois, c = i && C.chargesDu(S.docs, m).find(x => x.id === i), v = c && S.docs.shared.charges.e[i].v, bp = C.reglagesDu(S.docs, m).bp;
  const f = ouvrir(c ? 'Modifier la charge' : 'Nouvelle charge fixe', `${choix('o', [['j', 'Commune', 'j'], ...gens().map(x => [x, `À ${nom(x)}`, x])], c ? c.o || 'j' : pour, 'Cette charge est')}
    ${champ('n', 'Nom', `maxlength="30" enterkeyhint="next" value="${esc(c?.n)}"`)}${chMontant('m', 'Montant par mois', c?.m)}
    <div class="joint"><p class="titre">Payée avec</p>${choix('p', [['j', 'Compte joint', 'j'], ...gens().map(x => [x, nom(x), x])], c && !c.o ? c.p : 'j', 'Payée avec')}</div><p class="dite" aria-live="polite"></p>${portee(m)}`,
  `<div class="actions">${c ? corbeille('Supprimer la charge') : ''}${bouton('Enregistrer')}</div>`);
  const dite = () => {
    const x = C.lireMontant(f.m.value) || 0, q = C.partager(x, bp), com = f.o.value === 'j', p = f.p.value;
    f.n.placeholder = com ? 'Électricité' : 'Crédit, abonnement…'; f.querySelector('.joint').hidden = !com;
    f.querySelector('.dite').innerHTML = !com ? `<span>Compte seulement pour ${esc(nom(f.o.value))}</span>` : p !== 'j' ? `<span>Sort en entier du compte ${esc(deNom(p))}</span>`
      : gens().map(y => `<span>${N(y)} ${x ? rond(q[y]) : (y === 'a' ? bp : 10000 - bp) / 100 + ' %'}</span>`).join('');
  };
  f.addEventListener('input', dite); dite();
  const poser = (cle, val, msg) => ecrire([{ doc: ['shared', 'charges'], champ: ['e', cle], val: Object.keys(val).length ? { v: val } : undefined }], msg);
  surClic(f, '[data-suppr]', () => { const seul = seulement(f, m); fermer(); poser(i, C.changerDes(v, m, null, seul), `${c.n} supprimée ${seul ? 'en ' + moisSeul(m) : 'à partir ' + deMois(m)}.`); });
  f.onsubmit = ev => {
    ev.preventDefault();
    const n = f.n.value.trim(), x = C.lireMontant(f.m.value), o = f.o.value, p = f.p.value;
    if (!n) return erreur(f, 'Donne un nom à la charge.');
    if (!x) return erreur(f, 'Indique un montant.');
    const seul = seulement(f, m); fermer();
    poser(c ? i : nouvelId(), C.changerDes(v, m, o === 'j' ? { n, m: x, p } : { n, m: x, p: o, o }, seul), `${n} : ${o === 'j' ? 'charge commune' : `charge ${deNom(o)}`} enregistrée.`);
  };
}

/* ---------- Objectifs d'épargne ---------- */
const OBJECTIFS = ['shared', 'objectifs'];
export function feuilleObjectif(i) {
  const o = i && S.docs.shared.objectifs.e[i], cour = moisCourant(), vers = Object.entries(o?.c || {}).sort((x, y) => y[1].d.localeCompare(x[1].d));
  const f = ouvrir(o ? 'Modifier l’objectif' : 'Nouvel objectif', `${champ('n', 'Nom', `maxlength="30" placeholder="Vacances" value="${esc(o?.n)}"`)}<div class="cote">${chMontant('t', 'Somme visée', o?.t)}${chMontant('i', 'Déjà de côté', o?.i)}</div>
    ${champ('f', 'Pour quand (facultatif)', `type="month" min="${cour}" placeholder="${C.decaler(cour, 6)}" value="${o?.f || ''}"`)}
    ${vers.length ? `<ul class="lignes">${vers.map(([k, v]) => `<li class="ligne"><span class="txt"><b>${E(v.m)}</b><small>${N(v.p)}, ${jourCourt(v.d).toLowerCase()}</small></span><button type="button" class="lien" data-v="${esc(k)}">Supprimer</button></li>`).join('')}</ul>` : ''}`,
  `<div class="actions">${o ? corbeille('Supprimer l’objectif') : ''}${bouton('Enregistrer')}</div>`);
  surClic(f, '[data-suppr]', () => { fermer(); ecrire([{ doc: OBJECTIFS, champ: ['e', i], val: undefined }], `Objectif ${o.n} supprimé.`); });
  f.querySelectorAll('[data-v]').forEach(b => { b.onclick = () => { fermer(); ecrire([{ doc: OBJECTIFS, champ: ['e', i, 'c', b.dataset.v], val: undefined }], 'Versement supprimé.'); }; });
  f.onsubmit = ev => {
    ev.preventDefault();
    const n = f.n.value.trim(), t = C.lireMontant(f.t.value), d = C.lireMontant(f.i.value || '0'), q = f.f.value;
    if (!n) return erreur(f, 'Donne un nom à l’objectif.');
    if (!t) return erreur(f, 'Indique la somme visée.');
    if (d === null) return erreur(f, 'La somme déjà de côté n’est pas valable.');
    if (q && !/^20\d\d-(0[1-9]|1[0-2])$/.test(q)) return erreur(f, 'Écris la date sous la forme 2027-06.');
    if (q && q < cour && q !== o?.f) return erreur(f, 'Choisis un mois à venir.');
    fermer();
    const cle = i || nouvelId(), val = { n, t, i: d, f: q || null, de: o?.de || cour };
    ecrire(Object.entries(val).map(([k, x]) => ({ doc: OBJECTIFS, champ: ['e', cle, k], val: x })), `Objectif ${n} enregistré.`);
  };
}
export function feuilleVerser(i) {
  const o = S.docs.shared.objectifs.e[i], s = C.objectif(o, moisCourant());
  const f = ouvrir(`Verser pour ${esc(o.n)}`, `${chMontant('m', 'Montant', Math.max(0, s.requis - s.verse))}${choix('p', payeurs(), 'j', 'Versé par')}<p class="note">L’app note le versement, elle ne déplace pas d’argent.</p>`, bouton('Enregistrer'));
  f.onsubmit = ev => {
    ev.preventDefault(); const m = C.lireMontant(f.m.value); if (!m) return erreur(f, 'Indique un montant.');
    const p = f.p.value; fermer(); ecrire([{ doc: OBJECTIFS, champ: ['e', i, 'c', nouvelId()], val: { m, p, d: ui.jour } }], `${E(m)} versés pour ${o.n}.`);
  };
}

/* ---------- Catégories ---------- */
// Ce qu'une ligne contient ce mois-ci : c'est là qu'on corrige une dépense.
export function feuilleLigne(k, x) {
  const mien = x === S.moi, m = ui.mois, c = budgetDe(x).l.find(y => y.k === k); if (!c) return;
  const tt = toutes(m).filter(e => cleDe(e) === k && (c.part || e.p === x)), l = tt.filter(e => e.p === x || e.p === 'j'), v = C.parPersonne(tt), sien = mien || c.part;
  const f = sansEnvoi(ouvrir(esc(c.n), `<p class="bilan"><b>${E(c.d)}</b>${c.b ? ` sur ${rond(c.b)}` : ''} en ${esc(moisSeul(m))}</p>
    ${c.part ? `<div class="verser"><p>À vous deux, ${E(C.somme(tt, e => e.m))}${c.t ? ` sur ${rond(c.t)}` : ''}</p>${gens().map(y => `<p>${N(y)} <b>${E(v[y])}</b></p>`).join('')}</div>` : ''}
    ${l.length ? `<ul class="lignes">${l.map(e => `<li><button type="button" class="rang" data-dep="${esc(e.id)}"><span class="txt"><b>${esc(e.n || c.n)}</b><small>${jourTxt(e.d)}${e.p === 'j' ? ', compte joint' : ''}</small></span><span class="val">${E(e.m)}</span></button></li>`).join('')}</ul>` : `<p class="note">Aucune dépense ${mien ? '' : esc(deNom(x)) + ' '}ici pour le moment.</p>`}`,
  `${sien || mien ? `<div class="actions">${sien ? '<button type="button" class="btn l" data-mod>Modifier</button>' : ''}${mien ? `<button type="button" class="btn or l" data-plus>${icone('plus')}Dépense</button>` : ''}</div>` : ''}`));
  f.querySelectorAll('[data-dep]').forEach(b => b.addEventListener('click', () => feuilleDepense(l.find(e => e.id === b.dataset.dep))));
  surClic(f, '[data-plus]', () => feuilleDepense(null, k));
  surClic(f, '[data-mod]', () => feuilleCategorie(k));
}

// Range des dépenses dans une autre ligne. Dans une catégorie à moi, elles sont forcément payées par moi.
const opsDeplacer = (l, part, c) => l.flatMap(e => { const n = { ...e, c, perso: !part, p: part ? e.p : S.moi }; return [...opsRetrait([e]), { doc: zone(n), champ: ['e', e.id], val: donnees(n) }]; });

// Les dépenses restées dans des catégories supprimées : les ranger ailleurs, ou les effacer.
export function feuilleVieux() {
  const mois = ui.mois, cs = lignesDe(S.moi), l = toutes(mois).filter(e => (e.p === S.moi || (e.p === 'j' && !e.perso)) && (!e.perso || e.vis) && !cs.some(c => c.k === cleDe(e))); if (!l.length) return;
  const t = C.somme(l, e => e.m), un = l.length === 1;
  const f = sansEnvoi(ouvrir('Catégories supprimées', `<ul class="lignes">${l.map(e => `<li class="ligne"><span class="txt"><b>${esc(e.n || catDe(e).n)}</b><small>${esc(catDe(e).n)}, ${jourTxt(e.d).toLowerCase()}</small></span><span class="val">${E(e.m)}</span></li>`).join('')}</ul>
    <p class="titre">${un ? 'La ranger' : 'Les ranger'} dans</p><div class="cats${cs.length > 8 ? ' defile' : ''}">${cs.map(c => `<button type="button" data-vers="${esc(c.k)}">${pastille(c.ic)}<span>${esc(c.n)}</span></button>`).join('')}</div>`,
  `<button type="button" class="btn rouge l" data-suppr>Supprimer ${un ? 'cette dépense' : `ces ${nb(l.length)}`} (${E(t)})</button>`));
  surClic(f, '[data-suppr]', () => { fermer(); ecrire(opsRetrait(l), `${E(t)} supprimés.`); });
  f.querySelectorAll('[data-vers]').forEach(b => b.addEventListener('click', () => { const c = cs.find(x => x.k === b.dataset.vers); fermer(); ecrire(opsDeplacer(l, c.part, c.id), `${E(t)} rangés dans ${c.n}.`); }));
}

const ILLUSTRATIONS = [...CATS.map(c => c[0]), 'animaux', 'enfant', 'cadeau', 'voyage', 'voiture', 'essence', 'vetements', 'sport', 'etudes', 'telephone', 'tele', 'cafe', 'beaute', 'jeux', 'musique', 'plante', 'travaux', 'canape', 'coeur', 'cat'];
export function feuilleCategorie(k) {
  const lui = C.autre(S.moi), m = ui.mois, r = C.reglagesDu(S.docs, m), mb = C.valeurAu(fiche(S.moi).bud, m) || {};
  const c = k && lignesDe(S.moi, true).find(x => x.k === k), avant = c ? c.part : null;
  const v = !c ? 0 : avant ? r.bud?.[c.id] : mb[c.id], pa = avant ? r.par?.[c.id] ?? 5000 : 5000, mienne = (S.moi === 'a' ? pa : 10000 - pa) / 100, siennes = c ? depenses(avant).filter(e => cleDe(e) === k) : [];
  const f = ouvrir(c ? 'Modifier la catégorie' : 'Nouvelle catégorie', `<div class="nomme"><button type="button" data-illus aria-expanded="false" aria-controls="illus" aria-label="Changer l’illustration"></button>${champ('n', 'Nom', `maxlength="18" placeholder="Courses" value="${esc(c?.n)}"`)}</div>
    <div class="illus" id="illus" role="radiogroup" aria-label="Illustration" hidden>${ILLUSTRATIONS.map(i => `<label><input type="radio" name="ic" value="${i}" aria-label="${i}" ${i === (c?.ic || 'cat') ? 'checked' : ''}>${pastille(i)}</label>`).join('')}</div>
    ${chMontant('m', 'Budget par mois', v)}${bascule('part', `Partager avec ${esc(nom(lui))}`, avant)}<div class="bloc-parts" ${avant ? '' : 'hidden'}>${parts('Ma part', mienne, 5)}</div>${portee(m)}`,
  `<div class="actions">${c ? corbeille('Supprimer la catégorie') : ''}${bouton('Enregistrer')}</div>`);
  const grille = f.querySelector('.illus'), dessin = f.querySelector('[data-illus]');
  const suivre = () => {
    const x = C.lireMontant(f.m.value) || 0, q = C.partager(x, partDeA(f));
    f.querySelector('.bloc-parts').hidden = !f.part.checked; direParts(f, (s, n) => `<b>${n} %</b>${x ? `<small>${rond(q[s])}</small>` : ''}`);
    f.m.closest('label').querySelector('span').textContent = f.part.checked ? 'Budget à deux par mois' : 'Budget par mois'; dessin.innerHTML = pastille(f.ic.value, 'g');
  };
  f.addEventListener('input', suivre); suivre();
  const ouvrirGrille = oui => { grille.hidden = !oui; dessin.setAttribute('aria-expanded', oui); };
  dessin.onclick = () => ouvrirGrille(grille.hidden); grille.addEventListener('click', e => { if (e.target.closest('.pastille')) ouvrirGrille(false); });
  surClic(f, '[data-suppr]', () => {
    if (lignesDe(S.moi).length < 2) return erreur(f, 'Garde au moins une catégorie.');
    const oter = avec => { fermer(); ecrire([...opsCat(avant, c.id, { off: true }), ...(avec ? opsRetrait(siennes) : [])], `${c.n} supprimée${avec ? ', avec ses dépenses' : ''}.`); };
    if (!siennes.length && !avant) return oter();
    const g = sansEnvoi(ouvrir(`Supprimer ${esc(c.n)} ?`, `${avant ? '<p>Elle est partagée : elle disparaîtra chez vous deux.</p>' : ''}${siennes.length ? `<p class="note">${nb(siennes.length)}${avant ? ' à vous deux' : ''}, ${E(C.somme(siennes, e => e.m))}, tous les mois compris.</p>` : ''}`,
      `<button type="button" class="btn or l" data-garder>${siennes.length ? 'Supprimer et garder les dépenses' : 'Supprimer la catégorie'}</button>${siennes.length ? '<button type="button" class="btn rouge l" data-tout>Supprimer aussi les dépenses</button>' : ''}`));
    surClic(g, '[data-garder]', () => oter(false)); surClic(g, '[data-tout]', () => oter(true));
  });
  f.onsubmit = ev => {
    ev.preventDefault();
    const n = f.n.value.trim(), x = C.lireMontant(f.m.value || '0'), part = f.part.checked, a = partDeA(f), ic = f.ic.value;
    if (!n) return erreur(f, 'Donne un nom à la catégorie.');
    if (x === null) return erreur(f, 'Ce montant n’est pas valable.');
    const bouge = c && part !== avant, memes = lignesDe(S.moi, true).filter(y => y.k !== k && C.simple(y.n) === C.simple(n)), nouveau = !c || C.simple(c.n) !== C.simple(n);
    if (nouveau && memes.some(y => !y.off)) return erreur(f, 'Tu as déjà une catégorie de ce nom.');
    // Même nom qu'une catégorie supprimée du même genre : elle revient, avec ses anciennes dépenses.
    const revient = (!c || bouge) && memes.find(y => y.off && y.part === part);
    if (bouge && memes.some(y => !y.off && y.part === part)) return erreur(f, 'Une autre catégorie porte déjà ce nom.');
    const cible = c && !bouge ? c.id : revient?.id || nouvelId(), seul = seulement(f, m); fermer();
    const ops = opsCat(part, cible, { n, ic: ic === 'cat' && revient ? revient.ic : ic, off: undefined });
    ops.push(...(part ? opsReglages([[['bud', cible], x], [['par', cible], a]], m, seul) : C.opsDes(FICHE(), 'bud', fiche(S.moi).bud, m, [[[cible], x]], seul)));
    // Partager, ou reprendre pour moi : mes dépenses suivent la catégorie, celles de l'autre restent les siennes.
    if (bouge) ops.push(...opsCat(avant, c.id, { off: true }), ...opsDeplacer(siennes.filter(e => e.p === S.moi && (part ? e.vis : true)), part, cible));
    ecrire(ops, `${n} : ${bouge ? (part ? `partagée avec ${nom(lui)}` : 'rien qu’à toi') : c ? 'modifiée' : revient ? 'remise' : 'ajoutée'}.`);
  };
}

/* ---------- Le couple ---------- */
export function feuillePrenoms() {
  const f = ouvrir('Prénoms', `<div class="cote">${champ('a', 'Première personne', `maxlength="20" value="${esc(S.noms.a)}"`)}${champ('b', 'Deuxième personne', `maxlength="20" value="${esc(S.noms.b)}"`)}</div>`, bouton('Enregistrer'));
  f.onsubmit = ev => { ev.preventDefault(); const a = f.a.value.trim(), b = f.b.value.trim(); if (!a || !b) return erreur(f, 'Il faut les deux prénoms.'); fermer(); store.renommer({ a, b }); dire('Prénoms enregistrés.'); };
}
export function feuilleInviter() {
  const code = S.code.match(/.{4}/g).join(' ');
  const f = ouvrir(`Inviter ${esc(nom('b'))}`, `<p>Sur son iPhone : ouvrir la même adresse, créer son compte, puis saisir ce code.</p><p class="code">${code}</p><p class="note">Il ne sert qu’une fois. Ensuite, plus personne ne peut entrer.</p>`, `<button class="btn or l">${icone('copier')}Copier le code</button>`);
  f.onsubmit = async ev => { ev.preventDefault(); try { await navigator.clipboard.writeText(code); dire('Code copié.'); } catch { dire('Copie impossible : appuie longuement sur le code.'); } };
}
