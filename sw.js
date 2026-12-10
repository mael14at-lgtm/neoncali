// Service worker : app utilisable hors ligne + clic sur une notification qui ouvre l'app.
const CACHE = 'neoncali-v3';
const ASSETS = [
  './', 'index.html', 'css/styles.css', 'manifest.webmanifest',
  'js/app.js', 'js/store.js', 'js/config.js', 'js/data.js', 'js/charts.js', 'js/reminders.js',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-180.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// Réseau d'abord (pour avoir les mises à jour), cache si hors ligne.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    // no-cache : on revalide toujours auprès du serveur pour récupérer les mises à jour tout de suite.
    fetch(e.request.url, { cache: 'no-cache' })
      .then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return res; })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('index.html')))
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((list) => {
    const c = list[0];
    if (c) { c.navigate('./#/log'); return c.focus(); }
    return self.clients.openWindow('./#/log');
  }));
});

// Prêt pour de vraies notifications push serveur plus tard.
self.addEventListener('push', (e) => {
  const data = e.data ? e.data.json() : { title: 'NeonCali', body: "N'oublie pas de noter ta séance." };
  e.waitUntil(self.registration.showNotification(data.title, { body: data.body, icon: 'icons/icon-192.png' }));
});
