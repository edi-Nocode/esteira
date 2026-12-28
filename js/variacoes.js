/* Ritmo · Testes na esteira: mudar as velocidades de um treino só para a corrida de hoje e, no fim, salvar com outro nome */
/* Os treinos salvos ficam em aval_perfil (uma chave "est_<código>" para cada um), pelo fluxo aval-salvar que já existe.
   A cópia do aparelho vale na hora e só sai daqui depois que o banco a devolve. */
let teste = null;      // { id, etapas }: ajuste em uso no treino aberto; o original não muda
let edTeste = null;    // rascunho da tela de ajuste

/* ---------- treinos salvos ---------- */
const varsL = () => store.get('esteira_vars', []) || [];
function variacoes(){
  const m = new Map();
  for(const [k, v] of Object.entries(perfilC())) if(k.startsWith('est_') && v && Array.isArray(v.etapas)) m.set(v.id, v);
  for(const v of varsL()) v.apagado ? m.delete(v.id) : m.set(v.id, v);
  return [...m.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true }));
}
const variacaoPorId = id => { const v = variacoes().find(x => x.id === id); return v ? { ...v, variacao: true } : null; };
function guardarVar(v){
  const { enviadoEm, erro, ...dados } = v;
  store.set('esteira_vars', [...varsL().filter(x => x.id !== v.id), { ...dados, em: Date.now() }]);
  enviarVars();
}
let enviandoV = false;
async function enviarVars(){
  if(enviandoV || !store.get('n8n_chave', '')) return;
  enviandoV = true; let mudou = false;
  // só marca a versão que foi enviada: ela pode ter mudado enquanto o envio corria
  const marcar = (v, x) => store.set('esteira_vars', varsL().map(y => y.id === v.id && y.em === v.em ? { ...y, ...x } : y));
  try{
    const vistos = new Set(); let v;
    while((v = varsL().find(x => !x.enviadoEm && !vistos.has(x.id + x.em)))){
      vistos.add(v.id + v.em);
      const { erro, apagado, ...dados } = v;
      try{ await salvarC({ secao: 'perfil', dados: { ['est_' + v.id]: apagado ? null : dados } }); marcar(v, { enviadoEm: Date.now(), erro: null }); mudou = true; }
      catch(e){ if(e instanceof SemConexao) break; marcar(v, { erro: e.message }); }
    }
  }finally{ enviandoV = false; }
  if(mudou) carregarCorpo(false);
}
/* o banco respondeu a um pedido feito em t0: o que foi enviado antes disso já está lá */
function conferirVars(t0){
  store.set('esteira_vars', varsL().filter(v => !v.enviadoEm || v.enviadoEm > t0));
  if(naTela('home') && !document.querySelector('#s-home input:focus')) renderHome(); if(naTela('hit')) renderHit();
}
addEventListener('online', enviarVars);

/* ---------- início: "Meus treinos" ---------- */
function htmlSalvosEsteira(dur){
  const vs = variacoes().filter(v => v.duracao_min === dur); if(!vs.length) return '';
  return '<h2>Meus treinos</h2>' + vs.map(v => {
    const segs = segsDe(v), r = previsto(segs), n = nivelInfo(v.nivel), l = varsL().find(x => x.id === v.id && !x.enviadoEm);
    return `<button class="nv-item" onclick="abrir('${esc(v.id)}')">
      <span class="nv-badge" style="background:${esc(n.cor)};color:${corTexto(n.cor)}">${v.nivel}</span>
      <span class="nv-txt"><b>${esc(v.nome)}</b><span class="muted small">${kmV(r.km)} km · média ${fmtNum(r.media)} km/h${l ? `<br><span style="color:#8A5F00">guardado só no aparelho${l.erro ? ': ' + esc(l.erro.slice(0, 120)) : ''}</span>` : ''}</span></span>
      <span class="spark perfil" aria-hidden="true">${barrasPerfil(segs)}</span></button>`;
  }).join('');
}
const previsto = segs => { const total = segs.reduce((a, s) => a + s.dur, 0); return calcularResumo({ segs, total }, total); };
const kmV = km => km.toFixed(2).replace('.', ',');

/* ---------- o que mudou em relação ao treino aberto ---------- */
const mudouSegs = (a, b) => a.length !== b.length || a.some((s, i) => s.dur !== b[i].dur || s.nivel !== b[i].nivel || s.vel !== b[i].vel);
function descreverMudanca(a, b){
  if(a.length !== b.length || a.some((s, i) => s.dur !== b[i].dur || s.nivel !== b[i].nivel)) return `Etapas alteradas: ${kmV(previsto(a).km)} → ${kmV(previsto(b).km)} km`;
  const m = new Map();
  a.forEach((s, i) => { if(s.vel !== b[i].vel){ const k = `${NIVEIS[s.nivel]} ${s.vel == null ? '?' : fmtNum(s.vel)} → ${fmtNum(b[i].vel)}`; m.set(k, (m.get(k) || 0) + 1); } });
  return [...m].map(([k, n]) => k + (n > 1 ? ` (${n} etapas)` : '')).join(' · ');
}

/* ---------- resumo do treino ---------- */
/* treino aberto, já com o ajuste de hoje */
function treinoAtual(){
  const t = treinoPorId(atual);
  return t && teste && teste.id === atual ? { ...t, etapas: teste.etapas, emTeste: true } : t;
}
function htmlTeste(t){
  if(t.emTeste) return `<section class="card" style="border:2px solid var(--ink)"><b style="font-size:15px">Ajustado para hoje</b>
    <span class="small">${esc(descreverMudanca(segsDe(treinoPorId(atual)), segsDe(t)))}</span>
    <span class="muted small">O treino original não muda. No fim da corrida você decide se salva com outro nome.</span>
    <div class="row"><button class="btn escuro" style="flex:1" onclick="abrirTeste()">Ajustar mais</button><button class="btn" style="flex:1" onclick="teste=null;abrir(atual)">Voltar ao original</button></div></section>`;
  const b = '<button class="btn" style="flex:1 1 100%" onclick="abrirTeste()">Testar outras velocidades</button>';
  return `<div class="row" style="flex-wrap:wrap">${b}${t.variacao ? '<button class="btn" style="flex:1" onclick="renomearVar()">Renomear</button><button class="btn danger" style="flex:1" onclick="excluirVar()">Excluir</button>' : ''}</div>`;
}
const nomeV = s => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 60);
const mesmoNome = (nome, menos) => variacoes().find(v => v.id !== menos && v.nome.toLowerCase() === nome.toLowerCase());
function renomearVar(){
  const v = variacoes().find(x => x.id === atual), nome = nomeV(prompt('Novo nome do treino', v.nome)); if(!nome || nome === v.nome) return;
  if(mesmoNome(nome, v.id)){ toast('Já existe um treino com esse nome.'); return; }
  guardarVar({ ...v, nome }); abrir(atual);
}
function excluirVar(){
  const v = variacoes().find(x => x.id === atual);
  if(!confirm(`Excluir o treino "${v.nome}"? As corridas já feitas continuam registradas.`)) return;
  teste = null; guardarVar({ ...v, apagado: true }); go('hit'); toast('Treino excluído.');
}

/* ---------- tela de ajuste ---------- */
function abrirTeste(){
  const t = treinoAtual(); if(!t) return;
  edTeste = { nivel: t.nivel, etapas: segsDe(t).map(s => ({ duracao_s: s.dur, esforco: s.nivel, vel: s.vel })), antes: segsDe(treinoPorId(atual)) };
  document.getElementById('v-status').textContent = ''; renderTeste(); go('teste');
}
const lerVel = v => { const n = Math.round(parseFloat(String(v).replace(',', '.')) * 10) / 10; return n > 0 && n <= 30 ? n : null; };
const somaVel = (v, d) => Math.min(30, Math.max(.5, Math.round((v + d) * 10) / 10));
const faixaVel = xs => { const vs = xs.map(x => x.vel).filter(v => v != null); if(!vs.length) return '?'; const a = Math.min(...vs), b = Math.max(...vs); return a === b ? fmtNum(a) : fmtNum(a) + '–' + fmtNum(b); };
function renderTeste(){
  const es = edTeste.etapas;
  document.getElementById('v-esf').innerHTML = ORDEM_ESF.filter(k => es.some(e => e.esforco === k)).map(k => {
    const agora = faixaVel(es.filter(e => e.esforco === k)), antes = edTeste.antes.filter(s => s.nivel === k), era = antes.length ? faixaVel(antes) : agora;
    return `<div class="v-esf"><span class="cor" style="background:${FILL[k]}"></span><span class="n">${NIVEIS[k]}${era !== agora ? `<small>era ${era}</small>` : ''}</span>
      <button class="m-step" onclick="passoEsf('${k}',-.5)" aria-label="Diminuir ${NIVEIS[k]}">−</button><b class="cond">${agora}</b><button class="m-step" onclick="passoEsf('${k}',.5)" aria-label="Aumentar ${NIVEIS[k]}">+</button></div>`;
  }).join('');
  document.getElementById('v-segs').innerHTML = es.map((e, i) => `<div class="seg2">
      <input inputmode="decimal" value="${fmtNum(Math.round(e.duracao_s / 60 * 100) / 100, 2)}" onchange="editTeste(${i},'dur',this.value)" aria-label="Minutos da etapa ${i + 1}">
      <select class="${e.esforco}" onchange="editTeste(${i},'esf',this.value)" aria-label="Esforço da etapa ${i + 1}">${ORDEM_ESF.map(k => `<option value="${k}" ${k === e.esforco ? 'selected' : ''}>${NIVEIS[k]}</option>`).join('')}</select>
      <input class="kmh" inputmode="decimal" value="${e.vel != null ? fmtNum(e.vel) : ''}" placeholder="?" onchange="editTeste(${i},'vel',this.value)" aria-label="Velocidade da etapa ${i + 1}">
      <button class="x" onclick="edTeste.etapas.splice(${i},1);renderTeste()" aria-label="Remover etapa ${i + 1}">×</button></div>`).join('');
  const r = previsto(segsDe({ etapas: es, nivel: edTeste.nivel }));
  document.getElementById('v-total').textContent = es.length ? `${mmss(r.tempo)} · ${kmV(r.km)} km · média ${fmtNum(r.media)}` : '';
}
function passoEsf(k, d){ edTeste.etapas.forEach(e => { if(e.esforco === k && e.vel != null) e.vel = somaVel(e.vel, d); }); renderTeste(); }
function editTeste(i, k, v){
  const e = edTeste.etapas[i];
  if(k === 'dur'){ const m = parseFloat(String(v).replace(',', '.')); if(m > 0) e.duracao_s = Math.min(3600, Math.max(5, Math.round(m * 60))); else toast('Confira o tempo, em minutos.'); }
  else if(k === 'vel'){ const n = lerVel(v); if(n) e.vel = n; else toast('Use uma velocidade entre 0 e 30 km/h.'); }
  else { const igual = edTeste.etapas.find((x, j) => j !== i && x.esforco === v && x.vel != null); e.esforco = v; e.vel = igual ? igual.vel : velDe(edTeste.nivel, v) ?? e.vel; }
  renderTeste();
}
function addTeste(){ const u = edTeste.etapas[edTeste.etapas.length - 1]; edTeste.etapas.push(u ? { ...u } : { duracao_s: 60, esforco: 'facil', vel: velDe(edTeste.nivel, 'facil') }); renderTeste(); }
function usarTeste(){
  const es = edTeste.etapas, st = document.getElementById('v-status');
  if(!es.length || es.length > 60 || es.some(e => e.vel == null)){ st.innerHTML = `<span class="err">${es.length > 60 ? 'Use no máximo 60 etapas.' : es.length ? 'Preencha a velocidade de todas as etapas.' : 'Deixe ao menos uma etapa.'}</span>`; return; }
  teste = mudouSegs(edTeste.antes, segsDe({ etapas: es, nivel: edTeste.nivel })) ? { id: atual, etapas: es } : null;
  abrir(atual);
}

/* ---------- durante a corrida ---------- */
/* muda só a etapa atual: as próximas nunca aceleram sem ele pedir */
function ajustarVel(d){
  if(!run || run.idx < 0) return;
  if(run.escada){ ajustarEscada(Math.sign(d)); guardarAndamento(); return; }
  const s = run.segs[run.idx], ini = run.segs.slice(0, run.idx).reduce((a, x) => a + x.dur, 0), nova = somaVel(velMax(s.vel), d);
  if(nova === s.vel) return;
  (s.partes = s.partes || []).push({ ate: Math.min(s.dur, Math.max(0, decorrido() - ini)), vel: velMax(s.vel) });
  s.vel = nova;
  pintarEtapa(s, run.idx, run.segs.length);
  document.getElementById('t-bars').innerHTML = barrasPerfil(run.segs, i => i <= run.idx ? 1 : .35);
  guardarAndamento();
}
/* trechos feitos em cada velocidade dentro de uma etapa, até o instante t */
function trechosDe(s, t){
  const r = []; let de = 0;
  for(const p of [...(s.partes || []), { ate: Infinity, vel: velMax(s.vel) }]){ const a = Math.min(p.ate, t); if(a > de){ r.push({ t: a - de, vel: p.vel }); de = a; } }
  return r;
}

/* ---------- fim da corrida: salvar ou não ---------- */
/* guardado no aparelho até ele decidir, para não perder o teste se o celular fechar o app */
function proporSalvar(segs, orig){
  const t = treinoPorId(atual); if(!t) return;
  store.set('esteira_teste', { nome: `HIT ${t.duracao_min} min · Nível ${t.nivel} · ${new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}`, mudou: descreverMudanca(orig, segs),
    base: t.base || t.id, duracao_min: t.duracao_min, nivel: t.nivel, etapas: segs.map(s => ({ duracao_s: s.dur, esforco: s.nivel, vel: velMax(s.vel) })) });
}
function nomeTeste(v){ const p = store.get('esteira_teste', null); if(p) store.set('esteira_teste', { ...p, nome: v }); }
function htmlSalvarTeste(noFim){
  const p = store.get('esteira_teste', null); if(!p) return '';
  return `<section class="card" style="color:var(--txt)"><b style="font-size:16px">${noFim ? 'Foi um bom treino?' : 'Treino ajustado ainda não salvo'}</b><span class="small muted">${esc(p.mudou)}</span>
    <label class="lbl" for="sv-nome">Salvar como</label><input id="sv-nome" maxlength="60" autocomplete="off" enterkeyhint="done" value="${esc(p.nome)}" oninput="nomeTeste(this.value)" onkeydown="if(event.key==='Enter')this.blur()">
    <div class="row"><button class="btn escuro" style="flex:1" onclick="salvarTeste()">Salvar treino</button>${noFim ? '' : '<button class="btn" onclick="descartarTeste()">Descartar</button>'}</div></section>`;
}
function pintarSalvar(){
  const h = htmlSalvarTeste(true); document.getElementById('rs-salvar').innerHTML = h;
  document.getElementById('rs-fim').textContent = h ? 'Concluir sem salvar' : 'Concluir';
}
function salvarTeste(){
  const { mudou, ...p } = store.get('esteira_teste', {}), nome = nomeV(document.getElementById('sv-nome').value);
  if(!nome){ toast('Dê um nome ao treino.'); return; }
  const igual = mesmoNome(nome);
  if(igual && !confirm(`Já existe o treino "${igual.nome}". Substituir por este?`)) return;
  document.activeElement.blur();
  guardarVar({ ...p, nome, id: igual ? igual.id : uuidL() });
  store.del('esteira_teste'); toast(`Salvo em "HIT na esteira", nos treinos de ${p.duracao_min} min.`, 4500);
  if(naTela('home')) renderHome(); else pintarSalvar();
}
function descartarTeste(){ if(confirm('Descartar este treino ajustado? A corrida continua registrada.')){ store.del('esteira_teste'); renderHome(); } }
