/* L'arbre du budget : chaque revenu part d'un côté et se répartit jusqu'à chaque poste.
   Ma couleur coule d'en haut, celle de l'autre d'en bas ; elles se rejoignent au milieu dans ce qui est commun. */
import { S, ui, esc, E, C, nom, deNom, poste, deMois } from './commun.js';

const TITRES = { charges: 'Charges communes', commun: 'Achats du compte joint' };
const titre = k => TITRES[k] || (k.startsWith('ch-') ? `Charges ${deNom(k.slice(3))}` : k.startsWith('ep-') ? `Épargne ${deNom(k.slice(3))}` : `Dépenses ${deNom(k)}`);
const couleur = k => k.startsWith('ep-') ? 'or' : TITRES[k] ? 'j' : k.at(-1);

const HAUT = 46, TITRE = 36, RANG = 36, ECART = 20, TOTAL = 340, BARRE = 8;

export function dessinerArbre() {
  const t = C.arbre(S.docs, S.moi, ui.mois);
  if (!t.revenus) return `<section class="carte vide"><p>Indique vos revenus ${esc(deMois(ui.mois))} pour voir où part l’argent.</p><button class="btn or l" data-a="revenus">Indiquer nos revenus</button></section>`;
  const W = Math.max(280, Math.min(innerWidth, 560)) - 36, XG = Math.round(W * .27), XP = Math.round(W * .47), k = TOTAL / t.total, [moi, lui] = t.sources;
  const libelle = f => f.n || poste(f.k).n, rond = m => E(m, { rond: true });

  // 1. Une place pour chaque groupe : son titre, puis ses postes. Les grosses sommes prennent plus de hauteur.
  let y = HAUT + (moi.trop ? 18 : 0);
  const debut = y, groupes = t.groupes.map(g => {
    const h = Math.max(3, g.m * k), f = g.f.map(p => { const e = Math.max(2, p.m * k); return { ...p, h: e, place: Math.max(RANG, e + 8) }; });
    const corps = C.somme(f, p => p.place), haut = y + (f.length ? TITRE : 0), dispo = Math.max(corps, h, f.length ? 0 : TITRE);
    let yp = haut + (dispo - corps) / 2;
    for (const p of f) { p.y = yp; yp += p.place; }
    const r = { ...g, f, h, y: haut + (dispo - h) / 2, yt: f.length ? y : haut + (dispo - TITRE) / 2 };
    y = haut + dispo + ECART; return r;
  });
  // 2. Mon revenu s'aligne sur le premier groupe, celui de l'autre sur le dernier.
  const hS = s => (s.m + s.trop) * k, fin = Math.max(y - ECART, debut + hS(moi) + hS(lui) + 24);
  const source = { [moi.k]: { y: debut, h: hS(moi) }, [lui.k]: { y: fin - hS(lui), h: hS(lui) } };

  // 3. Les rubans et les barres.
  const ruban = (x1, a, h1, x2, b, h2, teinte, cle) => { const m = (x1 + x2) / 2; return `<path data-cle="${esc(cle)}" fill="url(#${teinte})" d="M${x1} ${a}C${m} ${a} ${m} ${b} ${x2} ${b}v${h2}C${m} ${b + h2} ${m} ${a + h1} ${x1} ${a + h1}z"/>`; };
  const barre = (x, a, h, c, l = BARRE) => `<rect x="${x}" y="${a}" width="${l}" height="${h}" rx="${Math.min(l, h) / 2}" fill="var(--${c})"/>`;
  const mot = (x, a, n, m, cle, classe = '') => `<button class="mot${classe}" data-a="choix" data-x="${esc(cle)}" aria-pressed="${ui.choix === cle}" style="left:${x}px;top:${a}px"><span>${esc(n)}</span><b>${rond(m)}</b></button>`;
  const sortie = { [moi.k]: source[moi.k].y, [lui.k]: source[lui.k].y };
  let rubans = '', barres = '', mots = '', choisi = null;
  for (const g of groupes) {
    const c = couleur(g.k); let yg = g.y;
    if (ui.choix === g.k) choisi = [titre(g.k), g.m];
    for (const x of [moi.k, lui.k]) if (g.de[x]) {
      const h1 = g.de[x] * k, h2 = g.h * g.de[x] / g.m;
      rubans += ruban(BARRE, sortie[x], h1, XG, yg, h2, `ar-${x}-${c}`, g.k); sortie[x] += h1;
      barres += barre(XG, yg, h2, c === 'j' ? x : c); yg += h2;
    }
    mots += mot(XG + BARRE + 10, g.yt, titre(g.k), g.m, g.k, ' t');
    let yr = g.y;
    for (const p of g.f) {
      const h1 = g.h * p.m / g.m, yb = p.y + (p.place - p.h) / 2;
      if (ui.choix === p.k) choisi = [TITRES[g.k] ? libelle(p) : `${libelle(p)}, ${nom(g.k.at(-1))}`, p.m];
      rubans += ruban(XG + BARRE, yr, h1, XP, yb, p.h, `ar-${c}`, `${g.k} ${p.k}`); yr += h1;
      barres += barre(XP, yb, p.h, c, 5); mots += mot(XP + 15, p.y + (p.place - RANG) / 2, libelle(p), p.m, p.k);
    }
  }
  for (const s of t.sources) {
    const { y: a, h } = source[s.k], sous = s.k === lui.k;
    if (h) barres += barre(0, a, h, s.k); if (s.trop) barres += barre(0, a + s.m * k, s.trop * k, 'plein');
    mots += `<p class="source" style="${sous ? `top:${a + h + 6}px` : 'top:0'}"><span>${esc(nom(s.k))}</span><b>${rond(s.m)}</b>${s.trop ? `<em>dépasse de ${rond(s.trop)}</em>` : ''}</p>`;
  }
  const H = fin + HAUT + (lui.trop ? 18 : 0), degrade = (id, x1, x2, u, v, o1, o2) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" x2="${x2}"><stop stop-color="var(--${u})" stop-opacity="${o1}"/><stop offset="1" stop-color="var(--${v})" stop-opacity="${o2}"/></linearGradient>`;
  const degrades = ['a', 'b'].flatMap(x => [x, 'j', 'or'].map(c => degrade(`ar-${x}-${c}`, 0, XG, x, c, .62, .4))).join('') + ['a', 'b', 'j', 'or'].map(c => degrade(`ar-${c}`, XG, XP, c, c, .42, .2)).join('');
  // Un poste choisi garde ses rubans allumés, les autres s'effacent.
  const allume = ui.choix && choisi ? `<style>.arbre path{opacity:.16}.arbre path[data-cle~="${CSS.escape(ui.choix)}"]{opacity:1}</style>` : '';
  const pc = m => (Math.round(m * 1000 / t.revenus) / 10).toLocaleString('fr-FR');
  return `<p class="dit" aria-live="polite">${choisi ? `<b>${esc(choisi[0])}</b> ${E(choisi[1])}, soit ${pc(choisi[1])} % de vos revenus` : 'Touche un poste pour voir sa part des revenus.'}</p>
    <div class="arbre" style="height:${H}px"><svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true"><defs>${degrades}</defs>${rubans}${barres}</svg>${mots}</div>`;
}
