// service worker mínimo: só habilita a instalação do app; não guarda nada em cache (o site sempre carrega a versão mais nova)
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});

// ===== NOTIFICAÇÕES PUSH (funciona com PWA fechado / segundo plano) =====
self.addEventListener('push', e => {
  const data = e.data ? e.data.json() : {};
  const options = {
    body: data.body || 'Tem novidade no Açaí da Fernanda',
    icon: 'icon-192.png',
    badge: 'icon-192.png',
    vibrate: [200, 100, 200],
    tag: data.tag || 'pedido',
    renotify: true,
    data: data.url || '/'
  };
  e.waitUntil(self.registration.showNotification(data.title || 'Açaí da Fernanda', options));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clients => {
      for (const c of clients) {
        if (c.url.includes(self.location.origin) && 'focus' in c) {
          return c.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(e.notification.data.url || '/');
      }
    })
  );
});
