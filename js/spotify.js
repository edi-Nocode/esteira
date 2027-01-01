/* Ritmo · Spotify: login PKCE, playlists e reprodução por esforço */
/* ---------- Spotify (OAuth PKCE, sem servidor) ---------- */
const SCOPES = 'user-modify-playback-state user-read-playback-state user-read-currently-playing playlist-read-private playlist-read-collaborative';
const redirectUri = () => location.origin + location.pathname.replace(/index\.html$/, '');
let deviceId = null, volumeOk = false, volumeBase = 70;
const devQ = () => deviceId ? '?device_id='+encodeURIComponent(deviceId) : '';

const b64url = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
function aleatorio(n){ const a = new Uint8Array(n); crypto.getRandomValues(a); return b64url(a).slice(0,n); }

async function conectar(){
  const st = document.getElementById('c-status');
  try{ await conectarPassos(st); }
  catch(e){
    document.querySelectorAll('#s-config .btn').forEach(b => b.disabled = false);
    st.innerHTML = `<span class="err">Não consegui iniciar o login: ${esc(e.message)}</span>`;
  }
}
async function conectarPassos(st){
  const cid = document.getElementById('c-client').value.trim();
  if(!cid){ st.innerHTML = '<span class="err">Cole o Client ID no campo acima primeiro.</span>'; return; }
  if(!/^[0-9a-f]{32}$/i.test(cid)){ st.innerHTML = '<span class="err">O Client ID parece incompleto: ele tem 32 letras e números.</span>'; return; }
  if(emSandbox()) throw new Error(MSG_SANDBOX);
  if(!window.isSecureContext || !(window.crypto && crypto.subtle)){
    throw new Error('esta página não está em HTTPS ('+location.protocol+'//'+location.host+'). O login do Spotify só funciona com HTTPS.');
  }
  st.innerHTML = '<span class="muted">Abrindo o Spotify…</span>';
  store.set('sp_client', cid);
  const verifier = aleatorio(64);
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  const state = aleatorio(16);
  store.set('sp_verifier', verifier); store.set('sp_state', state);
  // cópia em cookie: sobrevive se o localStorage falhar (ex.: navegação privada)
  document.cookie = 'sp_auth=' + encodeURIComponent(JSON.stringify({ s:state, v:verifier, c:cid })) + '; max-age=900; path=/; SameSite=Lax; Secure';
  document.querySelectorAll('#s-config .btn').forEach(b => b.disabled = true);
  const p = new URLSearchParams({ response_type:'code', client_id:cid, scope:SCOPES, code_challenge_method:'S256', code_challenge:challenge, redirect_uri:redirectUri(), state });
  location.href = 'https://accounts.spotify.com/authorize?'+p;
}
function desconectar(){ store.del('sp_tokens'); store.del('sp_playlists'); store.del('sp_lista'); renderConfig(); toast('Spotify desconectado.'); }

async function trocarCodigo(code, state){
  let salvo = { s:store.get('sp_state'), v:store.get('sp_verifier'), c:store.get('sp_client') };
  if(!salvo.s || salvo.s !== state){
    const ck = document.cookie.split('; ').find(x => x.startsWith('sp_auth='));
    if(ck){ try{ const j = JSON.parse(decodeURIComponent(ck.slice(8))); if(j.s === state) salvo = j; }catch(e){} }
  }
  document.cookie = 'sp_auth=; max-age=0; path=/; SameSite=Lax; Secure';
  if(!salvo.s) throw new Error('o login voltou para um navegador diferente do que iniciou a conexão (ex.: abriu pelo app do Spotify, por um link dentro de outro app ou pelo ícone na tela de início). Abra este endereço direto no Safari e conecte por ele.');
  if(salvo.s !== state) throw new Error('resposta de uma tentativa de login antiga (o botão foi tocado mais de uma vez?). Toque em "Conectar ao Spotify" uma única vez e tente de novo.');
  if(salvo.c) store.set('sp_client', salvo.c);
  const body = new URLSearchParams({ grant_type:'authorization_code', code, redirect_uri:redirectUri(), client_id:salvo.c || clientId(), code_verifier:salvo.v });
  const r = await fetch('https://accounts.spotify.com/api/token', { method:'POST', headers:{'Content-Type':'application/x-www-form-urlencoded'}, body });
  const j = await r.json(); if(!r.ok) throw new Error(j.error_description || j.error || 'falha no token');
  salvarTokens(j); store.del('sp_verifier'); store.del('sp_state');
}
function salvarTokens(j){
  const old = store.get('sp_tokens', {}) || {};
  store.set('sp_tokens', { access:j.access_token, refresh:j.refresh_token || old.refresh, exp:Date.now() + (j.expires_in-60)*1000 });
}
let renovando = null;   // uma renovação por vez: dois pedidos juntos gastariam a mesma chave, e o segundo derrubaria a conexão
async function tokenValido(){
  const t = store.get('sp_tokens', null); if(!t) return null;
  if(Date.now() < t.exp) return t.access;
  return renovando = renovando || renovarToken(t).finally(() => { renovando = null; });
}
async function renovarToken(t){
  const body = new URLSearchParams({ grant_type:'refresh_token', refresh_token:t.refresh, client_id:clientId() });
  const r = await fetch('https://accounts.spotify.com/api/token', { method:'POST', headers:{'Content-Type':'application/x-www-form-urlencoded'}, body });
  const j = await r.json(); if(!r.ok){
    if(r.status >= 500 || r.status === 429) throw new Error('o Spotify não respondeu agora');   // passageiro: continua conectado
    store.del('sp_tokens'); throw new Error('sessão do Spotify expirou; conecte de novo');
  }
  salvarTokens(j); return j.access_token;
}
async function spotify(path, opts={}){
  const tk = await tokenValido(); if(!tk) throw new Error('Spotify não conectado');
  const r = await fetch('https://api.spotify.com/v1'+path, { ...opts, headers:{ Authorization:'Bearer '+tk, 'Content-Type':'application/json' } });
  if(r.status===204 || r.status===202) return null;
  const txt = await r.text(); let j = null; try{ j = txt ? JSON.parse(txt) : null; }catch(e){}
  if(!r.ok){ const e = new Error((j && j.error && (j.error.reason || j.error.message)) || ('HTTP '+r.status)); e.status = r.status; throw e; }
  return j;
}

async function carregarPlaylists(){
  const st = document.getElementById('c-status');
  try{
    let url = '/me/playlists?limit=50', todas = [];
    while(url){ const j = await spotify(url); todas = todas.concat(j.items || []); url = j.next ? j.next.replace('https://api.spotify.com/v1','') : null; if(todas.length>500) break; }
    const lista = todas.filter(Boolean).map(p=>({ id:p.id, name:p.name, total:(p.items && p.items.total) ?? (p.tracks && p.tracks.total) ?? 0 }));
    store.set('sp_lista', lista); renderConfig();
    st.innerHTML = `<span class="ok">Conectado · ${lista.length} playlists encontradas</span>`;
  }catch(e){ st.innerHTML = `<span class="err">Erro: ${esc(e.message)}</span>`; }
}
function escolherPlaylist(nivel, id){
  const pls = store.get('sp_playlists', {}); const lista = store.get('sp_lista', []);
  pls[nivel] = lista.find(p=>p.id===id) || null; store.set('sp_playlists', pls);
}

async function prepararDispositivo(){
  deviceId = null;
  const txt = document.getElementById('t-musica-txt');
  if(!store.get('sp_tokens', null)){ txt.innerHTML = '<span class="muted">Spotify não conectado · treino sem troca de música</span>'; return; }
  try{
    const j = await spotify('/me/player/devices');
    const ds = (j && j.devices) || [];
    const d = ds.find(x=>x.is_active) || ds.find(x=>x.type==='Smartphone') || ds[0];
    if(d){
      deviceId = d.id; volumeOk = !!d.supports_volume && d.volume_percent != null; volumeBase = d.volume_percent || 70;
      if(!d.is_active){
        // acorda o aparelho transferindo a reprodução para ele (sem tocar ainda)
        await spotify('/me/player', { method:'PUT', body:JSON.stringify({ device_ids:[d.id], play:false }) }).catch(()=>{});
        await new Promise(r => setTimeout(r, 900));
      }
      txt.innerHTML = `<span class="muted">Tocando em: ${esc(d.name)}</span>`;
      const ap = document.getElementById('c-aparelho'); if(ap) ap.innerHTML = `<span class="muted">Tocando em</span> <b>${esc(d.name)}</b>`;
    }
    else txt.innerHTML = AVISO_SPOTIFY;
  }catch(e){ txt.innerHTML = `<span class="err">Spotify: ${esc(e.message)}</span>`; }
}

let tocadas = new Set(), ultimaTocada = null;
let nivelPendente = null, volumeVolta = 70;
const AVISO_SPOTIFY = '<span class="err">O Spotify não está ativo no celular.</span> <a href="spotify:" style="color:var(--acc-txt)">Abrir o Spotify</a><span class="muted">, dê play em qualquer música e volte: o app assume a partir daí.</span>';
// ao voltar do app do Spotify, tenta de novo a música que ficou pendente
document.addEventListener('visibilitychange', () => {
  if(document.visibilityState === 'visible' && run && nivelPendente){
    const n = nivelPendente; nivelPendente = null;
    setTimeout(() => prepararDispositivo().then(() => tocarNivel(n)), 600);
  }
});
/* Classe mais próxima que tem algo disponível (ex.: Forte sem músicas → Máximo ou Moderado Alto) */
function classeProxima(nivel, tem){
  const i = GRUPOS.indexOf(grupo(nivel));
  for(let d = 0; d < GRUPOS.length; d++){
    for(const j of [i + d, i - d]) if(j >= 0 && j < GRUPOS.length && tem(GRUPOS[j])) return GRUPOS[j];
  }
  return null;
}
/* Músicas que o Spotify desta pessoa aceitou e não tocou (bloqueada ou indisponível na conta dela): ficam de fora até o fim do treino */
let naoTocam = new Set();
const musicasQueTocam = () => { const ms = store.get('musicas', []) || [], boas = ms.filter(m => !naoTocam.has(m.spotify_id)); return boas.length ? boas : ms; };
function corpoBpm(nivelPedido, antes){
  const todas = musicasQueTocam();
  const nivel = classeProxima(nivelPedido, k => todas.some(m => nivelDe(m) === k));
  if(!nivel) return null;
  const cands = todas.filter(m => nivelDe(m) === nivel);
  if(!cands.length) return null;
  let livres = cands.filter(m => !tocadas.has(m.spotify_id));
  if(!livres.length){ cands.forEach(m => tocadas.delete(m.spotify_id)); livres = cands.length > 1 ? cands.filter(m => m.spotify_id !== ultimaTocada) : cands; }
  for(let i=livres.length-1; i>0; i--){ const j = Math.floor(Math.random()*(i+1)); [livres[i], livres[j]] = [livres[j], livres[i]]; }
  // a fila nunca acaba: depois das que faltam vêm as já tocadas. Com a tela apagada, é ela que mantém a música
  const resto = cands.filter(m => !livres.includes(m)), fila = [...livres, ...resto].slice(0, 30), volta = [...resto, ...livres];
  while(fila.length < 10) fila.push(volta[(fila.length - livres.length) % volta.length]);
  tocadas.add(fila[0].spotify_id); ultimaTocada = fila[0].spotify_id;
  return { uris: fila.map(m => 'spotify:track:'+m.spotify_id), inicio: partida(fila[0], antes), primeira: fila[0].spotify_id, musica: fila[0],
           nome: NOME_GRUPO[nivel]+' · '+cands.length+' músicas' };
}

/* O Spotify às vezes toca outra cópia da mesma gravação (outro álbum, outro país) e informa o código dessa cópia,
   não o da playlist. Por isso a comparação não pode ser só pelo código: vale também nome + artista + duração. */
const semEnfeite = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const nomeBase = t => semEnfeite(t).replace(/\s+-\s.*$/, '').replace(/[(\[].*?[)\]]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
function mesmaFaixa(item, m){
  if(!item || !m) return false;
  if(item.id === m.spotify_id || (item.linked_from && item.linked_from.id === m.spotify_id)) return true;
  const dele = (item.artists || []).map(a => semEnfeite(a.name)), nosso = semEnfeite(m.artistas);
  if(nosso && dele.length && !dele.some(a => a && nosso.includes(a))) return false;
  const dif = m.duracao_ms && item.duration_ms ? Math.abs(m.duracao_ms - item.duration_ms) : 0;
  if(semEnfeite(item.name) === semEnfeite(m.nome)) return dif <= 10000;
  return !!nomeBase(m.nome) && nomeBase(item.name) === nomeBase(m.nome) && dif <= 3000;
}
/* música da lista que corresponde ao que está tocando; a última pedida pelo app tem preferência */
function acharMusica(item){
  const ms = store.get('musicas', []) || [], pedida = ms.find(x => x.spotify_id === ultimaTocada);
  return mesmaFaixa(item, pedida) ? pedida : ms.find(x => x.spotify_id === item.id) || ms.find(x => mesmaFaixa(item, x));
}

/* Durante o treino, a cada 4 s confere a faixa atual. Quando a fila passa para
   uma música com ponto de início marcado, pula direto para ele. */
let embaralhoDesligado = false;
/* Troca faixa a faixa: o app sabe quando a música acaba e, ~0,7 s antes, manda tocar
   a próxima do mesmo esforço já no ponto de início marcado. A fila enviada ao
   Spotify fica só como reserva, caso o app seja suspenso. */
let faixa = null; // { id, fimPrevisto, restante }
function agendarFim(m, posicaoMs){
  faixa = (m && m.duracao_ms) ? { id:m.spotify_id, fimPrevisto: Date.now() + Math.max(3000, m.duracao_ms - posicaoMs) } : null;
}
/* o fim previsto segue a posição real: se a música parou (ligação, por exemplo) ou foi adiantada no Spotify, a conta se corrige */
function acertarFim(id, j){
  if(!run || run.pausadoEm || !j.item.duration_ms || j.progress_ms == null) return;
  const fim = Date.now() + j.item.duration_ms - j.progress_ms;
  if(!faixa || faixa.id !== id || Math.abs(faixa.fimPrevisto - fim) > 1500) faixa = { id, fimPrevisto: fim, restante: null };
}
let ultimaFaixa = null, ultimaChecagem = 0, checando = false;
let trocaVez = 0, trocaEm = 0;   // número e hora da última troca pedida: uma resposta anterior a ela não vale mais
/* A música parou sozinha no meio do treino? Acontece se a faixa pedida não toca nesta conta ou se a fila acabou.
   Uma pausa no meio da faixa (ligação, pausa feita no Spotify) é respeitada. */
function parouSozinha(j){
  if(j && j.is_playing !== false){ run.tocou = true; run.parada = run.religou = 0; return false; }
  const pos = j && j.progress_ms || 0, dur = j && j.item && j.item.duration_ms;
  if(run.tocou && pos > 1500 && !(dur && pos > dur - 3000)){ run.parada = 0; return false; }
  run.parada = (run.parada || 0) + 1;
  if(run.parada < 2){ ultimaChecagem = Date.now() - 2000; return false; }     // confirma em 2 s
  run.parada = 0;
  if((run.religou || 0) >= 3){ document.getElementById('t-musica-txt').innerHTML = AVISO_SPOTIFY; return false; }
  run.religou = (run.religou || 0) + 1;
  if(!run.tocou && modo() === 'bpm'){
    const m = (store.get('musicas', []) || []).find(x => x.spotify_id === ultimaTocada);
    if(m){ naoTocam.add(m.spotify_id); toast(`"${m.nome}" não tocou nesta conta do Spotify. Passei para outra.`, 6000); }
  }
  return true;
}
async function vigiarFaixa(){
  if(checando || !store.get('sp_tokens', null)) return;
  if(Date.now() - ultimaChecagem < 4000) return;
  if(Date.now() - trocaEm < 4000) return;             // há uma troca em curso
  ultimaChecagem = Date.now(); checando = true;
  const vez = trocaVez;
  try{
    const j = await spotify('/me/player/currently-playing');
    if(vez !== trocaVez) return;                       // a música foi trocada enquanto a resposta vinha
    // o app ficou parado e passou do fim previsto: só pede outra música se o Spotify parou de tocar
    if(run && !run.pausadoEm && run.conferirFim){
      run.conferirFim = false;
      if(!j || (j.item && j.is_playing === false)){ tocarNivel(run.esforcoEsperado); return; }
    }
    if(run && !run.pausadoEm && !nivelPendente && run.esforcoEsperado && parouSozinha(j)){ tocarNivel(run.esforcoEsperado); return; }
    if(modo() !== 'bpm' || !j || !j.item) return;
    const m = acharMusica(j.item), id = m ? m.spotify_id : j.item.id;
    // Correção automática: a música tocando é do grupo errado (ou nem é da lista)?
    // Acontece se o celular suspendeu o app, se o Spotify seguiu outra fila ou se alguém pulou a faixa.
    if(run && !run.pausadoEm && run.esforcoEsperado && j.is_playing !== false){
      const todas = musicasQueTocam();
      const esperado = classeProxima(run.esforcoEsperado, k => todas.some(x => nivelDe(x) === k));
      const tocando = m ? nivelDe(m) : null;
      const carencia = Date.now() - trocaEm > 6000 && !(run.adiado && faixa && faixa.id === id);   // adiado: a música anterior termina antes da troca
      if(esperado && tocando !== esperado && carencia){
        run.correcoes = (run.correcoes || 0) + 1;
        tocarNivel(run.esforcoEsperado);
        return;
      }
    }
    if(id === ultimaFaixa){ acertarFim(id, j); mostrarFaixa(j, m); return; }
    let pos = j.progress_ms || 0, pulou = true;
    const alvo = partida(m);
    if(alvo > 0 && pos < alvo - 1500){
      pulou = await irPara(alvo).then(() => true, () => false);
      if(vez !== trocaVez) return;
      if(pulou) pos = alvo;
    }
    if(pulou) ultimaFaixa = id;                        // se o pulo falhou, tenta de novo na próxima conferência
    if(run && !run.pausadoEm) agendarFim({ spotify_id:id, duracao_ms:j.item.duration_ms || (m && m.duracao_ms) }, pos);
    mostrarFaixa(j, m);
  }catch(e){} finally{ checando = false; }
}
const irPara = ms => spotify('/me/player/seek?position_ms='+Math.round(ms)+(deviceId?'&device_id='+encodeURIComponent(deviceId):''), { method:'PUT' });
/* O Spotify às vezes aceita o pedido, mas toca do zero: confere logo depois de cada troca e, se preciso, pula para o ponto */
async function conferirInicio(m, inicio, vez, enviadas, anterior){
  const em = Date.now(), antes = m.inicio_ms > 0 ? m.inicio_ms - inicio : undefined;
  for(let i = 0; i < 4; i++){
    await esperar(1500);
    if(vez !== trocaVez || !run || run.pausadoEm) return;
    try{
      const j = await spotify('/me/player/currently-playing');
      if(vez !== trocaVez || !run || run.pausadoEm) return;
      if(!j || !j.item || j.is_playing === false) continue;
      const pos = j.progress_ms || 0; let adiante = false;
      if(!mesmaFaixa(j.item, m)){
        // às vezes o Spotify começa por outra música da fila, no ponto da que foi pedida: passa a valer o ponto dela
        const o = (store.get('musicas', []) || []).find(x => x.spotify_id !== anterior && enviadas.includes(x.spotify_id) && mesmaFaixa(j.item, x));
        if(!o) continue;                               // ainda carregando ou mostrando a anterior
        m = o; inicio = partida(o, antes); adiante = pos > inicio + Date.now() - em + 5000;
        ultimaFaixa = ultimaTocada = o.spotify_id; tocadas.add(o.spotify_id);
      }
      if(pos >= inicio - 1500 && !adiante) return;
      const alvo = inicio + Date.now() - em;           // onde ela estaria se tivesse começado certo: o trecho forte entra com a velocidade
      await irPara(alvo);
      if(vez === trocaVez && run && !run.pausadoEm) agendarFim({ spotify_id:m.spotify_id, duracao_ms:j.item.duration_ms || m.duracao_ms }, alvo);
    }catch(e){}
  }
}
/* ao voltar para o Ritmo, confere a música na hora: com o app parado, o Spotify passa para a próxima desde o começo */
document.addEventListener('visibilitychange', () => { if(document.visibilityState === 'visible' && run){ ultimaChecagem = 0; checando = false; } });
const esperar = ms => new Promise(r => setTimeout(r, ms));
async function volume(pct){
  await spotify('/me/player/volume?volume_percent='+Math.round(pct)+(deviceId?'&device_id='+encodeURIComponent(deviceId):''), { method:'PUT' }).catch(()=>{ volumeOk = false; });
}
async function tocarNivel(nivel, antes){
  const txt = document.getElementById('t-musica-txt');
  if(!store.get('sp_tokens', null)) return;
  const vez = ++trocaVez; trocaEm = Date.now();
  if(run) run.adiado = run.conferirFim = run.tocou = false;
  // só desvanece se já havia música tocando (não no primeiro play do treino)
  const fade = volumeOk && cfgBpm().fade && run && !!ultimaFaixa;
  if(fade){
    volumeVolta = volumeBase;
    for(const f of [.7, .45, .2]){ await volume(volumeBase*f); await esperar(250); }
    if(antes != null) antes = Math.max(0, antes - 800); // compensa o tempo gasto no desvanecimento
    if(vez !== trocaVez) return;                       // outra troca foi pedida nesse meio-tempo: vale só a última
  }
  const anterior = ultimaFaixa; let body, pl;
  if(modo() === 'bpm'){
    const c = corpoBpm(nivel, antes);
    if(!c){ txt.innerHTML = `<span class="err">Nenhuma música classificada como ${NOME_GRUPO[grupo(nivel)]}</span>`; if(fade) volume(volumeBase); return; }
    body = { uris: c.uris }; pl = { name: c.nome, musica: c.musica, inicio: c.inicio };
    if(c.inicio > 0) body.position_ms = c.inicio;
    if(!embaralhoDesligado){ embaralhoDesligado = true; await spotify('/me/player/shuffle?state=false'+devQ(), { method:'PUT' }).catch(()=>{}); }
    ultimaFaixa = c.primeira; ultimaChecagem = Date.now();
  } else {
    const pls = store.get('sp_playlists', {}) || {};
    const k = classeProxima(nivel, x => !!pls[x]);
    pl = k ? pls[k] : null;
    if(!pl){ if(fade) volume(volumeBase); return; }
    body = { context_uri:'spotify:playlist:'+pl.id };
    if(pl.total > 1) body.offset = { position: Math.floor(Math.random()*pl.total) };
  }
  try{
    const tocar = () => spotify('/me/player/play'+devQ(), { method:'PUT', body:JSON.stringify(body) });
    try{ await tocar(); }
    catch(e){
      if(e.status === 404){ await prepararDispositivo(); if(fade) volumeBase = volumeVolta; }   // o volume lido agora é o já baixado
      else if(!e.status || e.status === 429 || e.status >= 500) await esperar(1500);            // falha passageira
      else throw e;
      if(vez !== trocaVez) return;
      await tocar();
    }
    if(modo() !== 'bpm') spotify('/me/player/shuffle?state=true'+(deviceId?'&device_id='+encodeURIComponent(deviceId):''), { method:'PUT' }).catch(()=>{});
    if(pl.musica){ agendarFim(pl.musica, pl.inicio || 0); faixa && (faixa.nivel = nivel); } else faixa = null;
    trocaEm = Date.now(); if(run) run.conferirFim = false;
    if(pl.musica) conferirInicio(pl.musica, pl.inicio, vez, body.uris.map(u => u.split(':')[2]), anterior);
    if(fade){ (async () => { await esperar(400); for(const f of [.45, .75, 1]){ await volume(volumeBase*f); await esperar(250); } })(); }
    txt.innerHTML = `<b class="${nivel}">♪ ${esc(pl.name)}</b><span class="muted">carregando…</span>`;
    setTimeout(mostrarFaixa, 1800);
  }catch(e){
    if(fade) volume(volumeBase);                       // não deixa a música baixinha
    if(e.status === 404 || /NO_ACTIVE_DEVICE/.test(e.message)){ nivelPendente = nivel; txt.innerHTML = AVISO_SPOTIFY; }
    else { txt.innerHTML = `<span class="err">Não consegui trocar a música: ${esc(e.message)}</span>`; trocaEm = Date.now() + 20000; }   // só insiste depois de um tempo
  }
}
async function mostrarFaixa(j, m){
  try{
    if(!j) j = await spotify('/me/player/currently-playing');
    if(!j || !j.item) return;
    if(m === undefined) m = acharMusica(j.item);
    const artistas = (j.item.artists||[]).map(a=>a.name).join(', ');
    const g = m ? nivelDe(m) : null;
    const chip = (t, bg, cor) => `<span style="font-size:12px;font-weight:600;padding:2px 8px;border-radius:10px;background:${bg};color:${cor}">${t}</span>`;
    const info = m ? (m.bpm != null ? chip(Math.round(m.bpm) + ' BPM', 'var(--bg)', 'var(--ink)') : '') + (g ? chip(NOME_GRUPO[g] + (m.nivel_manual ? ' · manual' : ''), FILL[g], 'var(--clara)') : chip('sem classificação', 'var(--bg)', 'var(--mut)'))
                   : chip('fora da lista sincronizada', '#FBE3DE', '#9E2A16');
    document.getElementById('t-musica-txt').innerHTML = `<b style="font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(j.item.name)}</b><span class="muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(artistas)}</span><span style="display:flex;gap:6px;flex-wrap:wrap">${info}</span>`;
  }catch(e){}
}
async function testar(){
  await prepararDispositivo();
  if(!deviceId){ toast('Abra o Spotify no celular e toque algo antes de testar.'); return; }
  await tocarNivel('maximo'); toast('Comando enviado ao Spotify.');
}
