/* Ritmo · service worker: guarda o app no aparelho para abrir sem internet.
   Ao publicar uma versão nova, troque VERSAO (e o ?v= nos arquivos do index.html). */
const VERSAO = 'ritmo-v34';
const ARQUIVOS = [
  './', 'index.html', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png',
  'css/estilo.css?v=34', 'css/leitura.css?v=34', 'css/nutricao.css?v=34', 'css/corpo.css?v=34',
  'js/comum.js?v=34', 'js/musicas.js?v=34', 'js/esteira.js?v=34',
  'js/spotify.js?v=34', 'js/config.js?v=34', 'js/musculacao.js?v=34', 'js/leitura.js?v=34', 'js/nutricao.js?v=34', 'js/montar.js?v=34', 'js/estimar.js?v=34', 'js/casa.js?v=34', 'js/corpo.js?v=34', 'js/app.js?v=34'
];
const FONTES = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith('ritmo-') && k !== VERSAO).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

/* Busca na rede com limite de tempo; se falhar, usa o que está guardado */
async function redePrimeiro(req){
  const c = await caches.open(VERSAO);
  try{
    const r = await Promise.race([fetch(req), new Promise((_, rej) => setTimeout(() => rej(new Error('lento')), 4000))]);
    if(r && r.ok) c.put(req, r.clone());
    return r;
  }catch(e){
    const guardado = await c.match(req) || await c.match(req, { ignoreSearch: true })
      || (req.mode === 'navigate' ? await c.match('index.html') : null);
    if(guardado) return guardado;
    throw e;
  }
}
/* Fontes não mudam: usa a cópia guardada e só busca se não tiver */
async function guardadoPrimeiro(req){
  const c = await caches.open(VERSAO + '-fontes');
  const g = await c.match(req);
  if(g) return g;
  const r = await fetch(req);
  if(r && (r.ok || r.type === 'opaque')) c.put(req, r.clone());
  return r;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if(req.method !== 'GET') return;
  const url = new URL(req.url);
  if(url.origin === self.location.origin) e.respondWith(redePrimeiro(req));
  else if(FONTES.test(req.url)) e.respondWith(guardadoPrimeiro(req));
  // n8n, Spotify e o resto passam direto: o app trata a falta de conexão
});

/* Avisos de fim do descanso e da hora de comer (push enviado pelo n8n) */
self.addEventListener('push', e => {
  let d = {}; try{ d = e.data ? e.data.json() : {}; }catch(x){ d = { texto: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.titulo || 'Ritmo', {
    body: d.texto || '', tag: d.tag || 'ritmo', renotify: true, icon: 'icon-180.png', badge: 'icon-180.png', vibrate: [200, 100, 200], data: { aba: d.aba || null }
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const aba = (e.notification.data || {}).aba;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    const c = cs.find(x => 'focus' in x); if(c){ if(aba) c.postMessage({ aba }); return c.focus(); }
    return self.clients.openWindow(aba ? './?aba=' + aba : './');
  }));
});
