/* Notifications du bureau : demandes d'adhésion, copies remises, accès enseignant. Aucun cache, aucune interception des pages. */
/* eslint-disable no-restricted-globals */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

const openWindows = async () =>
  (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter((w) => w.url.startsWith(self.registration.scope));

// Où mène la notification : la demande d'accès à l'administration, une copie au devoir, le reste à l'accueil.
const pageFor = ({ url, tag }) => {
  if (url === 'page=admin') return '?page=administration';
  const devoir = /^copie:([0-9a-f-]{36})$/.exec(tag || '');
  return devoir ? `?page=devoirs&devoir=${devoir[1]}` : '';
};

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
      data: { page: pageFor(data) },
    });
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const page = event.notification.data?.page || '';
    const [open] = await openWindows();
    if (!open) return self.clients.openWindow(self.registration.scope + page);
    await open.focus();
    open.postMessage({ type: 'jokko-open', page });
    return undefined;
  })());
});
