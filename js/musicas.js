/* Ritmo · Músicas: classificação por BPM, sincronização e ajuste de cada música */
/* ---------- modo BPM ---------- */
const modo = () => store.get('modo', 'bpm');
const cfgBpm = () => {
  const c = Object.assign({ facilAte:110, moderadoAte:125, dobrar:false, preroll:6, fade:true }, store.get('bpm_cfg', {}) || {});
  c.moderadoAte = Math.max(c.moderadoAte, c.facilAte + 1);
  return c;
};
const prerollMs = () => Math.max(0, Math.min(30, +cfgBpm().preroll || 0)) * 1000;
/* ponto real de partida: alguns segundos antes do ponto marcado, para a entrada no trecho forte soar natural */
const partida = (m, antes) => (m && m.inicio_ms > 0) ? Math.max(0, m.inicio_ms - (antes ?? prerollMs())) : 0;
function nivelDe(m){
  if(m.nivel_manual) return grupo(m.nivel_manual);
  if(m.bpm == null) return null;
  const c = cfgBpm(); let b = +m.bpm;
  if(c.dobrar && b < 90) b *= 2;
  return b <= c.facilAte ? 'facil' : b <= c.moderadoAte ? 'moderado' : 'maximo';
}

function contagemNiveis(){
  const ms = store.get('musicas', []) || [], c = { facil:0, moderado:0, maximo:0, sem:0 };
  ms.forEach(m => { const n = nivelDe(m); c[n || 'sem']++; });
  return c;
}

async function sincronizar(){
  const st = document.getElementById('c-sync');
  const plId = document.getElementById('c-pl-unica').value;
  if(!plId){ st.innerHTML = '<span class="err">Escolha a playlist.</span>'; return; }
  try{
    st.textContent = 'Lendo a playlist no Spotify…';
    let url = '/playlists/'+plId+'/items?limit=50', tracks = [];
    while(url){
      const j = await spotify(url);
      (j.items || []).forEach(it => {
        const t = it.item || it.track;
        if(!t || t.type !== 'track' || !t.id) return;
        tracks.push({ spotify_id:t.id, nome:t.name, artistas:(t.artists||[]).map(a=>a.name).join(', '),
                      isrc:(t.external_ids && t.external_ids.isrc) || null, duracao_ms:t.duration_ms || null });
      });
      url = j.next ? j.next.replace('https://api.spotify.com/v1','') : null;
    }
    if(!tracks.length){ st.innerHTML = '<span class="err">A playlist está vazia ou não pôde ser lida.</span>'; return; }
    const syncId = Date.now(), LOTE = 25;
    let consultadas = 0, achadas = 0;
    for(let i=0; i<tracks.length; i+=LOTE){
      st.textContent = `Buscando BPM… ${Math.min(i+LOTE, tracks.length)} de ${tracks.length}`;
      const r = await n8n('esteira-sync', { method:'POST', body:JSON.stringify({ playlist_id:plId, sync_id:syncId, tracks:tracks.slice(i, i+LOTE) }) });
      consultadas += (r && r.consultadas) || 0; achadas += (r && r.achadas) || 0;
    }
    await carregarMusicas();
    const c = contagemNiveis();
    st.innerHTML = `<span class="ok">Pronto: ${tracks.length} músicas (${consultadas} consultadas agora, ${achadas} com BPM no Deezer).</span><br>
      ${GRUPOS.map(k => `<span class="${k}">${NOME_GRUPO[k]} ${c[k]}</span>`).join(' · ')}${c.sem ? ` · <span class="muted">sem BPM ${c.sem}</span>` : ''}`;
  }catch(e){ st.innerHTML = `<span class="err">Erro: ${esc(e.message)}</span>`; }
}

/* ajustes que o banco pode ainda não ter: os da fila (sem internet) e os enviados enquanto a lista era baixada */
const ajustesMus = {};   // { spotify_id: { patch, em: quando chegou ao banco } }
const filaMus = () => fila().filter(i => i.p === 'esteira-nivel').map(i => i.dados);
async function carregarMusicas(mostrar){
  const plId = store.get('bpm_playlist', '');
  if(!plId) return;
  try{
    const inicio = Date.now(), antes = filaMus();
    const r = await n8n('esteira-musicas?playlist='+encodeURIComponent(plId));
    if(!r || !Array.isArray(r.musicas)) throw new Error('a lista de músicas não chegou');   // mantém a que está no aparelho
    const ms = r.musicas;
    if(!ms.length && run) return;                      // nunca esvazia a lista no meio do treino
    const recentes = Object.entries(ajustesMus).filter(([, a]) => a.em >= inicio).map(([spotify_id, a]) => ({ spotify_id, ...a.patch }));
    for(const p of [...antes, ...filaMus(), ...recentes]){ const m = ms.find(x => x.spotify_id === p.spotify_id); if(m) Object.assign(m, p); }
    store.set('musicas', ms);
    if(mostrar){ renderMusicas(); toast('Lista atualizada.'); }
  }catch(e){ if(mostrar) toast('Erro: '+e.message); }
}

let filtroMus = 'todas';
function renderMusicas(){
  const ms = store.get('musicas', []) || [], c = contagemNiveis();
  const chips = [['todas','Todas '+ms.length], ...GRUPOS.map(k => [k, NOME_GRUPO[k]+' '+c[k]]), ['sem','Sem BPM '+c.sem]];
  document.getElementById('m-filtros').innerHTML = chips.map(([k,l]) => `<button class="chip ${filtroMus===k?'on':''}" onclick="filtroMus='${k}';renderMusicas()">${l}</button>`).join('');
  const lista = ms.filter(m => filtroMus==='todas' || (nivelDe(m) || 'sem') === filtroMus)
                  .sort((a,b) => (a.bpm ?? 999) - (b.bpm ?? 999));
  document.getElementById('m-lista').innerHTML = lista.map(m => {
    const auto = m.nivel_manual ? null : nivelDe(m);
    const ops = [['', 'Auto'+(auto ? ' · '+NOME_GRUPO[auto] : '')], ...Object.entries(NOME_GRUPO)]
      .map(([k,l]) => `<option value="${k}" ${grupo(m.nivel_manual||'')===k?'selected':''}>${l}</option>`).join('');
    const n = nivelDe(m);
    const ini = m.inicio_ms > 0 ? `<div class="ini">▶ começa em ${mmssMs(m.inicio_ms)}</div>` : '';
    return `<div class="mus"><div onclick="abrirMusica('${esc(m.spotify_id)}')" style="cursor:pointer"><b class="${n||''}">${esc(m.nome)}</b><div class="a">${esc(m.artistas||'')}</div>${ini}</div>
      <div class="bpm">${m.bpm != null ? Math.round(m.bpm) : '–'}<small>${esc(m.bpm_fonte || '')}</small></div>
      <select onchange="definirNivel('${esc(m.spotify_id)}', this.value)">${ops}</select></div>`;
  }).join('') || '<p class="muted">Nenhuma música. Sincronize a playlist na configuração.</p>';
}
async function salvarMusica(id, patch){
  const ms = store.get('musicas', []) || [], m = ms.find(x => x.spotify_id === id);
  if(m){ Object.assign(m, patch); store.set('musicas', ms); }
  const a = ajustesMus[id] = { patch: { ...(ajustesMus[id] || {}).patch, ...patch }, em: Infinity };
  try{ return await gravar('esteira-nivel', { spotify_id:id, ...patch }); }
  finally{ a.em = Date.now(); }
}
async function definirNivel(id, nivel){
  try{ const p = salvarMusica(id, { nivel_manual:nivel || null }); renderMusicas(); await p; }
  catch(e){ toast('Não salvou no Supabase: '+e.message); }
}

/* ---------- tela de ajuste de uma música ---------- */
const mmssMs = ms => { const s = Math.round((ms||0)/1000); return Math.floor(s/60)+':'+String(s%60).padStart(2,'0'); };
function lerInicio(){
  const v = document.getElementById('em-inicio').value.trim().replace(',', ':').replace('.', ':');
  if(!v) return 0;
  const p = v.split(':').map(x => parseInt(x, 10));
  if(p.some(isNaN)) return NaN;
  const s = p.length === 1 ? p[0] : p[0]*60 + p[1];
  return s >= 0 ? s*1000 : NaN;
}
let musEdit = null;
function abrirMusica(id){
  const m = (store.get('musicas', []) || []).find(x => x.spotify_id === id);
  if(!m) return;
  musEdit = m;
  document.getElementById('em-nome').textContent = m.nome;
  document.getElementById('em-art').textContent = m.artistas || '';
  document.getElementById('em-bpm').innerHTML = m.bpm != null ? `<b>${Math.round(m.bpm)} BPM</b> <span class="muted small">(${esc(m.bpm_fonte||'')})</span>` : '<span class="muted">sem BPM</span>';
  const auto = (() => { const c = {...m, nivel_manual:null}; return nivelDe(c); })();
  document.getElementById('em-nivel').innerHTML = [['', 'Auto'+(auto ? ' · '+NOME_GRUPO[auto] : '')], ...Object.entries(NOME_GRUPO)]
    .map(([k,l]) => `<option value="${k}" ${grupo(m.nivel_manual||'')===k?'selected':''}>${l}</option>`).join('');
  document.getElementById('em-inicio').value = mmssMs(m.inicio_ms || 0);
  document.getElementById('em-status').textContent = '';
  go('musica');
}
function ajustarInicio(d){
  const ms = lerInicio();
  document.getElementById('em-inicio').value = mmssMs(Math.max(0, (isNaN(ms) ? 0 : ms) + d*1000));
}
let ouvindo = null;   // música que esta tela mandou tocar
async function ouvirMusica(pos){
  const st = document.getElementById('em-status');
  const ms = pos === null ? lerInicio() : pos;
  if(isNaN(ms)){ st.innerHTML = '<span class="err">Tempo inválido. Use o formato 1:25.</span>'; return; }
  try{
    await prepararDispositivo();
    if(!deviceId){ st.innerHTML = AVISO_SPOTIFY; return; }
    await spotify('/me/player/play'+devQ(), { method:'PUT', body:JSON.stringify({ uris:['spotify:track:'+musEdit.spotify_id], position_ms:ms }) });
    ouvindo = musEdit.spotify_id;
    st.innerHTML = `<span class="ok">Tocando a partir de ${mmssMs(ms)}</span>`;
  }catch(e){ st.innerHTML = /NO_ACTIVE_DEVICE/.test(e.message) || e.status===404 ? AVISO_SPOTIFY : `<span class="err">${esc(e.message)}</span>`; }
}
async function marcarAtual(){
  const st = document.getElementById('em-status');
  try{
    // é a que esta tela pôs para tocar, mesmo que o Spotify informe outra cópia dela, com outro código ou nome
    const certa = j => j && j.item && (mesmaFaixa(j.item, musEdit) ||
      ouvindo === musEdit.spotify_id && musEdit.duracao_ms && Math.abs(j.item.duration_ms - musEdit.duracao_ms) <= 1000);
    let j = await spotify('/me/player/currently-playing');
    // logo depois de "Ouvir", o Spotify ainda pode informar a música anterior: espera um pouco e pergunta de novo
    for(let i = 0; i < 2 && !certa(j); i++){ await esperar(1000); j = await spotify('/me/player/currently-playing'); }
    if(!j || !j.item){ st.innerHTML = '<span class="err">Nada tocando no Spotify agora.</span>'; return; }
    if(!certa(j)){ st.innerHTML = `<span class="err">Está tocando outra música (${esc(j.item.name)}). Use "Ouvir do começo" primeiro.</span>`; return; }
    document.getElementById('em-inicio').value = mmssMs(j.progress_ms);
    st.innerHTML = `<span class="ok">Marcado em ${mmssMs(j.progress_ms)}. Ajuste com ±5s se precisar e salve.</span>`;
  }catch(e){ st.innerHTML = `<span class="err">${esc(e.message)}</span>`; }
}
async function salvarMusicaTela(){
  const st = document.getElementById('em-status');
  const ms = lerInicio();
  if(isNaN(ms)){ st.innerHTML = '<span class="err">Tempo inválido. Use o formato 1:25.</span>'; return; }
  if(musEdit.duracao_ms && ms >= musEdit.duracao_ms){ st.innerHTML = '<span class="err">O ponto passa do fim da música.</span>'; return; }
  try{
    const r = await salvarMusica(musEdit.spotify_id, { nivel_manual: document.getElementById('em-nivel').value || null, inicio_ms: ms });
    toast(r && r.naFila ? MSG_FILA : 'Salvo.', r && r.naFila ? 5000 : 3500); go('musicas');
  }catch(e){ st.innerHTML = `<span class="err">Não salvou: ${esc(e.message)}</span>`; }
}
