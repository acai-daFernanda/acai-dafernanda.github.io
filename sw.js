// Service worker do site do cliente: guarda a página para abrir rápido e mostrar
// algo mesmo sem internet. O painel (admin) fica de fora: ele sempre baixa a versão nova.
const VERSAO = 'acai-v4';
const CACHE = 'acai-' + VERSAO;
const ARQUIVOS = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png', './favicon-32.png'];
const OFFLINE = '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sem conexão | Açaí da Fernanda</title><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#2D0C5E;color:#FACC15;font-family:system-ui,sans-serif;text-align:center;padding:24px}div{max-width:340px}h1{font-size:22px;margin:0 0 10px}p{margin:0 0 18px;color:#E9D5FF}button{background:#FACC15;color:#2D0C5E;border:0;border-radius:999px;padding:12px 24px;font-weight:700;font-size:16px}</style></head><body><div><h1>📶 Sem conexão</h1><p>Não conseguimos carregar o site agora. Verifique a internet e tente de novo.</p><button onclick="location.reload()">Tentar de novo</button><p style="margin-top:18px;font-size:13px">Ou peça pelo WhatsApp:<br>(11) 97990-8372</p></div></body></html>';

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(ARQUIVOS))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(chaves => Promise.all(chaves.filter(k => k.indexOf('acai-') === 0 && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const ehPagina = req => req.mode === 'navigate' || req.destination === 'document';

self.addEventListener('fetch', e => {
  const req = e.request;
  if(req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch(err) { return; }
  if(url.origin !== self.location.origin) return; // Firebase, WhatsApp, fontes: deixam o navegador cuidar
  if(/\/admin(\.html|\.js)?$/.test(url.pathname)) return; // painel sempre atualizado

  if(ehPagina(req)) e.respondWith(redePrimeiro(req));
  else e.respondWith(cachePrimeiro(req));
});

async function redePrimeiro(req){
  try{
    const r = await fetch(req);
    if(r && r.ok){ const c = await caches.open(CACHE); c.put(req, r.clone()); }
    return r;
  }catch(err){
    const c = await caches.open(CACHE);
    return (await c.match(req)) || (await c.match('./index.html')) ||
      new Response(OFFLINE, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  }
}

async function cachePrimeiro(req){
  const c = await caches.open(CACHE);
  const guardado = await c.match(req);
  if(guardado){
    fetch(req).then(r => { if(r && r.ok) c.put(req, r.clone()); }).catch(() => {});
    return guardado;
  }
  try{
    const r = await fetch(req);
    if(r && r.ok) c.put(req, r.clone());
    return r;
  }catch(err){
    return new Response('', { status: 504, statusText: 'Sem conexao' });
  }
}
