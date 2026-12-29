/* Ritmo · Esteira: catálogo, início, editor, parâmetros, execução do treino e som */
/* ---------- catálogo (Supabase via n8n) ---------- */
let catalogo = store.get('catalogo', null);
async function carregarCatalogo(avisar){
  const st = document.getElementById('h-status');
  try{
    if(avisar){ st.innerHTML = '<span class="muted">carregando…</span>'; carregarCorpo(false); }   // os treinos salvos vêm junto com os dados do corpo
    const c = await n8n('esteira-catalogo');
    if(!c || !Array.isArray(c.treinos)) throw new Error('resposta inesperada do n8n');
    catalogo = c; store.set('catalogo', c);
    if(avisar) st.innerHTML = '<span class="ok">atualizado</span>';
  }catch(e){
    if(avisar) st.innerHTML = (e instanceof SemConexao && catalogo)
      ? '<span class="muted">Sem conexão: usando os treinos guardados no aparelho.</span>'
      : `<span class="err">${esc(e.message)}</span>`;
  }
  const ativa = document.querySelector('.screen.on');
  if(ativa){ const id = ativa.id.slice(2); if(['home','hit','params','config'].includes(id)) go(id); }
}
const velDe = (nivel, esf) => {
  const v = catalogo && catalogo.velocidades.find(x => x.nivel === nivel && x.esforco === esf);
  return v ? Number(v.velocidade) : null;
};
const treinoPorId = id => id === 'escada' ? treinoEscada() : String(id).startsWith('plano:') ? treinoPlano(id) : catalogo && catalogo.treinos.find(t => t.id === id) || variacaoPorId(id);
const nivelInfo = n => (catalogo && catalogo.niveis.find(x => x.nivel === n)) || { nivel:n, nome:'Nível '+n, cor:'#555' };
/* Converte as etapas do banco no formato usado pelo relógio do treino. Treino ajustado (js/variacoes.js) traz a velocidade em cada etapa */
function segsDe(t){ return t.etapas.map(e => ({ dur:e.duracao_s, vel:e.vel ?? velDe(t.nivel, e.esforco), nivel:e.esforco, ...(e.rot ? { rot:e.rot, inc:e.inc } : {}) })); }
function situacao(t){
  const tot = t.etapas.reduce((a,e) => a + e.duracao_s, 0);
  const semVel = t.etapas.filter(e => (e.vel ?? velDe(t.nivel, e.esforco)) == null).map(e => NIVEIS[e.esforco]);
  const msgs = [];
  if(!t.etapas.length) msgs.push('sem etapas cadastradas');
  else if(tot !== t.duracao_min*60 && !t.variacao && !t.emTeste) msgs.push(`as etapas somam ${mmss(tot)}, mas o treino é de ${t.duracao_min}:00`);
  if(semVel.length) msgs.push('falta velocidade para ' + [...new Set(semVel)].join(', ') + ' no nível ' + t.nivel);
  return { ok: !msgs.length, msgs, tot };
}

/* ---------- HIT na esteira: duração + nível ---------- */
/* cartão do início: mostra a última escolha, se ela ainda puder ser feita */
function htmlHitInicio(){
  const t = catalogo && catalogo.treinos.find(x => x.duracao_min === durSel && x.nivel === nivelSel);
  const sub = t && situacao(t).ok ? `${durSel} min · nível ${nivelSel}, ${esc(nivelInfo(nivelSel).nome)}` : '10, 15 ou 25 min · escolha o nível';
  return `<h2>Esteira</h2><button class="pn-ini" onclick="go('hit')"><span class="nv-txt"><b>HIT na esteira</b><span class="small muted">${sub}</span></span><span aria-hidden="true" style="flex:none">›</span></button>`;
}
function renderHit(){
  document.getElementById('h-duracoes').innerHTML = [10, 15, 25].map(d =>
    `<button role="radio" aria-checked="${d===durSel}" onclick="escolherDur(${d})"><span class="cond" style="font-weight:700;font-size:28px">${d}</span> <span style="font-size:13px">min</span></button>`).join('');
  const h = document.getElementById('h-cat');
  const lista = document.getElementById('h-niveis');
  if(!catalogo){
    h.textContent = '';
    lista.innerHTML = '<div class="card"><b>Catálogo não carregado</b><span class="muted small">Confira a chave de acesso em Configurações e toque em "Atualizar do banco".</span></div>';
  } else {
    const ts = catalogo.treinos.filter(t => t.duracao_min === durSel);
    h.textContent = `${ts.filter(t => situacao(t).ok).length} de ${ts.length} prontos`;
    lista.innerHTML = ts.map(t => {
      const n = nivelInfo(t.nivel), sit = situacao(t);
      if(!sit.ok) return `<div class="nv-item vazio">
          <span class="nv-badge" style="background:#E7E2D8;color:var(--mut)">${t.nivel}</span>
          <span class="nv-txt"><b class="muted">${esc(n.nome)}</b><span class="muted small">${t.etapas.length ? 'Etapas ou velocidades incompletas' : 'Etapas ainda não cadastradas'}</span></span>
          <button class="btn" style="border:0;color:var(--acc-txt);padding:10px 4px" onclick="atual='${t.id}';abrirEditor()">Cadastrar</button></div>`;
      const segs = segsDe(t), prev = calcularResumo({ segs, total:sit.tot }, sit.tot);
      const sel = t.nivel === nivelSel;
      return `<button class="nv-item" style="border-color:${sel ? 'var(--ink)' : 'var(--card)'}" onclick="escolherNivel(${t.nivel},'${t.id}')">
          <span class="nv-badge" style="background:${esc(n.cor)};color:${corTexto(n.cor)}">${t.nivel}</span>
          <span class="nv-txt"><b>${esc(n.nome)}</b><span class="muted small">${prev.km.toFixed(2).replace('.', ',')} km · média ${prev.media.toFixed(1).replace('.', ',')} km/h</span></span>
          <span class="spark perfil" aria-hidden="true">${barrasPerfil(segs)}</span></button>`;
    }).join('');
  }
  document.getElementById('h-meus').innerHTML = htmlSalvosEsteira(durSel);
}

/* ---------- início ---------- */
function renderHome(){
  document.getElementById('h-nav').innerHTML = navInferior('home');
  document.getElementById('h-plano').innerHTML = htmlPlanoInicio();
  document.getElementById('h-escada').innerHTML = htmlEscadaInicio();
  document.getElementById('h-hit').innerHTML = htmlHitInicio();
  document.getElementById('h-teste').innerHTML = htmlSalvarTeste(false);
  document.getElementById('h-ler').innerHTML = htmlContinuarLendo();
  const u = store.get('ultimo', null);
  document.getElementById('h-ultimo').innerHTML = u ? `<div style="display:flex;align-items:center;gap:12px;padding:14px 16px;border-radius:16px;background:var(--ink);color:#fff">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#F2B84B" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/></svg>
      <span style="flex:1;font-size:14px;line-height:1.35">Último treino: <b>${esc(u.nome)}</b><br><span style="color:#C9CCD3">${u.km} km · média ${u.media} km/h · ${esc(u.data)}</span></span></div>` : '';
  const sp = store.get('sp_tokens', null);
  document.getElementById('spot-resumo').innerHTML = sp ? '' :
    `Spotify não conectado. <a href="#" onclick="go('config');return false" style="color:var(--acc-txt)">Conectar</a>`;
}
function escolherDur(d){ durSel = d; store.set('dur_sel', d); renderHit(); }
function escolherNivel(n, id){ nivelSel = n; store.set('nivel_sel', n); abrir(id); }

function abrir(id){
  if(teste && teste.id !== id) teste = null;
  atual = id;
  const t = treinoAtual(); if(!t) return;
  const n = nivelInfo(t.nivel), segs = segsDe(t), sit = situacao(t);
  document.getElementById('r-sub').textContent = `HIT ${t.duracao_min} min`;
  if(t.variacao) document.getElementById('r-sub').textContent += ` · Nível ${t.nivel}`;
  if(t.plano) document.getElementById('r-sub').textContent = ondeTreino(t);
  document.getElementById('r-titulo').textContent = t.variacao || t.plano ? t.nome : `Nível ${t.nivel} · ${n.nome}`;
  document.getElementById('r-lapis').style.display = t.variacao || t.plano ? 'none' : '';
  document.getElementById('r-teste').innerHTML = t.plano ? htmlRegistro(t) : sit.ok ? htmlTeste(t) : '';
  const prev = calcularResumo({ segs, total:sit.tot }, sit.tot);
  const est = (v, r) => `<div class="stat"><b>${v}</b><span>${r}</span></div>`;
  document.getElementById('r-stats').innerHTML = est(mmss(sit.tot), 'duração') +
    est(sit.ok ? prev.km.toFixed(2).replace('.', ',') + '<span style="display:inline;font-size:16px;color:inherit"> km</span>' : '–', 'distância prevista') +
    est(sit.ok ? prev.media.toFixed(1).replace('.', ',') : '–', 'média km/h');
  document.getElementById('r-perfil').innerHTML = segs.length ? barrasPerfil(segs) : '';
  const tot = Math.max(sit.tot, 60), marcas = [0, 1/3, 2/3, 1].map(f => Math.round(tot*f/60) + "'");
  document.getElementById('r-eixo').innerHTML = marcas.map(m => `<span>${m}</span>`).join('');
  const usados = ORDEM_ESF.filter(k => segs.some(x => x.nivel === k));
  document.getElementById('r-legenda').innerHTML = usados.map(k => { const v = faixaVel(segs.filter(x => x.nivel === k));
    return `<span style="display:flex;align-items:center;gap:6px;font-size:13px"><span style="width:10px;height:10px;border-radius:3px;background:${FILL[k]}"></span>${NIVEIS[k]} <b>${v}</b></span>`; }).join('');
  let ac = 0;
  const incs = [...new Set(segs.map(x => x.inc).filter(x => x != null))];   // só os planos trazem inclinação
  document.getElementById('r-tabela').innerHTML = segs.map(x => {
    const a = ac; ac += x.dur;
    return `<li><span class="muted" style="font-variant-numeric:tabular-nums">${minLabel(a).replace("'","")}' – ${minLabel(ac)}</span>
      <span style="display:flex;align-items:center;gap:8px"><span class="cor" style="background:${FILL[x.nivel]}"></span>${x.rot ? esc(x.rot.replace(' de ', '/')) : NIVEIS[x.nivel]}</span>
      <span class="vel">${x.vel != null ? fmtNum(x.vel) : '<span class="err">?</span>'} <span class="muted" style="font-family:Inter,sans-serif;font-weight:500;font-size:12px">km/h</span>${incs.length > 1 && x.inc != null ? ` · ${fmtNum(x.inc)}%` : ''}</span></li>`;
  }).join('') || '<li><span class="muted" style="grid-column:1/-1">Nenhuma etapa. Toque no lápis para cadastrar.</span></li>';
  const cont = contagemNiveis(), pls = store.get('sp_playlists', {});
  const ico = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>';
  document.getElementById('r-prev').innerHTML = modo()==='bpm'
    ? `${ico}<span>Músicas por ritmo: ${cont.facil} fáceis · ${cont.moderado} moderadas · ${cont.maximo} rápidas</span>`
    : `${ico}<span>Três playlists: ${['facil','moderado','maximo'].filter(k => pls[k]).length} de 3 escolhidas</span>`;
  document.getElementById('r-aviso').innerHTML = sit.ok ? (incs.length === 1 ? `<span class="muted">Inclinação de ${fmtNum(incs[0])}% o treino todo.</span> ` : '') + (t.observacao ? `<span class="muted">${esc(t.observacao)}</span>` : '') : `<span class="err">${esc(sit.msgs.join('; '))}. Toque no lápis para completar.</span>`;
  document.getElementById('r-ir').style.display = sit.ok ? '' : 'none';
  go('resumo');
}

/* ---------- editor de etapas (duração + esforço) ---------- */
function abrirEditor(){
  const t = treinoPorId(atual); if(!t) return;
  editando = { id:t.id, nivel:t.nivel, duracao_min:t.duracao_min, etapas: t.etapas.map(e => ({ ...e })) };
  if(!editando.etapas.length) editando.etapas.push({ duracao_s:60, esforco:'facil' });
  document.getElementById('e-titulo').textContent = t.nome;
  document.getElementById('e-status').textContent = '';
  renderSegs(); go('editor');
}
function renderSegs(){
  document.getElementById('e-segs').innerHTML = editando.etapas.map((e,i) => {
    const v = velDe(editando.nivel, e.esforco);
    return `<div class="seg2">
      <input inputmode="decimal" value="${String(e.duracao_s/60).replace('.',',')}" onchange="editSeg(${i},'dur',this.value)" aria-label="Minutos">
      <select class="${e.esforco}" onchange="editSeg(${i},'esf',this.value)" aria-label="Esforço">${ORDEM_ESF.map(k => `<option value="${k}" ${k===e.esforco?'selected':''}>${NIVEIS[k]}</option>`).join('')}</select>
      <span class="v">${v != null ? fmtNum(v) : '<span class="err" title="sem parâmetro">?</span>'}</span>
      <button class="x" onclick="delSeg(${i})" aria-label="Remover">×</button>
    </div>`;
  }).join('');
  const tot = editando.etapas.reduce((a,e) => a + e.duracao_s, 0), alvo = editando.duracao_min*60;
  const semVel = editando.etapas.some(e => velDe(editando.nivel, e.esforco) == null);
  document.getElementById('e-total').innerHTML = `Total ${mmss(tot)} de ${mmss(alvo)} ` +
    (tot === alvo ? '<span class="ok">✓</span>' : `<span class="err">(${tot < alvo ? 'faltam' : 'sobram'} ${mmss(Math.abs(alvo-tot))})</span>`) +
    (semVel ? ' · <span class="err">"?" = cadastre a velocidade em Velocidades</span>' : '');
}
function editSeg(i,k,v){
  if(k==='dur'){ const m = parseFloat(String(v).replace(',','.')); editando.etapas[i].duracao_s = Math.max(5, Math.round((isNaN(m)?1:m)*60)); }
  else editando.etapas[i].esforco = v;
  renderSegs();
}
function addSeg(){ const u = editando.etapas[editando.etapas.length-1]; editando.etapas.push(u ? { ...u } : { duracao_s:60, esforco:'facil' }); renderSegs(); }
function delSeg(i){ editando.etapas.splice(i,1); renderSegs(); }
async function salvarEditor(){
  const st = document.getElementById('e-status');
  const tot = editando.etapas.reduce((a,e) => a + e.duracao_s, 0);
  if(tot !== editando.duracao_min*60 && !confirm(`As etapas somam ${mmss(tot)}, e o treino é de ${editando.duracao_min}:00. Salvar mesmo assim?`)) return;
  try{
    st.innerHTML = '<span class="muted">salvando…</span>';
    const r = await gravar('esteira-treino', { id:editando.id, etapas:editando.etapas.map(e => ({ duracao_s:e.duracao_s, esforco:e.esforco })) });
    const t = treinoPorId(editando.id);
    t.etapas = editando.etapas.map((e,i) => ({ ordem:i+1, duracao_s:e.duracao_s, esforco:e.esforco }));
    store.set('catalogo', catalogo);
    toast(r && r.naFila ? MSG_FILA : 'Etapas salvas.', r && r.naFila ? 5000 : 3500); abrir(editando.id);
  }catch(e){ st.innerHTML = `<span class="err">Não salvou: ${esc(e.message)}</span>`; }
}

/* ---------- parâmetros nível × esforço ---------- */
function renderParams(){
  const g = document.getElementById('p-grid');
  if(!catalogo){ g.innerHTML = '<tr><td class="muted">Catálogo não carregado.</td></tr>'; return; }
  g.innerHTML = '<tr><th></th>' + ORDEM_ESF.map(k => `<th class="${k}">${NIVEIS[k]}</th>`).join('') + '</tr>' +
    catalogo.niveis.map(n => '<tr><td class="nvh" style="background:' + esc(n.cor) + ';color:' + corTexto(n.cor) + '">' + n.nivel + '</td>' +
      ORDEM_ESF.map(k => { const v = velDe(n.nivel, k);
        return `<td><input inputmode="decimal" value="${v != null ? fmtNum(v) : ''}" placeholder="–" onchange="salvarParam(${n.nivel},'${k}',this)" aria-label="Nível ${n.nivel}, ${NIVEIS[k]}"></td>`; }).join('') + '</tr>').join('');
}
async function salvarParam(nivel, esf, inp){
  const st = document.getElementById('p-status');
  const txt = inp.value.trim().replace(',', '.');
  const v = txt === '' ? null : Number(txt);
  if(v !== null && (!Number.isFinite(v) || v <= 0 || v > 30)){ st.innerHTML = '<span class="err">Use um número entre 0 e 30.</span>'; return; }
  try{
    const r = await gravar('esteira-velocidade', { nivel, esforco:esf, velocidade:v });
    catalogo.velocidades = catalogo.velocidades.filter(x => !(x.nivel === nivel && x.esforco === esf));
    if(v !== null) catalogo.velocidades.push({ nivel, esforco:esf, velocidade:Math.round(v*10)/10 });
    store.set('catalogo', catalogo);
    st.innerHTML = `<span class="ok">Nível ${nivel} · ${NIVEIS[esf]}: ${v === null ? 'removido' : fmtNum(Math.round(v*10)/10) + ' km/h'}</span>`
    if(r && r.naFila) st.innerHTML += ` <span class="muted">(${MSG_FILA})</span>`;
  }catch(e){ st.innerHTML = `<span class="err">Não salvou: ${esc(e.message)}</span>`; }
}

/* ---------- execução do treino ---------- */
let run = null; // {segs, inicio, pausadoEm, acumuladoPausa, idx, tick}
let wakeLock = null;

async function pedirWakeLock(){ try{ if('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen'); }catch(e){} }
document.addEventListener('visibilitychange', ()=>{ if(run && !run.pausadoEm && document.visibilityState==='visible') pedirWakeLock(); });

/* a tela do treino, para começar ou para retomar (js/andamento.js) */
function montarTelaTreino(tc){
  prepararTelaTreino(!!run.escada);
  document.getElementById('t-titulo').textContent = tc.escada ? `Escada · ${tc.duracao_min} min` : tc.variacao || tc.plano ? tc.nome : `HIT ${tc.duracao_min} min · Nível ${tc.nivel}`;
  document.getElementById('t-bars').innerHTML = barrasPerfil(run.segs, () => .35);
  document.getElementById('som-btn').innerHTML = som ? ICO_SOM_ON : ICO_SOM_OFF;
  document.getElementById('s-treino').classList.remove('paused');
  document.getElementById('t-pausa').innerHTML = ICO_PAUSA;
  dicaTreino();
  pintarEtapa(run.segs[0], 0, run.segs.length);
  document.getElementById('t-cont-vel').textContent = 'Comece em ' + (run.escada ? 'velocidade ' + run.segs[0].vel : fmtVel(run.segs[0].vel)) + (run.segs[0].inc != null ? `, inclinação ${fmtNum(run.segs[0].inc)}%` : '');
  document.getElementById('t-contagem').style.display = decorrido() < 0 ? 'flex' : 'none';
}
async function iniciar(){
  if(run){ go('treino'); toast('Este treino ainda está em andamento. Encerre no ✕ para começar outro.', 5000); return; }
  const tc = treinoAtual(); if(!tc || !situacao(tc).ok) return;
  const t = { nome:tc.nome, segs:segsDe(tc).map(s => ({ ...s, previsto:s.vel })) };
  run = { segs:t.segs, total:t.segs.reduce((a,s)=>a+s.dur,0), inicio:Date.now()+CONTAGEM*1000, pausadoEm:null, acumuladoPausa:0, idx:-1, avisado:-1, contAvisado:null };
  run.escada = !!tc.escada; run.id = atual; treinoFim = null;
  run.nome = t.nome; run.orig = segsDe(treinoPorId(atual));   // para saber, no fim, se o treino foi alterado
  montarTelaTreino(tc); guardarAndamento();
  go('treino');
  desbloquearAudio();
  pedirWakeLock();
  tocadas = new Set(); embaralhoDesligado = false; ultimaFaixa = null; faixa = null;
  if(modo()==='bpm') carregarMusicas();
  falar('Prepare-se. O treino começa em ' + CONTAGEM + ' segundos.');
  await prepararDispositivo();
  if(!run) return;
  run.tick = setInterval(bater, 250);
  bater();
}

const CONTAGEM = 10; // segundos de contagem regressiva antes do treino
function pularContagem(){
  if(!run || decorrido() >= 0) return;
  run.inicio = Date.now() - run.acumuladoPausa; // zera a contagem: o treino começa agora
  guardarAndamento();
  atualizar();
}
function decorrido(){
  const agora = run.pausadoEm ?? Date.now();
  return (agora - run.inicio - run.acumuladoPausa)/1000;
}

function atualizar(){
  if(!run) return;
  const el = decorrido();
  const cont = document.getElementById('t-contagem');
  if(el < 0){
    const falta = -el, n = Math.ceil(falta);
    document.getElementById('t-cont-num').textContent = n;
    if(n <= 3 && run.contAvisado !== n){ run.contAvisado = n; bip(660, .15); }
    // começa a primeira música já calculando para o ponto marcado cair no "valendo"
    const lead = modo()==='bpm' ? Math.max(3000, prerollMs()) : 3000;
    if(falta*1000 <= lead && run.antecipado !== 0){ run.antecipado = 0; tocarNivel(run.segs[0].nivel, Math.round(falta*1000)); }
    return;
  }
  if(cont.style.display !== 'none'){ cont.style.display = 'none'; bip(988, .35); falar('Valendo!'); }
  if(!run.zap){ run.zap = true; avisarInicio('aerobico', 'aerobico-' + Math.round(run.inicio), document.getElementById('t-titulo').textContent, Date.now() - el * 1000); }
  if(el >= run.total){ fim(); return; }
  let ac = 0, idx = 0;
  for(; idx<run.segs.length; idx++){ if(el < ac + run.segs[idx].dur) break; ac += run.segs[idx].dur; }
  const s = run.segs[idx], noSeg = el - ac, resta = s.dur - noSeg;

  if(idx !== run.idx){
    const anterior = run.idx >= 0 ? run.segs[run.idx] : null;
    run.idx = idx;
    if(idx>0) bip(880, .25);
    if(run.escada && idx>0) falar(`Agora, ${s.vel}.`);
    // se a troca já foi feita (ou adiada) na antecipação, não troca de novo
    if((!anterior || grupo(anterior.nivel) !== grupo(s.nivel)) && run.antecipado !== idx) tocarNivel(s.nivel);
    pintarEtapa(s, idx, run.segs.length);
    document.querySelectorAll('#t-bars i').forEach((b,i)=>{ b.style.opacity = i <= idx ? 1 : .35; });
  }
  const proxSeg = run.segs[idx+1];
  const antecedencia = modo()==='bpm' ? Math.max(3000, prerollMs()) : 3000;
  // Aviso e contagem começam no mesmo instante em que a música do próximo trecho entra
  // (a antecedência da troca de faixa) e terminam na mudança de velocidade.
  const proxEl = document.getElementById('t-prox');
  const avisar = proxSeg && resta*1000 <= (run.escada ? Math.max(antecedencia, ESCADA_AVISO) : antecedencia);
  document.getElementById('t-band').classList.toggle('troca', !!(avisar && run.escada && !run.pausadoEm));
  if(avisar){
    const rs = Math.ceil(resta);
    if(run.avisoIdx !== idx){
      run.avisoIdx = idx;
      if(run.escada) falar(`Prepare: ${nomeE(proxSeg)}, velocidade ${proxSeg.vel}`);
      else falar('Próxima: ' + falaVel(proxSeg.vel) + ', ' + (proxSeg.inc != null && proxSeg.inc !== s.inc ? `inclinação ${fmtNum(proxSeg.inc)} por cento` : proxSeg.rot || NIVEIS[proxSeg.nivel]));
    }
    if(rs >= 1 && (!run.escada || rs <= 3) && run.avisado !== idx*100+rs){
      run.avisado = idx*100+rs;
      // enquanto a voz fala, não bipa por cima
      if(!(window.speechSynthesis && speechSynthesis.speaking)) bip(660, .12);
    }
    cartaoProxima(proxSeg, rs);
  } else if(run.cartao !== idx){ run.cartao = idx; cartaoProxima(proxSeg, null); }
  // Antecipação: perto da mudança de esforço, começa a música do próximo nível
  // de modo que o trecho marcado entre junto com a nova velocidade.
  if(proxSeg && grupo(proxSeg.nivel) !== grupo(s.nivel) && resta*1000 <= antecedencia && run.antecipado !== idx+1){
    run.antecipado = idx+1;
    const mudaEm = Date.now() + resta*1000;
    const terminaLogo = faixa && faixa.fimPrevisto <= mudaEm + 15000;
    // Se a música atual acaba até 15 s depois da mudança, deixa terminar: a troca acontece no fim dela.
    if(!terminaLogo) tocarNivel(proxSeg.nivel, Math.round(resta*1000));
    else run.adiado = true;
  }
  {
    const antecipou = proxSeg && run.antecipado === idx+1;
    run.esforcoEsperado = antecipou ? proxSeg.nivel : s.nivel;
  }
  if(modo()==='bpm' && faixa && Date.now() >= faixa.fimPrevisto + 3000){
    // o app ficou parado (tela apagada, outro app) e o Spotify já seguiu para a próxima: confere antes de mexer
    faixa = null; run.conferirFim = true; ultimaChecagem = 0;
  } else if(modo()==='bpm' && faixa && Date.now() >= faixa.fimPrevisto - 700){
    faixa = null;
    tocarNivel(proxSeg && run.antecipado === idx+1 ? proxSeg.nivel : s.nivel);
  }
  vigiarFaixa();
  document.getElementById('t-tempo').textContent = mmss(resta).replace(/^0(\d):/, '$1:');
  const pct = Math.min(100, noSeg/s.dur*100);
  document.getElementById('ring-prog').style.width = pct + '%';
  document.getElementById('t-prog').setAttribute('aria-valuenow', Math.round(pct));
  document.getElementById('t-marca').style.left = `calc(${(el/run.total*100).toFixed(2)}% - 1px)`;
  const km = calcularResumo(run, el).km;
  document.getElementById('t-total').innerHTML = `<span><b style="color:var(--ink)">${mmss(el)}</b> de ${mmss(run.total)}</span>${run.escada ? `<span><b style="color:var(--ink)">${run.segs.length/2 - blocoE(idx)}</b> ${run.segs.length/2 - blocoE(idx) === 1 ? 'bloco' : 'blocos'} depois deste</span>` : `<span><b style="color:var(--ink)">${km.toFixed(2).replace('.', ',')} km</b> percorridos</span>`}`;
}

/* faixa colorida do esforço atual */
function pintarEtapa(s, idx, total){
  document.getElementById('t-band').style.background = FILL[s.nivel];
  const tv = document.getElementById('t-vel'); tv.textContent = fmtNum(velMax(s.vel));
  tv.style.fontSize = tv.textContent.length > 3 ? 'min(150px, 34vw)' : '150px';   // 12,5 em tela estreita
  document.getElementById('t-previsto').textContent = s.previsto != null && s.previsto !== s.vel ? 'previsto ' + fmtNum(s.previsto) : '';
  document.getElementById('t-inc').textContent = s.inc != null ? `inclinação ${fmtNum(s.inc)}%` : '';
  document.getElementById('t-pill').textContent = `${s.rot || NIVEIS[s.nivel]} · etapa ${idx+1} de ${total}`;
  if(run && run.escada) pintarEscada(s, idx, total);
}
/* cartão "A seguir": contagem no círculo durante a antecedência da troca */
function cartaoProxima(p, rs){
  const el = document.getElementById('t-prox');
  if(!p){ el.innerHTML = `<span style="flex:1;font-size:15px;font-weight:600">Última etapa: segure até o fim!</span>`; return; }
  const circ = rs != null
    ? `<span class="cond" style="width:52px;height:52px;flex:none;border-radius:26px;border:3px solid ${FILL[p.nivel]};display:grid;place-items:center;font-weight:800;font-size:28px">${rs}</span>`
    : `<span style="width:52px;height:52px;flex:none;border-radius:26px;border:3px solid #3A3E47;display:grid;place-items:center"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span>`;
  el.innerHTML = `${circ}<span style="flex:1;display:flex;flex-direction:column;align-items:flex-start;gap:6px;font-size:14px;line-height:1.35">
      <span>A seguir <b style="font-size:17px">${fmtVel(p.vel)}${p.inc != null ? ` · ${fmtNum(p.inc)}%` : ''}</b></span>
      <span style="display:flex;align-items:center;gap:8px;color:#C9CCD3"><span class="chip-esf" style="background:${FILL[p.nivel]}">${p.rot ? esc(p.rot) : NIVEIS[p.nivel]}</span>${p.dur % 60 === 0 ? (p.dur/60) + (p.dur === 60 ? ' minuto' : ' minutos') : mmss(p.dur)}</span></span>`;
}
/* pula para outra música do mesmo ritmo */
function pularMusica(){ if(run && run.idx >= 0) tocarNivel(run.esforcoEsperado || run.segs[run.idx].nivel); }

function togglePausa(){
  if(!run) return;
  const tela = document.getElementById('s-treino');
  if(run.pausadoEm){
    run.acumuladoPausa += Date.now() - run.pausadoEm; run.pausadoEm = null;
    if(faixa && faixa.restante != null){ faixa.fimPrevisto = Date.now() + faixa.restante; faixa.restante = null; }
    tela.classList.remove('paused'); dicaTreino();
    document.getElementById('t-pausa').innerHTML = ICO_PAUSA; document.getElementById('t-pausa').setAttribute('aria-label', 'Pausar treino');
    spotify('/me/player/play'+devQ(), {method:'PUT'}).catch(()=>{});
    pedirWakeLock();
  } else {
    run.pausadoEm = Date.now();
    if(faixa){ faixa.restante = faixa.fimPrevisto - Date.now(); faixa.fimPrevisto = Infinity; }
    tela.classList.add('paused'); dicaTreino();
    document.getElementById('t-pausa').innerHTML = ICO_PLAY; document.getElementById('t-pausa').setAttribute('aria-label', 'Continuar treino');
    spotify('/me/player/pause'+devQ(), {method:'PUT'}).catch(()=>{});
  }
  guardarAndamento();
}

/* Distância = soma de (velocidade da etapa × tempo feito nela). Pausas e contagem não contam. */
function calcularResumo(r, el){
  const feito = Math.max(0, Math.min(el, r.total));
  let ac = 0, km = 0, maxima = 0;
  const porEsforco = {};
  for(const s of r.segs){
    const t = Math.max(0, Math.min(s.dur, feito - ac));
    for(const x of trechosDe(s, t)){ km += x.vel * x.t / 3600; if(x.t >= 5 || x.t === t) maxima = Math.max(maxima, x.vel); }   // toque corrigido em seguida não conta como máxima
    porEsforco[s.nivel] = (porEsforco[s.nivel] || 0) + t;
    ac += s.dur;
  }
  const feitos = r.segs.filter((s, i) => r.segs.slice(0, i).reduce((a, x) => a + x.dur, 0) < feito);
  return { tempo: feito, km, media: feito > 0 ? km / (feito/3600) : 0, porEsforco, completo: feito >= r.total, maxima, etapasFeitas: feitos.length };
}
function mostrarResumo(res, segs, nome, orig){
  if(atual === 'escada'){ mostrarFimEscada(res, segs); return; }
  const tela = document.getElementById('t-resumo');
  const tc = treinoPorId(atual);
  document.getElementById('rs-titulo').textContent = res.completo ? 'Treino concluído' : 'Treino encerrado';
  document.getElementById('rs-sub').textContent = tc ? `${tc.plano ? `${ondeTreino(tc)} · ${tc.nome}` : tc.variacao ? tc.nome : `HIT ${tc.duracao_min} min · Nível ${tc.nivel} · ${nivelInfo(tc.nivel).nome}`}${fecharLidas('esteira')}` : '';
  document.getElementById('rs-km').textContent = res.km.toFixed(2).replace('.', ',');
  document.getElementById('rs-media').textContent = res.media.toFixed(1).replace('.', ',');
  document.getElementById('rs-max').textContent = fmtNum(res.maxima);
  document.getElementById('rs-tempo').textContent = mmss(res.tempo);
  const usados = ORDEM_ESF.filter(k => res.porEsforco[k] > 0);
  document.getElementById('rs-barra').innerHTML = usados.map(k => `<span style="flex:${res.porEsforco[k]} 1 0;background:${FILL[k]}"></span>`).join('');
  document.getElementById('rs-esforco').innerHTML = usados.map(k => `<span style="display:flex;align-items:center;gap:8px;font-size:14px"><span style="width:10px;height:10px;border-radius:3px;background:${FILL[k]};flex:none"></span><span style="flex:1;color:#C9CCD3">${NIVEIS[k]}</span><b>${mmss(res.porEsforco[k])}</b></span>`).join('');
  if(segs){
    document.getElementById('rs-perfil').innerHTML = barrasPerfil(segs, i => i < res.etapasFeitas ? 1 : .25);
    document.getElementById('rs-etapas').textContent = `${res.etapasFeitas} de ${segs.length} etapas`;
  }
  // treino alterado: pergunta se quer salvar. Partida falsa (menos de 1 min) mantém o ajuste para começar de novo
  if(res.tempo >= 60){ if(orig && !(tc && tc.plano) && mudouSegs(orig, segs)) proporSalvar(segs, orig); teste = null; }
  if(!(tc && tc.plano)) pintarSalvar();
  if(res.tempo >= 60 && nome){
    // entra nas calorias do dia na hora, mesmo sem conexão; o envio ao banco é feito em seguida (js/gasto.js)
    const corrida = anotarCorrida({ treino_id: tc && tc.plano ? null : tc && tc.base || atual, fim: new Date().toISOString(), tempo_s: Math.round(res.tempo), km: Math.round(res.km * 100) / 100, completo: res.completo });
    if(tc && tc.plano) marcarFeito(tc, { s: Math.round(res.tempo), km: Math.round(res.km * 100) / 100, completo: res.completo, corrida });
    const d = new Date();
    store.set('ultimo', { nome, km: res.km.toFixed(2).replace('.', ','), media: res.media.toFixed(1).replace('.', ','), data: d.toLocaleDateString('pt-BR', { day:'2-digit', month:'2-digit' }) });
  }
  if(tc && tc.plano) pintarFimPlano(tc);
  tela.style.display = 'flex';
}
function fecharResumo(){ document.getElementById('t-resumo').style.display = 'none';
  if(String(atual).startsWith('plano:')){ document.getElementById('rs-salvar').innerHTML = ''; planoSemana = null; go('plano'); return; }   // o ajuste ainda não salvo de um treino HIT fica
  store.del('esteira_teste'); document.getElementById('rs-salvar').innerHTML = ''; abrir(atual); }

function parar(perguntar){
  if(!run){ go('home'); return; }
  if(perguntar && !confirm('Encerrar o treino?')) return;
  const el = decorrido();
  const res = el > 0 ? calcularResumo(run, el) : null;
  const segs = run.segs, nome = run.nome, orig = run.orig;
  clearInterval(run.tick); encerrarAndamento(run.id); run = null; faixa = null;
  document.getElementById('t-contagem').style.display = 'none';
  try{ wakeLock && wakeLock.release(); }catch(e){}
  spotify('/me/player/pause'+devQ(), {method:'PUT'}).catch(()=>{});
  if(res && res.tempo >= 1) mostrarResumo(res, segs, nome, orig); else if(atual === 'escada') go('escada'); else abrir(atual);
}
function fim(){
  const res = calcularResumo(run, run.total);
  bip(988,.5);
  falar(run.escada ? falaEscada(res) : `Treino concluído. Você percorreu ${res.km.toFixed(2).replace('.', ',')} quilômetros, com média de ${res.media.toFixed(1).replace('.', ',')} quilômetros por hora. Parabéns!`);
  const segs = run.segs, nome = run.nome, orig = run.orig;
  clearInterval(run.tick); encerrarAndamento(run.id); run = null; faixa = null;
  mostrarResumo(res, segs, nome, orig);
  try{ wakeLock && wakeLock.release(); }catch(e){}
  document.getElementById('t-tempo').textContent = '0:00';
  spotify('/me/player/pause'+devQ(), {method:'PUT'}).catch(()=>{});
}

/* ---------- som ---------- */
let actx = null;
function desbloquearAudio(){ try{ actx = actx || new (window.AudioContext||window.webkitAudioContext)(); actx.resume(); }catch(e){} }
function bip(freq, dur){
  if(!som || !actx) return;
  try{ const o=actx.createOscillator(), g=actx.createGain(); o.frequency.value=freq; o.connect(g); g.connect(actx.destination);
    g.gain.setValueAtTime(.25, actx.currentTime); g.gain.exponentialRampToValueAtTime(.001, actx.currentTime+dur); o.start(); o.stop(actx.currentTime+dur); }catch(e){}
}
function falar(txt){
  if(!som || !store.get('voz', true) || !('speechSynthesis' in window)) return;
  try{ const u = new SpeechSynthesisUtterance(txt); u.lang='pt-BR'; u.rate=1.05; speechSynthesis.cancel(); speechSynthesis.speak(u); }catch(e){}
}
function toggleSom(){
  som = !som; store.set('som', som);
  const b = document.getElementById('som-btn');
  b.innerHTML = som ? ICO_SOM_ON : ICO_SOM_OFF; b.setAttribute('aria-label', som ? 'Sons ligados' : 'Sons desligados');
}
