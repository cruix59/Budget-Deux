// Tests du moteur de calcul : node --test tests/calc.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as C from '../docs/js/calc.js';
import { depart } from '../docs/js/demo.js';

const egal = assert.deepEqual, M = '2027-03';
// Un mois simple : a gagne 2 000 €, b 1 500 €, charges partagées 60/40.
const exemple = () => ({
  shared: {
    config: { settings: { '2000-01': { inc: { a: 200000, b: 150000 }, bp: 6000, bud: { courses: 40000, restos: 10000 }, par: { courses: 6000 } } } },
    charges: { e: {
      loyer: { v: { '2027-01': { n: 'Loyer', m: 80001, p: 'j' } } },
      net: { v: { '2027-01': { n: 'Internet', m: 3000, p: 'b' } } },
      sport: { v: { '2027-02': { n: 'Salle', m: 2500, p: 'a', o: 'a' } } } } },
    'm-2027-03': { e: { x1: { m: 5000, c: 'courses', p: 'a', d: '2027-03-02' }, x2: { m: 3001, c: 'courses', p: 'j', d: '2027-03-04' }, x3: { m: 2000, c: 'restos', p: 'b', d: '2027-03-09' } } },
  },
  visible: {
    a: { budget: { v: 1, cats: { livres: { n: 'Livres' } }, bud: { '2027-01': { livres: 3000 } } }, 'm-2027-03': { e: { y1: { m: 1200, c: 'livres', p: 'a', d: '2027-03-05' } } } },
    b: { 'm-2027-03': { hidden: 700 } },
  },
  priv: {},
});

test('lire un montant', () => {
  egal(['12', '12,5', '12.50', ' 1 234,56 € ', '1\u202f234', ',5', '0'].map(C.lireMontant), [1200, 1250, 1250, 123456, 123400, 50, 0]);
  egal(['', ',', 'abc', '12,345', '-5', '1,2,3', '12345678'].map(C.lireMontant), Array(7).fill(null));
});
test('écrire un montant', () => {
  egal(C.euros(123456789), '1\u202f234\u202f567,89\u00a0€'); egal(C.euros(-5), '−0,05\u00a0€');
  egal(C.euros(1200, { rond: true }), '12\u00a0€'); egal(C.euros(1250, { rond: true }), '12,50\u00a0€'); egal(C.euros(100, { signe: true }), '+1,00\u00a0€');
});
test('partager : la somme des parts est toujours exacte', () => {
  for (const t of [0, 1, 99, 3001, 80001, -3001]) for (const bp of [0, 1, 3333, 5000, 6000, 10000]) { const q = C.partager(t, bp); egal(q.a + q.b, t); }
  egal(C.partager(3001, 5000), { a: 1501, b: 1500 });
});
test('dates et mois', () => {
  egal(C.decaler('2026-12', 1), '2027-01'); egal(C.decaler('2027-01', -13), '2025-12'); egal(C.ecartMois('2026-11', '2027-02'), 3);
  egal(C.nbJours('2028-02'), 29); egal(C.isoJour(new Date(2027, 0, 5)), '2027-01-05');
});
test('valeurs datées : un changement ne touche jamais le passé', () => {
  const v = { '2027-01': 1 }, suite = C.changerDes(v, '2027-03', 2), seul = C.changerDes(v, '2027-03', 2, true), fin = C.changerDes(v, '2027-03', null);
  egal(['2026-12', '2027-01', '2027-02', '2027-03', '2027-09'].map(m => C.valeurAu(suite, m)), [null, 1, 1, 2, 2]);
  egal(['2027-02', '2027-03', '2027-04'].map(m => C.valeurAu(seul, m)), [1, 2, 1]);
  egal(['2027-02', '2027-03', '2027-09'].map(m => C.valeurAu(fin, m)), [1, null, null]);
  egal(C.changerDes({ '2027-03': 1 }, '2027-03', null), {}); egal(v, { '2027-01': 1 });
});
test('réglages : changer un champ laisse les autres et le futur en place', () => {
  const docs = exemple(), regle = (mois, champs, seul) => C.appliquer(docs, C.opsDes(['shared', 'config'], 'settings', docs.shared.config.settings, mois, champs, seul)).docs;
  const d1 = regle('2027-03', [[['bp'], 5000]]), d2 = regle('2027-03', [[['inc'], { a: 1, b: 2 }]], true);
  egal([C.reglagesDu(d1, '2027-02').bp, C.reglagesDu(d1, '2027-03').bp, C.reglagesDu(d1, '2027-08').bp], [6000, 5000, 5000]); egal(C.reglagesDu(d1, '2027-03').inc.a, 200000);
  egal([C.reglagesDu(d2, '2027-02').inc.a, C.reglagesDu(d2, '2027-03').inc.a, C.reglagesDu(d2, '2027-04').inc.a], [200000, 1, 200000]);
  egal(C.reglagesDu({ shared: {} }, M), { inc: { a: 0, b: 0 }, bp: 5000, bud: {} });
});
test('synthèse du mois', () => {
  const s = C.synthese(exemple(), 'a', M);
  egal(s.verser, { a: 48001, b: 32000 });
  egal(s.detailDe.a, { revenu: 200000, communes: 48001, siennes: 2500, depenses: 1801 + 5000 + 1200 });
  egal(s.detailDe.b, { revenu: 150000, communes: 35000, siennes: 0, depenses: 1200 + 2000 + 700 });
  egal(s.reste, s.revenus - s.tCharges - s.depenses); egal(s.reste, s.epargneDe.a + s.epargneDe.b); egal(s.apres, 350000 - 85501);
});
test('les deux téléphones voient le même mois', () => {
  // Ce que b garde caché n'est que dans son téléphone ; a n'en reçoit que le total.
  const d = exemple(), a = C.synthese(d, 'a', M), b = C.synthese({ ...d, priv: { 'm-2027-03': { e: { h: { m: 700, c: 'courses', p: 'b', d: '2027-03-07' } } } } }, 'b', M);
  egal(a.epargneDe, b.epargneDe); egal(a.depenses, b.depenses);
});
test('budget d’une personne', () => {
  const b = C.budgetDe(exemple(), 'a', 'a', M, ['courses', 'restos'], ['livres']), de = k => b.l.find(x => x.k === k);
  egal([de('c:courses').b, de('c:courses').d, de('p:livres').b, de('p:livres').d], [24000, 5000 + 1801, 3000, 1200]); egal([b.vieux, b.cache], [0, 0]);
  const sans = C.budgetDe(exemple(), 'a', 'a', M, ['restos'], []); egal(sans.vieux, 6801 + 1200); egal(sans.d, b.d);
  egal([C.niveau(79, 100), C.niveau(80, 100), C.niveau(100, 100), C.niveau(5, 0)], ['ok', 'proche', 'plein', 'aucun']);
});
test('arbre : chaque revenu est réparti au centime, sans rien perdre', () => {
  for (const moi of C.SLOTS) {
    const d = exemple(), t = C.arbre(d, moi, M), s = C.synthese(d, moi, M);
    for (const x of t.sources) egal(C.somme(t.groupes, g => g.de[x.k]), x.m + x.trop);
    for (const g of t.groupes) { egal(g.de.a + g.de.b, g.m); if (g.f.length) egal(C.somme(g.f, f => f.m), g.m); }
    egal(t.sources.map(x => x.k), [moi, C.autre(moi)]); egal(t.total, s.revenus);
  }
  const d = exemple(); d.shared['m-2027-03'].e.gros = { m: 500000, c: 'restos', p: 'b', d: '2027-03-20' };
  const t = C.arbre(d, 'a', M), b = t.sources[1]; assert(b.trop > 0); egal(C.somme(t.groupes, g => g.de.b), b.m + b.trop);
});
test('évolution : pas de mois vides avant la première saisie', () => {
  egal(C.evolution(exemple(), 'a', M).map(x => x.mois), ['2027-01', '2027-02', '2027-03']);
  egal(C.evolution({ shared: {}, visible: { a: {}, b: {} }, priv: {} }, 'a', M), []);
});
test('objectif : effort mensuel', () => {
  const o = { n: 'Vacances', t: 120000, i: 30000, de: '2027-01', f: '2027-06', c: { v: { m: 10000, p: 'j', d: '2027-02-10' } } };
  egal(C.objectif(o, M), { total: 40000, verse: 0, ceMois: [], requis: 20000, manque: 80000 });
  egal(C.objectif({ ...o, f: null }, M).requis, 0); egal(C.objectif({ ...o, f: '2026-12' }, M).requis, 80000);
});
test('qui a payé quoi : ni compte joint, ni perso', () => {
  const l = C.payes(exemple(), M, '2027-03-15'); egal(C.parPersonne(l), { a: 5000, b: 5000 }); egal(C.parPersonne(C.payes(exemple(), M, '2027-02-15')), { a: 5000, b: 2000 });
});
test('écrire puis annuler rend l’état de départ', () => {
  const d = exemple(), r = C.appliquer(d, [{ doc: ['shared', 'm-2027-03'], champ: ['e', 'x1'], val: undefined }, { doc: ['shared', 'm-2027-09'], champ: ['e', 'z'], val: { m: 1 } }, { doc: ['shared', 'config'], champ: ['cats', 'courses', 'off'], val: true }]);
  egal(d, exemple()); egal(r.docs.shared['m-2027-03'].e.x1, undefined); const retour = C.appliquer(r.docs, r.inverse).docs;
  egal(retour.shared['m-2027-03'], d.shared['m-2027-03']); egal(retour.shared.config.cats.courses.off, undefined); egal(C.synthese(retour, 'a', M).epargneDe, C.synthese(d, 'a', M).epargneDe);
});
test('le total perso caché suit le détail privé', () => {
  const d = exemple(); d.priv['m-2027-03'] = { e: { p: { m: 900, c: 'livres', p: 'a', d: '2027-03-01' } } };
  egal(C.majMasque(d, 'a'), [{ doc: ['visible', 'a', 'm-2027-03'], champ: ['hidden'], val: 900 }]);
});
test('les anciennes catégories en double rejoignent l’originale', () => {
  const d = exemple(); d.shared.config.cats = { restos: { off: true }, r2: { n: ' RESTOS ' } };
  const ops = C.reparerCategories(d, [['courses', 'Courses'], ['restos', 'Restos']]), n = C.appliquer(d, ops).docs;
  egal(n.shared.config.cats.r2.vers, 'restos'); egal(n.shared.config.cats.restos.off, undefined); egal(C.canon(n, 'r2'), 'restos');
});
test('export : pas de formule cachée dans une note', () => {
  const t = C.csv([['=1+1', '-12,50', '@x', 'a;b', 'dit "oui"']]); egal(t, '\ufeff\'=1+1;-12,50;\'@x;"a;b";"dit ""oui"""\r\n');
});
test('la démonstration tient debout', () => {
  const { vues, noms } = depart(), m = C.moisDe(C.isoJour()); egal(Object.keys(noms), ['a', 'b']);
  const s = C.synthese({ shared: vues.shared, visible: vues.visible, priv: vues.prive.a }, 'a', m); assert(s.reste > 0 && s.depenses > 0 && s.charges.length > 3);
});
test('mode hors ligne : la liste des fichiers gardés est complète et exacte', () => {
  const liste = new Function(fs.readFileSync(new URL('../docs/sw.js', import.meta.url), 'utf8').split("self.addEventListener('install'")[0] + 'return FICHIERS;')();
  for (const f of liste.slice(1)) assert(fs.existsSync(new URL('../docs/' + f, import.meta.url)), f);
  for (const f of fs.readdirSync(new URL('../docs/js', import.meta.url))) assert(liste.includes('js/' + f), f);
});
