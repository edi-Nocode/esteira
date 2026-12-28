/* Ritmo · Escada: blocos de 1 min lento + 2 min rápido, para os dias de perna.
   Usa o relógio, a música e o painel do leitor da esteira (js/esteira.js); aqui ficam a preparação e o que a tela mostra de diferente.
   A velocidade é o número do aparelho, não km/h: por isso não há distância. */
const ESCADA_LENTO = 60, ESCADA_RAPIDO = 120;   // segundos
const ESCADA_AVISO = 8000;                      // quanto antes da troca vem o aviso, em ms
const cfgEscada = () => ({ blocos: 8, lento: 5, rapido: 12, ...store.get('escada_cfg', {}) });
const limiteE = (v, a, b) => Math.min(b, Math.max(a, v));
const nomeE = s => s.nivel === 'facil' ? 'Lento' : 'Rápido';
const naEscada = () => !!(run && run.escada);

function treinoEscada(){
  const c = cfgEscada(), etapas = [];
  for(let i = 0; i < c.blocos; i++) etapas.push({ duracao_s: ESCADA_LENTO, esforco: 'facil', vel: c.lento }, { duracao_s: ESCADA_RAPIDO, esforco: 'forte', vel: c.rapido });
  return { id: 'escada', nome: 'Escada', escada: true, nivel: null, duracao_min: c.blocos * 3, etapas };
}

/* ---------- início e preparação ---------- */
function htmlEscadaInicio(){
  const c = cfgEscada();
  return `<h2>Dia de perna</h2><button class="pn-ini" onclick="go('escada')"><span class="nv-txt"><b>Escada</b><span class="small muted">${c.blocos} blocos de 3 min · ${c.blocos * 3} min · velocidades ${c.lento} e ${c.rapido}</span></span><span aria-hidden="true" style="flex:none">›</span></button>`;
}
function passoEscada(k, d){
  const c = cfgEscada(); c[k] = limiteE(c[k] + d, 1, 30);
  store.set('escada_cfg', c); renderEscada();
}
function renderEscada(){
  const c = cfgEscada(), linha = (k, cor, nome, sub) => `<div class="v-esf"><span class="cor" style="background:${cor}"></span><span class="n">${nome}<small>${sub}</small></span>
    <button class="m-step" onclick="passoEscada('${k}',-1)" aria-label="Diminuir: ${nome}">−</button><b class="cond">${c[k]}</b><button class="m-step" onclick="passoEscada('${k}',1)" aria-label="Aumentar: ${nome}">+</button></div>`;
  document.getElementById('es-corpo').innerHTML = `
    <section class="card es-blocos"><span class="small muted">Blocos de 3 minutos</span>
      <div class="row"><button class="m-step" onclick="passoEscada('blocos',-1)" aria-label="Menos um bloco">−</button><b class="cond" aria-live="polite">${c.blocos}</b><button class="m-step" onclick="passoEscada('blocos',1)" aria-label="Mais um bloco">+</button></div>
      <span class="cond es-tempo">${c.blocos * 3} minutos</span></section>
    <h2>Velocidade no aparelho</h2>
    <section class="card" style="padding-block:4px;gap:0">${linha('lento', FILL.facil, 'Lento', '1 minuto')}${linha('rapido', FILL.forte, 'Rápido', '2 minutos')}</section>
    <section class="card"><b style="font-size:15px;font-weight:600">Perfil do treino</b><div class="perfil" style="height:80px;gap:2px" aria-hidden="true">${barrasPerfil(segsDe(treinoEscada()))}</div></section>`;
}
function comecarEscada(){ if(run){ iniciar(); return; } atual = 'escada'; teste = null; iniciar(); }

/* ---------- durante o treino ---------- */
/* chamada ao começar qualquer treino: a mesma tela serve à esteira e à escada */
function prepararTelaTreino(escada){
  document.getElementById('s-treino').classList.toggle('escada', escada);
  document.getElementById('t-band').classList.remove('troca');
  document.getElementById('e-resumo').style.display = document.getElementById('t-resumo').style.display = 'none';
  document.getElementById('t-unid').textContent = escada ? 'velocidade' : 'km/h';
  const n = escada ? 'um ponto de velocidade' : 'meio km/h nesta etapa';
  document.getElementById('t-menos').setAttribute('aria-label', 'Diminuir ' + n);
  document.getElementById('t-mais').setAttribute('aria-label', 'Aumentar ' + n);
}
const blocoE = idx => Math.floor(idx / 2) + 1;
function pintarEscada(s, idx, total){
  document.getElementById('t-pill').textContent = nomeE(s);
  document.getElementById('t-inc').textContent = `Bloco ${blocoE(idx)} de ${total / 2}`;
  dicaTreino();
}
/* texto ao lado do tempo: na escada já diz para qual velocidade mudar */
function dicaTreino(){
  const p = naEscada() && run.segs[Math.max(0, run.idx) + 1];
  document.getElementById('t-hint').innerHTML = run.pausadoEm ? 'Pausado' : !naEscada() ? 'Restam nesta etapa' : p ? `Mude para <b class="cond">${p.vel}</b> em` : 'Termina em';
}
/* + e − na escada: vale para os minutos do mesmo tipo daqui até o fim */
function ajustarEscada(d){
  const s = run.segs[run.idx], v = limiteE(s.vel + d, 1, 30); if(v === s.vel) return;
  for(const x of run.segs.slice(run.idx)) if(x.nivel === s.nivel) x.vel = x.previsto = v;
  pintarEtapa(s, run.idx, run.segs.length);
  document.getElementById('t-bars').innerHTML = barrasPerfil(run.segs, i => i <= run.idx ? 1 : .35);
}
/* painel do treino dentro do leitor de páginas */
function htmlDockEscada(d){
  const s = run.segs[d.idx], p = run.segs[d.idx + 1];
  return `<div class="ld ld-esc"><button class="ld-topo" onclick="go('treino')" aria-label="Voltar para a tela da escada"><b class="cond ld-vel" style="background:${FILL[s.nivel]}">${s.vel}</b><span><b>${nomeE(s)}</b><small id="ld-km"></small></span>
    <span class="ld-troca"><small>${d.pausa ? 'Pausado' : p ? `Mude para <b>${p.vel}</b> em` : 'Termina em'}</small><b class="cond" id="ld-resta"></b></span></button>
    <div class="ld-series"><span class="ld-trilho"><i id="ld-barra" style="background:${FILL[s.nivel]}"></i></span></div></div>`;
}

/* ---------- fim ---------- */
const falaEscada = res => `Treino concluído. Você fez ${blocosFeitosE(res)} blocos de escada em ${Math.round(res.tempo / 60)} minutos. Parabéns!`;
const blocosFeitosE = res => Math.floor(res.tempo / (ESCADA_LENTO + ESCADA_RAPIDO));
function mostrarFimEscada(res, segs){
  const lidas = fecharLidas('esteira'), n = blocosFeitosE(res), pes = CP && serieC('peso'), peso = pes && pes.length ? pes[pes.length - 1].v : null;
  if(res.tempo >= 60) anotarCorrida({ id: idEscada(), treino_id: null, fim: new Date().toISOString(), tempo_s: Math.round(res.tempo), km: null, completo: res.completo });
  const est = (v, r) => `<div><b class="cond">${v}</b><span>${r}</span></div>`;
  document.getElementById('e-resumo').innerHTML = `
    <div><div class="cond es-fim-t">${res.completo ? 'Treino concluído' : 'Treino encerrado'}</div><div class="es-cinza">Escada${lidas}</div></div>
    <div><div class="es-cinza">Blocos completos</div><div class="cond es-num">${n}<small> de ${segs.length / 2}</small></div></div>
    <div class="es-tres">${est(mmss(res.tempo), 'tempo')}${est(mmss(res.porEsforco.facil || 0), 'lento')}${est(mmss(res.porEsforco.forte || 0), 'rápido')}</div>
    <div class="perfil" style="height:64px;gap:2px" aria-hidden="true">${barrasPerfil(segs, i => i < res.etapasFeitas ? 1 : .25)}</div>
    ${res.tempo >= 60 ? `<p class="es-cinza">${peso ? `Cerca de ${Math.round(kcalEscada(res.tempo / 60, peso))} kcal, já somadas no gasto do dia.` : 'Somado no gasto do dia.'}</p>` : ''}
    <button onclick="fecharFimEscada()">Concluir</button>`;
  document.getElementById('e-resumo').style.display = 'flex';
}
function fecharFimEscada(){ document.getElementById('e-resumo').style.display = 'none'; go('home'); }
