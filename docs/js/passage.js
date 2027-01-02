/* Passage aux budgets visibles à deux.
   Avant, le perso était caché. Rien de ce qui était privé n'est montré sans l'accord de la personne, sur son téléphone. */
import { S, store, esc, E, C, nom, nb, CATS, FICHE, fiche, prefs, categories, catPerso, depenses, opsRetrait, zone, donnees } from './commun.js';
import { ouvrir, fermer, dire } from './fenetre.js';

export const aPasser = () => !fiche(S.moi).v;
export function secrets() {
  const vus = S.docs.visible[S.moi].noms?.cats || {}, caches = depenses(false).filter(e => !e.vis);
  const noms = Object.entries(prefs().cats || {}).filter(([i, c]) => c.n && !vus[i] && !categories(true).some(x => C.simple(x.n) === C.simple(c.n)));
  return { caches, autres: noms.length + Object.values(prefs().bud || {}).filter(Boolean).length };
}
export function opsPassage(montrer) {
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
export function feuillePartage() {
  const { caches } = secrets(), lui = esc(nom(C.autre(S.moi)));
  const f = ouvrir('Vos budgets se voient à deux', `<p>${caches.length ? `Tu as <b>${nb(caches.length)} perso</b> (${E(C.somme(caches, e => e.m))}) que ${lui} ne voit pas en détail.` : `Tu as des catégories ou des budgets perso que ${lui} ne voit pas.`} Tu veux les montrer ?</p>
    <p class="note">Dans les deux cas, tes nouvelles dépenses seront visibles. Ce qui reste caché compte dans ton total, sans détail.</p>`,
  '<button type="button" class="btn or l" data-oui>Les montrer</button><button type="button" class="btn l" data-non>Les garder cachés</button>');
  f.onsubmit = ev => ev.preventDefault();
  f.querySelector('[data-oui]').onclick = () => { fermer(); store.ecrire(opsPassage(true)); dire('Ton budget est visible à deux.'); };
  f.querySelector('[data-non]').onclick = () => { fermer(); store.ecrire(opsPassage(false)); dire('Ces dépenses restent cachées.'); };
}
