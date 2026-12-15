// service worker mínimo: habilita a instalação do app (PWA). Não guarda nada em cache,
// então o site sempre carrega a versão mais nova.
// As notificações push (OneSignal) usam um service worker próprio em /push/onesignal/.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
