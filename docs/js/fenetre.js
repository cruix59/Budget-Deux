// La fenêtre de saisie qui monte du bas de l'écran, ses champs, et les messages courts.
import { $, esc, C, store, icone, moisCourant, moisSeul, moisTxt, deMois } from './commun.js';

export const feuille = $('#feuille'), toast = $('#toast');
const calme = matchMedia('(prefers-reduced-motion: reduce)');
let sortie = 0, dehors = false, glisse = 0, prise = null;
// Prévient que plus rien n'est ouvert ni affiché : une nouvelle version peut alors prendre la place.
const libre = () => document.dispatchEvent(new Event('libre'));

/* ---------- Ouvrir et fermer ---------- */
export function ouvrir(titre, corps, pied = '', classe = '') {
  clearTimeout(sortie); sortie = 0;
  feuille.className = classe; feuille.style.removeProperty('--tire');
  feuille.innerHTML = `<form novalidate autocomplete="off"><header class="ftete"><h2 id="titre-feuille" tabindex="-1" autofocus>${titre}</h2><button type="button" class="rond" data-fermer aria-label="Fermer">${icone('fermer')}</button></header>
    <div class="corps">${corps}</div><footer class="pied"><p class="err" role="alert" hidden></p>${pied}</footer></form>`;
  if (!feuille.open) feuille.showModal(); else feuille.querySelector('h2').focus({ preventScroll: true });
  feuille.scrollTop = 0;
  return feuille.querySelector('form');
}
export const occupe = () => feuille.open && !sortie;
function finir() {
  clearTimeout(sortie); sortie = 0;
  if (feuille.open) feuille.close();
  feuille.className = ''; feuille.innerHTML = ''; feuille.style.removeProperty('--tire'); libre();
}
export function fermer() {
  if (!occupe()) return;
  document.body.append(toast);
  if (calme.matches) return finir();
  feuille.classList.add('sort'); sortie = setTimeout(finir, 190);
}
// Un deuxième appui pendant la fermeture n'enregistre pas deux fois.
for (const t of ['click', 'submit']) feuille.addEventListener(t, e => { if (sortie) { e.preventDefault(); e.stopPropagation(); } }, true);
feuille.addEventListener('cancel', e => { e.preventDefault(); fermer(); });
feuille.addEventListener('close', () => { if (!feuille.open && feuille.innerHTML) { document.body.append(toast); finir(); } });
feuille.addEventListener('click', e => {
  if (e.timeStamp - glisse < 80) return;
  if (e.target.closest('[data-fermer]') || (e.target === feuille && dehors)) fermer();
});

// « Suivant » sur le clavier : on passe au champ d'après au lieu d'enregistrer.
feuille.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || e.target.enterKeyHint !== 'next') return;
  const l = [...feuille.querySelectorAll('input:not([type=radio])')].filter(x => x.offsetParent), s = l[l.indexOf(e.target) + 1]; if (s) { e.preventDefault(); s.focus(); }
});

/* ---------- Tirer vers le bas pour fermer ---------- */
feuille.addEventListener('pointerdown', e => {
  dehors = e.target === feuille;
  if (e.isPrimary && !e.button && !sortie && e.target.closest('.ftete, .somme')) prise = { y: e.clientY, t: e.timeStamp, dy: 0, actif: false };
});
addEventListener('pointermove', e => {
  if (!prise || !e.isPrimary) return;
  prise.dy = e.clientY - prise.y;
  if (!prise.actif && prise.dy > 6) { prise.actif = true; feuille.classList.add('tire'); }
  if (prise.actif) feuille.style.setProperty('--tire', Math.max(0, prise.dy) + 'px');
});
const lacher = e => {
  if (!prise || !e.isPrimary) return;
  const p = prise; prise = null; if (!p.actif) return;
  glisse = e.timeStamp; feuille.classList.remove('tire');
  const vite = p.dy > 30 && p.dy / (e.timeStamp - p.t) > .6;
  if (e.type === 'pointerup' && (p.dy > 110 || vite)) fermer(); else feuille.style.removeProperty('--tire');
};
addEventListener('pointerup', lacher); addEventListener('pointercancel', lacher);

/* ---------- Messages ---------- */
let minuteur;
export function dire(message, annuler, modifier) {
  clearTimeout(minuteur);
  toast.innerHTML = `<div><span>${esc(message)}</span>${modifier ? '<button type="button" data-modif>Modifier</button>' : ''}${annuler ? '<button type="button" data-annul>Annuler</button>' : ''}</div>`;
  if (annuler) toast.querySelector('[data-annul]').onclick = annuler;
  if (modifier) toast.querySelector('[data-modif]').onclick = () => { taire(); modifier(); };
  // Une fenêtre modale passe au-dessus de tout : le message doit la rejoindre.
  (occupe() ? feuille : document.body).append(toast);
  minuteur = setTimeout(() => { taire(); libre(); }, annuler ? 7000 : 3500);
}
export const taire = () => { clearTimeout(minuteur); toast.innerHTML = ''; };
// Écrit, puis propose d'annuler.
export function ecrire(ops, message) {
  const inverse = store.ecrire(ops);
  dire(message, () => { store.ecrire(inverse); dire('Annulé.'); });
}

/* ---------- Champs ---------- */
export function erreur(f, t) {
  const p = f.querySelector('.err'); p.textContent = t; p.hidden = false; p.scrollIntoView({ block: 'nearest' });
}
export const valeur = c => C.euros(c).replace(/[^\d,]/g, '').replace(/,00$/, '');
export const champ = (n, l, a = '') => `<label class="champ"><span>${l}</span><input name="${n}" id="f-${n}" ${a}></label>`;
export const chMontant = (n, l, v, a = '') => `<label class="champ euro"><span>${l}</span><input name="${n}" id="f-${n}" inputmode="decimal" placeholder="0" value="${v ? valeur(v) : ''}" ${a}></label>`;
export const choix = (n, l, v, titre = '') => `<div class="seg" role="radiogroup"${titre && ` aria-label="${titre}"`}>${l.map(([k, t, c = '']) => `<label${c && ` class="${c}"`}><input type="radio" name="${n}" value="${esc(k)}" ${k === v ? 'checked' : ''}><span>${esc(t)}</span></label>`).join('')}</div>`;
export const bascule = (n, t, coche) => `<label class="bascule"><span>${t}</span><input type="checkbox" role="switch" name="${n}" ${coche ? 'checked' : ''}></label>`;
export const bouton = t => `<button class="btn or l">${t}</button>`;
export const corbeille = t => `<button type="button" class="btn carre" data-suppr aria-label="${t}">${icone('suppr')}</button>`;
// Un changement vaut à partir du mois affiché, ou pour lui seul. Dans le passé, il ne concerne que ce mois.
export const portee = m => m < moisCourant() ? `<p class="note">Mois passé : seul ${esc(moisTxt(m))} changera.</p>`
  : choix('portee', [['suite', `À partir ${deMois(m)}`], ['seul', `${moisSeul(m)[0].toUpperCase() + moisSeul(m).slice(1)} seulement`]], 'suite', 'Appliquer');
export const seulement = (f, m) => m < moisCourant() || f.portee.value === 'seul';
