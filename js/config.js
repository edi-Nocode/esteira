/* Ritmo · Configurações e login pendente */
function emSandbox(){ try{ return location.origin === 'null' || location.protocol === 'about:' || window.top !== window.self; }catch(e){ return true; } }
const MSG_SANDBOX = 'o n8n está exibindo esta página dentro de um iframe isolado (proteção ativada a partir da versão 1.103). Nesse modo o navegador bloqueia o armazenamento e o login. No servidor, defina N8N_INSECURE_DISABLE_WEBHOOK_IFRAME_SANDBOX=true e reinicie o n8n, ou hospede a página fora do n8n.';
function renderConfig(){
  const ep = document.getElementById('c-est-push');
  if(ep){ const on = typeof pushAtivo === 'function' && pushAtivo(); ep.textContent = on ? 'Ligado' : 'Desligado'; ep.classList.toggle('on', on); document.getElementById('c-push-btn').textContent = on ? 'Ativar de novo' : 'Ativar alerta'; }
  document.getElementById('c-uri').textContent = emSandbox() ? '⚠ ' + MSG_SANDBOX : redirectUri();
  document.getElementById('c-client').value = clientId();
  const lista = store.get('sp_lista', []) || [], pls = store.get('sp_playlists', {}) || {};
  ['facil','moderado','maximo'].forEach(n=>{
    const sel = document.getElementById('c-pl-'+n);
    sel.innerHTML = '<option value="">— escolher —</option>' + lista.map(p=>`<option value="${p.id}" ${pls[n]&&pls[n].id===p.id?'selected':''}>${esc(p.name)} (${p.total})</option>`).join('');
    sel.onchange = () => escolherPlaylist(n, sel.value);
  });
  const selModo = document.getElementById('c-modo');
  selModo.value = modo();
  const mostrarModo = () => {
    document.getElementById('card-bpm').style.display = selModo.value==='bpm' ? 'flex' : 'none';
    document.getElementById('card-pls').style.display = selModo.value==='bpm' ? 'none' : 'flex';
  };
  const ctl = document.getElementById('c-modo-ctl');
  const marcarModo = () => ctl.querySelectorAll('button').forEach(b => b.setAttribute('aria-checked', String(b.dataset.v === selModo.value)));
  ctl.querySelectorAll('button').forEach(b => b.onclick = () => { selModo.value = b.dataset.v; store.set('modo', b.dataset.v); marcarModo(); mostrarModo(); });
  document.getElementById('card-bpm').style.flexDirection = document.getElementById('card-pls').style.flexDirection = 'column';
  marcarModo(); mostrarModo();
  // barra de ritmos da playlist
  const cn = contagemNiveis(), totM = cn.facil + cn.moderado + cn.maximo;
  document.getElementById('c-ritmos-barra').innerHTML = totM ? ['facil','moderado','maximo'].map(k => `<span style="flex:${cn[k]} 1 0;background:${FILL[k]}"></span>`).join('') : '';
  document.getElementById('c-ritmos').innerHTML = totM ? ['facil','moderado','maximo'].map(k => `<span><span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${FILL[k]}"></span> ${NOME_GRUPO[k]} ${cn[k]}</span>`).join('') + (cn.sem ? `<span class="muted">sem BPM ${cn.sem}</span>` : '')
    : '<span class="muted">Sincronize a playlist para ver os ritmos.</span>';
  const unica = document.getElementById('c-pl-unica'), plAtual = store.get('bpm_playlist', '');
  unica.innerHTML = '<option value="">— escolher —</option>' + lista.map(p=>`<option value="${p.id}" ${p.id===plAtual?'selected':''}>${esc(p.name)} (${p.total})</option>`).join('');
  unica.onchange = () => { store.set('bpm_playlist', unica.value); store.set('musicas', []); };
  const c = cfgBpm(), fa = document.getElementById('c-facil-ate'), ma = document.getElementById('c-mod-ate'), db = document.getElementById('c-dobrar');
  const pr = document.getElementById('c-preroll'), fd = document.getElementById('c-fade');
  fa.value = c.facilAte; ma.value = c.moderadoAte; db.checked = c.dobrar; pr.value = Math.max(3, c.preroll); fd.checked = c.fade;
  const prV = document.getElementById('c-preroll-v'); prV.textContent = pr.value + ' s';
  pr.oninput = () => { prV.textContent = pr.value + ' s'; };
  const vz = document.getElementById('c-voz'); vz.checked = store.get('voz', true); vz.onchange = () => store.set('voz', vz.checked);
  const salvarBpm = () => { store.set('bpm_cfg', { facilAte:+fa.value || 110, moderadoAte:+ma.value || 125,
    dobrar:db.checked, preroll:Math.max(0, Math.min(30, parseInt(pr.value, 10) || 0)), fade:fd.checked });
    ma.value = cfgBpm().moderadoAte; };
  fa.onchange = ma.onchange = db.onchange = pr.onchange = fd.onchange = salvarBpm;
  const n8nIn = document.getElementById('c-n8n');
  n8nIn.placeholder = N8N_PADRAO;
  n8nIn.value = store.get('n8n_base', '') || N8N_PADRAO;
  n8nIn.onchange = () => store.set('n8n_base', n8nIn.value.trim());
  const chIn = document.getElementById('c-chave');
  chIn.value = store.get('n8n_chave', '') || '';
  chIn.onchange = async () => {
    store.set('n8n_chave', chIn.value.trim());
    const st = document.getElementById('c-acesso');
    st.innerHTML = '<span class="muted">testando…</span>';
    try{ await n8n('esteira-catalogo').then(c => { catalogo = c; store.set('catalogo', c); }); st.innerHTML = '<span class="ok">Chave aceita: catálogo carregado.</span>'; }
    catch(e){ st.innerHTML = `<span class="err">${esc(e.message)}</span>`; }
  };
  const conectado = !!store.get('sp_tokens', null), temChave = !!store.get('n8n_chave', '');
  const eb = document.getElementById('c-est-banco'); eb.textContent = !temChave ? 'Sem chave' : (catalogo ? 'Conectado' : 'Sem resposta'); eb.classList.toggle('on', temChave && !!catalogo);
  const es = document.getElementById('c-est-spot'); es.textContent = conectado ? 'Conectado' : 'Desconectado'; es.classList.toggle('on', conectado);
  mostrarPendente();
  renderZap();
}

/* ---------- login pendente / retorno manual ---------- */
function mostrarPendente(){
  const pend = store.get('sp_state', null) && !store.get('sp_tokens', null);
  document.getElementById('c-retorno').style.display = pend ? '' : 'none';
  if(pend){
    const st = document.getElementById('c-status');
    if(!st.innerHTML || /Não conectado/.test(st.textContent)) st.innerHTML = '<span class="muted">Login iniciado, aguardando o retorno do Spotify.</span>';
  }
}
async function colarRetorno(){
  const st = document.getElementById('c-status');
  try{
    const u = new URL(document.getElementById('c-cola').value.trim());
    const code = u.searchParams.get('code'), state = u.searchParams.get('state');
    if(!code) throw new Error('o endereço não tem o parâmetro code');
    await trocarCodigo(code, state);
    st.innerHTML = '<span class="ok">Conectado!</span>';
    document.getElementById('c-retorno').style.display = 'none';
    await carregarPlaylists();
  }catch(e){ st.innerHTML = `<span class="err">Erro ao conectar: ${esc(e.message)}</span>`; }
}
// ao voltar para a aba (inclusive pelo botão voltar do Safari), destrava os botões
addEventListener('pageshow', () => {
  document.querySelectorAll('#s-config .btn').forEach(b => b.disabled = false);
  if(document.getElementById('s-config').classList.contains('on')) mostrarPendente();
});

function testarPush(){
  if(!pushAtivo()){ toast('Ative o alerta primeiro.'); return; }
  n8n('musc-push-agendar', { method:'POST', body:JSON.stringify({ aviso_id: novoId('teste'), segundos: 6, titulo: 'Ritmo', texto: 'Teste dos alertas do Ritmo.' }) })
    .then(() => toast('Teste agendado: o aviso chega em uns 5 segundos. Pode sair do app.', 5000))
    .catch(e => toast('Não agendou: ' + e.message, 5000));
}
