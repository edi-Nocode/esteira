/* Ritmo · Início do app */
/* ---------- retorno do login do Spotify ---------- */
(async function(){
  const q = new URLSearchParams(location.search);
  if(q.get('code') || q.get('error')){
    history.replaceState(null, '', location.pathname);
    go('config');
    const st = document.getElementById('c-status');
    if(q.get('error')){ st.innerHTML = `<span class="err">Login recusado: ${esc(q.get('error'))}</span>`; return; }
    try{ await trocarCodigo(q.get('code'), q.get('state')); st.innerHTML = '<span class="ok">Conectado!</span>'; await carregarPlaylists(); }
    catch(e){ st.innerHTML = `<span class="err">Erro ao conectar: ${esc(e.message)}</span>`; }
  } else {
    if(q.get('aba')){ store.set('aba', q.get('aba')); history.replaceState(null, '', location.pathname); }
    renderHome();
  }
  carregarCatalogo(false);
})();

/* ---------- musculação ---------- */
carregarMusc(false);
if(store.get('aba', 'home') === 'relatorio'){ irAba('nutricao'); if(dietaN()) abrirDia(); }      // aberto pelo aviso do fim do dia
else if(['musc', 'leitura', 'nutricao', 'corpo'].includes(store.get('aba', 'home')) && document.getElementById('s-home').classList.contains('on')) irAba(store.get('aba'));

/* ---------- modo offline ---------- */
contarFila();
enviarFila();
carregarZap().catch(() => {}); enviarZap(); enviarAgua();
enviarCorridas();
enviarVars(); carregarCorpo(false);   // treinos da esteira salvos com outro nome

/* ---------- versão do app ----------
   O app abre pela cópia do aparelho. A versão nova baixa em segundo plano e entra na próxima vez que o app for fechado e aberto,
   ou no toque em "Atualizar" (o aviso só aparece nas telas com o menu de baixo, nunca durante um treino). */
const VERSAO_APP = 'ritmo-v54';
let swReg = null, trocando = false, conferidoEm = Date.now();
function versaoDe(sw){ return new Promise(ok => { const c = new MessageChannel(); c.port1.onmessage = e => ok(e.data); sw.postMessage({ pergunta: 'versao' }, [c.port2]); setTimeout(() => ok(null), 3000); }); }
async function versaoEsperando(){
  const sw = swReg && swReg.waiting; if(!sw || !swReg.active) return;
  document.getElementById('c-incompleta').style.display = 'none';
  const v = await versaoDe(sw);
  if(v === VERSAO_APP) sw.postMessage({ ativar: true });        // a tela já é a versão nova: só troca a cópia guardada
  else if(v) document.getElementById('nova').className = 'tem';
}
function usarVersaoNova(){
  document.getElementById('nova').className = '';
  if(!swReg || !swReg.waiting) return;
  trocando = true; swReg.waiting.postMessage({ ativar: true });
}
if('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')){
  const sw = navigator.serviceWorker;
  sw.addEventListener('controllerchange', () => { if(trocando){ trocando = false; location.reload(); } });
  sw.addEventListener('message', e => {
    if(!e.data || !e.data.incompleta) return;
    const el = document.getElementById('c-incompleta');
    el.textContent = `A versão nova (${String(e.data.versao).replace('ritmo-', '')}) está incompleta no GitHub, e o app continua na atual. Envie de novo: ${e.data.incompleta.join(', ')}.`;
    el.style.display = 'block';
  });
  sw.register('sw.js', { updateViaCache: 'none' }).then(reg => {
    swReg = reg; versaoEsperando();
    reg.addEventListener('updatefound', () => { const n = reg.installing; n.addEventListener('statechange', () => { if(n.state === 'installed') versaoEsperando(); }); });
    if(reg.active) reg.update().catch(() => {});       // procura versão nova sem segurar a abertura
  }).catch(e => console.warn('Service worker não registrado:', e));
  // o iPhone costuma manter o app aberto por dias: procura versão nova ao voltar para ele, no máximo uma vez por hora
  document.addEventListener('visibilitychange', () => {
    if(document.visibilityState !== 'visible' || !swReg || Date.now() - conferidoEm < 3600000) return;
    conferidoEm = Date.now(); swReg.update().catch(() => {});
  });
}
retomarTreino();
document.body.classList.toggle('nao-dono', !!CONTA && !CONTA.dono);
if(!store.get('n8n_chave', '')){ if(emTreino()) entradaCaiu(); else abrirEntrada('entrar'); }
else conferirConta();
fecharAbertura();
