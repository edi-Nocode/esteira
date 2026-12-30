/* Ritmo · Corpo: avaliações físicas (InBody, perímetros e ultrassom), evolução e metas */
let CP = store.get('corpo', null);          // { metricas, exames, metas, envios }: cópia local, funciona sem internet
let cpMet = null, cpGraf = store.get('corpo_graf', 'peso');   // medida aberta; medida do gráfico da tela principal
let cpRev = null, cpArqs = [], cpEnvioId = null, cpPollT = null, cpPollN = 0, cpOcupado = false;

const ICO_CORPO = '<circle cx="12" cy="5" r="2.5"/><path d="M5 10c4 1.6 10 1.6 14 0M9 11v4l-1.5 6M15 11v4l1.5 6M9.5 15.5h5"/>';
const CP_TIPOS = { inbody: 'InBody', perimetros: 'Perímetros', ultrassom: 'Ultrassom', manual: 'Digitado' };
const CP_GRUPOS = { composicao: 'Composição corporal', perimetros: 'Perímetros', ultrassom: 'Ultrassom', magra: 'Massa magra por parte do corpo', gordura: 'Gordura por parte do corpo', indices: 'Índices do InBody', impedancia: 'Impedância' };
const metC = c => (CP && CP.metricas || []).find(m => m.codigo === c);
const numC = (v, m) => Number(v).toFixed(m.casas).replace('.', ',');
const valC = (v, m) => numC(v, m) + (m.unidade ? (m.unidade === '%' ? '%' : '\u00a0' + m.unidade) : '');
const diaC = d => d.split('-').reverse().join('/');
const mesC = d => new Date(d + 'T12:00:00').toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' }).replace('. de ', ' ').replace(' de ', ' ');
const metaC = c => (CP && CP.metas || []).find(g => g.metrica === c);
const erroC = e => e instanceof SemConexao ? 'Sem conexão com o banco. Confira a internet e se o fluxo "Ritmo – corpo (avaliações)" está ativo no n8n.' : e.message;
/* valores de uma medida, do mais antigo ao mais novo; um por dia: vale o digitado, depois o InBody */
const PESO_T = { manual: 2, inbody: 1 };
function serieC(c){
  const dias = {};
  for(const e of CP ? CP.exames : []) if(e.medidas[c] && (!dias[e.dia] || (PESO_T[e.tipo] || 0) > (PESO_T[dias[e.dia].tipo] || 0))) dias[e.dia] = { dia: e.dia, tipo: e.tipo, ...e.medidas[c] };
  return Object.values(dias).sort((a, b) => a.dia < b.dia ? -1 : 1);
}
function difC(a, b, m){   // variação já arredondada como aparece na tela
  const d = Number(Number(a).toFixed(m.casas)) - Number(Number(b).toFixed(m.casas)), t = Math.abs(d).toFixed(m.casas);
  return Number(t) === 0 ? 'igual' : (d > 0 ? '+' : '−') + t.replace('.', ',');
}

async function carregarCorpo(avisar){
  const st = t => { const e = document.getElementById('cp-status'); if(avisar && e) e.textContent = t; };
  if(!store.get('n8n_chave', '')){ if(avisar) toast('Digite a chave de acesso em Configurações.'); return; }
  st('carregando…'); const t0 = Date.now();
  try{
    const d = await n8n('aval-dados');
    if(!d || !Array.isArray(d.exames)) throw new Error('resposta inesperada do n8n');
    CP = d; store.set('corpo', d); conferirVars(t0); conferirPlanos(t0); enviarCorridas(); redesenharGasto();
    if(naTela('corpo')) renderCorpo(); if(naTela('cmet')) renderMedidaC(); if(naTela('cdist') && !document.querySelector('#cd-conteudo input:focus')) renderDist();
    st('Atualizado.'); acompanharCorpo();
  }catch(e){ st(e instanceof SemConexao && CP ? 'Sem conexão: usando o que está no aparelho.' : erroC(e)); }
}
function acompanharCorpo(){
  clearTimeout(cpPollT);
  if(!CP || !CP.envios.some(e => e.status === 'lendo')){ cpPollN = 0; return; }
  cpPollT = setTimeout(() => {
    if(document.visibilityState !== 'visible' || !naTela('corpo')){ acompanharCorpo(); return; }
    cpPollN++; carregarCorpo(false).finally(acompanharCorpo);
  }, cpPollN < 40 ? 5000 : 20000);
}
const salvarC = dados => n8n('aval-salvar', { method: 'POST', body: JSON.stringify(dados) });

/* ---------- gráfico de linha: uma medida no tempo ---------- */
function htmlGraficoC(c){
  const m = metC(c), s = serieC(c), meta = metaC(c); if(!m || !s.length) return '';
  if(s.length === 1) return `<p class="small muted" style="margin:0">Só há o exame de ${diaC(s[0].dia)}: ${valC(s[0].v, m)}. O gráfico aparece a partir do segundo.</p>`;
  const L = 335, A = 168, x0 = 10, x1 = L - 10, y0 = 26, y1 = A - 28, t = d => new Date(d + 'T12:00:00').getTime();
  const vs = s.map(p => p.v).concat(meta ? [meta.alvo] : []), folga = (Math.max(...vs) - Math.min(...vs)) * .12 || 1, mi = Math.min(...vs) - folga, ma = Math.max(...vs) + folga;
  const X = d => x0 + (t(d) - t(s[0].dia)) / (t(s[s.length - 1].dia) - t(s[0].dia)) * (x1 - x0), Y = v => y1 - (v - mi) / (ma - mi) * (y1 - y0);
  const ult = s[s.length - 1], pts = s.map(p => [X(p.dia), Y(p.v)]);
  return `<div class="c-graf"><svg viewBox="0 0 ${L} ${A}" role="img" aria-label="${esc(m.nome)}: de ${valC(s[0].v, m)} em ${diaC(s[0].dia)} a ${valC(ult.v, m)} em ${diaC(ult.dia)}" data-pts='${JSON.stringify(s.map((p, i) => [Math.round(pts[i][0] * 10) / 10, Math.round(pts[i][1] * 10) / 10, diaC(p.dia), valC(p.v, m)]))}' onpointerdown="tocarGrafC(event)" onpointermove="tocarGrafC(event)" onpointerleave="sairGrafC(event)">
    <line x1="${x0}" x2="${x1}" y1="${y1 + 6}" y2="${y1 + 6}" stroke="#E2DDD3"/>
    ${meta ? `<line x1="${x0}" x2="${x1}" y1="${Y(meta.alvo)}" y2="${Y(meta.alvo)}" stroke="#1F6B62" stroke-width="1.5" stroke-dasharray="5 4"/><text x="${x0}" y="${Y(meta.alvo) - 5}" class="c-t">meta ${valC(meta.alvo, m)}</text>` : ''}
    <polyline points="${pts.map(p => p.map(n => n.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="#16181D" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
    ${pts.map((p, i) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${i === pts.length - 1 ? 5 : 3}" fill="#16181D" stroke="#fff" stroke-width="2"/>`).join('')}
    <text x="${x1}" y="${(pts[pts.length - 2][1] < pts[pts.length - 1][1] ? pts[pts.length - 1][1] + 20 : Math.max(12, pts[pts.length - 1][1] - 11)).toFixed(1)}" text-anchor="end" class="c-t c-tv">${valC(ult.v, m)}</text>
    <text x="${x0}" y="${A - 6}" class="c-t">${mesC(s[0].dia)}</text><text x="${x1}" y="${A - 6}" text-anchor="end" class="c-t">${mesC(ult.dia)}</text>
    <line class="c-mira" y1="${y0 - 8}" y2="${y1 + 6}" stroke="#5E636E" style="display:none"/></svg><div class="c-dica" style="display:none"></div></div>`;
}
function tocarGrafC(ev){
  const svg = ev.currentTarget, r = svg.getBoundingClientRect(), esc1 = r.width / 335, x = (ev.clientX - r.left) / esc1;
  const p = JSON.parse(svg.dataset.pts).reduce((a, b) => Math.abs(b[0] - x) < Math.abs(a[0] - x) ? b : a), mira = svg.querySelector('.c-mira'), dica = svg.nextElementSibling;
  mira.setAttribute('x1', p[0]); mira.setAttribute('x2', p[0]); mira.style.display = '';
  dica.innerHTML = `<b>${p[3]}</b> ${p[2]}`; dica.style.display = '';
  dica.style.left = Math.max(0, Math.min(r.width - dica.offsetWidth, p[0] * esc1 - dica.offsetWidth / 2)) + 'px';
}
function sairGrafC(ev){ ev.currentTarget.querySelector('.c-mira').style.display = 'none'; ev.currentTarget.nextElementSibling.style.display = 'none'; }

/* ---------- metas ---------- */
const CP_SIT = { atingida: ['✓ Meta atingida', 'var(--ok)'], no_ritmo: ['No ritmo do prazo', 'var(--ok)'], andamento: ['Em andamento', 'var(--mut)'], aguardando: ['Aguardando o próximo exame', 'var(--mut)'], abaixo_do_ritmo: ['Abaixo do ritmo do prazo', '#8A5F00'], afastou: ['Afastou da meta', 'var(--acc-txt)'], vencida: ['Prazo vencido', 'var(--acc-txt)'] };
function htmlMetaC(g){
  const m = metC(g.metrica); if(!m) return '';
  const [txt, cor] = CP_SIT[g.situacao] || CP_SIT.andamento, p = g.sentido === 'manter' ? (g.situacao === 'atingida' ? 1 : 0) : Math.max(0, Math.min(1, g.progresso || 0));
  const falta = g.situacao === 'atingida' ? '' : ` · ${g.sentido === 'manter' ? 'diferença de' : 'faltam'} ${valC(Math.abs(g.alvo - g.atual), m)}`;
  return `<button class="c-meta" onclick="abrirMedidaC('${g.metrica}')"><span class="row" style="justify-content:space-between;align-items:baseline"><b style="font-size:15px;font-weight:600">${esc(m.nome)}</b><span class="cond" style="font-size:20px;font-weight:700;white-space:nowrap">${numC(g.atual, m)} → ${valC(g.alvo, m)}</span></span>
    <span class="n-trilho"><i style="width:${Math.round(p * 100)}%;background:var(--ok)"></i></span>
    <span class="small"><b style="color:${cor};font-weight:600">${txt}</b><span class="muted">${falta}${g.prazo ? ' · até ' + diaC(g.prazo) : ''}</span></span>${g.situacao === 'atingida' || !CP.estimativa ? '' : `<span class="small">${textoEst(g)[0]}</span>`}</button>`;
}

/* ---------- tela principal ---------- */
function renderCorpo(){
  document.getElementById('cp-nav').innerHTML = navInferior('corpo');
  const c = document.getElementById('cp-conteudo'); let h = '';
  for(const e of CP ? CP.envios : []){
    if(e.status === 'lendo') h += `<section class="card" style="gap:6px"><b style="font-size:15px">Lendo os relatórios…</b><span class="small muted">Costuma levar alguns minutos. Pode sair do app e voltar depois.</span></section>`;
    if(e.status === 'conferir') h += `<section class="card" style="border:2px solid var(--ink)"><b style="font-size:17px">Avaliação para conferir</b><span class="small muted">Confira os números lidos. Eles só entram na evolução depois que você salvar.</span><button class="btn escuro" onclick="conferirEnvioC('${e.id}')">Conferir</button></section>`;
    if(e.status === 'erro') h += `<section class="card"><b style="font-size:15px">A leitura dos relatórios falhou</b><span class="small err">${(e.avisos.length ? e.avisos : ['A leitura não terminou.']).map(esc).join('<br>')}</span><div class="row"><button class="btn escuro" style="flex:1" onclick="relerC('${e.id}')">Tentar de novo</button><button class="btn danger" style="flex:1" onclick="descartarC('${e.id}')">Descartar</button></div></section>`;
  }
  if(CP) h += htmlPassosC();
  if(!CP || !CP.exames.length){
    if(!CP || !CP.envios.length) h = `<section class="card" style="gap:12px"><span class="l-ico-g">${icoL(ICO_CORPO, 26)}</span><b style="font-size:17px">Sua evolução no Ritmo</b><p class="muted small" style="margin:0;line-height:1.5">Envie os relatórios da consulta (InBody, perímetros e ultrassom) ou digite as medidas. O app guarda os números, mostra a evolução e compara com os seus objetivos.</p></section>` + h;
  }else{
    const princ = ['peso', 'massa_muscular', 'gordura_pct'].map(k => [metC(k), serieC(k)]).filter(x => x[0] && x[1].length);
    if(princ.length) h += `<section class="card" style="background:var(--ink);color:#fff;gap:14px"><div class="row small" style="justify-content:space-between;color:#C9CCD3"><span>Último registro: ${diaC(princ.map(x => x[1][x[1].length - 1].dia).sort().pop())}</span></div>
      <div class="c-tres">${princ.map(([m, s]) => { const u = s[s.length - 1], a = s[s.length - 2]; return `<button onclick="abrirMedidaC('${m.codigo}')"><span>${{ peso: 'Peso', massa_muscular: 'Músculo', gordura_pct: 'Gordura' }[m.codigo]}</span><b class="cond">${numC(u.v, m)}<small>${m.unidade}</small></b><span>${a ? difC(u.v, a.v, m) : 'primeiro'}${a ? `<br><i>desde ${diaC(a.dia).replace(/20(..)$/, '$1')}</i>` : ''}</span></button>`; }).join('')}</div></section>`;
    if(CP.metas.length) h += `<h2>Objetivos</h2><section class="card c-metas">${CP.metas.map(htmlMetaC).join('')}</section>`;
    const com = CP.metricas.filter(m => m.destaque && serieC(m.codigo).length); if(!com.some(m => m.codigo === cpGraf)) cpGraf = com.length ? com[0].codigo : null;
    if(cpGraf) h += `<section class="card"><b style="font-size:15px">Evolução</b><select aria-label="Medida do gráfico" onchange="cpGraf=this.value;store.set('corpo_graf',cpGraf);document.getElementById('cp-graf').innerHTML=htmlGraficoC(cpGraf)">${com.map(m => `<option value="${m.codigo}"${m.codigo === cpGraf ? ' selected' : ''}>${esc(m.nome)}</option>`).join('')}</select><div id="cp-graf">${htmlGraficoC(cpGraf)}</div></section>`;
    h += `<h2>Todas as medidas</h2>`;
    for(const g in CP_GRUPOS){
      const ms = CP.metricas.filter(m => m.grupo === g).map(m => [m, serieC(m.codigo)]).filter(x => x[1].length); if(!ms.length) continue;
      h += `<details class="card c-grupo"${g === 'composicao' ? ' open' : ''}><summary><b>${CP_GRUPOS[g]}</b><span class="small muted">${ms.length} medidas</span></summary>${ms.map(([m, s]) => { const u = s[s.length - 1], a = s[s.length - 2]; return `<button class="n-item" onclick="abrirMedidaC('${m.codigo}')"><span><b>${esc(g === 'magra' || g === 'gordura' ? m.nome.replace(/^[^:]+: (.)/, (_, x) => x.toUpperCase()) : m.nome)}</b><small>${diaC(u.dia)}${a ? ` · ${difC(u.v, a.v, m)} desde ${diaC(a.dia)}` : ''}</small></span><b class="cond">${valC(u.v, m)}</b></button>`; }).join('')}</details>`;
    }
    h += `<details class="card c-grupo"><summary><b>Exames guardados</b><span class="small muted">${CP.exames.length}</span></summary>${CP.exames.map(e => `<div class="n-item"><span><b>${CP_TIPOS[e.tipo]}</b><small>${diaC(e.dia)}${e.hora ? ' às ' + e.hora : ''} · ${Object.keys(e.medidas).length} medidas</small></span><button class="n-x" onclick="excluirExameC(${e.id})" aria-label="Excluir ${CP_TIPOS[e.tipo]} de ${diaC(e.dia)}">✕</button></div>`).join('')}</details>`;
  }
  h += `<button class="btn escuro" style="min-height:52px" onclick="novosRelatoriosC()">+ Enviar relatórios da consulta</button>`;
  h += `<div class="row" style="flex-wrap:wrap"><button class="btn" onclick="carregarCorpo(true)">↻ Atualizar do banco</button><span class="small muted" id="cp-status"></span></div>`;
  c.innerHTML = h;
}
async function excluirExameC(id){
  const e = CP.exames.find(x => x.id === id); if(!e || !confirm(`Excluir o exame ${CP_TIPOS[e.tipo]} de ${diaC(e.dia)}? As ${Object.keys(e.medidas).length} medidas dele saem da evolução.`)) return;
  try{ await salvarC({ secao: 'exame_excluir', id }); await carregarCorpo(false); toast('Exame excluído.'); }catch(x){ toast('Não excluiu: ' + erroC(x), 6000); }
}

/* ---------- uma medida: gráfico, meta e valores ---------- */
function abrirMedidaC(c, foco){ cpMet = c; go('cmet'); if(foco) document.getElementById('cm-alvo').focus(); }
function renderMedidaC(){
  const m = metC(cpMet); if(!m) return; const s = serieC(cpMet), g = metaC(cpMet), u = s[s.length - 1];
  document.getElementById('cm-titulo').textContent = m.nome;
  let h = '';
  if(u) h += `<section class="card"><div class="row" style="align-items:baseline;justify-content:space-between"><b class="cond" style="font-size:40px;line-height:1">${valC(u.v, m)}</b><span class="small muted">${diaC(u.dia)}</span></div>${u.min != null ? `<span class="small muted">Faixa normal no relatório: ${numC(u.min, m)} a ${valC(u.max, m)}</span>` : ''}${u.pontos ? `<span class="small muted">Média de ${u.pontos.length} pontos: ${u.pontos.map(p => fmtNum(p)).join(' · ')} mm</span>` : ''}${htmlGraficoC(cpMet)}</section>`;
  if(u) h += `<section class="card"><b style="font-size:15px">Meta</b>${g ? htmlMetaC(g).replace('<button', '<div').replace(/onclick="[^"]*"/, '').replace('</button>', '</div>') + `<span class="small muted">Ponto de partida: ${valC(g.inicio, m)} em ${diaC(g.inicio_dia)}</span>` : ''}
    <div class="c-dupla"><label class="small muted">Chegar a${m.unidade ? ' (' + m.unidade + ')' : ''}<input id="cm-alvo" inputmode="decimal" autocomplete="off" value="${g ? String(g.alvo).replace('.', ',') : ''}" placeholder="${numC(u.v, m)}"></label><label class="small muted">Prazo (opcional)<input id="cm-prazo" type="date" value="${g && g.prazo || ''}"></label></div>
    <div class="row"><button class="btn escuro" style="flex:1" onclick="salvarMetaC()">${g ? 'Atualizar meta' : 'Salvar meta'}</button>${g ? `<button class="btn danger" onclick="excluirMetaC()">Remover</button>` : ''}</div></section>`;
  h += `<section class="card n-tab"><div class="n-prato">Valores</div>${s.slice().reverse().map((p, i, r) => `<div class="n-item"><span><b>${diaC(p.dia)}</b><small>${CP_TIPOS[p.tipo]}${r[i + 1] ? ` · ${difC(p.v, r[i + 1].v, m)}` : ''}</small></span><b class="cond">${valC(p.v, m)}</b></div>`).join('')}</section>`;
  document.getElementById('cm-conteudo').innerHTML = h;
}
async function salvarMetaC(){
  const m = metC(cpMet), txt = document.getElementById('cm-alvo').value.trim(), alvo = /^-?\d+([.,]\d+)?$/.test(txt) ? Number(txt.replace(',', '.')) : null, prazo = document.getElementById('cm-prazo').value;
  if(alvo == null){ toast('Digite o valor da meta.'); return; }
  if(cpOcupado) return; cpOcupado = true;
  try{ await salvarC({ secao: 'meta', metrica: m.codigo, alvo, prazo }); await carregarCorpo(false); toast('Meta salva.'); }catch(e){ toast('Não salvou: ' + erroC(e), 6000); }finally{ cpOcupado = false; }
}
async function excluirMetaC(){
  if(!confirm('Remover esta meta?')) return;
  try{ await salvarC({ secao: 'meta_excluir', metrica: cpMet }); await carregarCorpo(false); toast('Meta removida.'); }catch(e){ toast('Não removeu: ' + erroC(e), 6000); }
}

/* ---------- enviar relatórios ---------- */
function novosRelatoriosC(){ cpArqs = []; go('cenviar'); renderArqsC(); }
/* JPG e PNG leves vão como estão, para não perder nitidez; o resto (HEIC, fotos grandes) vira JPG */
async function prepararArqC(a){
  if(/pdf/i.test(a.type) || /\.pdf$/i.test(a.name)) return { nome: a.name, b64: await base64De(a) };
  if(/^image\/(jpeg|png)$/.test(a.type) && a.size < 1.5e6) return { nome: a.name, b64: await base64De(a) };
  const url = URL.createObjectURL(a);
  try{
    const im = new Image(); await new Promise((ok, no) => { im.onload = ok; im.onerror = () => no(new Error('não consegui abrir ' + a.name)); im.src = url; });
    const f = Math.min(1, 2600 / Math.max(im.naturalWidth, im.naturalHeight)), cv = document.createElement('canvas'); cv.width = Math.round(im.naturalWidth * f); cv.height = Math.round(im.naturalHeight * f);
    const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(im, 0, 0, cv.width, cv.height);
    return { nome: a.name, b64: cv.toDataURL('image/jpeg', .88).split(',')[1] };
  }finally{ URL.revokeObjectURL(url); }
}
async function escolherArqsC(inp){
  const novos = [...inp.files]; inp.value = '';
  for(const a of novos){
    if(cpArqs.length >= 10){ toast('Até 10 arquivos por vez.'); break; }
    if(cpArqs.some(x => x.nome === a.name && x.tam === a.size)) continue;
    try{ cpArqs.push({ ...await prepararArqC(a), tam: a.size }); }catch(e){ toast('Um arquivo ficou de fora: ' + e.message, 5000); }
  }
  renderArqsC();
}
function renderArqsC(){
  cpEnvioId = null;   // mudou a lista: é outro envio
  document.getElementById('ce-lista').innerHTML = cpArqs.map((a, i) => `<div class="m-linha"><span style="flex:1;min-width:0"><b style="font-size:15px;overflow-wrap:anywhere">${esc(a.nome)}</b></span><button class="ico" onclick="cpArqs.splice(${i},1);renderArqsC()" aria-label="Remover ${esc(a.nome)}">✕</button></div>`).join('');
  const b = document.getElementById('ce-ir'), n = cpArqs.length; b.disabled = !n; b.style.opacity = n ? 1 : .5;
  b.textContent = n ? `Enviar ${n} ${n === 1 ? 'arquivo' : 'arquivos'}` : 'Escolha os arquivos';
  document.getElementById('ce-status').textContent = '';
}
async function enviarArqsC(){
  const b = document.getElementById('ce-ir'), st = document.getElementById('ce-status'); if(b.disabled) return;
  if(cpArqs.reduce((t, a) => t + a.b64.length, 0) > 13.5e6){ st.innerHTML = '<span class="err">Os arquivos passam de 10 MB. Envie em partes.</span>'; return; }
  b.disabled = true; st.textContent = 'Enviando…'; cpEnvioId = cpEnvioId || uuidL();   // o mesmo código numa nova tentativa não duplica
  try{
    await n8n('aval-enviar', { method: 'POST', timeout: 90000, body: JSON.stringify({ id: cpEnvioId, arquivos: cpArqs.map(a => ({ nome: a.nome, b64: a.b64 })) }) });
    cpArqs = []; cpEnvioId = null; go('corpo'); toast('Relatórios enviados. A leitura já começou.'); carregarCorpo(false);
  }catch(e){ b.disabled = false; st.innerHTML = `<span class="err">${esc(erroC(e))}</span>`; }
}
async function relerC(id){ try{ await n8n('aval-refazer', { method: 'POST', timeout: 60000, body: JSON.stringify({ id }) }); toast('Lendo de novo.'); carregarCorpo(false); }catch(e){ toast(erroC(e), 6000); } }
async function descartarC(id){
  if(!confirm('Descartar estes relatórios? Nada deles entra na evolução.')) return;
  try{ await salvarC({ secao: 'descartar', id }); cpRev = null; if(!naTela('corpo')) go('corpo'); await carregarCorpo(false); toast('Relatórios descartados.'); }catch(e){ toast('Não descartou: ' + erroC(e), 6000); }
}

/* ---------- conferir a leitura ---------- */
function conferirEnvioC(id){
  const e = CP.envios.find(x => x.id === id); if(!e || !e.dados) return;
  if(!cpRev || cpRev.id !== id) cpRev = { id, avisos: e.avisos, exames: JSON.parse(JSON.stringify(e.dados)), tirados: {} };
  go('crev');
}
const salvoC = e => { const x = CP.exames.find(y => y.tipo === e.tipo && y.dia === e.dia); return x ? x.medidas : {}; };
function compararC(e){
  const s = salvoC(e); let novas = 0, mudam = 0;
  for(const k in e.medidas) if(!s[k]) novas++; else if(e.medidas[k].v == null || Math.abs(s[k].v - e.medidas[k].v) > 1e-9) mudam++;
  return { novas, mudam };
}
function renderRevC(){
  if(!cpRev){ go('corpo'); return; }
  let h = '', iguais = 0;
  if(cpRev.avisos.length) h += `<section class="card" style="background:#F6EBD3"><b style="font-size:15px">Confira com atenção</b>${cpRev.avisos.map(a => `<span class="small">${esc(a)}</span>`).join('')}</section>`;
  const abertos = cpRev.exames.map((e, i) => ({ e, i, ...compararC(e) })).filter(x => x.novas || x.mudam || (iguais++, false));
  h += abertos.map(({ e, i, novas, mudam }, n) => { const s = salvoC(e); return `<details class="card c-grupo"${n < 3 ? ' open' : ''}><summary><b>${CP_TIPOS[e.tipo]} · ${diaC(e.dia)}</b><span class="small muted">${[novas && `${novas} ${novas === 1 ? 'nova' : 'novas'}`, mudam && `${mudam} ${mudam === 1 ? 'muda' : 'mudam'}`].filter(Boolean).join(', ')}</span></summary>${CP.metricas.filter(m => e.medidas[m.codigo]).map(m => { const v = e.medidas[m.codigo], ant = s[m.codigo], dif = ant && Math.abs(ant.v - v.v) > 1e-9; return `<label class="n-item"><span><b>${esc(m.nome)}</b>${dif ? `<small style="color:#8A5F00;font-weight:600">guardado hoje: ${valC(ant.v, m)}</small>` : v.pontos ? `<small>média de ${v.pontos.map(p => fmtNum(p)).join(' · ')}</small>` : ''}</span><input class="c-num" inputmode="decimal" autocomplete="off" value="${v.v == null ? '' : String(v.v).replace('.', ',')}" onchange="mudarC(${i},'${m.codigo}',this)"><small class="c-un">${m.unidade}</small></label>`; }).join('')}</details>`; }).join('');
  if(iguais) h += `<p class="small muted" style="margin:0;line-height:1.5">${iguais === 1 ? '1 exame já estava guardado com os mesmos números e ficou' : iguais + ' exames já estavam guardados com os mesmos números e ficaram'} fora desta lista.</p>`;
  if(abertos.length) h += `<p class="small muted" style="margin:0">Para deixar uma medida de fora, apague o número.</p>`;
  h += `<button class="btn danger" onclick="descartarC('${cpRev.id}')">Descartar</button>`;
  document.getElementById('cv-conteudo').innerHTML = h;
  document.getElementById('cv-ir').textContent = abertos.length ? 'Salvar na evolução' : 'Nada novo: concluir';
}
function mudarC(i, k, inp){
  const t = inp.value.trim(), m = metC(k), x = cpRev.exames[i].medidas[k], n = /^-?\d+([.,]\d+)?$/.test(t) ? Number(t.replace(',', '.')) : null;
  if(t && (n == null || n < m.minimo || n > m.maximo)){ toast(`${m.nome}: confira o número.`); inp.value = x.v == null ? '' : String(x.v).replace('.', ','); return; }
  if(n !== x.v) x.pontos = null;   // corrigido à mão: os pontos já não explicam a média
  x.v = n;
}
async function salvarRevC(){
  const b = document.getElementById('cv-ir'); if(b.disabled) return; b.disabled = true;
  const exames = cpRev.exames.map(e => ({ ...e, medidas: Object.fromEntries(Object.entries(e.medidas).filter(x => x[1].v != null)) })).filter(e => Object.keys(e.medidas).length);
  try{ await salvarC({ secao: 'confirmar', id: cpRev.id, exames }); cpRev = null; go('corpo'); await carregarCorpo(false); toast('Avaliação salva na evolução.'); }
  catch(e){ toast('Não salvou: ' + erroC(e), 6000); }finally{ b.disabled = false; }
}

/* ---------- passos: composição atual, objetivos, treino ---------- */
const perfilC = () => CP && CP.perfil || {};
const ultC = c => { const s = serieC(c); return s[s.length - 1]; };
const semanasFicha = () => CP && CP.ficha ? Math.floor((Date.now() - new Date(CP.ficha.dia + 'T12:00:00')) / 6048e5) : 0;
const fichaDoApp = () => !!(CP && CP.ficha && /^Personal · /.test(CP.ficha.nome));
function htmlPassosC(){
  const p = ultC('peso'), n = CP.metas.length, sem = semanasFicha(), linha = (ir, feito, i, t, d) => `<button class="n-item" onclick="${ir}"><i class="c-passo${feito ? ' on' : ''}">${feito ? '✓' : i}</i><span><b>${t}</b><small>${d}</small></span>${setaN}</button>`;
  return `<section class="card n-tab">${linha("go('ccomp')", !!p, 1, 'Composição atual', p ? `peso de ${diaC(p.dia)}: ${valC(p.v, metC('peso'))}` : 'peso, gordura e circunferências')}${linha("go('cobj')", !!n, 2, 'Meus objetivos', n ? `${n} ${n === 1 ? 'meta definida' : 'metas definidas'}` : 'onde você quer chegar')}${linha("go('cmontar')", fichaDoApp(), 3, 'Montar meu treino', fichaDoApp() ? (sem >= 6 ? `<b style="color:#8A5F00;font-weight:600">${sem} semanas neste treino: hora de renovar</b>` : `em uso há ${sem < 1 ? 'menos de 1 semana' : sem === 1 ? '1 semana' : sem + ' semanas'}`) : 'séries a partir dos seus objetivos')}${linha("go('cdist')", !!n && estC().ok, 4, 'Distância até os objetivos', n ? 'quanto falta, em quanto tempo e a conta' : 'defina antes os seus objetivos')}</section>`;
}
const PERIM = ['deltoide', 'torax', 'cintura', 'abdominal', 'quadril', 'braco_d', 'braco_e', 'coxa_d', 'coxa_e', 'perna_d', 'perna_e'];
const lerNumC = t => /^\d+([.,]\d+)?$/.test(t = String(t).trim()) ? Number(t.replace(',', '.')) : null;
const semDadosC = id => { document.getElementById(id).innerHTML = `<section class="card"><b>Precisa de internet na primeira vez.</b><button class="btn" onclick="carregarCorpo(true)">Tentar de novo</button></section>`; };

/* composição atual: vem dos relatórios; só o que for mudado é gravado */
const COMP = [['Composição', ['peso', 'gordura_pct', 'massa_muscular', 'massa_gordura', 'altura']], ['Circunferências', PERIM]];
function renderComposicao(){
  if(!CP) return semDadosC('cc-conteudo');
  document.getElementById('cc-conteudo').innerHTML = `<p class="muted small" style="margin:0;line-height:1.5">Preenchido com o valor mais recente de cada medida. Só os campos que você mudar são gravados, com a data abaixo.</p>
    <label class="small muted c-dupla" style="align-items:center">Data da medição<input id="cc-dia" type="date" max="${diaN()}" value="${diaN()}"></label>` + COMP.map(([t, l]) => `<section class="card n-tab"><div class="n-prato">${t}</div>${l.map(c => { const m = metC(c), u = ultC(c); return `<label class="n-item"><span><b>${esc(m.nome)}</b><small>${u ? `${CP_TIPOS[u.tipo]} de ${diaC(u.dia)}` : 'sem valor ainda'}</small></span><input class="c-num" data-c="${c}" data-v="${u ? numC(u.v, m) : ''}" inputmode="decimal" autocomplete="off" value="${u ? numC(u.v, m) : ''}"><small class="c-un">${m.unidade}</small></label>`; }).join('')}</section>`).join('');
}
async function salvarComposicao(){
  const medidas = {}, dia = document.getElementById('cc-dia').value;
  for(const i of document.querySelectorAll('#cc-conteudo [data-c]')){
    const t = i.value.trim(); if(!t || t === i.dataset.v) continue;
    const m = metC(i.dataset.c), v = lerNumC(t); if(v == null || v < m.minimo || v > m.maximo){ toast(`${m.nome}: confira o número.`); i.focus(); return; }
    medidas[m.codigo] = { v };
  }
  if(!dia){ toast('Escolha a data da medição.'); return; }
  if(!Object.keys(medidas).length){ toast('Nenhum valor mudou.'); return; }
  if(cpOcupado) return; cpOcupado = true;
  try{ await salvarC({ secao: 'composicao', dia, medidas }); await carregarCorpo(false); go('corpo'); toast('Composição atualizada.'); }catch(e){ toast('Não salvou: ' + erroC(e), 6000); }finally{ cpOcupado = false; }
}

/* objetivos: foco, prazo e um alvo por medida */
const OBJ = [['Composição', ['peso', 'gordura_pct', 'massa_muscular']], ['Circunferências', PERIM]];
let cpFoco = null;
function renderObjetivos(){
  if(!CP) return semDadosC('co-conteudo');
  cpFoco = perfilC().foco || null;
  const prazos = CP.metas.map(g => g.prazo).filter(Boolean), prazo = prazos.sort((a, b) => prazos.filter(x => x === b).length - prazos.filter(x => x === a).length)[0] || '';
  document.getElementById('co-conteudo').innerHTML = `<section class="card"><b style="font-size:15px">Foco do treino</b><div class="c-chips" role="radiogroup" aria-label="Foco do treino">${Object.entries(FOCOS).map(([k, n]) => `<button class="chip${cpFoco === k ? ' on' : ''}" role="radio" aria-checked="${cpFoco === k}" onclick="cpFoco='${k}';this.parentNode.querySelectorAll('button').forEach(b=>{b.classList.toggle('on',b===this);b.setAttribute('aria-checked',b===this)})">${n}</button>`).join('')}</div></section>
    <section class="card"><label class="c-dupla small muted" style="align-items:center">Prazo (opcional)<input id="co-prazo" type="date" data-v="${prazo}" value="${prazo}"></label></section>
    <p class="muted small" style="margin:0;line-height:1.5">Preencha só o que você quer mudar ou manter. Deixe em branco o que não é objetivo.</p>` + OBJ.map(([t, l]) => `<section class="card n-tab"><div class="n-prato">${t}</div>${l.map(c => { const m = metC(c), u = ultC(c), g = metaC(c); return `<label class="n-item"><span><b>${esc(m.nome)}</b><small>${u ? 'hoje: ' + valC(u.v, m) : 'informe antes a composição atual'}</small></span><input class="c-num" data-c="${c}" inputmode="decimal" autocomplete="off" aria-label="Alvo de ${esc(m.nome)}" placeholder="alvo" value="${g ? String(g.alvo).replace('.', ',') : ''}"${u ? '' : ' disabled'} oninput="contaObjC()"><small class="c-un">${m.unidade}</small></label>`; }).join('')}</section>`).join('') + `<p class="small" id="co-conta" style="margin:0;line-height:1.5"></p>`;
  contaObjC();
}
/* peso e gordura juntos definem quanto de massa livre muda: mostra a conta */
function contaObjC(){
  const v = c => { const i = document.querySelector(`#co-conteudo [data-c="${c}"]`); return i && lerNumC(i.value); }, p = ultC('peso'), g = ultC('gordura_pct'), e = document.getElementById('co-conta');
  e.textContent = ''; if(!p || !g || (v('peso') == null && v('gordura_pct') == null)) return;
  const p1 = v('peso') ?? p.v, g1 = v('gordura_pct') ?? g.v, a = p.v * (1 - g.v / 100), b = p1 * (1 - g1 / 100), gd = p1 - b - (p.v - a), s = n => (n < 0 ? '−' : '+') + fmtNum(Math.abs(Math.round(n * 10) / 10));
  if(g1 >= 70 || p1 < 30) return;
  e.textContent = `Com ${fmtNum(p1)} kg e ${fmtNum(g1)}% de gordura, seriam ${s(gd)} kg de gordura e ${s(b - a)} kg de massa livre de gordura em relação a hoje.`;
}
async function salvarObjetivos(){
  const metas = {}, pz = document.getElementById('co-prazo'), mudouPrazo = pz.value !== pz.dataset.v;
  for(const i of document.querySelectorAll('#co-conteudo [data-c]:not(:disabled)')){
    const c = i.dataset.c, m = metC(c), g = metaC(c), t = i.value.trim();
    if(!t){ if(g) metas[c] = { alvo: null }; continue; }
    const v = lerNumC(t); if(v == null || v < m.minimo || v > m.maximo){ toast(`${m.nome}: confira o número.`); i.focus(); return; }
    metas[c] = { alvo: v, prazo: g && !mudouPrazo ? g.prazo || '' : pz.value };
  }
  if(cpOcupado) return; cpOcupado = true;
  try{ await salvarC({ secao: 'objetivos', foco: cpFoco, metas }); await carregarCorpo(false); go('cmontar'); toast('Objetivos salvos. Agora é só montar o treino.'); }catch(e){ toast('Não salvou: ' + erroC(e), 6000); }finally{ cpOcupado = false; }
}

/* ---------- montar o treino ---------- */
let cpPref = null, cpPlano = null;
const EQ_M = ['barra', 'halteres', 'maquina', 'polia', 'smith', 'kettlebell', 'peso_corporal'];
function renderMontar(){
  if(!CP) return semDadosC('ct-conteudo');
  if(!M){ document.getElementById('ct-conteudo').innerHTML = '<section class="card"><b>Baixando os exercícios…</b><span class="small muted">Precisa de internet só na primeira vez.</span></section>'; carregarMusc(false).then(() => { if(M && naTela('cmontar')) renderMontar(); }); return; }
  if(!cpPref){ const p = perfilC(); cpPref = { foco: p.foco || focoSugerido(CP.metas), dias: p.dias || null, minutos: p.minutos || null, nivel: p.nivel || null, equipamentos: p.equipamentos || EQ_M.slice(), dores: p.dores || [], evitar: p.evitar || [] }; }
  const q = cpPref, um = (k, ops) => `<div class="c-chips" role="radiogroup">${ops.map(([v, n]) => `<button class="chip${q[k] === v ? ' on' : ''}" role="radio" aria-checked="${q[k] === v}" onclick="cpPref['${k}']=${typeof v === 'number' ? v : `'${v}'`};renderMontar()">${n}</button>`).join('')}</div>`;
  const varios = (k, ops) => `<div class="c-chips">${ops.map(([v, n]) => `<button class="chip${q[k].includes(v) ? ' on' : ''}" aria-pressed="${q[k].includes(v)}" onclick="alternarC('${k}','${v}')">${n}</button>`).join('')}</div>`;
  const y = window.scrollY, prio = prioridades(CP.metas);
  document.getElementById('ct-conteudo').innerHTML = `${CP.metas.length ? `<section class="card" style="gap:6px"><b style="font-size:15px">Seus objetivos</b><span class="small muted">${CP.metas.map(g => { const m = metC(g.metrica); return m ? `${esc(m.nome)}: ${numC(g.atual, m)} → ${valC(g.alvo, m)}` : ''; }).filter(Boolean).join(' · ')}</span>${prio.length ? `<span class="small">Prioridade para ${prio.map(g => grupoDe(g)[0].toLowerCase()).join(', ')}.</span>` : ''}</section>` : `<button class="lista-link" onclick="go('cobj')"><span><b>Cadastre seus objetivos antes</b><span class="muted small">eles definem o foco e os músculos com prioridade</span></span>${setaN}</button>`}
    <section class="card"><b style="font-size:15px">Foco</b>${um('foco', Object.entries(FOCOS))}</section>
    <section class="card"><b style="font-size:15px">Dias por semana</b>${um('dias', [2, 3, 4, 5, 6].map(n => [n, String(n)]))}</section>
    <section class="card"><b style="font-size:15px">Tempo por treino</b>${um('minutos', [30, 45, 60, 75, 90].map(n => [n, n + ' min']))}</section>
    <section class="card"><b style="font-size:15px">Experiência</b>${um('nivel', [['iniciante', 'Até 6 meses'], ['intermediario', '6 meses a 2 anos'], ['avancado', 'Mais de 2 anos']])}</section>
    <section class="card"><b style="font-size:15px">Equipamentos que você tem</b>${varios('equipamentos', EQ_M.map(e => [e, EQUIP[e]]))}</section>
    <section class="card"><b style="font-size:15px">Dor ou lesão</b>${varios('dores', Object.entries(DORES).map(([k, d]) => [k, d[0]]))}<span class="small muted">O app deixa de fora exercícios que costumam incomodar nessa região. Isso não substitui a avaliação de um médico ou fisioterapeuta.</span></section>
    <section class="card"><b style="font-size:15px">Exercícios que você não quer</b>${q.evitar.length ? `<div class="c-chips">${q.evitar.map(id => `<button class="chip on" onclick="alternarC('evitar','${id}')" aria-label="Voltar a aceitar ${esc(exDe(id).nome)}">${esc(exDe(id).nome)} ✕</button>`).join('')}</div>` : ''}<select aria-label="Escolher exercício a evitar" onchange="if(this.value)alternarC('evitar',this.value)"><option value="">Adicionar…</option>${M.exercicios.filter(e => !q.evitar.includes(e.id)).map(e => `<option value="${e.id}">${esc(e.nome)}</option>`).join('')}</select></section>`;
  window.scrollTo(0, y);
  const b = document.getElementById('ct-ir'), falta = [!q.dias && 'os dias', !q.minutos && 'o tempo', !q.nivel && 'a experiência', !q.equipamentos.length && 'os equipamentos'].filter(Boolean);
  b.disabled = falta.length > 0; b.style.opacity = falta.length ? .5 : 1; b.textContent = falta.length ? 'Escolha ' + falta[0] : 'Montar as séries';
}
function alternarC(k, v){ const l = cpPref[k], i = l.indexOf(v); if(i < 0) l.push(v); else l.splice(i, 1); renderMontar(); }
function montarC(){
  const atuais = M.ficha ? M.ficha.treinos.flatMap(t => t.exercicios.map(e => e.exercicio_id)) : [], bloco = fichaDoApp() && semanasFicha() >= 4;
  const r = montarTreino(cpPref, CP.metas, M.exercicios, atuais, bloco), vazio = r.treinos.find(t => !t.exercicios.length);
  if(vazio){ toast('Com estes equipamentos e restrições não sobrou exercício para "' + vazio.nome + '". Mude alguma escolha.', 6000); return; }
  cpPlano = { ...r, id: uuidL(), foco: cpPref.foco, bloco }; go('cplano');
  salvarC({ secao: 'perfil', dados: cpPref }).then(() => { if(CP) CP.perfil = { ...perfilC(), ...cpPref }; }).catch(() => {});   // só para lembrar das respostas
}
function renderPlano(){
  const p = cpPlano; if(!p){ go('cmontar'); return; }
  const v = volumeSemanal(p.treinos, exDe), gs = Object.keys(p.alvo), nome = g => grupoDe(g)[0];
  document.getElementById('cl-conteudo').innerHTML = `<section class="card" style="background:var(--ink);color:#fff;gap:6px"><b class="cond" style="font-size:26px;line-height:1.05">${FOCOS[p.foco]} · ${p.treinos.length} treinos por semana</b><span class="small" style="color:#C9CCD3;line-height:1.5">${p.foco === 'forca' ? 'Pare cada série quando ainda conseguir fazer de 3 a 5 repetições.' : 'Pare cada série quando ainda conseguir fazer de 1 a 3 repetições.'} Chegou ao topo da faixa em todas as séries? Suba a carga.${p.bloco ? ' Os exercícios principais ficaram; os isolados mudaram.' : ''}</span></section>` +
    p.treinos.map((t, i) => `<section class="card n-tab"><div class="n-prato row" style="justify-content:space-between"><b style="color:var(--txt);font-size:16px">${t.letra} · ${esc(t.nome)}</b><span>${minutosDe(t)} min</span></div>${t.exercicios.map((x, k) => { const e = exDe(x.exercicio_id); return `<label class="n-item c-troca"><i style="background:${grupoDe(e.grupo)[1]}"></i><span><b>${esc(e.nome)}</b><small>descanso ${x.descanso_s} s · trocar</small></span><b class="cond">${x.series} × ${x.reps}</b><select aria-label="Trocar ${esc(e.nome)}" onchange="trocarNoPlano(${i},${k},this.value)">${opcoesPlano(t, x).map(o => `<option value="${o.id}"${o.id === e.id ? ' selected' : ''}>${esc(o.nome)}</option>`).join('')}</select></label>`; }).join('')}${htmlCasaPlano(t)}</section>`).join('') +
    `<section class="card"><b style="font-size:15px">Séries por músculo na semana</b><span class="small muted">Exercício principal conta 1; músculo que ajuda conta meia.</span>${gs.map(g => { const n = Math.round((v[g] || 0) * 2) / 2, pr = p.prio.includes(g); return `<div class="n-barra"><div class="row" style="justify-content:space-between"><b>${nome(g)}${pr ? ' <span class="n-troca">prioridade</span>' : ''}</b><span class="small muted">${fmtNum(n)} de ${p.alvo[g]}</span></div><span class="n-trilho"><i style="width:${Math.min(100, Math.round(n / p.alvo[g] * 100))}%;background:${grupoDe(g)[1]}"></i></span></div>`; }).join('')}${gs.some(g => (v[g] || 0) < p.alvo[g] * .8) ? `<span class="small" style="color:#8A5F00;font-weight:600">Nem tudo coube em ${cpPref ? cpPref.minutos : ''} minutos. Mais tempo ou mais um dia completa o que falta.</span>` : ''}</section>
    ${p.foco === 'emagrecimento' ? '<p class="small muted" style="margin:0;line-height:1.5">Para perder gordura, a alimentação pesa mais. A musculação segura o músculo; use também os treinos da Esteira.</p>' : ''}
    <p class="small muted" style="margin:0;line-height:1.5">Referência: ACSM (2026), cerca de 10 séries por semana para cada músculo grande, em pelo menos 2 treinos. Os números por nível e a prioridade são ajustes do app.</p>`;
}
function opcoesPlano(t, x){ const o = opcoesMov(x.mv, cpPref, M.exercicios).filter(e => e.id === x.exercicio_id || !t.exercicios.some(y => y.exercicio_id === e.id)), a = exDe(x.exercicio_id); return o.some(e => e.id === a.id) ? o : [a, ...o]; }
function trocarNoPlano(i, k, id){ const x = cpPlano.treinos[i].exercicios[k]; x.exercicio_id = id; renderPlano(); }
async function usarPlano(){
  if(M.ficha && !confirm(`Trocar a ficha atual, "${M.ficha.nome}", por este treino? A última carga de cada exercício é mantida e o histórico continua guardado.`)) return;
  if(cpOcupado) return; cpOcupado = true; const b = document.getElementById('cl-ir'); b.disabled = true;
  try{
    await salvarC({ secao: 'perfil', dados: cpPref });
    await salvarC({ secao: 'ficha', id: cpPlano.id, nome: 'Personal · ' + FOCOS[cpPlano.foco], objetivo: cpPlano.foco, treinos: cpPlano.treinos.map(t => ({ letra: t.letra, nome: t.nome, exercicios: t.exercicios.map(x => ({ exercicio_id: x.exercicio_id, series: x.series, reps: x.reps, descanso_s: x.descanso_s })) })) });
    cpPlano = null; await Promise.all([carregarMusc(false), carregarCorpo(false)]); abaM = 'treinos'; store.set('musc_aba', 'treinos'); irAba('musc'); toast('Treino pronto. Bom treino!');
  }catch(e){ toast('Não salvou: ' + erroC(e), 6000); }finally{ cpOcupado = false; b.disabled = false; }
}

/* ---------- distância até os objetivos (contas em js/estimar.js) ---------- */
function estC(){
  if(!CP || !CP.estimativa) return { ok: false, falta: ['banco'], hoje: diaN() };
  const series = {}; for(const c of ['peso', 'gordura_pct', 'tmb']) series[c] = serieC(c);
  return prepararEstimativa({ series, dados: { ...CP.estimativa, esteira: corridas28() }, rotina: perfilC().rotina });
}
const tempoC = d => d < 14 ? (d === 1 ? '1 dia' : d + ' dias') : d < 182 ? Math.round(d / 7) + ' semanas' : Math.round(d / 30.4) + ' meses';
/* "entre 8 e 12 semanas": a unidade só se repete quando muda */
function entreC(a, b){ const x = tempoC(a), y = tempoC(b), u = y.split(' ')[1]; return x === y ? 'cerca de ' + y : `entre ${x.endsWith(' ' + u) ? x.split(' ')[0] : x} e ${y}`; }
const faixaC = (r, m) => { const a = numC(r.min, m), b = numC(r.max, m); return a === b ? 'cerca de ' + valC(r.max, m) : `entre ${a} e ${valC(r.max, m)}`; };
/* [frase principal, complemento] */
function textoEst(g, E = estC()){
  const m = metC(g.metrica), e = estimarMeta(E, g, serieC(g.metrica)), sal = e.via === 'saldo', comp = [];
  let t = '';
  if(e.tipo === 'chegou') t = 'Pela conta de hoje, já chegou. Confirme no próximo exame.';
  else if(e.tipo === 'sem_dados') t = E.falta && E.falta.includes('banco') ? 'Estimativa: atualize os dados do banco.' : E.falta && E.falta.includes('composicao') ? 'Estimativa: falta peso e gordura do mesmo dia.' : 'Estimativa: falta a dieta ou o registro das refeições.';
  else if(e.tipo === 'faltam_exames') t = `Sem estimativa ainda: precisa de 3 exames em um ano, com 60 dias entre o primeiro e o último (${e.n === 1 ? 'há 1' : 'há ' + e.n}).`;
  else if(e.tipo === 'manter') t = e.em12 ? `No ritmo atual, em 12 semanas: ${faixaC(e.em12, m)}.` : 'Meta de manter: acompanhe nos exames.';
  else if(e.tipo === 'afasta') t = sal ? 'No ritmo atual, você se afasta desta meta.' : 'Nos exames do último ano, a tendência é contrária à meta.';
  else if(e.tipo === 'sem_ritmo') t = sal ? (e.contra ? 'No ritmo atual, a tendência é se afastar desta meta.' : 'No ritmo atual, não chega em 2 anos.') : 'Os exames oscilam demais para estimar um prazo.';
  else if(e.tipo === 'talvez') t = `No ritmo atual, provavelmente não chega. No melhor caso, ${tempoC(e.min)}.`;
  else if(e.max == null) t = `Cerca de ${tempoC(e.dias)} no ritmo atual, mas a margem é grande: pode levar ${tempoC(e.min)} ou não chegar.`;
  else t = `No ritmo atual, ${entreC(e.min, e.max)}.`;
  if(e.tipo === 'prazo' && g.prazo > E.hoje){ const d = diasEntre(E.hoje, g.prazo); comp.push(e.max != null && e.max <= d ? `Chega dentro do prazo (${diaC(g.prazo)}).` : e.dias <= d ? `Provavelmente dentro do prazo (${diaC(g.prazo)}).` : e.min <= d ? `Provavelmente depois do prazo (${diaC(g.prazo)}).` : `Nesse ritmo, passa do prazo (${diaC(g.prazo)}).`); }
  if(!sal && e.porMes != null) comp.push(`Tendência de ${e.n} exames desde ${diaC(e.desde)}: ${e.porMes < 0 ? '−' : '+'}${Math.abs(e.porMes).toFixed(2).replace('.', ',')}\u00a0${m.unidade} por mês.`);
  return [t, comp.join(' '), e];
}
const kcalC = n => milN(Math.round(n / 10) * 10) + '\u00a0kcal', sinalC = n => Math.round(n / 10) === 0 ? '0\u00a0kcal' : (n < 0 ? '−' : '+') + kcalC(Math.abs(n));
function renderDist(){
  const c = document.getElementById('cd-conteudo'); if(!CP) return semDadosC('cd-conteudo');
  const E = estC(); let h = '';
  if(CP.metas.length) h += `<section class="card c-metas">${CP.metas.map(g => { const m = metC(g.metrica); if(!m) return ''; const [t, comp, e] = textoEst(g, E); return `<div class="c-meta"><span class="row" style="justify-content:space-between;align-items:baseline"><b style="font-size:15px;font-weight:600">${esc(m.nome)}</b><span class="cond" style="font-size:20px;font-weight:700;white-space:nowrap">${numC(e.hoje ?? g.atual, m)} → ${valC(g.alvo, m)}</span></span><b class="c-est">${t}</b>${comp ? `<span class="small muted">${comp}</span>` : ''}</div>`; }).join('')}</section>`;
  else h += `<button class="lista-link" onclick="go('cobj')"><span><b>Defina seus objetivos</b><span class="muted small">a distância é medida até eles</span></span>${setaN}</button>`;
  if(!E.ok){
    const f = E.falta;
    h += `<section class="card"><b style="font-size:15px">Para estimar, falta</b>${f.includes('banco') ? `<span class="small">Os dados desta versão. Rode o SQL novo da aba Corpo no Supabase e atualize.</span><button class="btn" onclick="carregarCorpo(true)">↻ Atualizar do banco</button>` : ''}${f.includes('composicao') ? `<span class="small">Um exame, ou valores digitados, com peso e percentual de gordura no mesmo dia.</span><button class="btn" onclick="go('ccomp')">Composição atual</button>` : ''}${f.includes('comida') ? `<span class="small">Uma dieta em uso ou ${EST.MIN_COMPLETOS} dias com todas as refeições marcadas na Nutrição.</span><button class="btn" onclick="irAba('nutricao')">Abrir a Nutrição</button>` : ''}</section>`;
    c.innerHTML = h; return;
  }
  const lin = (n, v, d, forte) => `<div class="n-item"><span><b>${n}</b>${d ? `<small>${d}</small>` : ''}</span><b class="cond"${forte ? ' style="font-size:24px"' : ''}>${v}</b></div>`, p = E.partes, dt = CP.estimativa.dias_treino, est = corridas28(), kHoje = corridasDe(diaN()).reduce((s, e) => s + kcalEsteira(e, E.peso), 0);
  const certo = Math.abs(E.saldo) > E.margem, ritmo = (E.proj.meio[28][0] + E.proj.meio[28][1] - E.peso) / 4;
  h += `<h2>A conta de hoje</h2><section class="card n-tab">${lin('Come por dia', kcalC(E.entra), E.registro ? `média de ${E.comida.completos} dias completos nas últimas 4 semanas` : `total da sua dieta; passa a valer o que você marcar com ${EST.MIN_COMPLETOS} dias completos (há ${E.comida.completos || 0})`)}
    ${lin('Gasta em repouso', kcalC(p.basal), E.basalDia ? `basal do exame de ${diaC(E.basalDia)}` : 'calculado pela massa livre de gordura')}
    ${lin('Gasta na rotina', kcalC(p.rotina), 'trabalho, casa e digestão, sem os treinos')}
    ${lin('Gasta na musculação', kcalC(p.musc), `${fmtNum(Math.round(E.semMusc * 10) / 10)} treinos por semana, diluídos em 7 dias`)}
    ${lin('Gasta nos aeróbicos', kcalC(p.esteira), est.length ? `${fmtNum(Math.round(est.length / dt * 70) / 10)} treinos por semana, diluídos em 7 dias${kHoje ? `; hoje foram ${kcalC(kHoje)}` : ''}` : 'nenhuma corrida nas últimas 4 semanas; dá para registrar no relatório do dia, na Nutrição')}
    ${p.desconto >= 5 ? lin('Desconto dos treinos', sinalC(-p.desconto), 'o que já estava na rotina e o que o corpo economiza no resto do dia') : ''}
    ${E.medido ? lin('Ajuste pela balança', sinalC(E.gasto - E.formula), `gasto real estimado: ${kcalC(E.gasto)}`) : ''}
    ${lin('Saldo por dia', sinalC(E.saldo), `margem de ${kcalC(E.margem)} para mais ou para menos${certo ? '' : ': ainda não dá para afirmar se você perde ou ganha'}`, true)}</section>`;
  if(-ritmo > E.peso * .01) h += `<section class="card" style="background:#F6EBD3"><b style="font-size:15px">Perda rápida demais</b><span class="small">Pela conta, passaria de 1% do peso por semana. Confira os registros e converse com o nutricionista.</span></section>`;
  h += `<section class="card"><label class="small muted" for="cd-rotina">Sua rotina fora do treino</label><select id="cd-rotina" onchange="salvarRotinaC(this)">${Object.entries(ROTINAS).map(([k, r]) => `<option value="${k}"${k === E.rotina ? ' selected' : ''}>${r[0]}</option>`).join('')}</select>${perfilC().rotina ? '' : `<span class="small" style="color:#8A5F00;font-weight:600">Confira: o app começou com “${ROTINAS.sentado[0].toLowerCase()}”.</span>`}</section>`;
  const mp = metC('peso'), mg = metC('gordura_pct');
  h += `<h2>Se o ritmo continuar</h2><section class="card"><table class="c-proj"><thead><tr><th scope="col">Daqui a</th><th scope="col">Peso (kg)</th><th scope="col">Gordura (%)</th></tr></thead><tbody>${[4, 8, 12].map(s => { const a = preverEm(E, 'peso', s * 7), b = preverEm(E, 'gordura_pct', s * 7), x = (r, m) => `${numC(r.min, m)} a ${numC(r.max, m)}`; return `<tr><th scope="row">${s} semanas</th><td>${x(a, mp)}</td><td>${x(b, mg)}</td></tr>`; }).join('')}</tbody></table><span class="small muted">Partida: ${valC(E.peso, mp)} e ${valC(E.F / E.peso * 100, mg)} de gordura, ${E.comExame ? 'do exame de ' + diaC(E.base.dia) : `do exame de ${diaC(E.base.dia)} corrigido pelo peso mais novo`}.${E.comExame && diasEntre(E.base.dia, E.hoje) > 120 ? ' O exame já tem mais de 4 meses.' : ''}</span></section>`;
  const fb = E.faltaBalanca;
  h += `<h2>Calibrar com a balança</h2><section class="card"><span class="small" style="line-height:1.5">${E.medido ? `Calibrado com ${E.medido.pesagens} pesagens em ${E.medido.dias} dias. A balança responde por ${Math.round(E.medido.peso * 100)}% da conta; o resto vem do basal.` : `Hoje vale o basal do último exame. Com ${EST.MIN_PESAGENS} pesagens em pelo menos ${EST.MIN_DIAS} dias, o app passa a descobrir o seu gasto real. Nas últimas 4 semanas: ${fb.pesagens} ${fb.pesagens === 1 ? 'pesagem' : 'pesagens'}${fb.dias ? ' em ' + fb.dias + ' dias' : ''}.`} Pese-se ao acordar, sempre em condições parecidas.</span>
    <div class="c-dupla"><label class="small muted">Peso (kg)<input id="cd-peso" inputmode="decimal" autocomplete="off" placeholder="${numC(E.peso, mp)}"></label><label class="small muted">Dia<input id="cd-dia" type="date" max="${diaN()}" value="${diaN()}"></label></div><button class="btn escuro" onclick="salvarPesoC()">Salvar peso</button></section>`;
  h += `<details class="card c-grupo"><summary><b>Como a conta é feita</b></summary><div class="small muted" style="display:flex;flex-direction:column;gap:8px;line-height:1.5"><span>Peso e gordura: o app compara o que você come com o que gasta e projeta dia a dia. O gasto diminui quando o corpo diminui e quando se come menos. Com pouca gordura, parte do que se perde é massa livre; quem treina 2 vezes ou mais por semana perde menos dela, e o app conta metade.</span><span>Treinos: a rotina não inclui exercício. Do gasto de cada treino, o app tira o que você já gastaria naquele tempo e 28% do resto, a média que o corpo economiza no resto do dia.</span><span>Músculo e circunferências: calorias não preveem o ganho com segurança. Vale a tendência dos seus exames no último ano. Nas últimas 4 semanas você fez ${fmtNum(Math.round(E.seriesSem))} séries por semana.</span><span>A faixa cobre cerca de 8 em cada 10 casos, supondo erro de 8% no gasto e de 8% na comida. São escolhas do app. Refeição sem registro ou anotada a menos muda o resultado.</span><span>É uma estimativa e não substitui o nutricionista. Fontes: modelo de Hall (NIH), FAO, ACSM e Compendium 2024.</span></div></details>`;
  c.innerHTML = h;
}
async function salvarRotinaC(sel){
  if(cpOcupado) return; cpOcupado = true;
  try{ await salvarC({ secao: 'perfil', dados: { rotina: sel.value } }); await carregarCorpo(false); renderDist(); toast('Rotina salva.'); }
  catch(e){ renderDist(); toast('Não salvou: ' + erroC(e), 6000); }finally{ cpOcupado = false; }
}
async function salvarPesoC(){
  const m = metC('peso'), v = lerNumC(document.getElementById('cd-peso').value), dia = document.getElementById('cd-dia').value;
  if(v == null || v < m.minimo || v > m.maximo){ toast('Peso: confira o número.'); return; } if(!dia){ toast('Escolha o dia.'); return; }
  if(cpOcupado) return; cpOcupado = true;
  try{ await salvarC({ secao: 'composicao', dia, medidas: { peso: { v } } }); await carregarCorpo(false); renderDist(); toast('Peso salvo.'); }
  catch(e){ toast('Não salvou: ' + erroC(e), 6000); }finally{ cpOcupado = false; }
}
