// Deux stockages, une même interface :
//   etat = { phase:'chargement'|'connexion'|'foyer'|'pret', moi, noms, docs, code, attente, horsLigne, serveur }
//   ecrire(ops) applique des opérations et renvoie celles qui les annulent.
import { appliquer, majMasque } from './calc.js';

const vide = () => ({ shared: {}, visible: { a: {}, b: {} }, priv: {} });

function base(changer) {
  const etat = { phase: 'chargement', moi: 'a', noms: { a: '', b: '' }, docs: vide(), attente: false, horsLigne: false, serveur: false };
  const maj = x => { Object.assign(etat, x); changer(etat); };
  // Ajoute à chaque écriture le total perso masqué, dans le même lot.
  const completer = ops => {
    const r1 = appliquer(etat.docs, ops), plus = majMasque(r1.docs, etat.moi);
    const r2 = appliquer(r1.docs, plus);
    return { docs: r2.docs, inverse: r1.inverse, ops: [...ops, ...plus] };
  };
  return { etat, maj, completer };
}

/* ---------- Démonstration : reste sur cet appareil ---------- */
export function stockageDemo(changer, depart) {
  const { etat, maj, completer } = base(changer), CLE = 'budget-demo-v1';
  let d = null;
  try { d = JSON.parse(localStorage.getItem(CLE)); } catch {}
  const garder = () => { try { localStorage.setItem(CLE, JSON.stringify({ noms: etat.noms, vues: etat.vues, moi: etat.moi })); } catch {} };
  d ||= depart;
  // La démo garde le privé des deux personnes pour pouvoir changer de téléphone.
  const ouvrir = moi => {
    const v = etat.vues;
    maj({ phase: 'pret', moi, docs: { shared: v.shared, visible: v.visible, priv: v.prive[moi] } });
    garder();
  };
  setTimeout(() => { Object.assign(etat, { noms: d.noms, vues: d.vues, demo: true, serveur: true }); ouvrir(d.moi || 'a'); });
  return {
    etat,
    ecrire(ops) {
      const r = completer(ops);
      etat.vues = { shared: r.docs.shared, visible: r.docs.visible, prive: { ...etat.vues.prive, [etat.moi]: r.docs.priv } };
      ouvrir(etat.moi);
      return r.inverse;
    },
    renommer(noms) { etat.noms = noms; ouvrir(etat.moi); },
    changerTelephone() { ouvrir(etat.moi === 'a' ? 'b' : 'a'); },
    reinitialiser() { Object.assign(etat, { noms: depart.noms, vues: structuredClone(depart.vues) }); ouvrir('a'); },
  };
}

/* ---------- Firebase : synchronisé, durable, hors ligne ---------- */
const MESSAGES = {
  court: 'Choisis un mot de passe d’au moins 12 caractères, jamais utilisé ailleurs.',
  'auth/invalid-email': 'Cette adresse e-mail n’est pas valide.',
  'auth/missing-password': 'Il manque le mot de passe.',
  'auth/weak-password': 'Choisis un mot de passe d’au moins 6 caractères.',
  'auth/email-already-in-use': 'Un compte existe déjà avec cette adresse. Choisis « Se connecter ».',
  'auth/invalid-credential': 'E-mail ou mot de passe incorrect.',
  'auth/user-not-found': 'E-mail ou mot de passe incorrect.',
  'auth/wrong-password': 'E-mail ou mot de passe incorrect.',
  'auth/too-many-requests': 'Trop d’essais. Attends quelques minutes puis réessaie.',
  'auth/network-request-failed': 'Pas de réseau. Réessaie une fois connecté.',
  'auth/operation-not-allowed': 'La connexion par e-mail n’est pas activée dans Firebase (GUIDE.md, étape 1).',
  'auth/admin-restricted-operation': 'La création de compte est fermée sur ce projet.',
  'permission-denied': 'Accès refusé. Vérifie le code d’invitation ou les règles Firestore.',
  'unavailable': 'Pas de réseau. Réessaie une fois connecté.',
};
export const enClair = e => MESSAGES[e?.code] || `L’opération a échoué (${e?.code || e?.message || 'erreur inconnue'}).`;

export async function stockageFirebase(changer, config, alerter) {
  const F = await import('./firebase.js');
  const { etat, maj, completer } = base(changer);
  const { emulateur, ...conf } = config;
  const app = F.initializeApp(conf);
  const auth = F.initializeAuth(app, { persistence: [F.indexedDBLocalPersistence, F.browserLocalPersistence] });
  const db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
  if (emulateur) {
    F.connectAuthEmulator(auth, `http://${emulateur}:9099`, { disableWarnings: true });
    F.connectFirestoreEmulator(db, emulateur, 8080);
  }
  let sortie = false, arrets = [], foyer = null, recus = {};
  const stop = () => { arrets.forEach(f => f()); arrets = []; recus = {}; };
  const chemin = ([zone, ...r]) => zone === 'shared' ? ['commun', r[0]] : zone === 'priv' ? ['prive_' + etat.moi, r[0]] : ['visible_' + r[0], r[1]];
  const refuser = e => { if (auth.currentUser) alerter(enClair(e)); };

  function ecouterFoyer(code) {
    stop(); foyer = code;
    let pose = false;
    arrets.push(F.onSnapshot(F.doc(db, 'foyers', code), s => {
      const d = s.data(); if (!d) return;
      const moi = d.places.a === auth.currentUser?.uid ? 'a' : 'b';
      maj({ moi, noms: d.noms, code: d.places.b ? null : code });
      if (!pose) { pose = true; ecouterDonnees(moi); }
    }, refuser));
  }
  function ecouterDonnees(moi) {
    const suivre = (nom, poser) => arrets.push(F.onSnapshot(F.collection(db, 'foyers', foyer, nom), { includeMetadataChanges: true }, s => {
      const docs = {}; s.forEach(d => { docs[d.id] = d.data(); });
      poser(docs);
      recus[nom] = { cache: s.metadata.fromCache, attente: s.metadata.hasPendingWrites };
      const r = Object.values(recus), tous = r.length === 4;
      const serveur = tous && r.every(x => !x.cache);
      maj({ phase: tous ? 'pret' : etat.phase, serveur, horsLigne: tous && !serveur, attente: r.some(x => x.attente) });
      if (serveur && !etat.attente) reparer();
    }, refuser));
    suivre('commun', d => { etat.docs = { ...etat.docs, shared: d }; });
    for (const s of ['a', 'b']) suivre('visible_' + s, d => { etat.docs = { ...etat.docs, visible: { ...etat.docs.visible, [s]: d } }; });
    suivre('prive_' + moi, d => { etat.docs = { ...etat.docs, priv: d }; });
  }
  // Si le total masqué publié diffère du détail privé (deux appareils, coupure), on le corrige.
  let repare = '';
  function reparer() {
    const ops = majMasque(etat.docs, etat.moi), cle = JSON.stringify(ops);
    if (ops.length && cle !== repare) { repare = cle; envoyer(ops); }
  }
  function envoyer(ops) {
    // Firestore accepte 500 changements par envoi.
    if (ops.length > 400) { envoyer(ops.slice(0, 400)); return envoyer(ops.slice(400)); }
    const lot = F.writeBatch(db);
    for (const { doc, champ, val } of ops) {
      const data = champ.reduceRight((v, k) => ({ [k]: v }), val === undefined ? F.deleteField() : val);
      lot.set(F.doc(db, 'foyers', foyer, ...chemin(doc)), data, { mergeFields: [new F.FieldPath(...champ)] });
    }
    lot.commit().catch(e => alerter('Modification non enregistrée. ' + enClair(e)));
  }

  F.onAuthStateChanged(auth, u => {
    stop(); foyer = null;
    etat.docs = vide();
    // À la déconnexion, la page se recharge : le formulaire n'apparaît qu'ensuite.
    if (!u) return maj({ phase: sortie ? 'chargement' : 'connexion', email: null, code: null });
    maj({ phase: 'chargement', email: u.email });
    arrets.push(F.onSnapshot(F.doc(db, 'comptes', u.uid), { includeMetadataChanges: true }, s => {
      const f = s.data()?.foyer;
      if (f && f !== foyer && !s.metadata.hasPendingWrites) ecouterFoyer(f);
      else if (!f && !s.metadata.fromCache) maj({ phase: 'foyer' });
      else if (!f) maj({ horsLigne: true });
    }, refuser));
  });

  return {
    etat,
    ecrire(ops) { const r = completer(ops); envoyer(r.ops); return r.inverse; },
    renommer(noms) {
      const lot = F.writeBatch(db); lot.update(F.doc(db, 'foyers', foyer), { noms });
      lot.commit().catch(e => alerter(enClair(e)));
    },
    inscrire: (e, m) => F.createUserWithEmailAndPassword(auth, e, m),
    connecter: (e, m) => F.signInWithEmailAndPassword(auth, e, m),
    oublie: e => F.sendPasswordResetEmail(auth, e),
    async deconnecter() {
      sortie = true; stop(); await F.signOut(auth);
      // Efface la copie locale : rien ne reste lisible sur l'appareil.
      try { await F.terminate(db); await F.clearIndexedDbPersistence(db); } catch {}
      location.reload();
    },
    async creer(noms) {
      const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', code = Array.from(crypto.getRandomValues(new Uint8Array(12)), x => abc[x % 32]).join('');
      const uid = auth.currentUser.uid, lot = F.writeBatch(db);
      lot.set(F.doc(db, 'foyers', code), { places: { a: uid, b: null }, noms, cree: F.serverTimestamp() });
      lot.set(F.doc(db, 'comptes', uid), { foyer: code });
      await lot.commit();
    },
    async rejoindre(saisi) {
      const code = saisi.toUpperCase().replace(/[^A-Z2-9]/g, '');
      if (code.length !== 12) throw { message: 'le code compte 12 caractères' };
      const uid = auth.currentUser.uid, lot = F.writeBatch(db);
      lot.update(F.doc(db, 'foyers', code), { 'places.b': uid });
      lot.set(F.doc(db, 'comptes', uid), { foyer: code });
      try { await lot.commit(); } catch (e) {
        throw e.code === 'not-found' || e.code === 'permission-denied' ? { message: 'code inconnu ou déjà utilisé' } : e;
      }
    },
  };
}
