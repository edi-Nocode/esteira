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
if('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')){
  navigator.serviceWorker.register('sw.js').catch(e => console.warn('Service worker não registrado:', e));
}
