/* Ritmo · service worker: guarda o app no aparelho. O app abre sempre pela cópia guardada;
   a versão nova é baixada inteira em segundo plano e só entra quando todos os arquivos conferem.
   VERSAO e ARQUIVOS são gerados por publicar.js a cada versão: não edite à mão. Mudou qualquer
   arquivo do app, rode publicar.js de novo, senão a conferência recusa a versão. */
const VERSAO = 'ritmo-v57';
const ARQUIVOS = {
  'index.html': '10b2e5869f8ed5f9',
  'manifest.webmanifest': 'ee5634dcc9f99b7c',
  'icon-180.png': '6e459e4094654573',
  'icon-512.png': 'b628bda8a953499f',
  'css/agua.css': '47c7f1d7b8f759f5',
  'css/conta.css': '5b69685ae1a50777',
  'css/corpo.css': '0e43ef13f8e6671e',
  'css/escada.css': 'dc94620df844165c',
  'css/estilo.css': '28f64e2fd89293d0',
  'css/leitura.css': '2fe6b4147b16f20c',
  'css/nutricao.css': '6a6c41879a665461',
  'css/planos.css': '8d1ba96fe7ef81ea',
  'css/rua.css': '5bffd3cff9c128f9',
  'js/agua.js': '7a1b9c713e8e8685',
  'js/andamento.js': 'df36b292cf81bb3a',
  'js/app.js': '0ee3839003d63348',
  'js/casa.js': 'e01fe42ab86118da',
  'js/comum.js': 'f1ef35479c2229a5',
  'js/config.js': '9f8344647e09e0c3',
  'js/conta.js': 'd224f3185478fc27',
  'js/corpo.js': '392c25b81c1d8432',
  'js/cronometro.js': '42634d032749e516',
  'js/escada.js': 'cb6bb9160cd3e470',
  'js/esteira.js': 'd44d6c7231a2abe5',
  'js/estimar.js': 'a69cf61833c94444',
  'js/gasto.js': '74acab4a728cfedf',
  'js/gerar.js': '8999a883aac2f78f',
  'js/leitura.js': '6fb69ce2c234ed78',
  'js/mapa.js': '77ccbc7c0a326409',
  'js/montar.js': 'f6c82d44a671f5d7',
  'js/musculacao.js': '3834ef8291033e30',
  'js/musicas.js': '05f0c78191a71a67',
  'js/nutricao.js': '793010465d1013aa',
  'js/plano10k.js': '328e8506f55ae2bf',
  'js/planos.js': 'a23732aa830d3a51',
  'js/rua.js': '62802758abe1dca3',
  'js/spotify.js': '377f86c63f303a2c',
  'js/variacoes.js': '4a316158167e96a7',
  'js/zap.js': 'af5bb9105d4bba56'
};
const FONTES = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//;
const CACHE_FONTES = 'ritmo-fontes';      // não muda com a versão: as letras não são baixadas de novo

const sha = async buf => [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('');

/* Baixa tudo e confere. Se faltar arquivo ou vier de outra versão, não instala: o app segue na atual e tenta de novo na próxima abertura */
async function instalar(){
  const errados = [];
  const baixados = await Promise.all(Object.entries(ARQUIVOS).map(async ([nome, conferir]) => {
    const r = await fetch(nome, { cache: 'reload' });       // falha de rede: sai pelo erro, sem culpar o arquivo
    const buf = await r.arrayBuffer();
    if(!r.ok || await sha(buf) !== conferir) errados.push(nome);
    return [nome, buf, r.headers.get('content-type')];
  }));
  if(errados.length){
    (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).forEach(c => c.postMessage({ incompleta: errados, versao: VERSAO }));
    throw new Error('Versão incompleta: ' + errados.join(', '));
  }
  const c = await caches.open(VERSAO);
  await Promise.all(baixados.map(([nome, buf, tipo]) => c.put(nome, new Response(buf, { headers: { 'content-type': tipo || 'application/octet-stream' } }))));
}
self.addEventListener('install', e => e.waitUntil(instalar()));
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith('ritmo-') && k !== VERSAO && k !== CACHE_FONTES).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
/* A versão nova espera o app fechar (nunca troca no meio de um treino) ou o toque em "Atualizar" */
self.addEventListener('message', e => {
  const d = e.data || {};
  if(d.pergunta === 'versao' && e.ports[0]) e.ports[0].postMessage(VERSAO);
  if(d.ativar) self.skipWaiting();
});

async function doAparelho(req, nome){
  const g = await (await caches.open(VERSAO)).match(nome);
  return g || fetch(req);
}
/* Letras: usa a cópia guardada e só busca se não tiver */
async function letras(req){
  const c = await caches.open(CACHE_FONTES);
  const g = await c.match(req);
  if(g) return g;
  const r = await fetch(req);
  if(r.ok) c.put(req, r.clone());
  return r;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if(req.method !== 'GET') return;
  const url = new URL(req.url), base = new URL('./', self.location).pathname;
  if(url.origin === self.location.origin && url.pathname.startsWith(base)){
    const nome = url.pathname.slice(base.length) || 'index.html';
    if(nome in ARQUIVOS) e.respondWith(doAparelho(req, nome));
  }
  else if(FONTES.test(req.url)) e.respondWith(letras(req));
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
