/* Notifications du bureau : demandes d'adhésion et copies remises. Aucun cache, aucune interception des pages. */
/* eslint-disable no-restricted-globals */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

const openWindows = async () =>
  (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter((w) => w.url.startsWith(self.registration.scope));

self.addEventListener('push', (event) => {
  event.waitUntil((async () => {
    let data;
    try {
      data = event.data.json();
    } catch {
      data = {};
    }
    (await openWindows()).forEach((w) => w.postMessage({ type: 'jokko-refresh' }));
    await self.registration.showNotification(data.title || 'JokkoNote', {
      body: data.body || '',
      tag: data.tag,
      renotify: Boolean(data.tag),
      icon: new URL('icon-192.png', self.registration.scope).href,
    });
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const [open] = await openWindows();
    if (open) return open.focus();
    return self.clients.openWindow(self.registration.scope);
  })());
});
