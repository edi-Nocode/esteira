/* Ritmo · Nutrição: dieta lida dos PDFs, busca, trocas por porção, chat da refeição e alertas */

/* ---------- dados ---------- */
let NT = store.get('nutr', null);           // { ativa, planos, pratos, config }: cópia local, funciona sem internet
let ntRef = null, ntGrupo = null;           // refeição aberta; grupo aberto na tabela
let ntRev = null;                           // cópia da dieta em conferência { id, dados, avisos, arquivos }
let ntChat = {}, ntChatOcupado = null;      // conversa por refeição (só nesta abertura do app); refeição que espera resposta
let ntArqs = [], ntPollT = null, ntPollN = 0;

const NT_GRUPOS = {
  cereais: ['Cereais, pães e raízes', '#E3A21A'], carnes_ovos: ['Carnes e ovos', '#D63A22'], leite: ['Leite e derivados', '#4A90C2'],
  leguminosas: ['Leguminosas', '#8A5F00'], oleaginosas: ['Oleaginosas', '#A84E10'], frutas: ['Frutas', '#EE7A2B'], oleos: ['Óleos e gorduras', '#C9A227'],
  acucares: ['Açúcares e doces', '#B65C8A'], verduras: ['Verduras', '#2E9C8F'], legumes: ['Legumes', '#1F6B62']
};
const ICO_PRATO = '<path d="M7 3v7a2 2 0 01-4 0V3M5 12v9M5 3v5M20 21V3c-3 1-4 4-4 8h4"/>';
const dietaN = () => NT && NT.ativa && NT.ativa.dados || null;
const refN = id => (dietaN() ? dietaN().refeicoes : []).find(r => r.id === id);
/* trocas que valem só para hoje; sem troca, vale o plano */
const diaN = () => new Date().toLocaleDateString('sv-SE');
const hojeN = id => { const h = (NT && NT.hoje || []).find(x => x.refeicao === id && x.dia === diaN()); return h ? h.dados : null; };
const itensDe = r => (hojeN(r.id) || r).itens || [];
const macrosDe = r => (hojeN(r.id) || {}).macros || r.macros;
function notaMacros(r){
  const h = hojeN(r.id), t = h && h.macros ? 'Valores do prato escolhido, estimados pela IA. Trocas feitas depois não entram na conta.'
    : h ? 'Valores do plano. Eles não são recalculados com as trocas de hoje.'
    : r.macros && r.macros.est ? 'Proteína, carbo e gordura desta refeição são estimados pelos alimentos e ajustados ao total do dia do PDF.' : '';
  return t ? `<span class="small muted">${t}</span>` : '';
}
const cfgN = k => NT && NT.config && NT.config[k] || '';
const semAc = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const nPor = n => fmtNum(Math.round(n * 100) / 100, Number.isInteger(n * 10) ? 1 : 2);
const minDe = h => { const [a, b] = String(h).split(':'); return +a * 60 + +b; };
const erroN = e => e instanceof SemConexao ? 'Sem conexão com o banco. Confira a internet e se o fluxo "Ritmo – nutrição" está ativo no n8n.' : e.message;

async function carregarNutricao(avisar){
  const st = t => { const e = document.getElementById('nt-status'); if(avisar && e) e.textContent = t; };
  if(!store.get('n8n_chave', '')){ if(avisar) toast('Digite a chave de acesso em Configurações.'); return; }
  st('carregando…');
  try{
    const d = await n8n('nutr-dados');
    if(!d || !Array.isArray(d.planos)) throw new Error('resposta inesperada do n8n');
    NT = d; store.set('nutr', d);
    if(naTela('nutricao')) renderNutricao();
    st('Atualizado.'); acompanharDieta();
  }catch(e){ st(e instanceof SemConexao && NT ? 'Sem conexão: usando o que está no aparelho.' : erroN(e)); }
}
const lendoN = () => NT && NT.planos.some(p => p.status === 'lendo');
function acompanharDieta(){
  clearTimeout(ntPollT);
  if(!lendoN()){ ntPollN = 0; return; }
  ntPollT = setTimeout(() => {
    if(document.visibilityState !== 'visible' || !naTela('nutricao')){ acompanharDieta(); return; }
    ntPollN++; carregarNutricao(false).finally(acompanharDieta);
  }, ntPollN < 40 ? 5000 : 20000);
}
const salvarN = dados => n8n('nutr-salvar', { method: 'POST', body: JSON.stringify(dados) });
function guardarN(){ store.set('nutr', NT); }

/* ---------- aba Nutrição ---------- */
const macrosTxt = m => !m ? '' : `P ${m.p ?? '—'} g · C ${m.c ?? '—'} g · G ${m.g ?? '—'} g`;
function htmlMacros(m, escuro){
  if(!m) return '';
  const c = (v, n, cor) => `<span><b class="cond">${v == null ? '—' : (m.est && n !== 'kcal' ? '≈' : '') + v}${n === 'kcal' ? '' : '<small> g</small>'}</b><i style="background:${cor}"></i>${n}</span>`;
  return `<div class="n-macros${escuro ? ' escuro' : ''}">${c(m.kcal, 'kcal', escuro ? '#fff' : '#16181D')}${c(m.p, 'proteína', '#D63A22')}${c(m.c, 'carbo', '#E3A21A')}${c(m.g, 'gordura', '#4A90C2')}</div>`;
}
/* alimentos soltos e nomes de pratos, sem repetir */
const resumoItens = r => [...new Set(itensDe(r).filter(i => !i.alt).map(i => i.prato || i.alimento.split(',')[0]))].join(', ');
function proximaRef(){
  const rs = (dietaN() ? dietaN().refeicoes : []).filter(r => r.horario); if(!rs.length) return null;
  const d = new Date(), agora = d.getHours() * 60 + d.getMinutes(), ord = [...rs].sort((a, b) => minDe(a.horario) - minDe(b.horario));
  const r = ord.find(x => minDe(x.horario) >= agora - 30);     // fica em destaque até 30 min depois da hora
  return r ? { r, falta: minDe(r.horario) - agora } : { r: ord[0], falta: minDe(ord[0].horario) + 1440 - agora, amanha: true };
}
const faltaTxt = p => p.amanha ? 'amanhã' : p.falta <= 0 ? 'agora' : p.falta < 60 ? `em ${p.falta} min` : `em ${Math.floor(p.falta / 60)} h${p.falta % 60 ? ' ' + String(p.falta % 60).padStart(2, '0') : ''}`;
const setaN = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#5E636E" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';

function renderNutricao(){
  document.getElementById('n-nav').innerHTML = navInferior('nutricao');
  const c = document.getElementById('n-conteudo'), d = dietaN(); let h = '';
  for(const p of NT ? NT.planos : []){
    if(p.status === 'lendo') h += `<section class="card" style="gap:6px"><b style="font-size:15px">Lendo os PDFs do nutricionista…</b><span class="small muted">A tabela de substituição pode levar alguns minutos. Pode sair do app: com os alertas ligados, você é avisado quando terminar.</span></section>`;
    if(p.status === 'conferir') h += `<section class="card" style="border:2px solid var(--ink)"><b style="font-size:17px">Dieta${p.data ? ' de ' + esc(p.data) : ''} para conferir</b><span class="small muted">${p.origem === 'email' ? 'Chegou por e-mail. ' : ''}Confira os horários e as quantidades antes de começar a usar.</span><button class="btn escuro" onclick="conferirDieta('${p.id}')">Conferir</button></section>`;
    if(p.status === 'erro') h += `<section class="card"><b style="font-size:15px">A leitura dos PDFs falhou</b><span class="small err">${(p.avisos.length ? p.avisos : ['A leitura não terminou.']).map(esc).join('<br>')}</span><div class="row"><button class="btn escuro" style="flex:1" onclick="lerDeNovo('${p.id}')">Tentar de novo</button><button class="btn danger" style="flex:1" onclick="descartarDieta('${p.id}')">Descartar</button></div></section>`;
  }
  if(!d){
    if(!h) h = `<section class="card" style="gap:12px"><span class="l-ico-g">${icoL(ICO_PRATO, 26)}</span><b style="font-size:17px">Sua dieta no Ritmo</b><p class="muted small" style="margin:0;line-height:1.5">Envie os PDFs do nutricionista: a dieta, as porções por refeição e a tabela de substituição. O app organiza as refeições, mostra as trocas, sugere pratos e avisa a hora de comer.</p></section>`;
    h += `<button class="btn escuro" style="min-height:52px" onclick="novosPdfs()">+ Enviar PDFs da dieta</button>`;
  }else{
    const p = proximaRef();
    if(p) h += `<section class="card" style="background:var(--ink);color:#fff;gap:12px"><div class="row" style="justify-content:space-between"><span class="small" style="color:#C9CCD3">Próxima refeição</span><b style="color:#F2B84B;font-size:14px">${faltaTxt(p)}</b></div>
      <div><div class="row" style="align-items:baseline;justify-content:space-between"><b class="cond" style="font-size:32px;line-height:1.05">${esc(p.r.nome)}</b><b class="cond" style="font-size:32px;line-height:1.05">${p.r.horario}</b></div><span class="small" style="color:#C9CCD3">${esc(resumoItens(p.r))}</span></div>
      ${htmlMacros(macrosDe(p.r), true)}
      <div class="row"><button class="btn" style="flex:1;background:transparent;color:#fff;border-color:#3A3E47" onclick="abrirRefeicao('${p.r.id}')">Ver refeição</button><button class="btn" style="flex:1;color:var(--txt)" onclick="abrirRefeicao('${p.r.id}');sugerirPratos()">Sugerir pratos</button></div></section>`;
    h += htmlAlertaN();
    h += `<input id="n-busca" type="search" placeholder="Buscar refeição, alimento ou prato" aria-label="Buscar na dieta" autocomplete="off" oninput="buscarN(this.value)">`;
    h += `<div id="n-achados" style="display:none;flex-direction:column;gap:14px"></div><div id="n-dia" style="display:flex;flex-direction:column;gap:14px">`;
    h += `<div class="row" style="justify-content:space-between;align-items:baseline"><h2>Refeições do dia</h2>${d.resumo && d.resumo.kcal ? `<span class="small muted">${Math.round(d.resumo.kcal)} kcal no dia</span>` : ''}</div>`;
    h += d.refeicoes.map(r => `<button class="m-linha" style="text-align:left" onclick="abrirRefeicao('${r.id}')"><b class="cond n-hora">${r.horario || '--:--'}</b><span style="flex:1;min-width:0;display:flex;flex-direction:column;gap:3px"><b style="font-size:16px;font-weight:600">${esc(r.nome)}${hojeN(r.id) ? ' <span class="n-troca">trocada hoje</span>' : ''}</b><span class="small muted n-corta">${esc(resumoItens(r) || r.porcoes.map(rotPorcao).join(' + '))}</span>${macrosDe(r) ? `<span class="small muted">${macrosDe(r).kcal ?? '—'} kcal · ${macrosTxt(macrosDe(r))}</span>` : ''}</span>${setaN}</button>`).join('');
    if(d.lista.length) h += `<button class="lista-link" onclick="abrirTabela(null)"><span><b>Tabela de substituição</b><span class="muted small">${d.lista.length} alimentos por grupo, com a porção de cada um</span></span>${setaN}</button>`;
    if((d.orientacoes || []).length) h += `<section class="card"><b style="font-size:15px">Orientações do nutricionista</b>${d.orientacoes.map(o => `<p class="small" style="margin:0;line-height:1.5">${esc(o)}</p>`).join('')}</section>`;
    h += `<button class="lista-link" onclick="go('nconfig')"><span><b>Dieta e alertas</b><span class="muted small">enviar PDFs, e-mail do nutricionista, alergias e horários</span></span>${setaN}</button></div>`;
  }
  if(!d) h += `<button class="lista-link" onclick="go('nconfig')"><span><b>Dieta e alertas</b><span class="muted small">e-mail do nutricionista, alergias e avisos</span></span>${setaN}</button>`;
  h += `<div class="row" style="flex-wrap:wrap"><button class="btn" onclick="carregarNutricao(true)">↻ Atualizar do banco</button><span class="small muted" id="nt-status"></span></div>`;
  const busca = document.getElementById('n-busca'), q = busca ? busca.value : '', foco = busca && document.activeElement === busca;
  c.innerHTML = h;
  if(q && document.getElementById('n-busca')){ const b = document.getElementById('n-busca'); b.value = q; if(foco) b.focus(); buscarN(q); }
}
function htmlAlertaN(){
  if(cfgN('alertas') !== 'sim' || pushAtivo()) return '';
  if(!pushSuportado()) return /iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone ? `<p class="small muted" style="margin:0">Para receber o aviso da hora de comer, abra o Ritmo pelo ícone da tela inicial.</p>` : '';
  return `<section class="card" style="flex-direction:row;align-items:center;gap:12px"><span style="flex:1;display:flex;flex-direction:column;gap:2px"><b style="font-size:15px">Alerta da hora de comer</b><span class="small muted">Avisa antes de cada refeição, mesmo com o app fechado.</span></span><button class="btn escuro" onclick="ligarAlertaN()">Ativar</button></section>`;
}
async function ligarAlertaN(){
  if(!M) await carregarMusc(false);      // a chave pública do envio vem junto com a musculação
  await ativarPush(); if(naTela('nutricao')) renderNutricao(); if(naTela('nconfig')) renderNConfig();
}

function testarAlertaN(){ n8n('nutr-teste', { method: 'POST', body: '{}' }).then(() => toast('Teste enviado. Deve chegar em alguns segundos.', 5000)).catch(e => toast('Não enviou: ' + erroN(e), 6000)); }

/* ---------- busca ---------- */
function buscarN(q){
  const caixa = document.getElementById('n-achados'), dia = document.getElementById('n-dia'), ts = semAc(q).split(/\s+/).filter(Boolean);
  caixa.style.display = ts.length ? 'flex' : 'none'; dia.style.display = ts.length ? 'none' : 'flex';
  if(!ts.length){ caixa.innerHTML = ''; return; }
  const bate = s => { const x = semAc(s); return ts.every(t => x.includes(t)); }, d = dietaN(); let h = '';
  const refs = d.refeicoes.map(r => {
    const its = itensDe(r).filter(i => bate(i.alimento + ' ' + (i.prato || '')));
    return bate(r.nome) || its.length || bate(r.nome + ' ' + resumoItens(r)) ? { r, its } : null;
  }).filter(Boolean);
  if(refs.length) h += `<h2>Na sua dieta</h2>` + refs.map(({ r, its }) => `<button class="lista-link" onclick="abrirRefeicao('${r.id}')"><span><b>${esc(r.nome)}${r.horario ? ' · ' + r.horario : ''}</b><span class="muted small">${esc(its.length ? its.map(i => i.alimento + (i.g ? ` (${fmtNum(i.g)} g)` : '')).join(', ') : resumoItens(r))}</span></span>${setaN}</button>`).join('');
  const pr = (NT.pratos || []).filter(p => bate(p.dados.nome + ' ' + p.dados.itens.map(i => i.alimento).join(' ')));
  if(pr.length) h += `<h2>Pratos guardados</h2>` + pr.map(p => htmlPrato(p.dados, p)).join('');
  const rc = (d.receitas || []).filter(r => bate(r.nome));
  if(rc.length) h += `<h2>Receitas</h2>` + rc.map(htmlReceita).join('');
  const li = d.lista.filter(l => bate(l[1])), max = 40;
  if(li.length) h += `<h2>Tabela de substituição${li.length > max ? ` · ${max} de ${li.length}` : ''}</h2><section class="card n-tab">${li.slice(0, max).map(l => linhaTab(l, 1, true)).join('')}</section>`;
  caixa.innerHTML = h || `<section class="card"><b>Nada encontrado</b><span class="small muted">Tente outro nome, como "frango", "almoço" ou "aveia".</span></section>`;
}

/* ---------- porções e tabela ---------- */
const nomeGr = g => (NT_GRUPOS[g] || [g, '#999'])[0], corGr = g => (NT_GRUPOS[g] || [g, '#999'])[1];
const rotPorcao = p => p.livre ? `${nomeGr(p.grupo)} à vontade` : p.g ? `${nomeGr(p.grupo)} ${fmtNum(p.g)} g` : p.porcoes ? `${nPor(p.porcoes)} de ${nomeGr(p.grupo).toLowerCase()}` : nomeGr(p.grupo);
/* linha da tabela já multiplicada pelas porções da refeição */
function linhaTab(l, n, comGrupo){
  const [g, nome, medida, q, un] = l, qt = q ? q * n : null;
  const med = medida ? (n === 1 ? medida : `${nPor(n)} × ${medida}`) : '';
  return `<div class="n-item"><i style="background:${corGr(g)}"></i><span><b>${esc(nome)}</b><small>${esc([comGrupo ? nomeGr(g) : '', med].filter(Boolean).join(' · ')) || '&nbsp;'}</small></span><b class="cond">${qt ? fmtNum(qt >= 20 ? Math.round(qt) : Math.round(qt * 10) / 10) + ' ' + un : ''}</b></div>`;
}
function abrirTabela(grupo, refId){
  ntGrupo = grupo; ntRef = refId || null; go('ntabela');
}
function renderTabela(){
  const d = dietaN(); if(!d) return go('nutricao');
  const r = ntRef && refN(ntRef), p = r && r.porcoes.find(x => x.grupo === ntGrupo), n = p && p.porcoes || 1;
  document.getElementById('nb-voltar').onclick = () => r ? abrirRefeicao(r.id) : go('nutricao');
  document.getElementById('nb-titulo').textContent = r ? 'Trocar ' + nomeGr(ntGrupo).toLowerCase() : 'Substituições';
  const grupos = Object.keys(NT_GRUPOS).filter(g => d.lista.some(l => l[0] === g));
  if(!ntGrupo) ntGrupo = grupos[0];
  document.getElementById('nb-grupos').innerHTML = r ? '' : grupos.map(g => `<button class="chip${g === ntGrupo ? ' on' : ''}" onclick="ntGrupo='${g}';renderTabela()">${nomeGr(g)}</button>`).join('');
  document.getElementById('nb-info').innerHTML = !r ? 'Quantidade de <b>1 porção</b> de cada alimento.'
    : p.livre ? `No ${esc(r.nome.toLowerCase())}: à vontade.` : p.g ? `${esc(r.nome)}: <b>${fmtNum(p.g)} g</b> no total, à sua escolha.`
    : `${esc(r.nome)}: <b>${nPor(n)} ${n > 1 ? 'porções' : 'porção'}</b>. As quantidades já estão multiplicadas. Escolha um alimento, ou divida as porções entre dois.`;
  const q = semAc(document.getElementById('nb-busca').value).trim();
  const li = d.lista.filter(l => l[0] === ntGrupo && (!q || semAc(l[1]).includes(q)));
  document.getElementById('nb-lista').innerHTML = li.length ? li.map(l => linhaTab(l, n)).join('') : '<p class="small muted" style="margin:0;padding:10px 0">Nada com esse nome neste grupo.</p>';
}

/* ---------- refeição ---------- */
function abrirRefeicao(id){ ntRef = id; go('nref'); }
const htmlReceita = r => `<details class="card n-rec"><summary><b>${esc(r.nome)}</b> · modo de preparo</summary><ol>${r.passos.map(p => `<li>${esc(p)}</li>`).join('')}</ol></details>`;
function renderRefeicao(){
  const r = refN(ntRef); if(!r) return go('nutricao');
  document.getElementById('nr-titulo').textContent = r.nome;
  let h = `<section class="card"><div class="row" style="flex-wrap:wrap"><label class="n-campo-h" for="nr-hora">Horário<input id="nr-hora" type="time" value="${r.horario || ''}" onchange="mudarHora(this.value,null)"></label><label class="sw" style="flex:1;justify-content:flex-end">Avisar<input type="checkbox" ${r.alerta !== false ? 'checked' : ''} onchange="mudarHora(null,this.checked)"></label></div>
    ${htmlMacros(macrosDe(r))}${notaMacros(r)}${r.obs ? `<p class="small" style="margin:0;line-height:1.5">${esc(r.obs)}</p>` : ''}</section>`;
  const its = itensDe(r), hoje = hojeN(r.id);
  if(its.length){
    const blocos = []; its.forEach(i => { const u = blocos[blocos.length - 1]; if(u && u.p === i.prato) u.l.push(i); else blocos.push({ p: i.prato, l: [i] }); });
    h += `<div class="row" style="justify-content:space-between"><h2>${hoje ? 'Hoje, com as suas trocas' : 'No plano'}</h2>${hoje ? '<button class="btn" onclick="voltarAoPlano()">Voltar ao plano</button>' : ''}</div><section class="card n-tab" id="nr-itens">${blocos.map(b => (b.p ? `<b class="n-prato">${esc(b.p)}</b>` : '') + b.l.map(i => `<div class="n-item${b.p ? ' dentro' : ''}">${i.novo ? `<i style="background:${corGr(i.grupo)}"></i>` : ''}<span><b>${esc(i.alimento)}</b><small>${esc(i.medida || '')}${i.alt ? ' · alternativa' : ''}</small></span><b class="cond">${i.g ? fmtNum(i.g) + ' ' + (i.un || 'g') : ''}</b></div>`).join('')).join('')}</section>`;
  }
  h += `<h2>Trocar ou pedir sugestão</h2><section class="card" id="nr-conversa"><div id="nr-chat" class="n-chat" role="log" aria-live="polite"></div>
    <div class="row n-atalhos">${['Sugerir pratos', 'Trocar a proteína', 'Algo mais rápido'].map(t => `<button class="chip" onclick="mandarChat('${t}')">${t}</button>`).join('')}</div>
    <form class="row" onsubmit="event.preventDefault();mandarChat()"><input id="nr-msg" maxlength="400" autocomplete="off" enterkeyhint="send" aria-label="Escreva o que quer trocar ou comer" placeholder="Ex.: não quero arroz hoje"><button class="n-enviar" id="nr-ir" aria-label="Enviar">${icoL('<path d="M12 19V5M6 11l6-6 6 6"/>', 22)}</button></form></section>`;
  if(its.length){
    const nomes = new Set(its.map(i => semAc(i.prato)).filter(Boolean));
    h += (dietaN().receitas || []).filter(x => nomes.has(semAc(x.nome))).map(htmlReceita).join('');
  }
  if(r.porcoes.length) h += `<h2>Trocas permitidas</h2><section class="card n-tab">${r.porcoes.map(p => {
    const tem = dietaN().lista.some(l => l[0] === p.grupo);
    return `<${tem ? `button onclick="abrirTabela('${p.grupo}','${r.id}')"` : 'div'} class="n-item"><i style="background:${corGr(p.grupo)}"></i><span><b>${nomeGr(p.grupo)}</b><small>${tem ? 'ver opções' : 'sem opções na tabela'}</small></span><b class="cond">${p.livre ? 'à vontade' : p.g ? fmtNum(p.g) + ' g' : p.porcoes ? nPor(p.porcoes) + (p.porcoes > 1 ? ' porções' : ' porção') : ''}</b>${tem ? setaN : ''}</${tem ? 'button' : 'div'}>`; }).join('')}</section>`;
  h += `<div id="nr-pratos" class="n-pratos"></div>`;
  const msg = document.getElementById('nr-msg'), rasc = msg && naTela('nref') && msg.dataset.ref === r.id ? msg.value : '';
  document.getElementById('nr-conteudo').innerHTML = h;
  const novoMsg = document.getElementById('nr-msg'); novoMsg.dataset.ref = r.id; novoMsg.value = rasc;
  renderChat(); renderPratosRef();
}
function renderPratosRef(){
  const el = document.getElementById('nr-pratos'); if(!el || !naTela('nref')) return;
  const guard = (NT.pratos || []).filter(p => p.refeicao === ntRef);
  el.innerHTML = guard.length ? `<h2>Pratos guardados</h2>${guard.map(p => htmlPrato(p.dados, p)).join('')}` : '';
}

/* ---------- conversa da refeição ---------- */
const chatDe = id => ntChat[id] = ntChat[id] || [];
const qtdN = o => o.g ? fmtNum(o.g) + ' ' + (o.un || 'g') : '';
/* medida caseira já multiplicada: 2,5 porções de "2 coxas médias" viram "5 coxas médias"; quando a conta não fecha em inteiro, fica "2,5 × …" */
function medidaVezes(o){
  if(!o.medida || !o.porcoes) return null; if(o.porcoes === 1) return o.medida;
  const m = /^(\d+(?:,\d+)?) (.+)$/.exec(o.medida), n = m && Math.round(+m[1].replace(',', '.') * o.porcoes * 100) / 100;
  return m && +m[1].replace(',', '.') >= 2 && Number.isInteger(n) ? n + ' ' + m[2] : nPor(o.porcoes) + ' × ' + o.medida;
}
function htmlTroca(t, mi, ti){
  const de = t.sai.map(x => `${esc(x.alimento)}${x.g ? ' ' + qtdN(x) : ''}`).join(' + ');
  if(t.feito) return `<div class="n-feito"><span><b>✓ ${t.feito === 'tirar' ? `${de} saiu` : `${de} → ${esc(t.feito.alimento)} ${qtdN(t.feito)}`}</b><small>Vale só para hoje.</small></span>${t.desfazer && ntUltima === t ? `<button class="btn" onclick="desfazerTroca()">Desfazer</button>` : ''}</div>`;
  return `<div class="n-opcoes"><span class="small muted">No lugar de ${de}:</span>${t.opcoes.map((o, k) => `<button class="n-op" onclick="escolherTroca(${mi},${ti},${k})"><i style="background:${corGr(o.grupo)}"></i><span><b>${esc(o.alimento)}</b><small>${o.medida ? esc(medidaVezes(o)) : nomeGr(o.grupo)}</small></span><b class="cond">${qtdN(o)}</b></button>`).join('')}<button class="n-so" onclick="escolherTroca(${mi},${ti},-1)">Só tirar, sem repor</button></div>`;
}
function renderChat(){
  const el = document.getElementById('nr-chat'); if(!el || !naTela('nref')) return;
  const ms = chatDe(ntRef), espera = ntChatOcupado === ntRef;
  el.innerHTML = (ms.length ? '' : '<span class="small muted" style="line-height:1.5">Diga o que quer trocar ou comer. As opções aparecem já na quantidade certa e a troca só é feita quando você escolher.</span>')
    + ms.map((m, mi) => m.eu ? `<div class="n-eu">${esc(m.t)}</div>` : `<div class="n-ia${m.erro ? ' err' : ''}">${esc(m.t)}</div>${(m.trocas || []).map((t, ti) => htmlTroca(t, mi, ti)).join('')}${(m.pratos || []).map((p, pi) => htmlPrato(p, null, mi, pi)).join('')}`).join('')
    + (espera ? '<div class="n-ia muted">Vendo as opções…</div>' : '');
  document.getElementById('nr-ir').disabled = !!ntChatOcupado;
  document.querySelectorAll('.n-atalhos button').forEach(b => b.disabled = !!ntChatOcupado);
}
async function mandarChat(texto){
  const id = ntRef, inp = document.getElementById('nr-msg'), t = (texto || inp.value).trim(); if(!t || ntChatOcupado) return;
  const ms = chatDe(id), rola = () => { const f = document.querySelectorAll('#nr-chat .n-eu'); if(naTela('nref') && ntRef === id && f.length) f[f.length - 1].scrollIntoView({ block: 'start', behavior: 'smooth' }); };
  // o que a pessoa viu, em texto, para a IA entender "e com peixe?"
  const historico = ms.filter(m => !m.erro).slice(-8).map(m => ({ eu: !!m.eu, t: m.eu ? m.t : [m.t, ...(m.trocas || []).map(x => x.feito ? `(Escolheu ${x.feito === 'tirar' ? 'só tirar' : x.feito.alimento})` : 'Opções: ' + x.opcoes.map(o => o.alimento).join(', ')), ...(m.pratos || []).map(p => 'Prato: ' + p.nome)].join(' ') }));
  const vistos = ms.flatMap(m => (m.pratos || []).map(p => p.nome));
  ms.push({ eu: true, t }); if(!texto) inp.value = '';
  ntChatOcupado = id; renderChat(); rola();
  try{
    const r = await n8n('nutr-chat', { method: 'POST', timeout: 95000, body: JSON.stringify({ refeicao: id, dia: diaN(), mensagem: t, historico, vistos }) });
    ms.push({ t: r.resposta, trocas: r.trocas || [], pratos: r.pratos || [] });
  }catch(e){ ms.push({ t: erroN(e), erro: true }); }
  ntChatOcupado = null; renderChat(); rola();
}
function sugerirPratos(){ mandarChat('Sugerir pratos'); }

let ntUltima = null;       // última troca feita nesta tela: é a que dá para desfazer
async function gravarHoje(id, dados){
  const dia = diaN();
  try{ await salvarN({ secao: 'hoje', dia, refeicao: id, dados }); }catch(e){ toast('Não trocou: ' + erroN(e), 6000); return false; }
  NT.hoje = [...(NT.hoje || []).filter(x => !(x.refeicao === id && x.dia === dia)), ...(dados ? [{ dia, refeicao: id, dados }] : [])]; guardarN(); return true;
}
let ntGravando = false;
async function escolherTroca(mi, ti, k){
  if(ntGravando) return;
  const id = ntRef, r = refN(id), t = chatDe(id)[mi].trocas[ti], antes = hojeN(id), itens = itensDe(r).map(i => ({ ...i }));
  // confere se o que sai ainda está na refeição (outra troca pode ter mudado a lista)
  const pos = t.sai.map(x => itens[x.i] && itens[x.i].alimento === x.alimento && itens[x.i].g === x.g ? x.i : itens.findIndex(i => i.alimento === x.alimento && i.g === x.g));
  if(pos.some(p => p < 0)){ toast('A refeição mudou depois desta sugestão. Peça a troca de novo.', 5000); return; }
  const o = k < 0 ? null : t.opcoes[k], prim = Math.min(...pos);
  const novos = itens.flatMap((x, i) => !pos.includes(i) ? [x] : o && i === prim ? [{ prato: x.prato || null, alimento: o.alimento, medida: medidaVezes(o), g: o.g, un: o.un, grupo: o.grupo, porcoes: o.porcoes, novo: true }] : []);
  ntGravando = true;
  if(await gravarHoje(id, { ...(antes || {}), itens: novos })){ t.feito = o || 'tirar'; t.desfazer = { id, antes }; ntUltima = t; }
  ntGravando = false; if(naTela('nref') && ntRef === id) renderRefeicao();
}
async function desfazerTroca(){
  const t = ntUltima; if(!t || ntGravando) return; ntGravando = true;
  if(await gravarHoje(t.desfazer.id, t.desfazer.antes)){ delete t.feito; delete t.desfazer; ntUltima = null; }
  ntGravando = false; renderRefeicao();
}
async function voltarAoPlano(){ if(await gravarHoje(ntRef, null)){ ntUltima = null; renderRefeicao(); toast('A refeição voltou ao plano.'); } }
/* prato inteiro no lugar da refeição; creatina e água do plano continuam */
async function usarPrato(p){
  const id = ntRef, r = refN(id), fica = r.itens.filter(i => /creatina|^agua/.test(semAc(i.alimento)));
  const itens = [...p.itens.map(x => ({ prato: p.nome, alimento: x.alimento, medida: medidaVezes(x), g: x.g, un: x.un, grupo: x.grupo, porcoes: x.porcoes, novo: true })), ...fica];
  if(await gravarHoje(id, { itens, macros: { ...p.macros, est: true } })){ ntUltima = null; renderRefeicao(); toast('Prato definido para hoje.'); document.getElementById('nr-itens').scrollIntoView({ block: 'center' }); }
}
function htmlPrato(p, guardado, mi, pi){
  const conf = (p.conferencia || []).filter(c => !c.livre), ruins = conf.filter(c => c.ok === false), duvida = conf.filter(c => c.ok == null);
  const selo = ruins.length || (p.extras || []).length
    ? `<span class="small n-selo alerta">Confira: ${[...ruins.map(c => `${nomeGr(c.grupo).toLowerCase()} ${nPor(c.tem || 0)} de ${c.g ? fmtNum(c.g) + ' g' : nPor(c.alvo)}`), ...(p.extras || []).map(g => nomeGr(g).toLowerCase() + ' não está nesta refeição')].join('; ')}</span>`
    : duvida.length ? `<span class="small n-selo alerta">Tem alimento fora da tabela: ${duvida.map(c => nomeGr(c.grupo).toLowerCase()).join(', ')} não foi conferido</span>`
    : conf.length ? '<span class="small n-selo">✓ Fecha com as porções da refeição</span>' : '<span class="small muted">Sem porções no PDF para conferir</span>';
  return `<article class="card"><div class="row" style="align-items:baseline"><b class="cond" style="flex:1;font-size:24px;line-height:1.1">${esc(p.nome)}</b>${p.minutos ? `<span class="small muted">${p.minutos} min</span>` : ''}</div>${selo}
    <div class="n-tab">${p.itens.map(x => `<div class="n-item"><i style="background:${corGr(x.grupo)}"></i><span><b>${esc(x.alimento)}</b><small>${medidaVezes(x) ? esc(medidaVezes(x)) : ''}</small></span><b class="cond">${fmtNum(x.g)} ${x.un}</b></div>`).join('')}</div>
    <span class="small muted">≈ ${p.macros.kcal} kcal · ${macrosTxt(p.macros)} (estimativa da IA)</span>
    ${p.preparo.length ? `<details class="n-rec"><summary>Modo de preparo</summary><ol>${p.preparo.map(x => `<li>${esc(x)}</li>`).join('')}</ol></details>` : ''}
    <div class="row">${guardado ? `${naTela('nref') ? `<button class="btn escuro" style="flex:1" onclick="usarPrato(NT.pratos.find(x=>x.id==='${guardado.id}').dados)">Usar hoje</button>` : ''}<button class="btn danger" style="flex:1" onclick="excluirPrato('${guardado.id}')">Excluir</button>` : `<button class="btn escuro" style="flex:1" onclick="usarPrato(chatDe(ntRef)[${mi}].pratos[${pi}])">Usar hoje</button>${p.guardado ? '<span class="small ok" style="flex:1;text-align:center">✓ Guardado</span>' : `<button class="btn" style="flex:1" onclick="guardarPrato(${mi},${pi})">Guardar</button>`}`}</div></article>`;
}
async function guardarPrato(mi, pi){
  const ref = ntRef, p = chatDe(ref)[mi].pratos[pi], id = uuidL(), dados = { ...p }; delete dados.guardado;
  try{ await salvarN({ secao: 'prato', id, refeicao: ref, dados }); }catch(e){ toast('Não guardou: ' + erroN(e), 6000); return; }
  p.guardado = true; NT.pratos = [{ id, refeicao: ref, dados }, ...(NT.pratos || [])]; guardarN(); renderChat(); renderPratosRef(); toast('Prato guardado.');
}
async function excluirPrato(id){
  if(!confirm('Excluir este prato dos guardados?')) return;
  try{ await salvarN({ secao: 'prato_excluir', id }); }catch(e){ toast('Não excluiu: ' + erroN(e), 6000); return; }
  NT.pratos = NT.pratos.filter(p => p.id !== id); guardarN();
  if(naTela('nref')) renderPratosRef(); else renderNutricao();
}
async function mudarHora(hora, alerta){
  const r = refN(ntRef), novo = { horario: hora == null ? r.horario || '' : hora, alerta: alerta == null ? r.alerta !== false : alerta };
  try{ await salvarN({ secao: 'refeicao', refeicao: r.id, ...novo }); r.horario = novo.horario || null; r.alerta = novo.alerta; guardarN(); toast(novo.alerta && novo.horario ? `${r.nome}: aviso ${+cfgN('antecedencia') ? cfgN('antecedencia') + ' min antes das' : 'às'} ${novo.horario}.` : 'Salvo.'); }
  catch(e){ toast('Não salvou: ' + erroN(e), 6000); renderRefeicao(); }
}

/* ---------- enviar PDFs ---------- */
function novosPdfs(){ ntArqs = []; go('nenviar'); renderPdfs(); }
function escolherPdfs(inp){
  for(const a of [...inp.files]){
    if(!/pdf/i.test(a.type) && !/\.pdf$/i.test(a.name)){ toast(`${a.name} não é PDF.`); continue; }
    if(ntArqs.length >= 6){ toast('Até 6 PDFs por vez.'); break; }
    if(ntArqs.some(x => x.name === a.name && x.size === a.size)) continue;
    ntArqs.push(a);
  }
  inp.value = ''; renderPdfs();
}
function renderPdfs(){
  document.getElementById('ne-lista').innerHTML = ntArqs.map((a, i) => `<div class="m-linha"><span style="flex:1;min-width:0"><b style="font-size:15px;overflow-wrap:anywhere">${esc(a.name)}</b><br><span class="small muted">${fmtNum(Math.max(.1, Math.round(a.size / 104858) / 10))} MB</span></span><button class="ico" onclick="ntArqs.splice(${i},1);renderPdfs()" aria-label="Remover ${esc(a.name)}">✕</button></div>`).join('');
  const b = document.getElementById('ne-ir'); b.disabled = !ntArqs.length; b.style.opacity = ntArqs.length ? 1 : .5;
  b.textContent = ntArqs.length ? `Enviar ${ntArqs.length} ${ntArqs.length === 1 ? 'PDF' : 'PDFs'}` : 'Escolha os PDFs';
  document.getElementById('ne-status').textContent = '';
}
const base64De = a => new Promise((ok, falha) => { const f = new FileReader(); f.onload = () => ok(String(f.result).split(',')[1] || ''); f.onerror = () => falha(new Error('não consegui abrir ' + a.name)); f.readAsDataURL(a); });
let ntEnvioId = null;
async function enviarPdfs(){
  const b = document.getElementById('ne-ir'), st = document.getElementById('ne-status'); if(b.disabled) return;
  if(ntArqs.reduce((t, a) => t + a.size, 0) > 10e6){ st.innerHTML = '<span class="err">Os PDFs passam de 10 MB. Envie em partes.</span>'; return; }
  b.disabled = true; st.textContent = 'Enviando…'; ntEnvioId = ntEnvioId || uuidL();   // o mesmo código numa nova tentativa não duplica
  try{
    const arquivos = []; for(const a of ntArqs) arquivos.push({ nome: a.name, b64: await base64De(a) });
    await n8n('nutr-enviar', { method: 'POST', timeout: 90000, body: JSON.stringify({ id: ntEnvioId, arquivos }) });
    ntEnvioId = null; ntArqs = []; irAba('nutricao'); toast('PDFs enviados. A leitura já começou.'); carregarNutricao(false);
  }catch(e){ b.disabled = false; st.innerHTML = `<span class="err">${esc(erroN(e))}</span>`; }
}

/* ---------- conferir dieta ---------- */
function conferirDieta(id){
  const p = NT.planos.find(x => x.id === id); if(!p || !p.dados) return;
  if(!ntRev || ntRev.id !== id) ntRev = { id, dados: JSON.parse(JSON.stringify(p.dados)), avisos: p.avisos || [], arquivos: p.arquivos || [] };
  // horário que não veio no PDF: aproveita o da dieta em uso
  if(!ntRev.herdou){ ntRev.herdou = true; ntRev.dados.refeicoes.forEach(r => { const a = refN(r.id); if(r.horaSugerida && a && a.horario) r.horario = a.horario; if(a) r.alerta = a.alerta !== false; }); }
  go('nrev');
}
function editarDieta(){ ntRev = { id: NT.ativa.id, emUso: true, dados: JSON.parse(JSON.stringify(dietaN())), avisos: [], arquivos: (NT.planos.find(p => p.id === NT.ativa.id) || {}).arquivos || [] }; go('nrev'); }
const linhasItens = r => r.itens.map(i => [i.alimento, i.medida || '', i.g ? fmtNum(i.g) : ''].join(' | ')).join('\n');
function renderRevisao(){
  if(!ntRev) return go('nutricao');
  const d = ntRev.dados, at = dietaN(); let h = '';
  document.getElementById('nv-titulo').textContent = ntRev.emUso ? 'Editar dieta' : 'Conferir dieta';
  document.getElementById('nv-ir').textContent = ntRev.emUso ? 'Salvar alterações' : 'Usar esta dieta';
  if(ntRev.avisos.length) h += `<section class="card" style="background:#F2B84B;gap:6px">${ntRev.avisos.map(a => `<span class="small">${esc(a)}</span>`).join('')}</section>`;
  if(!ntRev.emUso && at){
    const falta = []; if(!d.refeicoes.length) falta.push('As refeições atuais continuam valendo.'); if(!d.lista.length) falta.push('A tabela de substituição atual continua valendo.');
    if(falta.length) h += `<p class="small muted" style="margin:0">${falta.join(' ')}</p>`;
  }
  const re = d.resumo;
  h += `<section class="card"><b style="font-size:15px">${d.data ? 'Dieta de ' + esc(d.data) : 'O que foi lido'}</b><span class="small muted">${d.refeicoes.length} refeições · ${d.lista.length} alimentos na tabela · ${(d.receitas || []).length} receitas</span>${re ? `<span class="small">Total do dia: <b>${Math.round(re.kcal || 0)} kcal</b> · P ${fmtNum(um1(re.p))} g · C ${fmtNum(um1(re.c))} g · G ${fmtNum(um1(re.g))} g</span>` : ''}
    ${ntRev.arquivos.length ? `<div class="row" style="flex-wrap:wrap">${ntRev.arquivos.map(a => `<a class="btn" style="text-decoration:none;color:inherit;display:inline-flex;align-items:center" target="_blank" rel="noopener" href="${esc(n8nUrl('nutr-pdf?v=' + a.ver))}">Ver ${esc(a.nome)}</a>`).join('')}</div>` : ''}</section>`;
  h += d.refeicoes.map((r, i) => `<section class="card" aria-label="${esc(r.nome)}"><div class="row"><b style="flex:1;font-size:17px">${esc(r.nome)}</b><input type="time" aria-label="Horário: ${esc(r.nome)}" style="width:128px" value="${r.horario || ''}" onchange="ntRev.dados.refeicoes[${i}].horario=this.value||null;delete ntRev.dados.refeicoes[${i}].horaSugerida"></div>
    <span class="small muted" style="line-height:1.5">${esc(r.itens.map(x => x.alimento + (x.g ? ` ${fmtNum(x.g)} g` : '')).join(' · '))}</span>
    ${r.porcoes.length ? `<span class="small" style="line-height:1.5"><b>Porções:</b> ${esc(r.porcoes.map(rotPorcao).join(' + '))}</span>` : ''}
    <details><summary>Corrigir alimentos e macros</summary><div style="display:flex;flex-direction:column;gap:10px;margin-top:6px">
      <label class="small muted" for="nv-it-${i}">Um alimento por linha: alimento | medida | gramas</label><textarea id="nv-it-${i}" rows="${Math.min(12, r.itens.length + 1)}" class="n-area" onchange="lerItens(${i},this.value)">${esc(linhasItens(r))}</textarea>
      <div class="m-campos">${[['kcal', 'kcal'], ['p', 'Proteína'], ['c', 'Carbo'], ['g', 'Gordura']].map(([k, n]) => `<label>${n}<input type="number" inputmode="decimal" min="0" value="${r.macros && r.macros[k] != null ? r.macros[k] : ''}" onchange="mudarMacro(${i},'${k}',this.value)"></label>`).join('')}</div>
      ${r.porcoes.filter(p => p.porcoes || p.g).length ? `<div class="m-campos" style="grid-template-columns:repeat(2,minmax(0,1fr))">${r.porcoes.map((p, k) => p.porcoes || p.g ? `<label>${nomeGr(p.grupo)}${p.g ? ' (g)' : ' (porções)'}<input type="number" inputmode="decimal" min="0" step="0.1" value="${p.porcoes || p.g}" onchange="mudarPorcao(${i},${k},this.value)"></label>` : '').join('')}</div>` : ''}
    </div></details></section>`).join('');
  h += `<div class="status" id="nv-status" role="status"></div>`;
  if(!ntRev.emUso) h += `<div class="row">${ntRev.arquivos.length ? `<button class="btn" style="flex:1" onclick="lerDeNovo('${ntRev.id}',true)">Ler os PDFs de novo</button>` : ''}<button class="btn danger" style="flex:1" onclick="descartarDieta('${ntRev.id}')">Descartar</button></div>`;
  document.getElementById('nv-conteudo').innerHTML = h;
}
const um1 = n => Math.round((n || 0) * 10) / 10;
const numIn = v => { const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) && n >= 0 ? n : null; };
function lerItens(i, txt){
  const r = ntRev.dados.refeicoes[i], antes = r.itens;
  r.itens = txt.split('\n').map(l => l.split('|').map(x => x.trim())).filter(c => c[0]).map((c, k) => {
    const v = antes.find(a => a.alimento === c[0] && a.medida === (c[1] || null)) || antes.find(a => a.alimento === c[0]) || (antes.length === txt.split('\n').filter(x => x.trim()).length ? antes[k] : null) || {};
    return { prato: v.prato || null, alimento: c[0].slice(0, 120), medida: (c[1] || '').slice(0, 80) || null, g: numIn((c[2] || '').replace(/\s*g$/i, '')), alt: v.alt === true };
  });
}
function mudarMacro(i, k, v){ const r = ntRev.dados.refeicoes[i]; r.macros = r.macros || { kcal: null, p: null, c: null, g: null }; r.macros[k] = numIn(v); r.macros.est = false; }
function mudarPorcao(i, k, v){ const p = ntRev.dados.refeicoes[i].porcoes[k], n = numIn(v); if(!n) return; if(p.g) p.g = n; else p.porcoes = n; }
async function salvarRevisao(){
  const b = document.getElementById('nv-ir'), st = document.getElementById('nv-status'); if(b.disabled) return;
  const sem = ntRev.dados.refeicoes.filter(r => !r.horario);
  if(sem.length && !confirm(`Sem horário: ${sem.map(r => r.nome).join(', ')}. Continuar sem alerta nessas refeições?`)) return;
  ntRev.dados.refeicoes.forEach(r => delete r.horaSugerida);
  b.disabled = true; st.innerHTML = '<span class="muted">Salvando…</span>';
  try{
    await salvarN({ secao: 'config', fuso: Intl.DateTimeFormat().resolvedOptions().timeZone });
    await salvarN({ secao: ntRev.emUso ? 'plano' : 'ativar', id: ntRev.id, dados: ntRev.dados });
    toast(ntRev.emUso ? 'Dieta salva.' : 'Dieta em uso.'); ntRev = null; ntChat = {}; ntUltima = null; b.disabled = false;
    await carregarNutricao(false); go('nutricao');
  }catch(e){ b.disabled = false; st.innerHTML = `<span class="err">${esc(erroN(e))}</span>`; }
}
async function lerDeNovo(id, novo){
  if(novo && !confirm('Ler os PDFs de novo? A IA cobra outra vez, e as correções feitas aqui se perdem.')) return;
  try{ await n8n('nutr-refazer', { method: 'POST', body: JSON.stringify({ id, novo: !!novo }) }); ntRev = null; await carregarNutricao(false); go('nutricao'); }
  catch(e){ toast(erroN(e), 6000); }
}
async function descartarDieta(id){
  if(!confirm('Descartar esta leitura? Os PDFs dela são apagados do banco.')) return;
  try{ await salvarN({ secao: 'descartar', id }); ntRev = null; await carregarNutricao(false); go('nutricao'); }catch(e){ toast(erroN(e), 6000); }
}

/* ---------- dieta e alertas ---------- */
function renderNConfig(){
  const on = cfgN('alertas') === 'sim', d = dietaN(), antigas = (NT ? NT.planos : []).filter(p => p.status === 'arquivada');
  document.getElementById('nc-conteudo').innerHTML = `
    <section class="card"><b style="font-size:16px">Dieta</b><span class="small muted">${d ? `Em uso${d.data ? ': ' + esc(d.data) : ''}${d.nutricionista ? ' · ' + esc(d.nutricionista) : ''}` : 'Nenhuma dieta em uso.'}</span>
      <button class="btn escuro" onclick="novosPdfs()">Enviar PDFs</button>${d ? '<button class="btn" onclick="editarDieta()">Editar a dieta em uso</button>' : ''}
      ${antigas.length ? `<details><summary>Dietas anteriores (${antigas.length})</summary>${antigas.map(p => `<div class="small" style="padding:6px 0">${esc(p.data || new Date(p.criado_em).toLocaleDateString('pt-BR'))} ${p.arquivos.map(a => `<a style="color:var(--acc-txt);margin-left:8px" target="_blank" rel="noopener" href="${esc(n8nUrl('nutr-pdf?v=' + a.ver))}">${esc(a.nome)}</a>`).join('')}</div>`).join('')}</details>` : ''}</section>
    <section class="card"><b style="font-size:16px">E-mail do nutricionista</b><p class="small muted" style="margin:0;line-height:1.5">Quando chegar um e-mail deste endereço com PDF, a dieta é lida sozinha e aparece aqui para você conferir. Para mais de um, separe por vírgula.</p>
      <input id="nc-emails" type="email" multiple inputmode="email" autocapitalize="off" spellcheck="false" autocomplete="off" aria-label="E-mail do nutricionista" placeholder="nome@clinica.com.br" value="${esc(cfgN('emails'))}" onchange="mudarCfgN('emails',this.value)"></section>
    <section class="card"><b style="font-size:16px">Alergias e o que você não come</b><p class="small muted" style="margin:0;line-height:1.5">Separe por vírgula. Nenhuma sugestão de prato com essas palavras é mostrada. Não cobre derivados com outro nome: em caso de alergia, confira sempre os ingredientes.</p>
      <input id="nc-evitar" autocomplete="off" aria-label="Alergias e o que você não come" placeholder="Ex.: camarão, amendoim" value="${esc(cfgN('evitar'))}" onchange="mudarCfgN('evitar',this.value)"></section>
    <section class="card"><div class="card-h"><b>Hora de comer</b><span class="estado${on && pushAtivo() ? ' on' : ''}">${!on ? 'Desligado' : pushAtivo() ? 'Ligado' : 'Falta ativar'}</span></div>
      <label class="sw">Avisar antes das refeições<input type="checkbox" ${on ? 'checked' : ''} onchange="mudarCfgN('alertas',this.checked?'sim':'nao')"></label>
      <label class="small muted" for="nc-ant">Quanto tempo antes</label><select id="nc-ant" onchange="mudarCfgN('antecedencia',this.value)">${[0, 5, 10, 15, 30, 60].map(n => `<option value="${n}" ${+cfgN('antecedencia') === n ? 'selected' : ''}>${n ? n + ' minutos antes' : 'Na hora'}</option>`).join('')}</select>
      ${on && !pushAtivo() ? (pushSuportado() ? '<button class="btn escuro" onclick="ligarAlertaN()">Ativar neste aparelho</button>' : '<span class="small muted">No iPhone, abra o Ritmo pelo ícone da tela inicial para ativar.</span>') : ''}
      ${on && pushAtivo() ? '<button class="btn" onclick="testarAlertaN()">Enviar teste</button>' : ''}
      <span class="small muted">O horário de cada refeição se muda dentro dela.</span></section>`;
}
async function mudarCfgN(k, v){
  try{ await salvarN({ secao: 'config', [k]: v.trim() }); if(NT){ NT.config = { ...NT.config, [k]: v.trim() }; guardarN(); } toast('Salvo.'); }
  catch(e){ toast('Não salvou: ' + erroN(e), 6000); }
  renderNConfig();
}

/* ---------- aberturas ---------- */
document.addEventListener('visibilitychange', () => { if(document.visibilityState === 'visible' && naTela('nutricao')){ renderNutricao(); carregarNutricao(false); } });
/* toque na notificação */
function abrirDoAviso(aba){ if(aba === 'nutricao' && !run && !store.get('musc_sessao', null)) irAba('nutricao'); }
if('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => { if(e.data && e.data.aba) abrirDoAviso(e.data.aba); });
