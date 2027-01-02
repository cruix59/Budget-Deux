// Export vers Numbers ou Excel : le mois affiché, ou tout l'historique.
import { S, ui, C, nom, moisCourant, toutes, catDe } from './commun.js';
import { dire } from './fenetre.js';

export async function exporter(quoi) {
  const eur = c => (c < 0 ? '-' : '') + Math.floor(Math.abs(c) / 100) + ',' + String(Math.abs(c) % 100).padStart(2, '0'), cour = moisCourant();
  const L = [], fr = d => d.split('-').reverse().join('/'), remb = Object.values(S.docs.shared.reglements?.e || {});
  const cles = [S.docs.shared, S.docs.priv, ...C.SLOTS.map(s => S.docs.visible[s])].flatMap(d => Object.keys(d)).filter(k => k.startsWith('m-')).map(k => k.slice(2))
    .concat(Object.values(S.docs.shared.charges?.e || {}).flatMap(c => Object.keys(c.v))).sort();
  const mois = quoi === 'mois' ? [ui.mois] : [];
  if (quoi !== 'mois') for (let m = cles[0] || cour, fin = [cour, cles.at(-1) || cour].sort()[1]; m <= fin; m = C.decaler(m, 1)) mois.push(m);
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
  setTimeout(() => URL.revokeObjectURL(a.href), 10000); dire(`${L.length} ligne${L.length > 1 ? 's' : ''} exportée${L.length > 1 ? 's' : ''}.`);
}
