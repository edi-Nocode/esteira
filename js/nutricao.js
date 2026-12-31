/* Ritmo · Nutrição: dieta lida dos PDFs, busca, trocas por porção, chat da refeição, registro do que foi comido, relatório do dia e alertas */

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
const hojeN = (id, dia = diaN()) => { const h = (NT && NT.hoje || []).find(x => x.refeicao === id && x.dia === dia); return h ? h.dados : null; };
const itensDe = (r, dia) => (hojeN(r.id, dia) || r).itens || [];
/* calorias e macros de um alimento na quantidade usada; null quando não se sabe */
function macrosItem(i){
  const m = (NT && NT.alimentos || {})[semAc(i.alimento).trim()] || i.m;
  return m && i.g ? { kcal: m[0] * i.g / 100, p: m[1] * i.g / 100, c: m[2] * i.g / 100, g: m[3] * i.g / 100 } : null;
}
/* macros da refeição com as trocas do dia: parte do valor do plano (ou do prato escolhido), tira o que saiu e soma o que entrou */
function contaTrocas(r, h){
  const base = h.macros || r.macros, antes = h.macros ? h.base : r.itens;
  if(!base || !antes) return { m: base, conta: !base };
  const ch = i => semAc(i.alimento) + '|' + i.g, sobra = h.itens.filter(i => !i.alt), saiu = [];
  for(const i of antes.filter(x => !x.alt)){ const k = sobra.findIndex(x => ch(x) === ch(i)); if(k >= 0) sobra.splice(k, 1); else saiu.push(i); }
  if(!sobra.length && !saiu.length) return { m: base, conta: true };
  const mais = sobra.map(macrosItem), menos = saiu.map(macrosItem);
  if([...mais, ...menos].some(x => !x)) return { m: base, conta: false };
  const v = k => Math.max(0, Math.round((base[k] || 0) + mais.reduce((t, x) => t + x[k], 0) - menos.reduce((t, x) => t + x[k], 0)));
  return { m: { kcal: v('kcal'), p: v('p'), c: v('c'), g: v('g'), est: true }, conta: true };
}
const macrosDe = (r, dia) => { const h = hojeN(r.id, dia); return h ? contaTrocas(r, h).m : r.macros; };
function notaMacros(r){
  const h = hojeN(r.id), t = h ? (contaTrocas(r, h).conta ? 'Estimativa já recalculada com as trocas de hoje.' : 'Um alimento trocado não está na tabela de calorias, então os valores são os de antes da troca.')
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
  if(!store.get('n8n_chave', '')){ if(avisar) toast('Entre com o seu usuário e a sua senha.'); return; }
  st('carregando…');
  try{
    const va = agVer, d = await n8n('nutr-dados');
    if(!d || !Array.isArray(d.planos)) throw new Error('resposta inesperada do n8n');
    if(d.agua && va === agVer) guardarAgua(d.agua);      // se uma garrafa foi gravada enquanto isto carregava, vale o que veio com ela
    delete d.agua; NT = d; store.set('nutr', d); enviarAgua();
    if(naTela('nutricao')) renderNutricao(); if(naTela('ndia')) renderDia();
    st('Atualizado.'); acompanharDieta(); carregarCorpo(false);   // peso, basal e treinos: gasto do dia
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
const macrosTxt = m => !m ? '' : ['p', 'c', 'g'].map(k => `${k.toUpperCase()}\u00a0${m[k] == null ? '—' : fmtNum(m[k])}\u00a0g`).join(' · ');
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
  const r = ord.find(x => minDe(x.horario) >= agora - 30 && !regDe(x.id));     // até 30 min depois da hora, se ainda não foi marcada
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
      ${p.amanha ? '' : `<button class="btn n-comi" onclick="marcarComi('${p.r.id}')">${CHECK_N} Comi</button>`}
      <div class="row"><button class="btn" style="flex:1;background:transparent;color:#fff;border-color:#3A3E47" onclick="abrirRefeicao('${p.r.id}')">Ver refeição</button><button class="btn" style="flex:1;background:transparent;color:#fff;border-color:#3A3E47" onclick="abrirRefeicao('${p.r.id}');sugerirPratos()">Sugerir pratos</button></div></section>`;
    h += htmlAgua(diaN());
    h += htmlSaldo();
    h += htmlAlertaN();
    h += `<input id="n-busca" type="search" placeholder="Buscar refeição, alimento ou prato" aria-label="Buscar na dieta" autocomplete="off" oninput="buscarN(this.value)">`;
    h += `<div id="n-achados" style="display:none;flex-direction:column;gap:14px"></div><div id="n-dia" style="display:flex;flex-direction:column;gap:14px">`;
    h += `<div class="row" style="justify-content:space-between;align-items:baseline"><h2>Refeições do dia</h2>${d.resumo && d.resumo.kcal ? `<span class="small muted">${Math.round(d.resumo.kcal)} kcal no dia</span>` : ''}</div>`;
    h += d.refeicoes.map(r => `<div class="m-linha n-linha"><button class="n-abre" onclick="abrirRefeicao('${r.id}')"><b class="cond n-hora">${r.horario || '--:--'}</b><span style="flex:1;min-width:0;display:flex;flex-direction:column;gap:3px"><b style="font-size:16px;font-weight:600">${esc(r.nome)}${hojeN(r.id) ? ' <span class="n-troca">trocada hoje</span>' : ''}</b><span class="small muted n-corta">${esc(resumoItens(r) || r.porcoes.map(rotPorcao).join(' + '))}</span>${regDe(r.id) && regDe(r.id).tipo !== 'plano' ? `<span class="small" style="color:#8A5F00;font-weight:600">${regDe(r.id).tipo === 'pulou' ? 'Não comi' : esc(regDe(r.id).nome) + ' · ' + regDe(r.id).macros.kcal + ' kcal'}</span>` : macrosDe(r) ? `<span class="small muted">${macrosDe(r).kcal ?? '—'} kcal · ${macrosTxt(macrosDe(r))}</span>` : ''}${extrasDe(r.id).map(x => `<span class="small" style="color:#8A5F00;font-weight:600">+ ${esc(x.nome)} · ${milN(x.macros.kcal)} kcal</span>`).join('')}</span></button>${botaoComi(r)}</div>`).join('');
    if(d.lista.length) h += `<button class="lista-link" onclick="abrirTabela(null)"><span><b>Tabela de substituição</b><span class="muted small">${d.lista.length} alimentos por grupo, com a porção de cada um</span></span>${setaN}</button>`;
    if((d.orientacoes || []).length) h += `<section class="card"><b style="font-size:15px">Orientações do nutricionista</b>${d.orientacoes.map(o => `<p class="small" style="margin:0;line-height:1.5">${esc(o)}</p>`).join('')}</section>`;
    h += `<button class="lista-link" onclick="go('nconfig')"><span><b>Dieta e alertas</b><span class="muted small">enviar PDFs, e-mail do nutricionista, alergias e horários</span></span>${setaN}</button></div>`;
  }
  if(!d) h = htmlAgua(diaN()) + h + `<button class="lista-link" onclick="go('nconfig')"><span><b>Dieta e alertas</b><span class="muted small">e-mail do nutricionista, alergias e avisos</span></span>${setaN}</button>`;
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
  h += htmlRegistroRef(r);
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
  if(dados){ const t = contaTrocas(refN(id), dados).m; dados = { ...dados, total: t || undefined }; }
  try{ await salvarN({ secao: 'hoje', dia, refeicao: id, dados }); }catch(e){ toast('Não trocou: ' + erroN(e), 6000); return false; }
  NT.hoje = [...(NT.hoje || []).filter(x => !(x.refeicao === id && x.dia === dia)), ...(dados ? [{ dia, refeicao: id, dados }] : [])]; guardarN();
  const reg = regDe(id); if(reg && reg.tipo === 'plano') await marcarComi(id, dia, true);     // já tinha marcado: a conta do dia acompanha a troca
  return true;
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
  if(await gravarHoje(id, { itens, base: itens, macros: { ...p.macros, est: true } })){ ntUltima = null; renderRefeicao(); toast('Prato definido para hoje.'); document.getElementById('nr-itens').scrollIntoView({ block: 'center' }); }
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

/* ---------- o que foi comido ---------- */
const CHECK_N = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
let ntDia = null, ntVoltaComer = 'nutricao', ntOcupado = false;     // dia aberto no relatório; de onde veio a tela "O que você comeu"
const regsDe = dia => (NT && NT.registros || []).filter(x => x.dia === dia);
const regDe = (id, dia = diaN()) => regsDe(dia).find(x => x.refeicao === id);
/* extras somados ao dia: podem acompanhar uma refeição (macros.junto = id dela) sem mudar o que foi marcado nela */
const extrasDe = (id, dia = diaN()) => regsDe(dia).filter(x => !x.refeicao && x.macros.junto === id);
const maisDias = (dia, n) => { const d = new Date(dia + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE'); };
const nomeDia = dia => dia === diaN() ? 'Hoje' : dia === maisDias(diaN(), -1) ? 'Ontem' : new Date(dia + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'numeric' }).replace(/^./, c => c.toUpperCase());
const milN = n => Math.round(n).toLocaleString('pt-BR');
/* meta e refeições do dia: hoje vale a dieta em uso; dia passado fica como foi registrado */
function planoDoDia(dia){
  const g = (NT.dias || []).find(x => x.dia === dia), d = dietaN(); if(g && dia < diaN()) return g;
  if(!d) return g || { meta: null, refeicoes: [] };
  const soma = k => d.refeicoes.reduce((t, r) => t + (r.macros && r.macros[k] || 0), 0);
  return { meta: d.resumo && d.resumo.kcal ? d.resumo : { kcal: soma('kcal'), p: soma('p'), c: soma('c'), g: soma('g') }, refeicoes: d.refeicoes.map(r => ({ id: r.id, nome: r.nome })) };
}
function totalDia(dia){
  const rs = regsDe(dia), t = { kcal: 0, p: 0, c: 0, g: 0, semMacro: false, est: false, n: rs.length };
  rs.forEach(x => { ['kcal', 'p', 'c', 'g'].forEach(k => { if(x.macros[k] == null) t.semMacro = true; else t[k] += x.macros[k]; }); if(x.origem === 'estimado') t.est = true; });
  return t;
}
async function gravarRegistro(reg){
  await salvarN({ secao: 'registro', ...reg });
  NT.registros = [...(NT.registros || []).filter(x => x.id !== reg.id && !(reg.refeicao && x.refeicao === reg.refeicao && x.dia === reg.dia)), reg]; 
  if(!(NT.dias || []).some(x => x.dia === reg.dia)) NT.dias = [...(NT.dias || []), { dia: reg.dia, ...planoDoDia(reg.dia) }];
  guardarN();
}
function redesenharN(){ if(naTela('nutricao')) renderNutricao(); else if(naTela('nref')) renderRefeicao(); else if(naTela('ndia')) renderDia(); }
async function marcarComi(id, dia = diaN(), quieto, tipo = 'plano'){
  if(ntOcupado && !quieto) return;
  const r = refN(id), m = r && macrosDe(r, dia);
  if(!r){ toast('Esta refeição não está mais na dieta em uso.'); return; }
  if(tipo === 'plano' && (!m || m.kcal == null)){ toast('Esta refeição está sem calorias. Preencha em Dieta e alertas, Editar a dieta em uso.', 6000); return; }
  const ant = regDe(id, dia); ntOcupado = true;
  try{
    await gravarRegistro({ id: ant ? ant.id : uuidL(), dia, refeicao: id, tipo, nome: r.nome, itens: tipo === 'plano' ? itensDe(r, dia).filter(i => !i.alt).map(i => ({ alimento: i.alimento, qtd: i.g, un: i.un || 'g' })) : [], macros: tipo === 'plano' ? { kcal: m.kcal, p: m.p, c: m.c, g: m.g } : { kcal: 0, p: 0, c: 0, g: 0 }, origem: 'plano' });
    if(!quieto) toast(tipo === 'plano' ? `${r.nome}: marcado.` : `${r.nome}: não comi.`);
  }catch(e){ toast('Não marcou: ' + erroN(e), 6000); }
  ntOcupado = false; if(!quieto) redesenharN();
}
async function desmarcar(id){
  const x = (NT.registros || []).find(r => r.id === id); if(!x || ntOcupado) return;
  if(x.tipo === 'outro' && !confirm(`Excluir "${x.nome}" do dia?`)) return;
  ntOcupado = true;
  try{ await salvarN({ secao: 'registro_excluir', id }); NT.registros = NT.registros.filter(r => r.id !== id); guardarN(); }catch(e){ toast('Não desmarcou: ' + erroN(e), 6000); }
  ntOcupado = false; redesenharN();
}
function botaoComi(r, dia = diaN()){
  const x = regDe(r.id, dia);
  return x ? `<button class="n-check on${x.tipo === 'plano' ? '' : ' fora'}" onclick="desmarcar('${x.id}')" aria-label="${esc(r.nome)}: ${x.tipo === 'plano' ? 'comi' : x.tipo === 'pulou' ? 'não comi' : 'comi outra coisa'}. Toque para desmarcar">${x.tipo === 'pulou' ? '–' : CHECK_N}</button>`
    : `<button class="n-check" onclick="marcarComi('${r.id}','${dia}')" aria-label="Marcar ${esc(r.nome)} como comido"><span>Comi</span></button>`;
}
function htmlExtrasRef(r, dia = diaN(), editavel = true){
  return extrasDe(r.id, dia).map(x => `<div class="n-extra"><span><b>+ ${esc(x.nome)}</b><small>${milN(x.macros.kcal)} kcal · ${macrosTxt(x.macros)}</small></span>${editavel ? `<button class="n-x" onclick="desmarcar('${x.id}')" aria-label="Excluir ${esc(x.nome)}">✕</button>` : ''}</div>`).join('');
}
function htmlRegistroRef(r){
  const ex = htmlExtrasRef(r);
  return htmlMarcaRef(r) + (ex ? `<section class="card n-extras"><b class="small muted">Somado a esta refeição</b>${ex}</section>` : '') + `<button class="btn" style="min-height:48px" onclick="abrirComer('${r.id}',true)">+ Somar algo fora da dieta</button>`;
}
function htmlMarcaRef(r){
  const x = regDe(r.id);
  if(!x) return `<div class="row"><button class="btn escuro" style="flex:1" onclick="marcarComi('${r.id}')">Comi</button><button class="btn" style="flex:1.4" onclick="abrirComer('${r.id}')">Troquei por outra coisa</button></div><button class="n-so" onclick="marcarComi('${r.id}',undefined,false,'pulou')">Não comi esta refeição</button>`;
  return `<div class="n-feito${x.tipo === 'plano' ? '' : ' fora'}"><span><b>${x.tipo === 'plano' ? '✓ Comi' : x.tipo === 'pulou' ? 'Não comi' : 'Comi: ' + esc(x.nome)}</b><small>${x.tipo === 'pulou' ? 'Conta como zero no dia.' : `${milN(x.macros.kcal)} kcal · ${macrosTxt(x.macros)}`}</small></span><button class="btn" onclick="desmarcar('${x.id}')">Desmarcar</button></div>`;
}

/* ---------- relatório do dia ---------- */
const NUTRIS = [['kcal', 'Calorias', '#16181D', 'kcal'], ['p', 'Proteína', '#D63A22', 'g'], ['c', 'Carboidrato', '#E3A21A', 'g'], ['g', 'Gordura', '#4A90C2', 'g']];
function htmlBarra(k, t, meta, curto){
  const [, nome, cor, un] = NUTRIS.find(x => x[0] === k), alvo = meta && meta[k], v = t[k], dif = alvo ? v - alvo : 0;
  const perto = alvo && Math.abs(dif) <= alvo * .05, txt = !alvo ? '' : perto ? 'na meta' : dif < 0 ? `faltam ${milN(-dif)} ${un}` : `${milN(dif)} ${un} acima`;
  return `<div class="n-barra"><div class="row" style="justify-content:space-between;align-items:baseline"><b>${nome}</b><span class="small"><b>${milN(v)}</b>${alvo ? ` de ${milN(alvo)}` : ''} ${un}</span></div><div class="n-trilho"><i style="width:${alvo ? Math.min(100, v / alvo * 100) : 0}%;background:${cor}"></i></div>${curto ? '' : `<span class="small muted">${txt}</span>`}</div>`;
}
function htmlSaldo(){
  const dia = diaN(), t = totalDia(dia), m = planoDoDia(dia).meta, falta = m && m.kcal ? m.kcal - t.kcal : null;
  return `<section class="card"><div class="row" style="justify-content:space-between;align-items:baseline"><b style="font-size:16px">Consumido hoje</b><span class="small muted">${falta == null ? '' : falta >= 0 ? `faltam ${milN(falta)} kcal` : `${milN(-falta)} kcal acima`}</span></div>
    ${htmlBarra('kcal', t, m, true)}<div class="n-tres">${['p', 'c', 'g'].map(k => htmlBarra(k, t, m, true)).join('')}</div>${htmlGastoCurto(dia)}
    <div class="row"><button class="btn" style="flex:1.4" onclick="abrirComer(null)">+ Fora da dieta</button><button class="btn" style="flex:1" onclick="abrirDia()">Ver relatório</button></div></section>`;
}
function abrirDia(dia){ ntDia = dia || diaN(); go('ndia'); }
function renderDia(){
  if(!NT || !dietaN()) return go('nutricao');
  ntDia = ntDia || diaN();
  const p = planoDoDia(ntDia), t = totalDia(ntDia), m = p.meta, hoje = ntDia === diaN(), editavel = ntDia >= maisDias(diaN(), -7), prim = maisDias(diaN(), -30);
  const sem = p.refeicoes.filter(r => !regDe(r.id, ntDia)), extras = regsDe(ntDia).filter(x => !p.refeicoes.some(r => r.id === (x.refeicao || x.macros.junto)));
  let h = `<div class="row" style="justify-content:space-between"><button class="ico" onclick="abrirDia('${maisDias(ntDia, -1)}')" aria-label="Dia anterior" ${ntDia <= prim ? 'disabled' : ''}>‹</button><b style="font-size:17px">${nomeDia(ntDia)}</b><button class="ico" onclick="abrirDia('${maisDias(ntDia, 1)}')" aria-label="Dia seguinte" ${hoje ? 'disabled' : ''}>›</button></div>`;
  if(!t.n) h += `<section class="card"><b>Nada marcado ${hoje ? 'ainda' : 'neste dia'}</b><span class="small muted" style="line-height:1.5">Toque em "Comi" nas refeições que você fez para montar o relatório.</span></section>`;
  else{
    h += `<section class="card" style="gap:14px">${NUTRIS.map(x => htmlBarra(x[0], t, m)).join('')}
      ${sem.length ? `<span class="small n-selo alerta">Relatório parcial: ${sem.length === 1 ? 'falta marcar' : 'faltam marcar'} ${esc(sem.map(r => r.nome.toLowerCase()).join(', '))}.</span>` : '<span class="small n-selo">✓ Todas as refeições marcadas</span>'}
      ${t.semMacro ? '<span class="small muted">Há registro só com calorias: os macros do dia podem estar abaixo do real.</span>' : ''}<span class="small muted">Os valores são aproximados${t.est ? ', e parte deles foi estimada pela IA' : ''}.</span></section>`;
  }
  const linha = (nome, x, r) => `<div class="m-linha n-linha"><span class="n-abre" style="flex-direction:column;align-items:flex-start;gap:3px"><b style="font-size:16px;font-weight:600">${esc(nome)}</b><span class="small muted">${!x ? 'sem registro' : x.tipo === 'pulou' ? 'não comi' : `${r && x.tipo === 'outro' ? 'Comi: ' + esc(x.nome) + ' · ' : ''}${milN(x.macros.kcal)} kcal · ${macrosTxt(x.macros)}`}</span>${x && x.tipo === 'outro' && x.itens.length ? `<span class="small muted">${esc(x.itens.map(i => `${i.alimento} ${fmtNum(i.qtd)} ${i.un}`).join(', '))}</span>` : ''}</span>${!editavel ? '' : r ? (refN(r.id) || x ? botaoComi(r, ntDia) : '') : `<button class="ico" onclick="desmarcar('${x.id}')" aria-label="Excluir ${esc(nome)}">✕</button>`}</div>`;
  h += htmlGastoDia(ntDia, t, sem.length, editavel);
  if(editavel || garrafasDe(ntDia).length) h += htmlAgua(ntDia);
  h += `<h2>Refeições</h2>` + p.refeicoes.map(r => { const ex = htmlExtrasRef(r, ntDia, editavel), l = linha(r.nome, regDe(r.id, ntDia), r); return ex ? `<div class="n-grupo">${l}${ex}</div>` : l; }).join('');
  if(extras.length) h += `<h2>Fora das refeições</h2>` + extras.map(x => linha(x.nome, x, null)).join('');
  if(editavel) h += `<button class="btn escuro" style="min-height:52px" onclick="abrirComer(null)">+ Somar algo fora da dieta</button>`;
  const dias = [...Array(7)].map((_, i) => maisDias(diaN(), i - 6)), max = Math.max(...dias.map(d => Math.max(totalDia(d).kcal, planoDoDia(d).meta && planoDoDia(d).meta.kcal || 0)), 1), alvo = m && m.kcal;
  h += `<h2>Últimos 7 dias</h2><section class="card"><div class="n-semana">${alvo ? `<i class="n-alvo" style="bottom:${24 + alvo / max * 96}px"></i>` : ''}${dias.map(d => { const k = totalDia(d); return `<button class="${d === ntDia ? 'on' : ''}" onclick="abrirDia('${d}')" aria-label="${nomeDia(d)}: ${k.n ? milN(k.kcal) + ' kcal' : 'sem registro'}"><span style="height:${k.n ? Math.max(4, k.kcal / max * 96) : 0}px"></span><small>${new Date(d + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short' }).slice(0, 3)}</small></button>`; }).join('')}</div><span class="small muted">Calorias por dia.${alvo ? ` A linha é a meta de ${milN(alvo)} kcal.` : ''}</span></section>`;
  document.getElementById('nd-conteudo').innerHTML = h;
}

/* ---------- comi outra coisa ---------- */
let ntCome = null;      // rascunho { refeicao, modo, fotos, texto, est, nome, kcal, p, c, g }
/* somar = entra no dia sem mexer na refeição; sem somar, fica no lugar dela */
function abrirComer(ref, somar = !ref){
  ntVoltaComer = naTela('ndia') ? 'ndia' : naTela('nref') ? 'nref' : 'nutricao';
  ntCome = { id: uuidL(), dia: naTela('ndia') ? ntDia : diaN(), refeicao: ref || '', somar, modo: 'ia', fotos: [], texto: '', est: null, nome: '', kcal: '', p: '', c: '', g: '' };
  go('ncomer');
}
function sairDoComer(){ ntCome = null; go(ntVoltaComer); }
function mudarSomar(v){ ntCome.somar = v; renderComer(); }
const somaEst = e => e.itens.reduce((t, i) => { ['kcal', 'p', 'c', 'g'].forEach(k => t[k] += i[k] * i.qtd / i.base); return t; }, { kcal: 0, p: 0, c: 0, g: 0 });
function renderComer(){
  const n = ntCome; if(!n) return go('nutricao');
  const refs = planoDoDia(n.dia).refeicoes, ia = n.modo === 'ia', e = n.est;
  const op = refs.map(r => `<option value="${esc(r.id)}" ${r.id === n.refeicao ? 'selected' : ''}>${n.somar ? 'Junto com: ' : ''}${esc(r.nome)}${!n.somar && regDe(r.id, n.dia) ? ' (já marcada)' : ''}</option>`).join('');
  let h = `<section class="card"><div class="row"><button class="chip${n.somar ? ' on' : ''}" style="flex:1" aria-pressed="${n.somar}" onclick="mudarSomar(true)">Somar ao dia</button><button class="chip${n.somar ? '' : ' on'}" style="flex:1" aria-pressed="${!n.somar}" onclick="mudarSomar(false)">No lugar da refeição</button></div>
    <select id="nk-ref" aria-label="${n.somar ? 'Junto com qual refeição' : 'No lugar de qual refeição'}" onchange="ntCome.refeicao=this.value;botaoComer()"><option value="">${n.somar ? 'Fora das refeições' : 'Escolha a refeição'}</option>${op}</select>
    <span class="small muted" style="line-height:1.5">${n.somar ? 'Entra a mais na conta do dia. A refeição continua como está.' : 'O que você registrar substitui a refeição na conta do dia.'}${n.dia === diaN() ? '' : ' Registro de ' + nomeDia(n.dia).toLowerCase() + '.'}</span></section>
    <div class="row"><button class="chip${ia ? ' on' : ''}" style="flex:1" aria-pressed="${ia}" onclick="ntCome.modo='ia';renderComer()">Foto ou descrição</button><button class="chip${ia ? '' : ' on'}" style="flex:1" aria-pressed="${!ia}" onclick="ntCome.modo='sei';renderComer()">Sei os valores</button></div>`;
  if(ia){
    h += `<section class="card">${n.fotos.length ? `<div class="l-fotos">${n.fotos.map((f, i) => `<div class="l-foto"><img src="${f}" alt="Foto ${i + 1}"><div><button aria-label="Remover a foto ${i + 1}" onclick="ntCome.fotos.splice(${i},1);renderComer()">✕</button></div></div>`).join('')}</div>` : ''}
      ${n.fotos.length < 3 ? `<label class="l-add">+ ${n.fotos.length ? 'Outra foto' : 'Tirar ou escolher foto'}<input type="file" accept="image/*" multiple hidden onchange="fotosComer(this)"></label>` : ''}
      <label class="small muted" for="nk-texto">O que foi e quanto. Quanto mais detalhe, melhor a conta.</label><textarea id="nk-texto" class="n-area" rows="3" maxlength="600" placeholder="Ex.: 1 taça de vinho tinto (150 ml) e 3 cubos de queijo" oninput="ntCome.texto=this.value">${esc(n.texto)}</textarea>
      <button class="btn escuro" id="nk-est" onclick="estimarComer()">${e ? 'Estimar de novo' : 'Estimar calorias e macros'}</button><div class="status" id="nk-status" role="status"></div></section>`;
    if(e) h += `<h2 id="nk-res">${esc(e.nome)}</h2><section class="card"><div id="nk-total"></div>
      <span class="small muted" style="line-height:1.5">${{ alta: 'Estimativa da IA.', media: 'Estimativa da IA, com alguma dúvida na quantidade.', baixa: 'Estimativa bem incerta: a quantidade ou o preparo não deu para ver.' }[e.confianca] || 'Estimativa da IA.'} Corrija as quantidades que souber.</span>
      ${e.duvidas.length ? `<span class="small n-selo alerta" style="line-height:1.5">Ajuda a acertar: ${e.duvidas.map(esc).join(' ')} Responda acima e estime de novo.</span>` : ''}
      <div class="n-tab">${e.itens.map((i, k) => `<div class="n-item"><span><b>${esc(i.alimento)}</b><small id="nk-k${k}"></small></span><input class="n-qtd" type="number" inputmode="decimal" min="0" value="${i.qtd}" aria-label="Quantidade de ${esc(i.alimento)} em ${i.un}" oninput="mudarQtd(${k},this.value)"><small>${i.un}</small><button class="n-x" onclick="tirarItem(${k})" aria-label="Tirar ${esc(i.alimento)}">✕</button></div>`).join('')}</div></section>`;
  }else h += `<section class="card"><label class="small muted" for="nk-nome">O que foi</label><input id="nk-nome" maxlength="80" autocomplete="off" placeholder="Ex.: Barra de proteína" value="${esc(n.nome)}" oninput="ntCome.nome=this.value;botaoComer()">
      <div class="m-campos">${[['kcal', 'kcal'], ['p', 'Proteína'], ['c', 'Carbo'], ['g', 'Gordura']].map(([k, t]) => `<label>${t}<input id="nk-${k}" type="text" inputmode="decimal" value="${esc(n[k])}" oninput="ntCome.${k}=this.value;botaoComer()"></label>`).join('')}</div>
      <span class="small muted" style="line-height:1.5">Valores do que você comeu, não por 100 g. Se deixar as calorias vazias, elas são calculadas pelos macros.</span></section>`;
  document.getElementById('nk-conteudo').innerHTML = h; if(e && ia) totalComer(); botaoComer();
}
function totalComer(){
  const e = ntCome.est, t = somaEst(e);
  document.getElementById('nk-total').innerHTML = htmlMacros({ kcal: Math.round(t.kcal), p: Math.round(t.p), c: Math.round(t.c), g: Math.round(t.g), est: true });
  e.itens.forEach((i, k) => document.getElementById('nk-k' + k).textContent = `${Math.round(i.kcal * i.qtd / i.base)} kcal`);
}
function mudarQtd(k, v){ ntCome.est.itens[k].qtd = numIn(v) || 0; totalComer(); botaoComer(); }
function tirarItem(k){ const e = ntCome.est; e.itens.splice(k, 1); if(!e.itens.length) ntCome.est = null; renderComer(); }
/* o que vai ser gravado, ou null se ainda falta algo */
function valoresComer(){
  const n = ntCome; if(!n || !n.somar && !n.refeicao) return null;
  if(n.modo === 'ia'){
    if(!n.est) return null; const t = somaEst(n.est); if(!t.kcal && !n.est.itens.some(i => i.qtd)) return null;
    return { nome: n.est.nome, itens: n.est.itens.filter(i => i.qtd).map(i => ({ alimento: i.alimento, qtd: i.qtd, un: i.un })), macros: { kcal: Math.round(t.kcal), p: Math.round(t.p), c: Math.round(t.c), g: Math.round(t.g) }, origem: 'estimado' };
  }
  const v = k => String(n[k]).trim() === '' ? null : numIn(n[k]), m = { kcal: v('kcal'), p: v('p'), c: v('c'), g: v('g') };
  if(m.kcal == null && [m.p, m.c, m.g].every(x => x != null)) m.kcal = Math.round(m.p * 4 + m.c * 4 + m.g * 9);
  return n.nome.trim() && m.kcal != null ? { nome: n.nome.trim(), itens: [], macros: m, origem: 'digitado' } : null;
}
function botaoComer(){
  const b = document.getElementById('nk-ir'), v = valoresComer(); b.disabled = !v || ntOcupado; b.style.opacity = v ? 1 : .5;
  b.textContent = v ? `Salvar ${milN(v.macros.kcal)} kcal` : ntCome && !ntCome.somar && !ntCome.refeicao ? 'Escolha a refeição' : ntCome && ntCome.modo === 'sei' ? 'Preencha o nome e os valores' : 'Estime antes de salvar';
}
async function fotosComer(inp){
  const arqs = [...inp.files], n = ntCome; inp.value = '';
  if(n.fotos.length + arqs.length > 3) toast('Até 3 fotos por registro.');
  for(const a of arqs.slice(0, 3 - n.fotos.length)) try{ n.fotos.push(await reduzirFoto(a)); }catch(e){ toast('Uma foto ficou de fora: ' + e.message); }
  if(ntCome === n && naTela('ncomer')) renderComer();
}
async function estimarComer(){
  const n = ntCome, b = document.getElementById('nk-est'), st = document.getElementById('nk-status');
  if(!n.fotos.length && !n.texto.trim()){ st.innerHTML = '<span class="err">Mande uma foto ou descreva o que comeu.</span>'; return; }
  b.disabled = true; st.textContent = 'Estimando… pode levar meio minuto.';
  try{
    const r = await n8n('nutr-estimar', { method: 'POST', timeout: 95000, body: JSON.stringify({ fotos: n.fotos, texto: n.texto }) });
    n.est = { nome: r.nome, confianca: r.confianca, duvidas: r.duvidas || [], itens: r.itens.map(i => ({ ...i, base: i.qtd })) };
    if(ntCome === n && naTela('ncomer') && n.modo === 'ia'){ renderComer(); document.getElementById('nk-res').scrollIntoView({ block: 'start', behavior: 'smooth' }); }
  }catch(e){ if(ntCome === n && naTela('ncomer') && n.modo === 'ia'){ document.getElementById('nk-est').disabled = false; document.getElementById('nk-status').innerHTML = `<span class="err">${esc(erroN(e))}</span>`; } }
}
async function salvarComer(){
  const n = ntCome, v = valoresComer(); if(!v || ntOcupado) return;
  const ant = !n.somar && regDe(n.refeicao, n.dia);
  if(ant && !confirm('Esta refeição já está marcada. Trocar pelo novo registro?')) return;
  ntOcupado = true; botaoComer();
  try{ await gravarRegistro({ id: n.id, dia: n.dia, refeicao: n.somar ? null : n.refeicao, tipo: 'outro', ...v, macros: n.somar && n.refeicao ? { ...v.macros, junto: n.refeicao } : v.macros }); ntOcupado = false; sairDoComer(); toast(`${v.nome}: registrado.`); }
  catch(e){ ntOcupado = false; botaoComer(); toast('Não salvou: ' + erroN(e), 6000); }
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
    return { prato: v.prato || null, alimento: c[0].slice(0, 120), medida: (c[1] || '').slice(0, 80) || null, g: numIn((c[2] || '').replace(/\s*g$/i, '')), alt: v.alt === true, ...(v.m && v.alimento === c[0] ? { m: v.m } : {}) };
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
    <section class="card" data-dono><b style="font-size:16px">E-mail do nutricionista</b><p class="small muted" style="margin:0;line-height:1.5">Quando chegar um e-mail deste endereço com PDF, a dieta é lida sozinha e aparece aqui para você conferir. Para mais de um, separe por vírgula.</p>
      <input id="nc-emails" type="email" multiple inputmode="email" autocapitalize="off" spellcheck="false" autocomplete="off" aria-label="E-mail do nutricionista" placeholder="nome@clinica.com.br" value="${esc(cfgN('emails'))}" onchange="mudarCfgN('emails',this.value)"></section>
    <section class="card"><b style="font-size:16px">Alergias e o que você não come</b><p class="small muted" style="margin:0;line-height:1.5">Separe por vírgula. Nenhuma sugestão de prato com essas palavras é mostrada. Não cobre derivados com outro nome: em caso de alergia, confira sempre os ingredientes.</p>
      <input id="nc-evitar" autocomplete="off" aria-label="Alergias e o que você não come" placeholder="Ex.: camarão, amendoim" value="${esc(cfgN('evitar'))}" onchange="mudarCfgN('evitar',this.value)"></section>
    <section class="card"><div class="card-h"><b>Hora de comer</b><span class="estado${on && pushAtivo() ? ' on' : ''}">${!on ? 'Desligado' : pushAtivo() ? 'Ligado' : 'Falta ativar'}</span></div>
      <label class="sw">Avisar antes das refeições<input type="checkbox" ${on ? 'checked' : ''} onchange="mudarCfgN('alertas',this.checked?'sim':'nao')"></label>
      <label class="small muted" for="nc-ant">Quanto tempo antes</label><select id="nc-ant" onchange="mudarCfgN('antecedencia',this.value)">${[0, 5, 10, 15, 30, 60].map(n => `<option value="${n}" ${+cfgN('antecedencia') === n ? 'selected' : ''}>${n ? n + ' minutos antes' : 'Na hora'}</option>`).join('')}</select>
      ${on && !pushAtivo() ? (pushSuportado() ? '<button class="btn escuro" onclick="ligarAlertaN()">Ativar neste aparelho</button>' : '<span class="small muted">No iPhone, abra o Ritmo pelo ícone da tela inicial para ativar.</span>') : ''}
      ${on && pushAtivo() ? '<button class="btn" onclick="testarAlertaN()">Enviar teste</button>' : ''}
      <span class="small muted">O horário de cada refeição se muda dentro dela. Refeição já marcada não avisa.</span></section>
    ${htmlCfgAgua()}
    <section class="card"><b style="font-size:16px">Relatório do dia</b><p class="small muted" style="margin:0;line-height:1.5">No fim do dia, compara o que você marcou com a meta da dieta.</p>
      <label class="sw">Avisar no fim do dia<input type="checkbox" ${cfgN('relatorio') === 'sim' ? 'checked' : ''} onchange="mudarCfgN('relatorio',this.checked?'sim':'nao')"></label>
      <label class="n-campo-h" for="nc-rel">Horário<input id="nc-rel" type="time" value="${cfgN('relatorio_hora') || '22:00'}" onchange="if(this.value)mudarCfgN('relatorio_hora',this.value)"></label>
      ${pushAtivo() || !pushSuportado() ? '' : '<button class="btn escuro" onclick="ligarAlertaN()">Ativar avisos neste aparelho</button>'}</section>`;
}
async function mudarCfgN(k, v){
  try{ await salvarN({ secao: 'config', [k]: v.trim() }); if(NT){ NT.config = { ...NT.config, [k]: v.trim() }; guardarN(); } toast('Salvo.'); }
  catch(e){ toast('Não salvou: ' + erroN(e), 6000); }
  renderNConfig();
}

/* ---------- aberturas ---------- */
document.addEventListener('visibilitychange', () => { if(document.visibilityState === 'visible' && naTela('nutricao')){ renderNutricao(); carregarNutricao(false); } });
/* toque na notificação */
function abrirDoAviso(aba){ if(!['nutricao', 'relatorio'].includes(aba) || run || store.get('musc_sessao', null)) return; irAba('nutricao'); if(aba === 'relatorio') abrirDia(); }
if('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => { if(e.data && e.data.aba) abrirDoAviso(e.data.aba); });
