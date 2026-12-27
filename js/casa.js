/* Ritmo · Treino em casa: versão de cada treino da ficha só com o peso do corpo.
   É calculada na hora a partir da ficha, por regras fixas; a ficha da academia nunca muda. */

/* Para cada movimento da academia, os equivalentes em casa: do mais difícil ao mais fácil */
const CASA = {
  supino:      ['flexao-de-bracos', 'flexao-inclinada', 'flexao-joelhos'],
  inclinado:   ['flexao-declinada', 'flexao-de-bracos', 'flexao-inclinada', 'flexao-joelhos'],
  peito_iso:   ['flexao-inclinada', 'flexao-joelhos', 'flexao-de-bracos'],
  puxada:      ['barra-fixa', 'barra-fixa-supinada', 'remada-invertida-mesa', 'superman-puxada', 'ytw-no-chao'],
  remada:      ['remada-invertida-mesa', 'barra-fixa-supinada', 'superman-puxada', 'ytw-no-chao'],
  costas_iso:  ['superman-puxada', 'ytw-no-chao'],
  desenvolver: ['flexao-pike', 'prancha-toque-ombro'],
  lateral:     ['ytw-no-chao', 'prancha-toque-ombro'],
  ombro_post:  ['ytw-no-chao', 'superman-puxada'],
  biceps:      ['barra-fixa-supinada', 'rosca-toalha'],
  triceps:     ['flexao-diamante', 'mergulho-banco', 'triceps-no-chao'],
  agachar:     ['bulgaro-peso-corpo', 'agachamento-peso-corpo', 'afundo-peso-corpo'],
  unilateral:  ['afundo-peso-corpo', 'bulgaro-peso-corpo', 'agachamento-peso-corpo'],
  quad_iso:    ['cadeirinha-parede', 'agachamento-peso-corpo'],
  quadril:     ['stiff-unilateral-corpo', 'ponte-unilateral', 'flexora-toalha'],
  flexora:     ['flexora-toalha', 'ponte-unilateral', 'stiff-unilateral-corpo'],
  gluteo:      ['ponte-unilateral', 'ponte-gluteos', 'abducao-deitado'],
  panturrilha: ['panturrilha-uma-perna'],
  abdomen:     ['prancha', 'abdominal-infra', 'prancha-lateral', 'abdominal-obliquo', 'abdominal-supra']
};
const CASA_GRUPO = { peito: 'supino', costas: 'remada', ombros: 'lateral', biceps: 'biceps', triceps: 'triceps', antebraco: 'biceps', quadriceps: 'agachar', posterior: 'quadril', gluteos: 'gluteo', panturrilha: 'panturrilha', abdomen: 'abdomen', lombar: 'costas_iso' };
/* O que precisa ter em casa */
const CASA_TEM = { cadeira: ['Cadeira firme', ['flexao-inclinada', 'flexao-declinada', 'bulgaro-peso-corpo', 'mergulho-banco']], barra: ['Barra de porta', ['barra-fixa', 'barra-fixa-supinada']], mesa: ['Mesa pesada', ['remada-invertida-mesa']] };
const CASA_DORES = {
  joelho: ['bulgaro-peso-corpo', 'afundo-peso-corpo', 'cadeirinha-parede'],
  ombro: ['mergulho-banco', 'flexao-pike', 'flexao-declinada', 'barra-fixa', 'barra-fixa-supinada'],
  lombar: ['superman-puxada', 'stiff-unilateral-corpo', 'abdominal-infra', 'flexao-declinada'],
  cotovelo: ['flexao-de-bracos', 'flexao-diamante', 'triceps-no-chao', 'flexao-declinada', 'flexao-pike', 'mergulho-banco', 'barra-fixa', 'barra-fixa-supinada', 'rosca-toalha', 'prancha-toque-ombro'],
  quadril: ['bulgaro-peso-corpo', 'afundo-peso-corpo', 'stiff-unilateral-corpo', 'abducao-deitado', 'abdominal-infra']
};
const CASA_TEMPO = ['prancha', 'cadeirinha-parede', 'prancha-lateral'];
const CASA_LADO = ['bulgaro-peso-corpo', 'afundo-peso-corpo', 'stiff-unilateral-corpo', 'ponte-unilateral', 'abducao-deitado', 'panturrilha-uma-perna', 'rosca-toalha'];
const CASA_DIFICIL = ['barra-fixa', 'barra-fixa-supinada', 'flexao-diamante', 'flexao-pike', 'remada-invertida-mesa', 'flexora-toalha'];
function repsCasa(id){
  if(id === 'prancha-lateral') return '30 s por lado';
  if(CASA_TEMPO.includes(id)) return '30 s';
  return (CASA_DIFICIL.includes(id) ? '5-12' : CASA_LADO.includes(id) ? '10-15' : '10-20') + (CASA_LADO.includes(id) ? ' por lado' : '');
}
const movDe = e => Object.keys(MV).find(k => MV[k].includes(e.id)) || CASA_GRUPO[e.grupo];

/* q = { nivel, dores[], evitar[], tem[] } */
function opcoesCasa(e, q, exercicios){
  const nivel = ORDEM_NIVEL.indexOf(q.nivel), fora = new Set([...(q.evitar || []), ...(q.dores || []).flatMap(d => [...(CASA_DORES[d] || []), ...((DORES[d] || [, []])[1])])]);
  for(const k in CASA_TEM) if(!q.tem.includes(k)) CASA_TEM[k][1].forEach(id => fora.add(id));
  return (CASA[movDe(e)] || []).map(id => exercicios.find(x => x.id === id)).filter(x => x && !fora.has(x.id) && ORDEM_NIVEL.indexOf(x.nivel) <= nivel);
}
/* trocas = { exercício da academia: exercício de casa } escolhidas à mão.
   Sem exercício livre para um movimento, as séries vão para um do mesmo músculo que já está no treino. */
function versaoCasa(exs, q, exercicios, trocas = {}){
  const exDe = id => exercicios.find(e => e.id === id), saida = [], sem = [];
  // as trocas escolhidas à mão ficam reservadas, para outro movimento não usar o mesmo exercício
  const lista = exs.map(x => { const e = exDe(x.exercicio_id); return { x, e, ops: e ? opcoesCasa(e, q, exercicios) : [] }; }), reservados = new Set();
  for(const l of lista){ const t = trocas[l.x.exercicio_id]; if(l.ops.some(o => o.id === t) && !reservados.has(t)){ l.fixo = t; reservados.add(t); } }
  for(const { x, e, ops, fixo } of lista){
    if(!e) continue;
    const novo = fixo ? exDe(fixo) : ops.find(o => !reservados.has(o.id) && !saida.some(s => s.exercicio_id === o.id));
    if(novo) saida.push({ exercicio_id: novo.id, de: x.exercicio_id, series: Math.max(2, Math.min(4, x.series)), reps: repsCasa(novo.id), descanso_s: 60 });
    else {
      const igual = saida.find(s => ops.some(o => o.id === s.exercicio_id)) || saida.find(s => exDe(s.exercicio_id).grupo === e.grupo);
      if(igual) igual.series = Math.min(5, igual.series + 1); else if(!sem.includes(e.grupo)) sem.push(e.grupo);
    }
  }
  // músculo que ficou sem exercício próprio, mas que outro cobriu depois, não conta como falta
  return { exs: saida, sem: sem.filter(g => !saida.some(s => { const e = exDe(s.exercicio_id); return e.grupo === g || (e.secundarios || []).includes(g); })) };
}
/* séries feitas com um lado de cada vez levam o dobro */
const minutosCasa = l => Math.round((180 + l.reduce((s, x) => s + 30 + x.series * ((/lado/.test(x.reps) ? 80 : 40) + x.descanso_s), 0)) / 60);

/* Em casa não há carga para subir: o progresso vem de mais repetições e depois de uma versão mais difícil */
function dicaCasa(x, ultimas){
  const u = ((ultimas || {})[x.exercicio_id] || []).map(s => s[0]).filter(n => n != null); if(!u.length) return '';
  const f = /^(\d+)-(\d+)/.exec(x.reps || ''), un = /\bs\b/.test(x.reps || '') ? ' s' : '', antes = `Na última vez: ${u.join(', ')}${un}. `;
  if(f && u.length >= x.series && u.every(n => n >= +f[2])) return antes + 'Já passou do topo da faixa: desça em 3 segundos ou troque por uma versão mais difícil.';
  return antes + (un ? 'Tente segurar um pouco mais.' : 'Tente fazer uma a mais.');
}

/* ---------- tela: treino em casa ---------- */
let casaId = null;      // treino da ficha aberto na versão de casa
const casaTem = () => store.get('casa_tem', ['cadeira']);
function filtroCasa(pref){ const p = pref || perfilC(); return { nivel: p.nivel || 'intermediario', dores: p.dores || [], evitar: p.evitar || [], tem: casaTem() }; }
const temCasa = () => M.exercicios.some(e => e.id === 'superman-puxada');   // o SQL desta versão já foi rodado
const casaDoTreino = t => versaoCasa(t.exercicios, filtroCasa(), M.exercicios, (store.get('casa_trocas', {}) || {})[t.id]);
const htmlSemCasa = () => `<section class="card"><b style="font-size:15px">Faltam os exercícios de casa</b><span class="small muted">Rode o arquivo musculacao_casa.sql no Supabase e atualize.</span><button class="btn" onclick="carregarMusc(false).then(()=>{if(naTela('mcasa'))renderCasa()})">↻ Atualizar do banco</button></section>`;
function abrirCasa(id){ casaId = id; go('mcasa'); }
function renderCasa(){
  const t = M && M.ficha && M.ficha.treinos.find(x => x.id === casaId), c = document.getElementById('mca-conteudo'), b = document.getElementById('mca-ir');
  if(!t){ go('musc'); return; }
  document.getElementById('mca-titulo').textContent = `Treino ${t.letra} em casa`;
  const pronto = temCasa(), v = pronto ? casaDoTreino(t) : { exs: [], sem: [] }, q = filtroCasa(), tem = casaTem();
  let h = pronto ? '' : htmlSemCasa();
  h += `<section class="card"><b style="font-size:15px">O que você tem em casa</b><div class="c-chips">${Object.entries(CASA_TEM).map(([k, x]) => `<button class="chip${tem.includes(k) ? ' on' : ''}" aria-pressed="${tem.includes(k)}" onclick="alternarCasa('${k}')">${x[0]}</button>`).join('')}</div></section>`;
  if(v.exs.length) h += `<section class="card n-tab"><div class="n-prato row" style="justify-content:space-between"><b style="color:var(--txt);font-size:16px">${esc(t.nome)}</b><span>cerca de ${minutosCasa(v.exs)} min</span></div>${v.exs.map(x => { const e = exDe(x.exercicio_id), ops = opcoesCasa(exDe(x.de), q, M.exercicios).filter(o => o.id === e.id || !v.exs.some(y => y.exercicio_id === o.id)), so = ops.length < 2; return `<label class="n-item c-troca"><i style="background:${grupoDe(e.grupo)[1]}"></i><span><b>${esc(e.nome)}</b><small>no lugar de ${esc(exDe(x.de).nome)}${so ? '' : ' · trocar'}</small></span><b class="cond m-dose">${x.series} × ${esc(x.reps)}</b>${so ? '' : `<select aria-label="Trocar ${esc(e.nome)}" onchange="trocarCasa('${x.de}',this.value)">${ops.map(o => `<option value="${o.id}"${o.id === e.id ? ' selected' : ''}>${esc(o.nome)}</option>`).join('')}</select>`}</label>`; }).join('')}</section>`;
  else if(pronto) h += '<section class="card"><b style="font-size:15px">Não sobrou exercício para este treino</b><span class="small muted">Suas dores e os exercícios que você não quer tiraram todas as opções.</span></section>';
  if(v.sem.length) h += `<p class="small" style="margin:0;color:#8A5F00;font-weight:600">Sem opção em casa para: ${v.sem.map(g => grupoDe(g)[0].toLowerCase()).join(', ')}.</p>`;
  if(v.exs.length && v.exs.length < 3) h += '<p class="small" style="margin:0;color:#8A5F00;font-weight:600">O treino ficou curto por causa das suas dores, do que você não quer fazer ou do que tem em casa.</p>';
  if(v.exs.length) h += `<p class="small muted" style="margin:0;line-height:1.5">Pare cada série quando ainda conseguir fazer de 1 a 3 repetições, mesmo que passe da faixa.${v.exs.some(x => exDe(x.exercicio_id).grupo === 'costas') && !tem.includes('barra') && !tem.includes('mesa') ? ' Sem barra nem mesa pesada, o estímulo das costas fica menor que na academia.' : ''} Conta como o treino ${esc(t.letra)} feito, e a ficha da academia não muda.</p>`;
  c.innerHTML = h; b.style.display = v.exs.length ? '' : 'none';
}
function alternarCasa(k){ const l = casaTem().slice(), i = l.indexOf(k); if(i < 0) l.push(k); else l.splice(i, 1); store.set('casa_tem', l); renderCasa(); }
function trocarCasa(de, para){ const t = store.get('casa_trocas', {}) || {}; t[casaId] = { ...(t[casaId] || {}), [de]: para }; store.set('casa_trocas', t); renderCasa(); }
function comecarCasa(){ const t = M.ficha.treinos.find(x => x.id === casaId); comecarTreino(t.id, casaDoTreino(t).exs); }
/* resumo dentro do treino montado, antes de usar */
function htmlCasaPlano(t){
  if(!temCasa()) return '';
  const v = versaoCasa(t.exercicios, filtroCasa(cpPref), M.exercicios);
  return v.exs.length ? `<details class="c-grupo m-casa"><summary><b>Versão em casa</b><span class="small muted">${v.exs.length} exercícios</span></summary>${v.exs.map(x => `<div class="n-item"><span><b>${esc(exDe(x.exercicio_id).nome)}</b></span><b class="cond m-dose">${x.series} × ${esc(x.reps)}</b></div>`).join('')}</details>` : '';
}
if(typeof module !== 'undefined') module.exports = { versaoCasa, opcoesCasa, CASA, CASA_TEM, CASA_DORES, CASA_TEMPO, CASA_LADO, CASA_DIFICIL, dicaCasa, minutosCasa };
