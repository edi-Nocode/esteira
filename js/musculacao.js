/* Ritmo · Musculação: ficha, programas, exercícios, treino em andamento com descanso e alerta */

/* ---------- dados ---------- */
const GRUPOS_M = {
  peito: ['Peito', '#D63A22', '#FFFFFF'], ombros: ['Ombros', '#E3A21A', '#16181D'],
  costas: ['Costas', '#4A90C2', '#16181D'], lombar: ['Lombar', '#4A90C2', '#16181D'],
  biceps: ['Bíceps', '#2E9C8F', '#16181D'], triceps: ['Tríceps', '#2E9C8F', '#16181D'], antebraco: ['Antebraço', '#2E9C8F', '#16181D'],
  quadriceps: ['Quadríceps', '#EE7A2B', '#16181D'], posterior: ['Posterior', '#EE7A2B', '#16181D'],
  gluteos: ['Glúteos', '#EE7A2B', '#16181D'], panturrilha: ['Panturrilha', '#EE7A2B', '#16181D'],
  abdomen: ['Abdômen', '#7A6FB0', '#FFFFFF']
};
const FILTROS_M = [['todos', 'Todos'], ['peito', 'Peito'], ['costas', 'Costas'], ['ombros', 'Ombros'], ['bracos', 'Braços'], ['pernas', 'Pernas'], ['abdomen', 'Abdômen']];
const FILTRO_GRUPOS = { bracos: ['biceps', 'triceps', 'antebraco'], pernas: ['quadriceps', 'posterior', 'gluteos', 'panturrilha'], costas: ['costas', 'lombar'] };
const EQUIP = { barra: 'Barra', halteres: 'Halteres', maquina: 'Máquina', polia: 'Polia', peso_corporal: 'Peso do corpo', smith: 'Smith', kettlebell: 'Kettlebell', elastico: 'Elástico' };
const NIVEL_M = { iniciante: 'Iniciante', intermediario: 'Intermediário', avancado: 'Avançado' };

let M = store.get('musc_dados', null);          // cópia local de tudo que vem do banco
let abaM = store.get('musc_aba', 'treinos');    // treinos | programas | exercicios
let objSel = null, filtroEx = 'todos', buscaEx = '', progAberto = null;
let exCtx = null;        // { id, sessao: índice do exercício na sessão } para a tela do exercício
let editM = null;        // treino sendo editado
let escolhaPara = null;  // 'editar' | 'trocar'

const grupoDe = g => GRUPOS_M[g] || ['', '#B9B4AA', '#16181D'];
const exDe = id => (M && M.exercicios || []).find(e => e.id === id) || { id, nome: id, grupo: '', equipamento: '', tipo: '' };
const kg = v => v == null || v === '' ? '—' : fmtNum(Math.round(Number(v) * 10) / 10) + ' kg';
const alvoReps = r => { const m = String(r || '').match(/\d+/); return m ? Number(m[0]) : 10; };
const novoId = p => p + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
const salvarM = () => store.set('musc_dados', M);
const temFilaMusc = () => fila().some(i => i.p.startsWith('musc-'));

async function carregarMusc(avisar){
  const st = document.getElementById('m-status');
  if(temFilaMusc()){ await enviarFila(); if(temFilaMusc()){ if(avisar && st) st.textContent = 'Sem conexão: usando os dados do aparelho.'; return; } }
  try{
    const d = await n8n('musc-dados');
    if(d && d.exercicios){ M = d; salvarM(); if(avisar && st) st.textContent = 'Atualizado.'; }
  }catch(e){
    if(avisar && st) st.textContent = e instanceof SemConexao ? (M ? 'Sem conexão: usando os dados do aparelho.' : 'Sem conexão. Abra uma vez com internet para baixar os exercícios.') : e.message;
  }
  if(document.getElementById('s-musc').classList.contains('on')) renderMusc();
}

/* ---------- abas ---------- */
function irAba(a){ store.set('aba', a); go(['musc', 'leitura', 'nutricao', 'corpo'].includes(a) ? a : 'home'); if(a === 'nutricao') carregarNutricao(false); if(a === 'corpo') carregarCorpo(false); }
function navInferior(ativa){
  const item = (id, nome, svg) => `<button role="tab" aria-selected="${ativa === id}" onclick="irAba('${id}')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${svg}</svg>${nome}</button>`;
  return `<nav class="nav-inf" role="tablist" aria-label="Seções">${item('home', 'Aeróbico', '<path d="M12 20.5S3 15 3 8.8A4.8 4.8 0 0 1 12 6.4a4.8 4.8 0 0 1 9 2.4C21 15 12 20.5 12 20.5z"/><path d="M3.6 12H8l1.8-3 3 5.5 1.7-2.5h5.9"/>')}${item('musc', 'Musculação', '<path d="M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12"/>')}${item('nutricao', 'Nutrição', ICO_PRATO)}${item('corpo', 'Corpo', ICO_CORPO)}${item('leitura', 'Leitura', ICO_LIVRO)}</nav>`;
}

/* ---------- tela principal ---------- */
function renderMusc(){
  document.getElementById('m-nav').innerHTML = navInferior('musc');
  document.querySelectorAll('#m-abas button').forEach(b => b.setAttribute('aria-checked', String(b.dataset.aba === abaM)));
  const c = document.getElementById('m-conteudo');
  if(!M){ c.innerHTML = `<div class="card"><b>Baixando exercícios e programas…</b><p class="muted small" style="margin:0">Precisa de internet só na primeira vez.</p></div>`; return; }
  if(abaM === 'programas') c.innerHTML = htmlProgramas();
  else if(abaM === 'exercicios') c.innerHTML = htmlExercicios('ver');
  else c.innerHTML = htmlMeusTreinos();
  contarFila();
}
function trocarAbaM(a){ abaM = a; store.set('musc_aba', a); renderMusc(); window.scrollTo(0, 0); }

function proximoTreino(){
  const ts = M.ficha ? M.ficha.treinos : [];
  if(!ts.length) return null;
  const ult = (M.sessoes || []).find(s => ts.some(t => t.id === s.treino_id));
  if(!ult) return ts[0].id;
  const i = ts.findIndex(t => t.id === ult.treino_id);
  return ts[(i + 1) % ts.length].id;
}
function htmlMeusTreinos(){
  let h = '';
  const ses = store.get('musc_sessao', null);
  if(ses) h += `<button class="lista-link" style="background:var(--ink);color:#fff" onclick="abrirSessao()"><span><b>Treino em andamento</b><span class="small" style="color:#C9CCD3">${esc(ses.letra)} · ${esc(ses.nome)} · ${seriesFeitas(ses)} séries feitas</span></span><b style="color:#F2B84B">Continuar</b></button>`;
  h += htmlContinuarLendo();
  h += htmlAvisoPush();
  if(!M.ficha){
    return h + `<section class="card"><b style="font-size:17px">Escolha um programa para começar</b><p class="muted small" style="margin:0">Os programas são sugestões por objetivo (ganho de massa, emagrecimento, força…). Depois você ajusta exercícios, séries e cargas.</p><button class="btn escuro" onclick="go('cmontar')">Montar pelos meus objetivos</button><button class="btn" onclick="trocarAbaM('programas')">Ver programas</button><button class="btn" onclick="novoTreinoM()">Montar do zero</button></section>`;
  }
  const obj = (M.objetivos || []).find(o => o.codigo === M.ficha.objetivo);
  h += `<section class="card" style="background:var(--ink);color:#fff"><div class="row" style="justify-content:space-between"><span class="small" style="color:#C9CCD3">Programa atual</span><button class="btn" style="background:transparent;color:#F2B84B;border:0;padding:0;min-height:32px" onclick="trocarAbaM('programas')">Trocar</button></div><b class="cond" style="font-size:26px;line-height:1">${esc(M.ficha.nome)}</b>${obj ? `<span class="small" style="color:#C9CCD3">${esc(obj.series)} séries · ${esc(obj.repeticoes)} repetições · descanso ${esc(obj.descanso)}</span>` : ''}</section>`;
  const prox = proximoTreino();
  h += M.ficha.treinos.map(t => {
    const grupos = [...new Set(t.exercicios.map(e => exDe(e.exercicio_id).grupo))];
    const cor = grupoDe(grupos[0]);
    const min = minutosDe(t);
    return `<article class="card m-treino">
      <div class="row" style="align-items:flex-start;gap:12px">
        <span class="m-letra" style="background:${cor[1]};color:${cor[2]}" aria-hidden="true">${esc(t.letra)}</span>
        <span style="flex:1;min-width:0;display:flex;flex-direction:column;gap:3px"><b style="font-size:17px">${esc(t.nome)}</b><span class="small muted">${t.exercicios.length} exercícios · cerca de ${min} min</span></span>
        ${t.id === prox ? '<span class="m-tag">Próximo</span>' : ''}
      </div>
      <div class="m-barras" aria-hidden="true">${grupos.map(g => `<i style="background:${grupoDe(g)[1]}"></i>`).join('')}</div>
      <span class="small muted">${grupos.map(g => grupoDe(g)[0]).filter(Boolean).join(' · ')}</span>
      <div class="row"><button class="btn" onclick="abrirEdicao(${t.id})">Editar</button>${t.exercicios.length ? `<button class="btn" onclick="abrirCasa(${t.id})" aria-label="Fazer o treino ${esc(t.letra)} em casa">Em casa</button>` : ''}<button class="btn escuro" style="flex:1" onclick="comecarTreino(${t.id})">Começar ${esc(t.letra)}</button></div>
    </article>`;
  }).join('');
  h += `<div class="row"><button class="btn" style="flex:1" onclick="go('cmontar')">Montar pelos meus objetivos</button><button class="btn" onclick="novoTreinoM()">+ Novo treino</button></div>`;
  // semana
  const seg = new Date(); seg.setHours(0, 0, 0, 0); seg.setDate(seg.getDate() - ((seg.getDay() + 6) % 7));
  const semana = (M.sessoes || []).filter(s => new Date(s.iniciada_em) >= seg);
  const minutos = Math.round(semana.reduce((s, x) => s + (x.duracao_s || 0), 0) / 60);
  h += `<section aria-label="Esta semana" style="display:flex;flex-direction:column;gap:8px"><h2>Esta semana</h2><div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px">
    <div class="stat"><b>${semana.length}</b><span>${semana.length === 1 ? 'treino' : 'treinos'}</span></div><div class="stat"><b>${semana.reduce((s, x) => s + Number(x.series || 0), 0)}</b><span>séries</span></div><div class="stat"><b>${minutos}</b><span>minutos</span></div></div></section>`;
  h += `<div class="row" style="flex-wrap:wrap"><button class="btn" onclick="carregarMusc(true)">↻ Atualizar do banco</button><span class="small muted" id="m-status"></span></div><p class="small muted" data-fila style="display:none;margin:0"></p>`;
  return h;
}

function htmlProgramas(){
  const objs = M.objetivos || [];
  if(!objSel) objSel = (M.ficha && M.ficha.objetivo) || 'hipertrofia';
  const o = objs.find(x => x.codigo === objSel) || objs[0];
  const progs = (M.programas || []).filter(p => p.objetivo === (o && o.codigo));
  let h = `<section aria-labelledby="m-obj" style="display:flex;flex-direction:column;gap:10px"><h2 id="m-obj">Qual é o seu objetivo?</h2><div role="radiogroup" aria-labelledby="m-obj" style="display:flex;flex-wrap:wrap;gap:8px">${objs.map(x => `<button class="chip${x.codigo === objSel ? ' on' : ''}" role="radio" aria-checked="${x.codigo === objSel}" onclick="objSel='${x.codigo}';progAberto=null;renderMusc()">${esc(x.nome)}</button>`).join('')}</div></section>`;
  if(o) h += `<section class="card" style="background:var(--ink);color:#fff"><b class="cond" style="font-size:26px;line-height:1.05">${esc(o.nome)}</b><span class="small" style="color:#C9CCD3;line-height:1.45">${esc(o.resumo)}</span>
    <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px">${[[o.series, 'séries'], [o.repeticoes, 'repetições'], [o.descanso, 'descanso']].map(([v, l]) => `<div style="background:#23262D;border-radius:12px;padding:10px"><b class="cond" style="font-size:20px;display:block">${esc(v)}</b><span style="font-size:12px;color:#C9CCD3">${l}</span></div>`).join('')}</div>
    <span class="small" style="color:#C9CCD3">${esc(o.frequencia)}${o.observacao ? '. ' + esc(o.observacao) : ''}</span></section>`;
  h += `<h2>Programas sugeridos</h2>` + (progs.length ? progs.map(p => {
    const atual = M.ficha && M.ficha.programa_origem === p.id;
    const aberto = progAberto === p.id;
    return `<article class="card">
      <div class="row" style="align-items:flex-start"><span style="flex:1"><b style="font-size:17px">${esc(p.nome)}</b><span class="small muted" style="display:block;margin-top:3px">${esc(p.divisao)} · ${esc(p.dias)}</span></span><span class="m-chip">${esc(NIVEL_M[p.nivel] || p.nivel)}</span></div>
      <p class="small" style="margin:0;line-height:1.45">${esc(p.descricao)}</p>
      ${p.treinos.map(t => `<div class="row small"><span class="m-letra m-letra-p" style="background:${grupoDe(exDe((t.exercicios[0] || {}).exercicio_id).grupo)[1]};color:${grupoDe(exDe((t.exercicios[0] || {}).exercicio_id).grupo)[2]}">${esc(t.letra)}</span><span style="flex:1">${esc(t.nome)}</span><span class="muted">${t.exercicios.length} exerc.</span></div>
        ${aberto ? `<ul class="m-prog-ex">${t.exercicios.map(e => `<li><span>${esc(exDe(e.exercicio_id).nome)}</span><span class="muted">${e.series} × ${esc(e.reps)} · ${e.descanso_s} s</span></li>`).join('')}</ul>` : ''}`).join('')}
      ${p.fonte ? `<p class="muted" style="margin:0;font-size:12px;line-height:1.4">${esc(p.fonte)}</p>` : ''}
      <div class="row"><button class="btn" style="flex:1" onclick="progAberto=progAberto==='${p.id}'?null:'${p.id}';renderMusc()">${aberto ? 'Esconder exercícios' : 'Ver exercícios'}</button>
      ${atual ? '<span class="btn" style="flex:1;text-align:center;border:0;background:var(--soft)">Programa atual</span>' : `<button class="btn escuro" style="flex:1" onclick="adotarPrograma('${p.id}')">Usar este</button>`}</div>
    </article>`;
  }).join('') : '<p class="muted small">Nenhum programa para este objetivo.</p>');
  h += `<p class="muted" style="font-size:12px;line-height:1.45;margin:0">Sugestões gerais baseadas nas recomendações do American College of Sports Medicine. Ajuste cargas e exercícios com um profissional de educação física.</p>`;
  return h;
}

async function adotarPrograma(id){
  const p = M.programas.find(x => x.id === id);
  if(M.ficha && !confirm(`Trocar a ficha atual por "${p.nome}"? As cargas dos exercícios que se repetem são mantidas; o histórico continua guardado.`)) return;
  try{
    await n8n('musc-adotar', { method: 'POST', body: JSON.stringify({ programa_id: id }) });
    await carregarMusc(false);
    toast('Programa escolhido: ' + p.nome); trocarAbaM('treinos');
  }catch(e){ toast(e instanceof SemConexao ? 'Para trocar de programa é preciso internet.' : 'Não deu certo: ' + e.message, 5000); }
}

function exerciciosFiltrados(){
  const gs = FILTRO_GRUPOS[filtroEx] || [filtroEx];
  const q = buscaEx.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const fora = escolhaPara === 'trocar' && document.getElementById('s-mescolher').classList.contains('on') ? exCtx.id : null;
  const casa = fora && (store.get('musc_sessao', null) || {}).casa;   // trocando no treino em casa: só peso do corpo
  return (M.exercicios || []).filter(e => e.id !== fora && (!casa || e.equipamento === 'peso_corporal') && (filtroEx === 'todos' || gs.includes(e.grupo)) && (!q || e.nome.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(q)));
}
function htmlExercicios(modo){
  const lista = exerciciosFiltrados();
  const acao = modo === 'ver' ? 'verExercicio' : 'escolherExercicio';
  return `<input type="search" placeholder="Buscar exercício" aria-label="Buscar exercício" value="${esc(buscaEx)}" oninput="buscaEx=this.value;atualizarListaEx('${modo}')">
    <div style="display:flex;gap:8px;overflow-x:auto;padding-bottom:2px" role="radiogroup" aria-label="Grupo muscular">${FILTROS_M.map(([k, n]) => `<button class="chip${k === filtroEx ? ' on' : ''}" style="flex:none" role="radio" aria-checked="${k === filtroEx}" onclick="filtroEx='${k}';${modo === 'ver' ? 'renderMusc()' : 'renderEscolher()'}">${n}</button>`).join('')}</div>
    ${modo === 'ver' && Object.keys(letrasNaFicha()).length ? '<p class="small muted m-legenda"><span class="m-incluso" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>A</span>Já está no seu treino; a letra diz em qual.</p>' : ''}
    <div id="m-lista-ex" style="display:flex;flex-direction:column;gap:8px">${linhasEx(lista, acao)}</div>`;
}
/* Em quais treinos da ficha atual cada exercício está: { id: ['A', 'C'] } */
function letrasNaFicha(){
  const em = {};
  for(const t of (M.ficha ? M.ficha.treinos : [])) for(const e of t.exercicios){ const l = em[e.exercicio_id] = em[e.exercicio_id] || []; if(!l.includes(t.letra)) l.push(t.letra); }
  return em;
}
function marcaNaFicha(letras){
  if(!letras) return '';
  return `<span class="m-incluso" role="img" aria-label="No seu treino: ${letras.map(esc).join(', ')}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>${letras.map(esc).join(' · ')}</span>`;
}
const ICO_TEM_VIDEO = '<svg class="m-tem-video" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" role="img" aria-label="Tem vídeo"><rect x="2" y="4.5" width="20" height="15" rx="4"/><path d="M10 9l5 3-5 3z" fill="currentColor"/></svg>';
function linhasEx(lista, acao){
  if(!lista.length) return '<p class="muted small">Nenhum exercício encontrado.</p>';
  const naFicha = acao === 'verExercicio' ? letrasNaFicha() : {};   // a marca só aparece na aba Exercícios
  return lista.map(e => `<button class="lista-link" onclick="${acao}('${e.id}')"><i class="m-cor" style="background:${grupoDe(e.grupo)[1]}" aria-hidden="true"></i><span><b>${esc(e.nome)}</b><span class="small muted m-sub">${grupoDe(e.grupo)[0]} · ${EQUIP[e.equipamento] || e.equipamento}${e.video_id ? ICO_TEM_VIDEO : ''}</span></span>${marcaNaFicha(naFicha[e.id])}</button>`).join('');
}
function atualizarListaEx(modo){ document.getElementById('m-lista-ex').innerHTML = linhasEx(exerciciosFiltrados(), modo === 'ver' ? 'verExercicio' : 'escolherExercicio'); }
function verExercicio(id){ exCtx = { id, sessao: null }; abrirExercicio(); }

/* ---------- editar ficha ---------- */
async function novoTreinoM(){
  const nome = prompt('Nome do treino (ex.: Peito e tríceps)');
  if(nome === null) return;
  try{
    const r = await n8n('musc-treino-novo', { method: 'POST', body: JSON.stringify({ nome: nome.trim() || 'Novo treino' }) });
    await carregarMusc(false);
    abrirEdicao(r.id);
  }catch(e){ toast(e instanceof SemConexao ? 'Para criar um treino é preciso internet.' : 'Não deu certo: ' + e.message, 5000); }
}
function abrirEdicao(id){
  const t = M.ficha.treinos.find(x => x.id === id);
  editM = JSON.parse(JSON.stringify(t));
  go('medit'); renderEdicao();
}
function renderEdicao(){
  document.getElementById('me-titulo').textContent = 'Treino ' + editM.letra;
  document.getElementById('me-nome').value = editM.nome;
  const n = editM.exercicios.length;
  document.getElementById('me-lista').innerHTML = n ? editM.exercicios.map((e, i) => {
    const ex = exDe(e.exercicio_id);
    return `<article class="card" style="gap:8px">
      <div class="row"><i class="m-cor" style="background:${grupoDe(ex.grupo)[1]}" aria-hidden="true"></i><b style="flex:1;font-size:15px">${i + 1}. ${esc(ex.nome)}</b>
        <button class="ico" style="width:40px;height:40px" aria-label="Subir" ${i ? '' : 'disabled'} onclick="moverEx(${i},-1)">↑</button><button class="ico" style="width:40px;height:40px" aria-label="Descer" ${i < n - 1 ? '' : 'disabled'} onclick="moverEx(${i},1)">↓</button><button class="ico" style="width:40px;height:40px;color:var(--acc-txt)" aria-label="Remover ${esc(ex.nome)}" onclick="removerEx(${i})">✕</button></div>
      <div class="m-campos">
        <label>Séries<input type="number" inputmode="numeric" min="1" max="10" value="${e.series}" onchange="editM.exercicios[${i}].series=Math.max(1,Math.min(10,parseInt(this.value)||3))"></label>
        <label>${ehTempo(e) ? 'Tempo' : 'Repetições'}<input value="${esc(textoReps(e))}" onchange="editM.exercicios[${i}].reps=normReps('${e.exercicio_id}',this.value)||'10';renderEdicao()"></label>
        <label>Descanso (s)<input type="number" inputmode="numeric" min="0" max="600" step="15" value="${e.descanso_s}" onchange="editM.exercicios[${i}].descanso_s=Math.max(0,Math.min(600,parseInt(this.value)||0))"></label>
        <label>Carga (kg)<input type="number" inputmode="decimal" min="0" step="0.5" value="${e.carga_kg ?? ''}" onchange="editM.exercicios[${i}].carga_kg=this.value===''?null:Number(this.value.replace(',','.'))"></label>
      </div></article>`;
  }).join('') : '<p class="muted small">Nenhum exercício ainda.</p>';
}
function moverEx(i, d){ const a = editM.exercicios; [a[i], a[i + d]] = [a[i + d], a[i]]; renderEdicao(); }
function removerEx(i){ editM.exercicios.splice(i, 1); renderEdicao(); }
async function salvarEdicao(){
  editM.nome = document.getElementById('me-nome').value.trim() || editM.nome;
  const corpo = { treino_id: editM.id, nome: editM.nome, exercicios: editM.exercicios };
  const i = M.ficha.treinos.findIndex(t => t.id === editM.id);
  M.ficha.treinos[i] = JSON.parse(JSON.stringify(editM)); salvarM();
  try{
    const r = await gravar('musc-treino-salvar', corpo);
    toast(r && r.naFila ? MSG_FILA : 'Treino salvo.', r && r.naFila ? 5000 : 3000);
  }catch(e){ toast('Não salvou no banco: ' + e.message, 6000); }
  go('musc');
}
async function excluirTreinoM(){
  if(!confirm(`Excluir o treino ${editM.letra} (${editM.nome})? O histórico de treinos feitos continua guardado.`)) return;
  try{
    await n8n('musc-treino-excluir', { method: 'POST', body: JSON.stringify({ treino_id: editM.id }) });
    M.ficha.treinos = M.ficha.treinos.filter(t => t.id !== editM.id); salvarM();
    toast('Treino excluído.'); go('musc');
  }catch(e){ toast(e instanceof SemConexao ? 'Para excluir é preciso internet.' : 'Não deu certo: ' + e.message, 5000); }
}

/* ---------- escolher exercício (adicionar ou trocar) ---------- */
function abrirEscolha(para){
  escolhaPara = para;
  if(para === 'trocar'){ const g = exDe(exCtx.id).grupo; filtroEx = Object.keys(FILTRO_GRUPOS).find(k => FILTRO_GRUPOS[k].includes(g)) || g; if(!FILTROS_M.some(f => f[0] === filtroEx)) filtroEx = 'todos'; }
  buscaEx = '';
  go('mescolher'); renderEscolher();
}
function renderEscolher(){
  document.getElementById('mes-titulo').textContent = escolhaPara === 'trocar' ? 'Trocar por' : 'Adicionar exercício';
  document.getElementById('mes-lista').innerHTML = htmlExercicios('escolher');
}
function escolherExercicio(id){
  if(escolhaPara === 'editar'){
    const ex = exDe(id);
    editM.exercicios.push({ exercicio_id: id, series: 3, reps: sempreTempo(id) ? repsCasa(id) : ex.tipo === 'isolado' ? '10-12' : '8-12', descanso_s: ex.tipo === 'isolado' ? 60 : 90, carga_kg: null, tecnica: null });
    go('medit'); renderEdicao(); return;
  }
  // trocar dentro do treino em andamento (vale também para a ficha)
  const ses = store.get('musc_sessao', null);
  const e = ses.exs[exCtx.sessao];
  if(e.feitas.length && !confirm('Este exercício já tem séries feitas. Trocar mesmo assim? As séries feitas serão descartadas.')) return;
  const antigo = e.exercicio_id;
  Object.assign(e, { exercicio_id: id, feitas: [], carga_kg: ultimaCarga(id) ?? null }, ses.casa || sempreTempo(id) ? { reps: repsCasa(id) } : sempreTempo(antigo) ? { reps: '10-12' } : {});
  if(ses.atual === exCtx.sessao){ ses.crono = null; ses.repsProx = alvoDe(e); ses.cargaProx = e.carga_kg; }
  store.set('musc_sessao', ses);
  atualizarFichaDaSessao(ses, antigo, id);
  exCtx = { id, sessao: exCtx.sessao };
  abrirExercicio();
}
function ultimaCarga(id){
  const u = (M.ultimas || {})[id]; if(u && u.length) return u[u.length - 1][1];
  for(const t of (M.ficha ? M.ficha.treinos : [])) for(const e of t.exercicios) if(e.exercicio_id === id && e.carga_kg != null) return e.carga_kg;
  return null;
}

/* ---------- tela do exercício ---------- */
function abrirExercicio(){ go('mex'); renderExercicio(); }
function renderExercicio(){
  const ex = exDe(exCtx.id), g = grupoDe(ex.grupo);
  const ses = exCtx.sessao != null ? store.get('musc_sessao', null) : null;
  const se = ses ? ses.exs[exCtx.sessao] : null;
  document.getElementById('mx-sub').textContent = ses ? `Treino ${ses.letra} · exercício ${exCtx.sessao + 1} de ${ses.exs.length}` : 'Exercício';
  const online = navigator.onLine !== false;
  const video = ex.video_id && online
    ? `<div class="m-video"><iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(ex.video_id)}?playsinline=1&rel=0" title="Vídeo: ${esc(ex.nome)}" allow="encrypted-media; picture-in-picture" allowfullscreen loading="lazy"></iframe></div>`
    : `<div class="m-video m-video-vazio"><span>${ex.video_id ? 'Sem conexão: o vídeo aparece quando a internet voltar.' : 'Ainda sem vídeo escolhido.'}</span><a class="btn" style="background:#23262D;color:#fff;border-color:#3A3E47" target="_blank" rel="noopener" href="https://www.youtube.com/results?search_query=${encodeURIComponent(ex.video_busca || ex.nome + ' execução')}">Buscar no YouTube</a></div>`;
  let h = `<section class="m-video-box">${video}<div class="row" style="padding:10px 12px;gap:10px"><span class="small" style="flex:1;color:#C9CCD3">${ex.video_id ? esc(ex.video_canal || 'YouTube') + (ex.video_fonte === 'outro canal' ? ' · outro canal' : '') : 'Busca: ' + esc(ex.video_busca || '')}</span><button class="btn" style="background:transparent;color:#fff;border-color:#3A3E47" onclick="opcoesVideo()">Trocar vídeo</button></div><div id="mx-opcoes"></div></section>`;
  h += `<div><h1 class="cond" style="margin:0;font-size:32px;line-height:1.05">${esc(ex.nome)}</h1><div class="row" style="flex-wrap:wrap;gap:6px;margin-top:8px"><span class="m-chip" style="background:${g[1]};color:${g[2]}">${g[0]}</span>${(ex.secundarios || []).length ? `<span class="m-chip">${ex.secundarios.map(s => grupoDe(s)[0] || s).join(' · ')}</span>` : ''}<span class="m-chip">${EQUIP[ex.equipamento] || ex.equipamento}</span><span class="m-chip">${ex.tipo === 'composto' ? 'Composto' : 'Isolado'}</span></div></div>`;
  if(se){
    h += `<section class="card" aria-label="Plano neste treino"><div class="m-campos">
      <label>Séries<input type="number" inputmode="numeric" min="1" max="10" value="${se.series}" onchange="ajustarPlano('series',this.value)"></label>
      <label>${ehTempo(se) ? 'Tempo' : 'Repetições'}<input value="${esc(textoReps(se))}" onchange="ajustarPlano('reps',this.value)"></label>
      <label>Descanso (s)<input type="number" inputmode="numeric" min="0" max="600" step="15" value="${se.descanso_s}" onchange="ajustarPlano('descanso_s',this.value)"></label>
      <label>Carga (kg)<input type="number" inputmode="decimal" min="0" step="0.5" value="${se.carga_kg ?? ''}" onchange="ajustarPlano('carga_kg',this.value)"></label></div>
      <span class="small muted">${ses.casa ? 'Vale só para o treino de hoje, em casa.' : 'Vale para este treino e fica salvo na ficha.'}</span></section>`;
  }
  if(ex.dica) h += `<section class="card"><b style="font-size:15px">Como fazer</b><p class="small" style="margin:0;line-height:1.5">${esc(ex.dica)}</p></section>`;
  const ev = (M.evolucao || {})[ex.id] || [];
  if(ev.length === 1) h += `<section class="card"><b style="font-size:15px">Evolução de carga</b><span class="small muted">Primeiro registro: ${kg(ev[0][1])}. O gráfico aparece a partir do segundo treino.</span></section>`;
  if(ev.length > 1){
    const vals = ev.map(p => Number(p[1])), min = Math.min(...vals), max = Math.max(...vals);
    const base = Math.max(0, min - Math.max(5, (max - min) * .5)), dif = vals[vals.length - 1] - vals[0];
    h += `<section class="card" aria-label="Evolução de carga"><div class="row" style="justify-content:space-between"><b style="font-size:15px">Evolução de carga</b>${ev.length > 1 ? `<span class="small" style="font-weight:600;color:${dif >= 0 ? 'var(--ok)' : 'var(--acc-txt)'}">${dif >= 0 ? '+' : ''}${fmtNum(dif)} kg</span>` : ''}</div>
      <div class="m-evo" role="img" aria-label="Carga máxima nos últimos treinos: de ${fmtNum(vals[0])} a ${fmtNum(vals[vals.length - 1])} kg">${vals.map((v, i) => `<i style="height:${Math.round(12 + (v - base) / ((max - base) || 1) * 88)}%;background:${i === vals.length - 1 ? g[1] : '#D5D0C6'}"></i>`).join('')}</div>
      <div class="row small muted" style="justify-content:space-between"><span>${fmtNum(vals[0])} kg</span><span>${ev.length} treino(s)</span><span>${fmtNum(vals[vals.length - 1])} kg</span></div></section>`;
  }
  const ult = (M.ultimas || {})[ex.id];
  if(ult) h += `<section class="card"><b style="font-size:15px">Última vez</b><span class="small">${ult.map(s => ehTempo(se || { exercicio_id: ex.id }) ? textoFeita({ exercicio_id: ex.id, reps: '1 s' }, s[0], s[1]) + (s[1] ? ' kg' : '') : `${s[0] ?? '—'} × ${kg(s[1])}`).join(' · ')}</span></section>`;
  const nota = (M.anotacoes || {})[ex.id] || '';
  h += `<section class="card"><label for="mx-nota" style="font-size:15px;font-weight:600">Minhas anotações</label><textarea id="mx-nota" rows="3" placeholder="Ex.: pegada na largura dos ombros, banco no furo 4">${esc(nota)}</textarea><button class="btn" onclick="salvarNota()">Salvar anotação</button></section>`;
  if(se) h += `<button class="btn" onclick="abrirEscolha('trocar')">Trocar por outro exercício</button>`;
  document.getElementById('mx-conteudo').innerHTML = h;
}
function voltarDoExercicio(){ if(exCtx && exCtx.sessao != null) abrirSessao(); else go('musc'); }
function ajustarPlano(campo, v){
  const ses = store.get('musc_sessao', null); const e = ses.exs[exCtx.sessao];
  if(campo === 'series') e.series = Math.max(e.feitas.length || 1, Math.min(10, parseInt(v) || e.series));
  else if(campo === 'reps') e.reps = normReps(e.exercicio_id, v) || e.reps;
  else if(campo === 'descanso_s') e.descanso_s = Math.max(0, Math.min(600, parseInt(v) || 0));
  else e.carga_kg = v === '' ? null : Number(String(v).replace(',', '.'));
  if(exCtx.sessao === ses.atual){                      // a próxima série já sai com o que foi alterado aqui
    if(campo === 'carga_kg') ses.cargaProx = e.carga_kg;
    if(campo === 'reps') ses.repsProx = alvoDe(e);
  }
  store.set('musc_sessao', ses);
  atualizarFichaDaSessao(ses);
  renderExercicio();
}
/* Leva para a ficha o plano atual do treino em andamento (séries, repetições, descanso, troca de exercício) */
function atualizarFichaDaSessao(ses){
  if(ses.casa) return;   // o treino em casa não mexe na ficha da academia
  const t = M.ficha && M.ficha.treinos.find(x => x.id === ses.treino_id); if(!t) return;
  t.exercicios = ses.exs.map(e => ({ exercicio_id: e.exercicio_id, series: e.series, reps: e.reps, descanso_s: e.descanso_s, carga_kg: e.carga_kg, tecnica: e.tecnica || null }));
  salvarM();
  gravar('musc-treino-salvar', { treino_id: t.id, exercicios: t.exercicios }).catch(e => console.warn(e));
}
async function salvarNota(){
  const txt = document.getElementById('mx-nota').value.trim();
  M.anotacoes = M.anotacoes || {}; if(txt) M.anotacoes[exCtx.id] = txt; else delete M.anotacoes[exCtx.id]; salvarM();
  try{ const r = await gravar('musc-anotacao', { exercicio_id: exCtx.id, texto: txt }); toast(r && r.naFila ? MSG_FILA : 'Anotação salva.', r && r.naFila ? 5000 : 2500); }
  catch(e){ toast('Não salvou: ' + e.message, 5000); }
}
async function opcoesVideo(){
  const box = document.getElementById('mx-opcoes');
  box.innerHTML = '<p class="small" style="color:#C9CCD3;padding:0 12px 12px;margin:0">Buscando vídeos…</p>';
  try{
    const r = await n8n('musc-video-opcoes?id=' + encodeURIComponent(exCtx.id));
    if(!r.ok){ box.innerHTML = `<p class="small" style="color:#C9CCD3;padding:0 12px 12px;margin:0">${esc(r.mensagem || 'Não encontrou vídeos.')}</p>`; }
    else box.innerHTML = `<div class="m-opcoes">${r.opcoes.map((v, i) => `<button onclick="definirVideo(${i})"><img src="https://i.ytimg.com/vi/${encodeURIComponent(v.video_id)}/mqdefault.jpg" alt="" loading="lazy"><span><b>${esc(v.titulo)}</b><span>${esc(v.canal)}${v.atual ? ' · atual' : ''}</span></span></button>`).join('')}</div>`;
    box._opcoes = r.opcoes || [];
  }catch(e){ box.innerHTML = `<p class="small" style="color:#C9CCD3;padding:0 12px 12px;margin:0">${e instanceof SemConexao ? 'Sem conexão.' : esc(e.message)}</p>`; return; }
  box.insertAdjacentHTML('beforeend', `<div class="row" style="padding:0 12px 12px"><input id="mx-link" placeholder="ou cole um link do YouTube" style="background:#23262D;color:#fff;border-color:#3A3E47"><button class="btn" onclick="definirVideo(-1)">Usar</button></div>`);
}
async function definirVideo(i){
  const box = document.getElementById('mx-opcoes');
  const v = i >= 0 ? box._opcoes[i] : { video_id: document.getElementById('mx-link').value.trim(), titulo: null, canal: null };
  if(!v.video_id) return;
  try{
    const r = await n8n('musc-video-definir', { method: 'POST', body: JSON.stringify({ id: exCtx.id, video: v.video_id, titulo: v.titulo, canal: v.canal }) });
    const ex = exDe(exCtx.id); Object.assign(ex, { video_id: r.video_id, video_titulo: v.titulo, video_canal: v.canal, video_fonte: 'manual' }); salvarM();
    renderExercicio(); toast('Vídeo trocado.');
  }catch(e){ toast(e instanceof SemConexao ? 'Para trocar o vídeo é preciso internet.' : 'Não deu certo: ' + e.message, 5000); }
}

/* ---------- treino em andamento ---------- */
let relogioM = null;
const seriesFeitas = s => s.exs.reduce((n, e) => n + e.feitas.length, 0);
/* casa = exercícios da versão em casa; sem ele, vale a ficha */
function comecarTreino(id, casa){
  const atual = store.get('musc_sessao', null);
  if(atual && !confirm(`Há um treino em andamento (${atual.letra} · ${atual.nome}). Descartar e começar outro?`)) return;
  if(atual) cancelarAviso(atual);
  const t = M.ficha.treinos.find(x => x.id === id);
  const lista = casa || t.exercicios;
  if(!lista.length){ toast('Este treino ainda não tem exercícios. Toque em Editar.'); return; }
  const ses = { cliente_id: novoId('sessao'), treino_id: t.id, letra: t.letra, nome: t.nome, inicio: Date.now(), atual: 0, descanso: null, casa: !!casa,
    exs: lista.map(e => ({ exercicio_id: e.exercicio_id, series: e.series, reps: e.reps, descanso_s: e.descanso_s, tecnica: e.tecnica,
      carga_kg: e.carga_kg ?? ultimaCarga(e.exercicio_id), feitas: [] })) };
  ses.repsProx = alvoDe(ses.exs[0]); ses.cargaProx = ses.exs[0].carga_kg;
  store.set('musc_sessao', ses);
  avisarInicio('musculacao', ses.cliente_id, `Treino ${ses.letra} · ${ses.nome}${casa ? ' (em casa)' : ''}`, ses.inicio);
  desbloquearAudio(); pedirWakeLock();
  abrirSessao();
}
function abrirSessao(){
  go('mtreino');
  clearInterval(relogioM); relogioM = setInterval(tickSessao, 250);
  renderSessao();
}
function sairDaSessao(){ clearInterval(relogioM); go('musc'); }

function renderSessao(){
  const ses = store.get('musc_sessao', null); if(!ses){ go('musc'); return; }
  const e = ses.exs[ses.atual], ex = exDe(e.exercicio_id), g = grupoDe(ex.grupo);
  const total = ses.exs.reduce((n, x) => n + x.series, 0);
  document.getElementById('mt-banda').style.background = g[1];
  document.getElementById('mt-banda').style.color = g[2];
  document.getElementById('mt-etiqueta').textContent = `Treino ${ses.letra}${ses.casa ? ' em casa' : ''} · ${ses.atual + 1} de ${ses.exs.length}${ses.casa ? '' : ' exercícios'}`;
  document.getElementById('mt-nome').textContent = ses.nome;
  const pct = Math.round(seriesFeitas(ses) / total * 100);
  document.getElementById('mt-prog').style.width = pct + '%';
  document.getElementById('mt-progbar').setAttribute('aria-valuenow', pct);
  document.getElementById('mt-som').innerHTML = som ? ICO_SOM_ON : ICO_SOM_OFF;
  let h = '';
  ses.exs.forEach((x, i) => {
    const xe = exDe(x.exercicio_id), xg = grupoDe(xe.grupo), completo = x.feitas.length >= x.series;
    if(i === ses.atual) h += htmlExAtual(ses, x, xe, xg, i);
    else h += `<button class="m-linha${completo ? ' feito' : ''}" onclick="irParaEx(${i})">
      <span class="m-check" aria-hidden="true">${completo ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5L19 7"/></svg>' : ''}</span>
      <i class="m-cor" style="background:${xg[1]}" aria-hidden="true"></i>
      <span style="flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;text-align:left"><b style="font-size:15px;font-weight:600${completo ? ';text-decoration:line-through' : ''}">${esc(xe.nome)}</b><span class="small muted">${x.series} × ${esc(textoReps(x))}${ehTempo(x) && x.carga_kg == null ? '' : ' · ' + kg(x.carga_kg)}${x.feitas.length && !completo ? ` · ${x.feitas.length} feita(s)` : ''}${completo ? ' · feito' : ''}</span></span></button>`;
  });
  document.getElementById('mt-lista').innerHTML = h;
  tickSessao();
}
function htmlExAtual(ses, x, xe, xg, i){
  const n = x.feitas.length, completo = n >= x.series;
  const bot = [], tempo = ehTempo(x);
  for(let k = 0; k < x.series; k++){
    const f = x.feitas[k];
    if(f) bot.push(`<button class="m-serie feita" aria-label="Série ${k + 1} feita: ${tempo ? f.reps + ' segundos' : `${f.reps} repetições com ${kg(f.carga_kg)}`}${k === n - 1 ? '. Toque para desfazer' : ''}" onclick="${k === n - 1 ? 'desfazerSerie()' : ''}"><span>Série ${k + 1}</span><b>${textoFeita(x, f.reps, f.carga_kg)}</b></button>`);
    else bot.push(`<div class="m-serie${k === n ? ' agora' : ''}"><span>Série ${k + 1}</span><b>${k === n ? 'agora' : '—'}</b></div>`);
  }
  return `<article class="m-atual" aria-label="Exercício atual">
    <button class="m-atual-top" onclick="exCtx={id:'${x.exercicio_id}',sessao:${i}};abrirExercicio()">
      <span class="m-thumb" style="background:${xg[1]}22" aria-hidden="true"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="${xg[1]}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="4.5" r="2"/><path d="M5 9l3-1.5h8L19 9M12 7.5v6M8.5 21l1.5-7.5h4l1.5 7.5M7 10.5l-2.5 3.5M17 10.5l2.5 3.5"/></svg><i><svg width="9" height="9" viewBox="0 0 24 24" fill="#fff"><path d="M7 4l13 8-13 8z"/></svg></i></span>
      <span style="flex:1;min-width:0;display:flex;flex-direction:column;gap:4px;text-align:left"><b style="font-size:17px;line-height:1.2">${esc(xe.nome)}</b><span class="small muted">${x.series} × ${esc(textoReps(x))} · <b id="mt-carga-ex" style="color:var(--txt)">${kg(x.carga_kg)}</b></span>
        <span class="row" style="gap:6px"><span class="m-chip" style="background:${xg[1]};color:${xg[2]}">${xg[0]}</span><span class="m-chip">${EQUIP[xe.equipamento] || ''}</span></span></span>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#5E636E" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>
    </button>
    <div class="m-atual-corpo">
      <div class="m-series" style="grid-template-columns:repeat(${Math.min(x.series, 4)},minmax(0,1fr))">${bot.join('')}</div>
      <div id="mt-descanso"></div>
      ${!n && (ses.casa ? dicaCasa : dicaCarga)(x, M.ultimas) ? `<p class="c-dica-carga">${(ses.casa ? dicaCasa : dicaCarga)(x, M.ultimas)}</p>` : ''}
      ${completo ? `<p class="small ok" style="margin:0">Exercício concluído.</p>` : ses.crono ? htmlCrono(ses.crono) : `
      <div class="m-steppers">
        <div><span class="small muted">${tempo ? (ladosDe(x) > 1 ? 'Por lado (s)' : 'Tempo (s)') : 'Repetições'}</span><div class="row"><button class="m-step" aria-label="${tempo ? 'Menos 5 segundos' : 'Menos uma repetição'}" onclick="passo('reps',-1)">−</button><b class="cond" id="mt-reps">${ses.repsProx}</b><button class="m-step" aria-label="${tempo ? 'Mais 5 segundos' : 'Mais uma repetição'}" onclick="passo('reps',1)">+</button></div></div>
        <div><span class="small muted">${ses.casa ? 'Peso extra (kg)' : 'Carga (kg)'}</span><div class="row"><button class="m-step" aria-label="Menos 1 quilo" onclick="passo('carga',-1)">−</button><b class="cond" id="mt-carga">${ses.cargaProx == null ? '—' : fmtNum(ses.cargaProx)}</b><button class="m-step" aria-label="Mais 1 quilo" onclick="passo('carga',1)">+</button></div></div>
      </div>
      ${tempo ? `<button class="btn-main" style="width:100%;margin:0;background:var(--ink)" onclick="iniciarCrono()">Iniciar série ${n + 1}</button>
      <button class="btn" onclick="concluirSerie()">Concluir sem cronômetro</button>` : `<button class="btn-main" style="width:100%;margin:0;background:var(--ink)" onclick="concluirSerie()">Concluir série ${n + 1}</button>`}`}
    </div></article>`;
}
function passo(campo, d){
  const ses = store.get('musc_sessao', null), tempo = ehTempo(ses.exs[ses.atual]);
  if(campo === 'reps') ses.repsProx = tempo ? Math.max(5, (ses.repsProx || 0) + d * 5) : Math.max(0, (ses.repsProx || 0) + d);
  else ses.exs[ses.atual].carga_kg = ses.cargaProx = Math.max(0, Math.round(((ses.cargaProx ?? 0) + d) * 10) / 10);   // um valor só: série e detalhe do exercício
  store.set('musc_sessao', ses);
  document.getElementById('mt-reps').textContent = ses.repsProx;
  document.getElementById('mt-carga').textContent = ses.cargaProx == null ? '—' : fmtNum(ses.cargaProx);
  document.getElementById('mt-carga-ex').textContent = kg(ses.exs[ses.atual].carga_kg);
}
function irParaEx(i){
  const ses = store.get('musc_sessao', null);
  ses.atual = i; ses.crono = null; const e = ses.exs[i];
  const ultima = e.feitas[e.feitas.length - 1];
  ses.repsProx = alvoSeguinte(e, ultima); ses.cargaProx = e.carga_kg;   // concluir uma série já atualiza a carga do exercício
  store.set('musc_sessao', ses); renderSessao(); window.scrollTo(0, 0);
}
/* reps e em (instante do fim) vêm do cronômetro; sem eles valem os números da tela e agora */
function concluirSerie(reps, em = Date.now()){
  desbloquearAudio();
  const ses = store.get('musc_sessao', null); const e = ses.exs[ses.atual];
  ses.crono = null;
  e.feitas.push({ reps: reps ?? ses.repsProx, carga_kg: ses.cargaProx, feita_em: new Date(em).toISOString() });
  if(ses.cargaProx != null) e.carga_kg = ses.cargaProx;
  cancelarAviso(ses);
  const exercicioCompleto = e.feitas.length >= e.series;
  let proxIdx = ses.atual;
  if(exercicioCompleto){
    const k = ses.exs.findIndex((x, i) => i > ses.atual && x.feitas.length < x.series);
    proxIdx = k >= 0 ? k : ses.exs.findIndex(x => x.feitas.length < x.series);
  }
  const acabou = proxIdx < 0;
  if(!acabou && e.descanso_s > 0){
    const pe = ses.exs[proxIdx], px = exDe(pe.exercicio_id);
    const texto = proxIdx === ses.atual ? `Série ${e.feitas.length + 1} de ${e.series} · ${px.nome}` : `Próximo: ${px.nome}`;
    ses.descanso = { fim: em + e.descanso_s * 1000, total: e.descanso_s, texto, aviso_id: null, avisado: false };
    if(ses.descanso.fim > Date.now()) agendarAviso(ses);
  }else ses.descanso = null;
  if(!acabou && proxIdx !== ses.atual){
    ses.atual = proxIdx; const pe = ses.exs[proxIdx];
    ses.repsProx = alvoDe(pe); ses.cargaProx = pe.carga_kg;
  }
  store.set('musc_sessao', ses);
  bip(880, .12);
  renderSessao();
  if(acabou){ toast('Todas as séries feitas. Toque em Finalizar treino.'); falar('Todas as séries feitas. Bom treino!'); }
}
function desfazerSerie(){
  const ses = store.get('musc_sessao', null); const e = ses.exs[ses.atual];
  const f = e.feitas.pop(); if(!f) return;
  ses.crono = null; ses.repsProx = ehTempo(e) ? alvoSeguinte(e, f) : f.reps; e.carga_kg = ses.cargaProx = f.carga_kg;
  cancelarAviso(ses); ses.descanso = null;
  store.set('musc_sessao', ses); renderSessao();
}

/* ---------- descanso ---------- */
function htmlDescanso(d){
  const resta = Math.max(0, Math.ceil((d.fim - Date.now()) / 1000));
  const pct = Math.min(100, Math.round((1 - resta / d.total) * 100));
  return `<div class="m-descanso" role="timer" aria-label="Descanso">
    <div class="row"><span style="flex:1;font-size:14px">Descanso <span style="color:#C9CCD3">· ${esc(d.texto)}</span></span><b class="cond" id="mt-resta" style="font-size:34px;color:#F2B84B;font-variant-numeric:tabular-nums">${mmss(resta)}</b></div>
    <div style="height:6px;background:#2E3138;border-radius:3px;overflow:hidden"><div id="mt-resta-bar" style="width:${pct}%;height:100%;background:#F2B84B"></div></div>
    <div class="row"><button class="btn" style="flex:1;background:transparent;color:#fff;border-color:#3A3E47" onclick="maisDescanso(15)">+15 s</button><button class="btn" style="flex:1;background:transparent;color:#fff;border-color:#3A3E47" onclick="lerAgora()">Ler</button><button class="btn" style="flex:1;color:var(--txt)" onclick="pularDescanso()">Pular descanso</button></div>
    ${pushAtivo() ? '' : '<span class="small" style="color:#C9CCD3">Para ser avisado em outro app, ative o alerta de descanso na tela de Musculação.</span>'}
  </div>`;
}
function tickSessao(){
  const ses = store.get('musc_sessao', null); if(!ses) return;
  document.getElementById('mt-tempo').textContent = hhmmss(Math.floor((Date.now() - ses.inicio) / 1000));
  if(ses.crono && tickCrono(ses)) return;
  const box = document.getElementById('mt-descanso'); if(!box) return;
  const d = ses.descanso;
  if(!d){ box.innerHTML = ''; return; }
  const restaMs = d.fim - Date.now();
  if(!box.firstChild) box.innerHTML = htmlDescanso(d);
  else{
    const resta = Math.max(0, Math.ceil(restaMs / 1000));
    document.getElementById('mt-resta').textContent = mmss(resta);
    document.getElementById('mt-resta-bar').style.width = Math.min(100, Math.round((1 - resta / d.total) * 100)) + '%';
  }
  // com o app aberto, o aviso local basta: cancela o push perto do fim
  if(restaMs <= 3000 && d.aviso_id && !d.pushCancelado && document.visibilityState === 'visible'){ d.pushCancelado = true; cancelarAviso(ses, true); store.set('musc_sessao', ses); }
  if(restaMs <= 3000 && restaMs > 0 && !d.bipes){ d.bipes = true; store.set('musc_sessao', ses); [0, 1000, 2000].forEach(t => setTimeout(() => bip(660, .1), t)); }
  if(restaMs <= 0){
    ses.descanso = null; store.set('musc_sessao', ses);
    bip(990, .35);
    try{ navigator.vibrate && navigator.vibrate([200, 100, 200]); }catch(e){}
    falar('Descanso acabou. ' + d.texto.replace(/·/g, ','));
    box.innerHTML = '';
  }
}
function maisDescanso(s){
  const ses = store.get('musc_sessao', null); if(!ses.descanso) return;
  ses.descanso.fim += s * 1000; ses.descanso.total += s; ses.descanso.bipes = false; ses.descanso.pushCancelado = false;
  cancelarAviso(ses); agendarAviso(ses);
  store.set('musc_sessao', ses); document.getElementById('mt-descanso').innerHTML = ''; tickSessao();
}
function pularDescanso(){
  const ses = store.get('musc_sessao', null);
  cancelarAviso(ses); ses.descanso = null; store.set('musc_sessao', ses); tickSessao();
}
const hhmmss = s => [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(n => String(n).padStart(2, '0')).join(':');

/* ---------- alerta por push ---------- */
const pushAtivo = () => !!store.get('push_ok', false) && 'Notification' in window && Notification.permission === 'granted';
function pushSuportado(){ return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window; }
function agendarAviso(ses){
  if(!pushAtivo() || !ses.descanso) return;
  const d = ses.descanso; d.aviso_id = novoId('aviso');
  const segundos = Math.max(1, (d.fim - Date.now()) / 1000);
  n8n('musc-push-agendar', { method: 'POST', body: JSON.stringify({ aviso_id: d.aviso_id, segundos, titulo: 'Descanso acabou', texto: d.texto }) })
    .catch(e => console.warn('Aviso não agendado:', e.message));
}
function cancelarAviso(ses, manterId){
  const d = ses && ses.descanso; if(!d || !d.aviso_id) return;
  const id = d.aviso_id; if(!manterId) d.aviso_id = null;
  n8n('musc-push-cancelar', { method: 'POST', body: JSON.stringify({ aviso_id: id }) }).catch(() => {});
}
function htmlAvisoPush(){
  if(pushAtivo()) return '';
  if(!pushSuportado()){
    const ios = /iPhone|iPad/.test(navigator.userAgent);
    return ios && !navigator.standalone ? `<p class="small muted" style="margin:0">Para receber o aviso de fim do descanso em outros apps, abra o Ritmo pelo ícone da tela inicial.</p>` : '';
  }
  return `<section class="card" style="flex-direction:row;align-items:center;gap:12px"><span style="flex:1;display:flex;flex-direction:column;gap:2px"><b style="font-size:15px">Alerta de descanso</b><span class="small muted">Avisa quando o descanso acabar, mesmo em outro app ou com a tela bloqueada.</span></span><button class="btn escuro" onclick="ativarPush()">Ativar</button></section>`;
}
function chaveUint8(b64){ const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - b64.length % 4) % 4)); return Uint8Array.from(s, c => c.charCodeAt(0)); }
async function ativarPush(){
  try{
    if(!M || !M.push_publica) throw new Error('falta a chave de envio no banco (rode musculacao_app.sql) e atualize os dados');
    const perm = await Notification.requestPermission();
    if(perm !== 'granted') throw new Error('as notificações não foram permitidas. Dá para liberar em Ajustes > Notificações > Ritmo');
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if(!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chaveUint8(M.push_publica) });
    const j = sub.toJSON();
    await n8n('musc-push-inscrever', { method: 'POST', body: JSON.stringify({ endpoint: j.endpoint, keys: j.keys, origem: location.origin }) });
    store.set('push_ok', true);
    toast('Alertas ativados. Vou mandar um aviso de teste em 5 segundos.', 5000);
    n8n('musc-push-agendar', { method: 'POST', body: JSON.stringify({ aviso_id: novoId('teste'), segundos: 6, titulo: 'Ritmo', texto: 'Teste: é assim que os alertas vão aparecer.' }) }).catch(() => {});
    renderMusc(); if(document.getElementById('s-config').classList.contains('on')) renderConfig();
  }catch(e){ toast('Não ativou: ' + e.message, 7000); }
}

/* ---------- finalizar ---------- */
async function finalizarTreinoM(){
  const ses = store.get('musc_sessao', null);
  const feitas = seriesFeitas(ses), total = ses.exs.reduce((n, x) => n + x.series, 0);
  if(!feitas){ if(confirm('Nenhuma série feita. Descartar este treino?')){ cancelarAviso(ses); store.del('musc_sessao'); sairDaSessao(); } return; }
  if(feitas < total && !confirm(`Faltam ${total - feitas} série(s). Finalizar mesmo assim?`)) return;
  cancelarAviso(ses);
  clearInterval(relogioM);
  const fim = Date.now(), dur = Math.round((fim - ses.inicio) / 1000);
  const series = []; ses.exs.forEach(e => e.feitas.forEach((f, i) => series.push({ exercicio_id: e.exercicio_id, serie: i + 1, reps: f.reps, carga_kg: f.carga_kg, feita_em: f.feita_em })));
  const corpo = { cliente_id: ses.cliente_id, treino_id: ses.treino_id, iniciada_em: new Date(ses.inicio).toISOString(), finalizada_em: new Date(fim).toISOString(), duracao_s: dur, series };
  // atualiza a cópia local na hora (histórico, cargas, última vez e evolução)
  M.sessoes = [{ id: null, cliente_id: ses.cliente_id, treino_id: ses.treino_id, iniciada_em: corpo.iniciada_em, duracao_s: dur, series: series.length }, ...(M.sessoes || [])];
  const hoje = new Date().toLocaleDateString('sv-SE');
  M.ultimas = M.ultimas || {}; M.evolucao = M.evolucao || {};
  ses.exs.forEach(e => {
    if(!e.feitas.length) return;
    M.ultimas[e.exercicio_id] = e.feitas.map(f => [f.reps, f.carga_kg]);
    const cargas = e.feitas.map(f => f.carga_kg).filter(c => c != null);
    if(cargas.length){
      const mx = Math.max(...cargas), ev = (M.evolucao[e.exercicio_id] || []).filter(p => p[0] !== hoje);
      ev.push([hoje, mx]); M.evolucao[e.exercicio_id] = ev.slice(-12);
      const t = M.ficha && M.ficha.treinos.find(x => x.id === ses.treino_id);
      const fe = t && t.exercicios.find(x => x.exercicio_id === e.exercicio_id); if(fe) fe.carga_kg = mx;
    }
  });
  salvarM();
  store.del('musc_sessao');
  try{ wakeLock && wakeLock.release(); }catch(e){}
  const volume = ses.exs.filter(e => !ehTempo(e)).flatMap(e => e.feitas).reduce((s, x) => s + (x.reps || 0) * (x.carga_kg || 0), 0);
  document.getElementById('mf-sub').textContent = `Treino ${ses.letra}${ses.casa ? ' em casa' : ''} · ${ses.nome}${fecharLidas('musculacao')}`;
  document.getElementById('mf-stats').innerHTML = [[(dur < 3600 ? Math.max(1, Math.round(dur / 60)) + ' min' : hhmmss(dur).slice(0, 5)), 'duração'], [series.length, 'séries'], [fmtNum(Math.round(volume)) + ' kg', 'volume levantado']].map(([v, l]) => `<div style="background:#23262D;border-radius:14px;padding:12px"><b class="cond" style="font-size:28px;display:block;line-height:1">${v}</b><span style="font-size:12px;color:#C9CCD3">${l}</span></div>`).join('');
  document.getElementById('mf-ex').innerHTML = ses.exs.filter(e => e.feitas.length).map(e => `<li><span>${esc(exDe(e.exercicio_id).nome)}</span><span>${e.feitas.map(f => textoFeita(e, f.reps, f.carga_kg, '×')).join('  ')}</span></li>`).join('');
  document.getElementById('mf-salvo').textContent = 'Salvando…';
  go('mfim');
  try{
    const r = await gravar('musc-sessao', corpo);
    document.getElementById('mf-salvo').textContent = r && r.naFila ? 'Sem conexão: o treino ficou guardado no aparelho e vai para o banco quando a internet voltar.' : 'Treino salvo no histórico.';
  }catch(e){ document.getElementById('mf-salvo').textContent = 'Não salvou no banco: ' + e.message; }
  falar(`Treino concluído. ${series.length} séries em ${Math.round(dur / 60)} minutos. Parabéns!`);
}
