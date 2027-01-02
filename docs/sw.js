// Garde l'app utilisable sans réseau. Change VERSION à chaque mise à jour du site.
const VERSION = 'budget-14';
const FICHIERS = ['./', 'index.html', 'style.css', 'manifest.webmanifest', 'fonts/figtree.woff2', 'icons/icone-180.png', 'icons/icone-192.png',
  ...['app', 'arbre', 'calc', 'commun', 'config', 'demo', 'export', 'fenetre', 'feuilles', 'firebase', 'icones', 'passage', 'store', 'vues'].map(f => `js/${f}.js`)];
self.addEventListener('install', e => e.waitUntil(
  caches.open(VERSION).then(c => c.addAll(FICHIERS.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(l => Promise.all(l.filter(k => k.startsWith('budget-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async c => (await c.match(e.request, { ignoreSearch: true })) || fetch(e.request)));
});
