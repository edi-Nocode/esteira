/* Ritmo · Leitura: páginas de livro fotografadas, leitor com fonte ajustável e painel do treino */

/* ---------- dados ---------- */
let L = store.get('leit_lista', null);      // { livros, trechos }: cópia local da lista
let LT = null;                              // trecho aberto no leitor
let lrCol = 0, lrCols = 1, lrOrdem = 1;     // tela atual dentro da página, total de telas, página
let lrAncora = 0;                           // primeira letra visível: mantém o lugar quando a fonte muda
let lrVoltar = 'leitura', lrRelogio = null, lrDockSig = null, lrFolhaTipo = null;
let fotosNovas = [], envioL = null, leitPollT = null, leitPollN = 0;

const LEIT_FONTES = { sans: ['Sem serifa', '"Source Sans 3", Inter, -apple-system, sans-serif'], serif: ['Com serifa', 'Literata, Georgia, "Times New Roman", serif'] };
const LEIT_TEMAS = { claro: ['Claro', '#F3F0EA', '#16181D'], sepia: ['Sépia', '#EFE0C6', '#3B2A1A'], escuro: ['Escuro', '#16181D', '#D9D6CF'] };
const FONTE_MIN = 16, FONTE_MAX = 44;
const prefsL = () => ({ fonte: 22, familia: 'sans', linha: 1.6, margem: 24, tema: 'escuro', ...(store.get('leit_prefs', {}) || {}) });
const trechoL = id => (L && L.trechos || []).find(t => t.id === id);
const nomeTrecho = t => t.titulo || (t.pagina_inicio ? `Páginas ${t.pagina_inicio}${t.pagina_fim > t.pagina_inicio ? ' a ' + t.pagina_fim : ''}` : 'Trecho');
const icoL = (d, t = 20) => `<svg width="${t}" height="${t}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICO_LIVRO = '<path d="M12 6.5C10 5 7 4.5 3 4.5v14c4 0 7 .5 9 2 2-1.5 5-2 9-2v-14c-4 0-7 .5-9 2zM12 6.5v14"/>';
const uuidL = () => crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (+c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> +c / 4).toString(16));

/* Gravações da leitura: fila própria, para nunca segurar as séries do treino na fila principal.
   Uma gravação nova com a mesma chave substitui a anterior (só a última posição importa). */
function leitGravar(secao, dados, chave){
  const f = (store.get('leit_fila', []) || []).filter(i => i.k !== chave);
  f.push({ k: chave, dados: { secao, ...dados } }); store.set('leit_fila', f);
  return leitEnviar();
}
let leitEnviando = null;
function leitEnviar(){
  return leitEnviando = leitEnviando || (async () => {
    await null;  // garante que o 'finally' rode depois da atribuição, mesmo com a fila vazia
    try{
      for(let i; (i = (store.get('leit_fila', []) || [])[0]);){
        try{ await n8n('leit-salvar', { method: 'POST', body: JSON.stringify(i.dados) }); }
        catch(e){ if(e instanceof SemConexao) return false; if(i.dados.secao !== 'posicao') toast('Não salvou a leitura: ' + e.message, 5000); }
        // tira só o que foi enviado: pode ter entrado uma versão mais nova enquanto isso
        store.set('leit_fila', (store.get('leit_fila', []) || []).filter(x => JSON.stringify(x) !== JSON.stringify(i)));
      }
      return true;
    }finally{ leitEnviando = null; }
  })();
}
const leitPendente = id => (store.get('leit_fila', []) || []).some(i => i.dados.id === id && i.dados.secao !== 'posicao');

async function carregarLeitura(avisar){
  const st = () => document.getElementById('l-status');
  if(!store.get('n8n_chave', '')){ if(avisar) toast('Digite a chave de acesso em Configurações.'); return; }
  if(avisar && st()) st().textContent = 'carregando…';
  await leitEnviar();
  try{
    const d = await n8n('leit-dados');
    if(!d || !Array.isArray(d.trechos)) throw new Error('resposta inesperada do n8n');
    d.trechos.forEach(t => { const v = trechoL(t.id); if(v && leitPendente(t.id)) t.concluido_em = v.concluido_em; });
    L = d; store.set('leit_lista', L);
    if(naTela('leitura')) renderLeitura();
    if(avisar && st()) st().textContent = 'Atualizado.';
    // deixa os trechos no aparelho: virar página não depende do Wi-Fi da academia
    for(const t of L.trechos.filter(t => !t.concluido_em && t.prontas).slice(0, 4)){
      const g = store.get('leit_t_' + t.id, null);
      if(!g || g.atualizado_em !== t.atualizado_em) await baixarTrecho(t.id).catch(() => {});
    }
    atualizarAberto();
    acompanharTranscricao();
  }catch(e){
    if(avisar && st()) st().textContent = e instanceof SemConexao ? (L ? 'Sem conexão: usando o que está no aparelho.' : 'Sem conexão com o banco. Confira se o fluxo de leitura está ativo no n8n.') : e.message;
  }
}
const naTela = s => document.getElementById('s-' + s).classList.contains('on');
async function baixarTrecho(id){
  if(leitPendente(id)) return store.get('leit_t_' + id, null);
  const t = await n8n('leit-trecho?id=' + id);
  if(!t || !Array.isArray(t.paginas)) throw new Error('resposta inesperada do n8n');
  store.set('leit_t_' + id, t); return t;
}
/* Enquanto houver página sendo transcrita, consulta de novo a cada 3 s (depois mais espaçado) */
function acompanharTranscricao(){
  clearTimeout(leitPollT);
  if(!(L && L.trechos.some(t => t.pendentes > 0))){ leitPollN = 0; return; }
  leitPollT = setTimeout(() => {
    if(document.visibilityState !== 'visible' || !(naTela('leitura') || naTela('leitor'))){ acompanharTranscricao(); return; }
    leitPollN++; carregarLeitura(false).finally(acompanharTranscricao);
  }, leitPollN < 40 ? 3000 : 15000);
}
/* A página aberta acabou de ser transcrita: mostra sem perder o lugar */
function atualizarAberto(){
  if(!LT || !naTela('leitor')) return;
  const g = store.get('leit_t_' + LT.id, null); if(!g || g.atualizado_em === LT.atualizado_em) return;
  const antes = JSON.stringify(pagL(lrOrdem)); LT = g;
  if(JSON.stringify(pagL(lrOrdem)) !== antes) mostrarPagina(lrOrdem, { car: lrAncora }); else renderPe();
}

/* ---------- aba Leitura ---------- */
function htmlBarraL(t){
  const p = Math.round(Math.min(posicaoDe(t).ordem - 1, t.total) / t.total * 100);
  return `<span class="l-barra" role="img" aria-label="${p}% lido"><i style="width:${Math.max(p, 2)}%"></i></span>`;
}
function posicaoDe(t){
  const p = (store.get('leit_pos', {}) || {})[t.id];
  return p && (!t.lido_em || new Date(p.em) >= new Date(t.lido_em)) ? p : { ordem: t.ordem || 1, car: t.caractere || 0 };
}
const abertosL = () => (L && L.trechos || []).filter(t => !t.concluido_em);
function atualL(){
  const ult = store.get('leit_ultimo', null), a = abertosL().filter(t => t.prontas > 0);
  return a.find(t => t.id === ult) || a[0] || null;
}
function renderLeitura(){
  document.getElementById('l-nav').innerHTML = navInferior('leitura');
  const c = document.getElementById('l-conteudo'), atualT = atualL(), abertos = abertosL().filter(t => t !== atualT), feitos = (L && L.trechos || []).filter(t => t.concluido_em);
  let h = '';
  if(envioL) h += `<section class="card" style="gap:8px"><b style="font-size:15px">${envioL.falhas.length && !envioL.ativo ? `${envioL.falhas.length} foto(s) não foram enviadas` : `Enviando foto ${Math.min(envioL.feitas + 1, envioL.total)} de ${envioL.total}`}</b>
      <span class="l-barra" style="height:8px"><i style="width:${Math.round(envioL.feitas / envioL.total * 100)}%"></i></span>
      ${envioL.ativo ? '<span class="small muted">Deixe o Ritmo aberto até terminar o envio.</span>' : `<button class="btn escuro" onclick="enviarFotos()">Tentar de novo</button>`}</section>`;
  if(atualT){
    const p = posicaoDe(atualT);
    h += `<section class="card" style="background:var(--ink);color:#fff;gap:12px"><span class="small" style="color:#C9CCD3">Continuar lendo</span>
      <div><b class="cond" style="font-size:30px;line-height:1.05;display:block">${esc(atualT.livro)}</b><span class="small" style="color:#C9CCD3">${esc(nomeTrecho(atualT))}${atualT.autores ? ' · ' + esc(atualT.autores) : ''}</span></div>
      ${htmlBarraL(atualT)}
      <div class="row" style="justify-content:space-between"><span class="small" style="color:#C9CCD3">Página ${Math.min(p.ordem, atualT.total)} de ${atualT.total}${situacaoL(atualT) ? ' · ' + situacaoL(atualT) : ''}</span></div>
      <button class="btn-main" style="width:100%;margin:0" onclick="abrirLeitor('${atualT.id}')">Continuar lendo</button></section>`;
  }
  if(abertos.length) h += `<h2>Outros trechos</h2>` + abertos.map(linhaTrecho).join('');
  if(!abertosL().length && !envioL) h += `<section class="card" style="gap:12px"><span class="l-ico-g">${icoL(ICO_LIVRO, 26)}</span><b style="font-size:17px">Leia no descanso entre as séries</b><p class="muted small" style="margin:0;line-height:1.5">Fotografe as páginas do livro antes do treino. O texto é transcrito e aparece aqui com o tamanho de letra que você escolher, junto do exercício, da série e do cronômetro.</p></section>`;
  h += `<button class="btn${atualT ? '' : ' escuro'}" style="min-height:52px" onclick="novoTrechoL()">+ Fotografar páginas</button>`;
  if(feitos.length) h += `<details><summary>Concluídos (${feitos.length})</summary><div style="display:flex;flex-direction:column;gap:8px;margin-top:6px">${feitos.map(linhaTrecho).join('')}</div></details>`;
  h += `<div class="row" style="flex-wrap:wrap"><button class="btn" onclick="carregarLeitura(true)">↻ Atualizar do banco</button><span class="small muted" id="l-status"></span></div>`;
  c.innerHTML = h;
}
function situacaoL(t){
  if(t.pendentes) return `transcrevendo ${Math.min(t.prontas + t.erros + 1, t.total)} de ${t.total}`;
  return t.erros ? `${t.erros} sem texto` : '';
}
function linhaTrecho(t){
  const p = posicaoDe(t);
  return `<button class="lista-link" onclick="abrirLeitor('${t.id}')"><span class="l-ico" style="flex:none">${icoL(ICO_LIVRO)}</span><span style="min-width:0"><b>${esc(t.livro)}</b><span class="small muted">${esc(nomeTrecho(t))} · ${situacaoL(t) || (t.concluido_em ? `${t.total} página(s)` : `página ${Math.min(p.ordem, t.total)} de ${t.total}`)}</span></span>${icoL('<path d="M9 6l6 6-6 6"/>', 18)}</button>`;
}
/* cartão nas telas iniciais do treino */
function htmlContinuarLendo(){
  const t = atualL(); if(!t) return '';
  return `<button class="lista-link" onclick="abrirLeitor('${t.id}')"><span class="l-ico" style="flex:none">${icoL(ICO_LIVRO)}</span><span style="min-width:0"><b>Continuar lendo</b><span class="small muted">${esc(t.livro)} · página ${Math.min(posicaoDe(t).ordem, t.total)} de ${t.total}</span></span>${icoL('<path d="M9 6l6 6-6 6"/>', 18)}</button>`;
}
/* botão de livro durante o treino */
function lerAgora(){ const t = atualL(); if(t) abrirLeitor(t.id); else { toast(run ? 'Nenhum trecho para ler ainda. O treino continua: toque na faixa de cima para voltar.' : 'Nenhum trecho pronto. Fotografe algumas páginas primeiro.', 5000); irAba('leitura'); } }

/* ---------- enviar fotos ---------- */
function novoTrechoL(){
  if(envioL && envioL.ativo){ toast('Espere o envio atual terminar.'); return; }
  fotosNovas = []; go('lenviar');
  const ult = L && L.trechos[0];
  document.getElementById('le-livro').value = ult ? ult.livro : '';
  document.getElementById('le-autores').value = ult ? ult.autores || '' : '';
  document.getElementById('le-titulo').value = '';
  document.getElementById('le-livros').innerHTML = (L && L.livros || []).map(l => `<option value="${esc(l.titulo)}">`).join('');
  renderFotosNovas();
}
/* reduz para 1600 px no lado maior, JPEG 80% (cerca de 300 KB) */
function reduzirFoto(arq){
  return new Promise((ok, falha) => {
    const u = URL.createObjectURL(arq), im = new Image();
    im.onload = () => {
      const k = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
      c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
      ok(c.toDataURL('image/jpeg', .8));
    };
    im.onerror = () => { URL.revokeObjectURL(u); falha(new Error('esta imagem não abriu')); };
    im.src = u;
  });
}
async function escolherFotos(inp){
  const arqs = [...inp.files]; inp.value = '';
  const st = document.getElementById('le-status');
  if(fotosNovas.length + arqs.length > 30) toast('Até 30 fotos por trecho. As que passaram ficaram de fora.');
  for(const a of arqs.slice(0, 30 - fotosNovas.length)){
    st.textContent = 'Preparando fotos…';
    try{ fotosNovas.push(await reduzirFoto(a)); renderFotosNovas(); }catch(e){ toast('Uma foto ficou de fora: ' + e.message); }
  }
  st.textContent = '';
}
function renderFotosNovas(){
  const n = fotosNovas.length;
  document.getElementById('le-fotos').innerHTML = fotosNovas.map((f, i) => `<div class="l-foto"><img src="${f}" alt="Página ${i + 1}"><b>${i + 1}</b>
    <div><button aria-label="Mover a página ${i + 1} para antes" ${i ? '' : 'disabled'} onclick="moverFoto(${i},-1)">←</button><button aria-label="Remover a página ${i + 1}" onclick="fotosNovas.splice(${i},1);renderFotosNovas()">✕</button><button aria-label="Mover a página ${i + 1} para depois" ${i < n - 1 ? '' : 'disabled'} onclick="moverFoto(${i},1)">→</button></div></div>`).join('');
  const b = document.getElementById('le-ir'); b.disabled = !n; b.style.opacity = n ? 1 : .5;
  b.textContent = n ? `Enviar ${n} ${n === 1 ? 'página' : 'páginas'}` : 'Escolha as fotos';
}
function moverFoto(i, d){ [fotosNovas[i], fotosNovas[i + d]] = [fotosNovas[i + d], fotosNovas[i]]; renderFotosNovas(); }
async function enviarTrechoL(){
  const livro = document.getElementById('le-livro').value.trim(), b = document.getElementById('le-ir'), st = document.getElementById('le-status');
  if(!livro){ st.innerHTML = '<span class="err">Informe o livro.</span>'; document.getElementById('le-livro').focus(); return; }
  if(!fotosNovas.length || b.disabled) return;
  b.disabled = true; st.textContent = 'Criando o trecho…';
  const id = uuidL();
  try{
    await n8n('leit-salvar', { method: 'POST', body: JSON.stringify({ secao: 'criar', id, livro, autores: document.getElementById('le-autores').value, titulo: document.getElementById('le-titulo').value, total: fotosNovas.length }) });
  }catch(e){ b.disabled = false; st.innerHTML = `<span class="err">${e instanceof SemConexao ? 'Sem conexão com o banco. As fotos continuam aqui; tente de novo.' : esc(e.message)}</span>`; return; }
  st.textContent = '';
  envioL = { id, total: fotosNovas.length, feitas: 0, falhas: fotosNovas.map((foto, i) => ({ foto, ordem: i + 1 })), ativo: false };
  fotosNovas = []; irAba('leitura'); enviarFotos();
}
/* duas fotos por vez; cada uma tenta até 3 vezes */
async function enviarFotos(){
  const e = envioL; if(!e || e.ativo) return;
  e.ativo = true; const fila = e.falhas; e.falhas = [];
  const mostra = () => { if(naTela('leitura')) renderLeitura(); };
  mostra();
  const um = async () => {
    for(let f; (f = fila.shift());){
      let ok = false;
      for(let t = 0; t < 3 && !ok; t++){
        if(t) await new Promise(r => setTimeout(r, 2000 * t));
        try{ await enviarFoto(e.id, f.ordem, f.foto); ok = true; }catch(x){ e.erro = x.message; }
      }
      if(ok) e.feitas++; else e.falhas.push(f);
      mostra();
    }
  };
  await Promise.all([um(), um()]);
  e.ativo = false;
  if(e.falhas.length) toast('Algumas fotos não foram enviadas: ' + e.erro, 6000); else envioL = null;
  mostra(); leitPollN = 0; carregarLeitura(false);
}
const enviarFoto = (id, ordem, foto) => n8n('leit-foto', { method: 'POST', timeout: 60000, body: JSON.stringify({ id, ordem, foto: foto.replace(/^data:image\/jpeg;base64,/, '') }) });

/* ---------- leitor ---------- */
async function abrirLeitor(id){
  const tela = document.querySelector('.screen.on'); lrVoltar = tela ? tela.id.slice(2) : 'leitura';
  let t = store.get('leit_t_' + id, null); const info = trechoL(id);
  if(!t || (info && info.atualizado_em !== t.atualizado_em)){
    try{ t = await baixarTrecho(id) || t; }
    catch(e){ if(!t){ toast(e instanceof SemConexao ? 'Este trecho ainda não foi baixado. Abra uma vez com internet.' : e.message, 5000); return; } }
  }
  if(!t){ toast('Ainda guardando a última alteração deste trecho. Tente de novo em instantes.'); leitEnviar(); return; }
  LT = t; store.set('leit_ultimo', id);
  if(info && info.concluido_em){ info.concluido_em = null; store.set('leit_lista', L); gravarPos(1, 0); leitGravar('reabrir', { id }, 'fim:' + id); }
  go('leitor'); aplicarPrefs();
  document.getElementById('lr-livro').textContent = t.livro; document.getElementById('lr-trecho').textContent = nomeTrecho({ ...info, ...t });
  pedirWakeLock();
  if(store.get('musc_sessao', null)){ renderSessao(); clearInterval(relogioM); relogioM = setInterval(tickSessao, 250); }
  lrDockSig = null; tickDock(); clearInterval(lrRelogio); lrRelogio = setInterval(tickDock, 250);
  const p = posicaoDe(info || t); mostrarPagina(Math.min(p.ordem, t.paginas.length), { car: p.car });
  // mede de novo quando a fonte terminar de carregar
  if(document.fonts && document.fonts.load) document.fonts.load(`22px ${prefsL().familia === 'serif' ? 'Literata' : '"Source Sans 3"'}`).then(() => { if(naTela('leitor')) repaginar(); }).catch(() => {});
}
function aoSairDoLeitor(){
  clearInterval(lrRelogio); lrRelogio = null; fecharFolha(); enviarPos(); LT = null;
  document.querySelector('meta[name=theme-color]').content = '#F3F0EA';
  if(!run && !store.get('musc_sessao', null)){ clearInterval(relogioM); try{ wakeLock && wakeLock.release(); }catch(e){} }
}
function sairDoLeitor(){
  if(run) go('treino');
  else if(store.get('musc_sessao', null) && ['mtreino', 'mex'].includes(lrVoltar)) abrirSessao();
  else go(['home', 'musc'].includes(lrVoltar) ? lrVoltar : 'leitura');
}
const pagL = o => LT.paginas.find(p => p.ordem === o);

/* Markdown simples: ## título, *itálico*, **negrito**, --- notas, *** separador, [Figura: …], [ilegível] */
function htmlTexto(txt){
  let nota = false;
  const linha = s => esc(s).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\*([^*]+)\*/g, '<i>$1</i>').replace(/\[ileg[ií]vel\]/gi, '<mark>[ilegível]</mark>');
  return String(txt).replace(/\r/g, '').replace(/^(-{3,}|\* ?\* ?\*|#{1,3} .*|\[\d+\] .*)$/gm, '\n\n$1\n\n').split(/\n\s*\n/).map(b => b.trim()).filter(Boolean).map(b => {
    if(/^\*\s?\*\s?\*$/.test(b)) return '<p class="sep">⁂</p>';
    if(/^-{3,}$/.test(b)){ nota = true; return '<hr>'; }
    if(/^#{1,3} /.test(b)) return `<h3>${linha(b.replace(/^#+ /, '').replace(/\n/g, ' '))}</h3>`;
    if(/^\[[^\]]+:[^\]]*\]$/.test(b)) return `<p class="fig">${linha(b.slice(1, -1))}</p>`;
    return `<p${nota ? ' class="nota"' : ''}>${linha(b).replace(/\n/g, '<br>')}</p>`;
  }).join('');
}
function mostrarPagina(ordem, onde = {}){
  const total = LT.paginas.length, cols = document.getElementById('lr-cols');
  lrOrdem = Math.max(1, Math.min(total + 1, ordem));
  const p = pagL(lrOrdem);
  if(!p) cols.innerHTML = `<div class="lr-aviso"><span class="l-ico-g" style="background:#2E9C8F;color:#fff">${icoL('<path d="M5 12l5 5L19 7"/>', 26)}</span><b class="cond" style="font-size:34px;line-height:1.05">Fim do trecho</b><span>${esc(LT.livro)}, ${total} ${total === 1 ? 'página' : 'páginas'}.</span><button class="lr-btn forte" onclick="concluirTrecho()">Concluí este trecho</button><button class="lr-btn" onclick="mostrarPagina(1);salvarPosicao()">Reler do início</button></div>`;
  else if(p.status === 'pronta') cols.innerHTML = (p.conferir || (p.avisos || []).length ? `<button class="lr-faixa" onclick="verFotoL()">${esc((p.avisos || [])[0] || 'Trecho com partes ilegíveis')} <u>ver foto</u></button>` : '') + `<div class="lr-txt">${htmlTexto(p.texto)}</div>`;
  else if(p.status === 'erro') cols.innerHTML = `<div class="lr-aviso"><b style="font-size:20px">Página ${lrOrdem} sem texto</b><span>${esc((p.avisos || [])[0] || (p.tem_foto ? 'A transcrição não terminou.' : 'A foto desta página não chegou.'))}</span>${p.tem_foto ? '<button class="lr-btn forte" onclick="refazerPagina()">Transcrever de novo</button><button class="lr-btn" onclick="verFotoL()">Ver foto</button>' : ''}<label class="lr-btn">Enviar outra foto<input type="file" accept="image/*" onchange="trocarFoto(this)" hidden></label></div>`;
  else cols.innerHTML = `<div class="lr-aviso"><b style="font-size:20px">Transcrevendo a página ${lrOrdem}…</b><span>O texto aparece aqui sozinho. As outras páginas já podem ser lidas.</span></div>`;
  medir();
  if(onde.fim) lrCol = lrCols - 1; else lrCol = onde.car ? colunaDaLetra(onde.car) : 0;
  lrAncora = onde.car || (lrCol ? primeiraLetra(lrCol) : 0);
  posicionar(false);
}
/* ----- divisão em telas: colunas do navegador, uma por tela ----- */
let lrPasso = 1;
function medir(){
  const area = document.getElementById('lr-area'), cols = document.getElementById('lr-cols'), w = area.clientWidth, gap = 48;
  cols.style.width = cols.style.columnWidth = w + 'px'; cols.style.columnGap = gap + 'px';
  lrPasso = w + gap; lrCols = Math.max(1, Math.round((cols.scrollWidth + gap) / lrPasso));
}
function posicionar(anima){
  const cols = document.getElementById('lr-cols'); lrCol = Math.max(0, Math.min(lrCols - 1, lrCol));
  cols.style.transition = anima ? 'transform .18s ease-out' : 'none';
  cols.style.transform = `translateX(${-lrCol * lrPasso}px)`; renderPe();
}
function nosTexto(){
  const raiz = document.querySelector('#lr-cols .lr-txt'), r = []; if(!raiz) return r;
  const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT); let ini = 0;
  while(w.nextNode()){ r.push({ n: w.currentNode, ini }); ini += w.currentNode.length; }
  r.total = ini; return r;
}
function colunaDaLetra(car, nos = nosTexto()){
  if(!nos.length) return 0;
  const x0 = document.getElementById('lr-cols').getBoundingClientRect().left, rg = document.createRange();
  for(let c = Math.max(0, Math.min(car, nos.total - 1)), k = 0; c < nos.total && k < 60; c++, k++){
    let i = nos.length - 1; while(nos[i].ini > c) i--;
    rg.setStart(nos[i].n, c - nos[i].ini); rg.setEnd(nos[i].n, c - nos[i].ini + 1);
    const q = rg.getClientRects()[0];
    if(q && q.width) return Math.max(0, Math.min(lrCols - 1, Math.floor((q.left - x0 + 1) / lrPasso)));
  }
  return lrCols - 1;
}
function primeiraLetra(col){
  const nos = nosTexto(); if(!nos.length || !col) return 0;
  let a = 0, b = nos.total - 1;
  while(a < b){ const m = (a + b) >> 1; if(colunaDaLetra(m, nos) >= col) b = m; else a = m + 1; }
  return a;
}
const areaL = document.getElementById('lr-area');
const deitadoL = () => getComputedStyle(document.querySelector('.deitado')).display !== 'none';
function repaginar(){
  if(!LT || !naTela('leitor') || !areaL.clientWidth || deitadoL()) return;      // deitado: a tela está coberta, espera voltar
  window.scrollTo(0, 0); areaL.scrollLeft = areaL.scrollTop = 0;
  medir(); lrCol = lrAncora ? colunaDaLetra(lrAncora) : 0; posicionar(false);
}
/* No iPhone o evento de giro pode chegar com a medida ainda da tela deitada, e a página voltava em branco.
   O observador avisa quando a área do texto muda de verdade; as medidas seguintes são reforço. */
let lrGiro = [];
function aoGirar(){ lrGiro.forEach(clearTimeout); lrGiro = [0, 150, 500, 1000].map(ms => setTimeout(repaginar, ms)); }
if(window.ResizeObserver) new ResizeObserver(() => repaginar()).observe(areaL);
['resize', 'orientationchange', 'pageshow'].forEach(ev => addEventListener(ev, aoGirar));
document.addEventListener('visibilitychange', () => { if(document.visibilityState === 'visible') aoGirar(); });

function virar(d){
  const alvo = lrCol + d;
  if(alvo >= 0 && alvo < lrCols){ lrCol = alvo; posicionar(true); lrAncora = primeiraLetra(lrCol); }
  else if(d > 0){ if(lrOrdem > LT.paginas.length) return; marcarLida(lrOrdem); mostrarPagina(lrOrdem + 1); }
  else { if(lrOrdem === 1) return; mostrarPagina(lrOrdem - 1, { fim: true }); }
  salvarPosicao();
}
function renderPe(){
  const total = LT.paginas.length, p = pagL(lrOrdem), fim = !p;
  document.getElementById('lr-prog').style.width = Math.min(100, ((lrOrdem - 1) + (fim ? 0 : (lrCol + 1) / lrCols)) / total * 100) + '%';
  document.getElementById('lr-pe').innerHTML = fim ? '' : `<span>${p.numero ? 'p. ' + p.numero : ''}</span><span>Página ${lrOrdem} de ${total}</span><span>${lrCols > 1 ? `${lrCol + 1}/${lrCols}` : ''}</span>`;
}
/* ----- posição ----- */
function gravarPos(ordem, car){
  const m = store.get('leit_pos', {}) || {}; m[LT.id] = { ordem, car, em: new Date().toISOString() }; store.set('leit_pos', m);
}
let lrPosT = null;
function salvarPosicao(){ gravarPos(Math.min(lrOrdem, LT.paginas.length), lrOrdem > LT.paginas.length ? 0 : lrAncora); lrPosT = lrPosT || setTimeout(enviarPos, 2000); }
function enviarPos(){
  if(!lrPosT || !LT) return; clearTimeout(lrPosT); lrPosT = null;
  const p = (store.get('leit_pos', {}) || {})[LT.id]; if(p) leitGravar('posicao', { id: LT.id, ordem: p.ordem, caractere: p.car, em: p.em }, 'pos:' + LT.id);
}
document.addEventListener('visibilitychange', () => {
  if(document.visibilityState === 'visible'){ leitEnviar(); if(naTela('leitor')) pedirWakeLock(); } else enviarPos();
});
addEventListener('online', () => leitEnviar());

/* páginas lidas neste treino */
function marcarLida(ordem){
  const ses = store.get('musc_sessao', null), origem = run ? 'esteira' : ses ? 'musculacao' : null, p = pagL(ordem);
  if(!origem || !p || p.status !== 'pronta') return;
  const k = run ? 'esteira-' + Math.round(run.inicio) : ses.cliente_id;
  let r = store.get('leit_lidas', null); if(!r || r.k !== k) r = { k, origem, p: {} };
  r.p[LT.id + ':' + ordem] = 1; store.set('leit_lidas', r);
}
function fecharLidas(origem){
  const r = store.get('leit_lidas', null); if(!r || r.origem !== origem) return '';
  store.del('leit_lidas'); const n = Object.keys(r.p).length;
  leitGravar('registro', { cliente_id: r.k, origem, paginas: n }, 'reg:' + r.k);
  return ` · ${n} ${n === 1 ? 'página lida' : 'páginas lidas'}`;
}

/* ----- toques: terço esquerdo volta, direito avança, centro não faz nada; pinça muda a letra ----- */
(function(){
  const a = document.getElementById('lr-area').parentElement, dedos = new Map(); let ini = null, pinca = null;
  const dist = () => { const [p, q] = [...dedos.values()]; return Math.hypot(p.x - q.x, p.y - q.y); };
  a.addEventListener('pointerdown', e => {
    dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if(dedos.size === 2){ pinca = dist(); ini = null; }
    else ini = e.target.closest('button,label,input') ? null : { x: e.clientX, y: e.clientY };
  });
  a.addEventListener('pointermove', e => {
    if(!dedos.has(e.pointerId)) return; dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if(pinca && dedos.size === 2){ const r = dist() / pinca; if(r > 1.14 || r < .88){ mudarPref('fonte', prefsL().fonte + (r > 1 ? 2 : -2)); pinca = dist(); } }
  });
  const solta = e => { dedos.delete(e.pointerId); if(!dedos.size) pinca = null; };
  a.addEventListener('pointercancel', e => { solta(e); ini = null; });
  a.addEventListener('pointerup', e => {
    const era = pinca; solta(e); if(!ini || era || !LT) return;
    const dx = e.clientX - ini.x, dy = e.clientY - ini.y; ini = null;
    if(Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)){ virar(dx < 0 ? 1 : -1); return; }
    if(Math.hypot(dx, dy) > 14) return;
    const r = a.getBoundingClientRect(), f = (e.clientX - r.left) / r.width;
    if(f < 1 / 3) virar(-1); else if(f > 2 / 3) virar(1);
  });
  document.addEventListener('keydown', e => {
    if(!LT || !naTela('leitor') || lrFolhaTipo) { if(e.key === 'Escape') fecharFolha(); return; }
    if(e.key === 'ArrowRight' || e.key === ' ' && e.target === document.body) virar(1); else if(e.key === 'ArrowLeft') virar(-1);
  });
})();

/* ----- aparência ----- */
function aplicarPrefs(){
  const p = prefsL(), el = document.getElementById('lr'), t = LEIT_TEMAS[p.tema];
  el.dataset.tema = p.tema;
  for(const [k, v] of [['--lr-bg', t[1]], ['--lr-txt', t[2]], ['--lr-fonte', p.fonte + 'px'], ['--lr-linha', p.linha], ['--lr-margem', p.margem + 'px'], ['--lr-familia', LEIT_FONTES[p.familia][1]]]) el.style.setProperty(k, v);
  document.querySelector('meta[name=theme-color]').content = t[1];
}
function mudarPref(k, v){
  const p = prefsL(); if(k === 'fonte') v = Math.max(FONTE_MIN, Math.min(FONTE_MAX, v));
  p[k] = v; store.set('leit_prefs', p); aplicarPrefs(); repaginar();
  if(lrFolhaTipo === 'letra'){ const o = document.getElementById('lr-tam'); o.textContent = p.fonte; document.getElementById('lr-tam-r').value = p.fonte; document.querySelectorAll('#lr-folha [data-pref]').forEach(b => b.setAttribute('aria-checked', String(String(p[b.dataset.pref]) === b.dataset.v))); }
}
function folha(tipo, titulo, html){
  lrFolhaTipo = tipo; const f = document.getElementById('lr-folha');
  f.innerHTML = `<div class="lr-fundo" onclick="fecharFolha()"></div><section class="lr-painel" role="dialog" aria-label="${titulo}"><div class="row"><b class="cond" style="flex:1;font-size:24px">${titulo}</b><button class="lr-ico" onclick="fecharFolha()" aria-label="Fechar">${icoL('<path d="M6 6l12 12M18 6L6 18"/>')}</button></div>${html}</section>`;
}
function fecharFolha(){ lrFolhaTipo = null; document.getElementById('lr-folha').innerHTML = ''; }
function abrirLetra(){
  const p = prefsL(), op = (k, v, nome, est = '') => `<button role="radio" data-pref="${k}" data-v="${v}" aria-checked="${String(p[k]) === String(v)}" style="${est}" onclick="mudarPref('${k}',${typeof v === 'number' ? v : `'${v}'`})">${nome}</button>`;
  const grupo = (nome, k, its) => `<div class="lr-op"><span>${nome}</span><div role="radiogroup" aria-label="${nome}">${its}</div></div>`;
  folha('letra', 'Letra e página', `
    <div class="lr-tam"><button onclick="mudarPref('fonte',prefsL().fonte-2)" aria-label="Diminuir a letra" style="font-size:18px">A</button><input type="range" id="lr-tam-r" min="${FONTE_MIN}" max="${FONTE_MAX}" step="2" value="${p.fonte}" aria-label="Tamanho da letra" oninput="mudarPref('fonte',+this.value)"><button onclick="mudarPref('fonte',prefsL().fonte+2)" aria-label="Aumentar a letra" style="font-size:30px">A</button><b class="cond" id="lr-tam">${p.fonte}</b></div>
    ${grupo('Tipo de letra', 'familia', Object.entries(LEIT_FONTES).map(([k, f]) => op('familia', k, f[0], `font-family:${f[1].replace(/"/g, "'")}`)).join(''))}
    ${grupo('Fundo', 'tema', Object.entries(LEIT_TEMAS).map(([k, t]) => op('tema', k, t[0], `background:${t[1]};color:${t[2]}`)).join(''))}
    ${grupo('Entrelinha', 'linha', [[1.4, 'Menor'], [1.6, 'Média'], [1.85, 'Maior']].map(([v, n]) => op('linha', v, n)).join(''))}
    ${grupo('Margem', 'margem', [[14, 'Menor'], [24, 'Média'], [38, 'Maior']].map(([v, n]) => op('margem', v, n)).join(''))}`);
}
function abrirMais(){
  const p = pagL(lrOrdem), n = LT.paginas.length;
  folha('mais', 'Página e trecho', `
    <div class="lr-pags" role="group" aria-label="Ir para a página">${LT.paginas.map(x => `<button ${x.ordem === lrOrdem ? 'aria-current="true"' : ''} class="${x.status !== 'pronta' || x.conferir ? 'conf' : ''}" onclick="fecharFolha();mostrarPagina(${x.ordem});salvarPosicao()">${x.numero || x.ordem}</button>`).join('')}</div>
    ${p && p.tem_foto ? '<button class="lr-btn" onclick="verFotoL()">Ver a foto original</button>' : ''}
    ${p && p.status === 'pronta' ? '<button class="lr-btn" onclick="corrigirTexto()">Corrigir o texto desta página</button>' : ''}
    ${p ? '<label class="lr-btn">Trocar a foto desta página<input type="file" accept="image/*" onchange="trocarFoto(this)" hidden></label>' : ''}
    <button class="lr-btn" onclick="concluirTrecho()">Marcar o trecho como concluído</button>
    <button class="lr-btn" style="color:#FF9B8A" onclick="excluirTrechoL()">Excluir trecho e fotos (${n})</button>`);
}
/* ----- foto, correção, conclusão ----- */
async function verFotoL(){
  const o = Math.min(lrOrdem, LT.paginas.length);
  folha('foto', 'Foto da página ' + o, '<p id="lr-foto-st" style="margin:0">Abrindo a foto…</p><div class="lr-foto" id="lr-foto"></div>');
  try{
    const r = await n8n(`leit-ver-foto?id=${LT.id}&ordem=${o}`), box = document.getElementById('lr-foto'); if(!box) return;
    box.innerHTML = `<img src="${esc(r.url)}" alt="Foto da página ${o}" onclick="this.classList.toggle('zoom')">`;
    document.getElementById('lr-foto-st').textContent = 'Toque na foto para ampliar e arraste para ver o resto.';
  }catch(e){ const s = document.getElementById('lr-foto-st'); if(s) s.textContent = e instanceof SemConexao ? 'A foto original precisa de internet.' : e.message; }
}
function corrigirTexto(){
  folha('texto', 'Corrigir o texto', `<textarea id="lr-edt" rows="12" aria-label="Texto da página">${esc(pagL(lrOrdem).texto)}</textarea><button class="lr-btn forte" onclick="salvarTexto()">Salvar correção</button>`);
}
function salvarTexto(){
  const txt = document.getElementById('lr-edt').value.trim(), p = pagL(lrOrdem); if(!txt){ toast('O texto da página não pode ficar vazio.'); return; }
  Object.assign(p, { texto: txt, revisado: true, conferir: false, avisos: [] }); store.set('leit_t_' + LT.id, LT);
  fecharFolha(); mostrarPagina(lrOrdem, { car: lrAncora });
  leitGravar('texto', { id: LT.id, ordem: p.ordem, texto: txt }, `txt:${LT.id}:${p.ordem}`).then(ok => toast(ok ? 'Correção salva.' : 'Sem conexão: a correção vai para o banco quando a internet voltar.'));
}
function esperarPagina(ordem){
  const p = pagL(ordem); Object.assign(p, { status: 'transcrevendo', tem_foto: true, avisos: [], conferir: false }); store.set('leit_t_' + LT.id, LT);
  const t = trechoL(LT.id); if(t) t.pendentes = Math.max(1, t.pendentes || 0);
  if(lrOrdem === ordem) mostrarPagina(ordem);
  leitPollN = 0; acompanharTranscricao();
}
async function refazerPagina(){
  const o = lrOrdem;
  try{ await n8n('leit-refazer', { method: 'POST', body: JSON.stringify({ id: LT.id, ordem: o }) }); esperarPagina(o); }catch(e){ toast('Não deu certo: ' + e.message, 5000); }
}
async function trocarFoto(inp){
  const o = lrOrdem, id = LT.id, f = inp.files[0]; if(!f) return;
  fecharFolha(); toast('Enviando a foto…');
  try{ await enviarFoto(id, o, await reduzirFoto(f)); if(LT && LT.id === id) esperarPagina(o); }catch(e){ toast('Não enviou: ' + e.message, 5000); }
}
function concluirTrecho(){
  const id = LT.id, t = trechoL(id); marcarLida(LT.paginas.length);
  if(t){ t.concluido_em = new Date().toISOString(); store.set('leit_lista', L); }
  leitGravar('concluir', { id }, 'fim:' + id); store.del('leit_t_' + id);
  toast('Trecho concluído.'); sairDoLeitor();
}
async function excluirTrechoL(){
  if(!confirm('Excluir este trecho e as fotos dele? Não dá para desfazer.')) return;
  const id = LT.id;
  try{
    await n8n('leit-excluir', { method: 'POST', body: JSON.stringify({ id }) });
    L.trechos = L.trechos.filter(t => t.id !== id); store.set('leit_lista', L); store.del('leit_t_' + id);
    store.set('leit_fila', (store.get('leit_fila', []) || []).filter(i => i.dados.id !== id)); clearTimeout(lrPosT); lrPosT = null;
    toast('Trecho excluído.'); sairDoLeitor();
  }catch(e){ toast(e instanceof SemConexao ? 'Para excluir é preciso internet.' : 'Não deu certo: ' + e.message, 5000); }
}

/* ---------- painel do treino dentro do leitor ---------- */
function estadoDock(){
  if(run) return run.idx < 0 ? { tipo: 'nada' } : { tipo: 'esteira', idx: run.idx, pausa: !!run.pausadoEm };
  const ses = store.get('musc_sessao', null); if(!ses) return { tipo: 'nada' };
  const e = ses.exs[ses.atual];
  return { tipo: ses.crono ? 'crono' : ses.descanso ? 'descanso' : ses.exs.every(x => x.feitas.length >= x.series) ? 'acabou' : 'serie', ses, e, sig: [ses.cliente_id, ses.atual, e.feitas.length, e.series, ses.repsProx, ses.cargaProx, seriesFeitas(ses), ses.crono && ses.crono.fase + ses.crono.lado].join() };
}
function tickDock(){
  const d = estadoDock(), box = document.getElementById('lr-dock'), sig = [d.tipo, d.sig, d.idx, d.pausa].join('|');
  if(sig !== lrDockSig){
    const antes = lrDockSig == null ? '' : lrDockSig.split('|')[0], h = box.offsetHeight; lrDockSig = sig;
    if(antes === 'esteira' && d.tipo === 'nada'){ go('treino'); return; }  // a corrida acabou: mostra o resumo
    box.innerHTML = d.tipo === 'nada' ? '' : d.tipo === 'esteira' ? run.escada ? htmlDockEscada(d) : htmlDockEsteira(d) : htmlDockMusc(d);
    if(antes === 'descanso' && d.tipo === 'serie' && !lrPulou){ const c = box.firstElementChild; c.classList.add('pisca'); setTimeout(() => c.classList.remove('pisca'), 6000); }
    lrPulou = false;
    if(box.offsetHeight !== h && LT && antes) repaginar();
    if(lrFolhaTipo === 'treino') abrirTreinoL();
  }
  if(d.tipo === 'descanso'){
    const x = d.ses.descanso, r = Math.max(0, Math.ceil((x.fim - Date.now()) / 1000));
    document.getElementById('ld-resta').textContent = mmss(r).replace(/^0(\d):/, '$1:');
    document.getElementById('ld-barra').style.width = Math.min(100, (1 - r / x.total) * 100) + '%';
  }else if(d.tipo === 'crono'){
    document.getElementById('ld-resta').textContent = mmss(cronoResta(d.ses.crono)).replace(/^0(\d):/, '$1:');
    document.getElementById('ld-barra').style.width = cronoPct(d.ses.crono) + '%';
  }else if(d.tipo === 'esteira'){
    const el = decorrido(); let ac = 0; for(let i = 0; i < run.idx; i++) ac += run.segs[i].dur;
    const s = run.segs[run.idx], r = s.dur - (el - ac);
    document.getElementById('ld-resta').textContent = mmss(r).replace(/^0(\d):/, '$1:');
    document.getElementById('ld-barra').style.width = Math.min(100, (1 - r / s.dur) * 100) + '%';
    document.getElementById('ld-km').textContent = run.escada ? `Bloco ${blocoE(run.idx)} de ${run.segs.length / 2}` : `${mmss(el)} · ${fmtNum(Math.round(calcularResumo(run, el).km * 100) / 100, 2)} km`;
    box.firstElementChild.classList.toggle('pisca', r <= (run.escada ? ESCADA_AVISO / 1000 : 5) && !!run.segs[run.idx + 1]);
  }
}
let lrPulou = false;
function htmlDockMusc(d){
  const { ses, e } = d, ex = exDe(e.exercicio_id), g = grupoDe(ex.grupo), n = e.feitas.length, tempo = ehTempo(e);
  const topo = (sub) => `<button class="ld-topo" onclick="abrirTreinoL()" aria-label="Abrir o treino: ${esc(ex.nome)}"><i style="background:${g[1]}"></i><span><b>${esc(ex.nome)}</b><small>${sub}</small></span>${icoL('<path d="M6 15l6-6 6 6"/>')}</button>`;
  const pontos = `<div class="ld-series" aria-hidden="true">${Array.from({ length: e.series }, (_, k) => `<i class="${k < n ? 'ok' : k === n ? 'agora' : ''}"></i>`).join('')}</div>`;
  const serie = `Série ${Math.min(n + 1, e.series)} de ${e.series} · ${tempo ? textoFeita(e, ses.repsProx, ses.cargaProx) : ses.cargaProx == null ? ses.repsProx + ' repetições' : `${ses.repsProx} × ${kg(ses.cargaProx)}`}`;
  if(d.tipo === 'acabou') return `<div class="ld">${topo(`${seriesFeitas(ses)} séries feitas`)}${pontos}<div class="ld-acoes"><span style="flex:1;font-weight:600">Treino completo</span><button class="amb" onclick="finalizarTreinoM()">Finalizar treino</button></div></div>`;
  if(d.tipo === 'crono') return `<div class="ld">${topo(serie)}<div class="ld-series"><span class="ld-trilho"><i id="ld-barra"></i></span></div>
    <div class="ld-acoes" role="timer" aria-label="Cronômetro da série"><span class="ld-desc"><small>${cronoNome(ses.crono)}</small><b class="cond" id="ld-resta"></b></span><button onclick="avancarCrono();tickDock()">${ses.crono.fase === 'vale' ? 'Parar' : 'Começar já'}</button></div></div>`;
  if(d.tipo === 'descanso') return `<div class="ld">${topo((n ? '' : 'A seguir · ') + serie)}<div class="ld-series"><span class="ld-trilho"><i id="ld-barra"></i></span></div>
    <div class="ld-acoes" role="timer" aria-label="Descanso"><span class="ld-desc"><small>Descanso</small><b class="cond" id="ld-resta"></b></span><button onclick="maisDescanso(15)">+15 s</button><button onclick="lrPulou=true;pularDescanso();tickDock()">Pular</button></div></div>`;
  return `<div class="ld">${topo(serie)}${pontos}<div class="ld-acoes">${n >= e.series ? '<span style="flex:1">Exercício concluído</span><button onclick="abrirTreinoL()">Escolher o próximo</button>' : `<button class="amb" style="flex:1" onclick="${tempo ? 'iniciarCrono' : 'concluirSerie'}();tickDock()">${tempo ? 'Iniciar' : 'Concluir'} série ${n + 1}</button>`}</div></div>`;
}
function htmlDockEsteira(d){
  const s = run.segs[d.idx], p = run.segs[d.idx + 1];
  return `<div class="ld"><button class="ld-topo" onclick="go('treino')" aria-label="Voltar para a tela da corrida"><i style="background:${FILL[s.nivel]}"></i><span><b>${fmtVel(s.vel)} · ${NIVEIS[s.nivel]}</b><small id="ld-km"></small></span>${icoL('<path d="M9 6l6 6-6 6"/>')}</button>
    <div class="ld-series"><span class="ld-trilho"><i id="ld-barra" style="background:${FILL[s.nivel]}"></i></span></div>
    <div class="ld-acoes"><span class="ld-desc"><small>${d.pausa ? 'Pausado' : 'Nesta etapa'}</small><b class="cond" id="ld-resta"></b></span><span style="text-align:right"><small>${p ? 'A seguir' : ''}</small><br><b>${p ? fmtVel(p.vel) + ' · ' + NIVEIS[p.nivel] : 'Última etapa'}</b></span></div></div>`;
}
/* painel aberto: repetições, carga e a lista de exercícios */
function abrirTreinoL(){
  const ses = store.get('musc_sessao', null); if(!ses){ fecharFolha(); return; }
  const e = ses.exs[ses.atual], cheio = e.feitas.length >= e.series;
  const passoL = (nome, campo, v) => `<div><small>${nome}</small><div class="row"><button aria-label="Menos ${nome}" onclick="passo('${campo}',-1);tickDock()">−</button><b class="cond">${v}</b><button aria-label="Mais ${nome}" onclick="passo('${campo}',1);tickDock()">+</button></div></div>`;
  folha('treino', `Treino ${esc(ses.letra)} · ${ses.atual + 1} de ${ses.exs.length}`, `
    ${cheio || ses.crono ? '' : `<div class="lr-passos">${passoL(ehTempo(e) ? 'Tempo (s)' : 'Repetições', 'reps', ses.repsProx)}${passoL('Carga (kg)', 'carga', ses.cargaProx == null ? '—' : fmtNum(ses.cargaProx))}</div>`}
    <div class="lr-exs">${ses.exs.map((x, i) => { const xe = exDe(x.exercicio_id); return `<button ${i === ses.atual ? 'aria-current="true"' : ''} onclick="irParaEx(${i});tickDock()"><i style="background:${grupoDe(xe.grupo)[1]}"></i><span>${esc(xe.nome)}</span><small>${x.feitas.length} de ${x.series}</small></button>`; }).join('')}</div>
    <div class="row">${e.feitas.length ? '<button class="lr-btn" onclick="desfazerSerie();lrPulou=true;tickDock()">Desfazer série</button>' : ''}<button class="lr-btn" onclick="abrirSessao()">Ver tela do treino</button></div>`);
}

if(store.get('n8n_chave', '')) carregarLeitura(false);
