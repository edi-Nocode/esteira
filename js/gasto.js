/* Ritmo · Gasto do dia: corridas da esteira e da rua, escada, musculação, repouso e rotina */
/* As corridas ficam no aparelho (contam na hora) e vão para o banco quando der. Fila própria: uma recusa não prende as outras gravações. */
const corridasL = () => store.get('corridas', []) || [];
const mudarCorrida = (id, x) => store.set('corridas', corridasL().map(c => c.id === id ? { ...c, ...x } : c));
const idEscada = () => ESCADA_ID + uuidL().slice(8);
const diaLocal = iso => new Date(iso).toLocaleDateString('sv-SE');
function anotarCorrida(c){
  const limite = maisDias(diaN(), -40);
  const id = c.id || uuidL();
  store.set('corridas', [...corridasL().filter(x => !x.enviado || diaLocal(x.fim) > limite), { ...c, id, enviado: false }]);
  enviarCorridas(); redesenharGasto(); return id;
}
let enviandoC = false;
async function enviarCorridas(){
  if(enviandoC || !store.get('n8n_chave', '')) return;
  enviandoC = true; let mudou = false;
  try{
    for(const c of corridasL().filter(x => !x.enviado)){
      const { enviado, erro, ...dados } = c;
      try{ await n8n('aval-salvar', { method: 'POST', body: JSON.stringify({ secao: 'esteira', ...dados }) }); mudarCorrida(c.id, { enviado: true, erro: null }); mudou = true; }
      catch(e){ if(e instanceof SemConexao){ mudarCorrida(c.id, { erro: 'sem conexão com o banco' }); break; } mudarCorrida(c.id, { erro: e.message }); }
    }
  }finally{ enviandoC = false; }
  if(mudou) carregarCorpo(false); else redesenharGasto();
}
addEventListener('online', enviarCorridas);

/* corridas do banco + as do aparelho que o banco ainda não devolveu. SQL anterior à v35 não traz o dia nem o código */
function todasCorridas(){
  const db = CP && CP.estimativa && CP.estimativa.esteira || [], ids = new Set(db.map(e => e.id));
  return [...db, ...corridasL().filter(c => !ids.has(c.id)).map(c => ({ id: c.id, dia: diaLocal(c.fim), min: c.tempo_s / 60, km: c.km, local: true, enviado: c.enviado, erro: c.erro }))];
}
const corridasDe = dia => todasCorridas().filter(e => e.dia === dia);
const corridas28 = () => { const ini = maisDias(diaN(), -27); return todasCorridas().filter(e => e.dia ? e.dia >= ini && e.dia <= diaN() && !(e.local && e.enviado && CP && CP.estimativa && !CP.estimativa.musc_dias && e.dia < diaN()) : true); };

/* gasto de um dia inteiro. peso e basal: os do último exame até ali; sem peso não há conta */
function gastoDia(dia){
  const ult = c => { const s = serieC(c), a = s.filter(p => p.dia <= dia); return a[a.length - 1] || s[0]; };
  const p = CP && ult('peso'); if(!p) return null;
  const g = ult('gordura_pct'), t = ult('tmb'), basal = t ? t.v : g ? 370 + 21.6 * p.v * (1 - g.v / 100) : null; if(!basal) return null;
  const rot = ROTINAS[perfilC().rotina] || ROTINAS.sentado, est = corridasDe(dia), m = (CP.estimativa && CP.estimativa.musc_dias || []).find(x => x.dia === dia);
  const r = { basal, rotina: basal * (rot[1] - 1), esteira: est.reduce((s, e) => s + kcalEsteira(e, p.v), 0), musc: m ? 2.5 * p.v * m.min / 60 : 0, muscMin: m ? Number(m.min) : 0, corridas: est, peso: p.v };
  r.desconto = descontoTreino(r.esteira + r.musc, r.muscMin + est.reduce((s, e) => s + Number(e.min), 0), basal, rot[1]);
  const E = estC(); r.ajuste = E.ok && E.medido ? E.gasto - E.formula : 0;   // com pesagens suficientes, o gasto do dia segue a balança
  return { ...r, total: r.basal + r.rotina + r.esteira + r.musc - r.desconto + r.ajuste };
}
function redesenharGasto(){
  if(document.querySelector('.screen.on input:focus')) return;   // não apaga o que está sendo digitado
  if(naTela('ndia') && gdForm !== ntDia) renderDia(); if(naTela('nutricao')) renderNutricao();
}
function htmlGastoCurto(dia){
  const g = gastoDia(dia); if(!g) return '';
  const tr = [g.esteira && `${g.corridas.every(e => ehEscada(e.id)) ? 'escada' : g.corridas.some(e => ehEscada(e.id)) ? 'aeróbicos' : 'corrida'} ${milN(g.esteira)}`, g.musc && `musculação ${milN(g.musc)}`].filter(Boolean).join(' e ');
  return `<div class="row" style="justify-content:space-between;align-items:baseline;border-top:1px solid var(--line2);padding-top:10px"><span class="small"><b>Gasto do dia</b><span class="muted">${tr ? ' · ' + tr : ''}</span></span><b class="small" style="white-space:nowrap">${milN(g.total)} kcal</b></div>`;
}

let gdForm = null;   // dia com o formulário de corrida aberto
const minKm = e => `${fmtNum(Math.round(e.min * 10) / 10)} min${e.km ? ` · ${Number(e.km).toFixed(2).replace('.', ',')} km` : ''}`;
function htmlGastoDia(dia, t, faltam, editavel){
  const g = gastoDia(dia), hoje = dia === diaN(), cor = corridasDe(dia); let h = `<h2>Gasto do dia</h2><section class="card n-tab">`;
  const lin = (n, v, d, x = '') => `<div class="n-item"><span><b>${n}</b>${d ? `<small>${d}</small>` : ''}</span><b class="cond">${v}</b>${x}</div>`;
  h += cor.map(e => lin(ehEscada(e.id) ? 'Escada' : ehCorridaRua(e.id) ? 'Corrida na rua' : 'Esteira', g ? milN(kcalEsteira(e, g.peso)) + ' kcal' : '–', minKm(e) + (e.local && !e.enviado ? `<br><span style="color:#8A5F00">guardada só no aparelho${e.erro ? ': ' + esc(e.erro.slice(0, 140)) : ''}</span>` : ''), editavel ? `<button class="n-x" onclick="apagarCorrida('${e.id}')" aria-label="Excluir ${ehEscada(e.id) ? 'escada' : 'corrida'} de ${minKm(e)}">✕</button>` : '')).join('');
  if(g){
    if(g.musc) h += lin('Musculação', milN(g.musc) + ' kcal', g.muscMin + ' min');
    h += lin('Repouso', milN(g.basal) + ' kcal', 'basal') + lin('Rotina', milN(g.rotina) + ' kcal', 'trabalho, casa e digestão, sem os treinos');
    if(g.desconto >= 1) h += lin('Desconto dos treinos', '−' + milN(g.desconto) + ' kcal', 'o que já estava na rotina e o que o corpo economiza no resto do dia');
    if(Math.abs(g.ajuste) >= 1) h += lin('Ajuste pela balança', (g.ajuste < 0 ? '−' : '+') + milN(Math.abs(g.ajuste)) + ' kcal', 'diferença entre a conta e as suas pesagens');
    h += lin(hoje ? 'Total até o fim do dia' : 'Total', milN(g.total) + ' kcal', 'valor aproximado');
    if(t.n && faltam) h += lin('Saldo do dia', '–', 'aparece quando todas as refeições estiverem marcadas');
    else if(t.n){ const s = t.kcal - g.total; h += lin('Saldo do dia', `${s < 0 ? '−' : '+'}${milN(Math.abs(s))} kcal`, `o que comeu menos o que gastou; margem de ${milN(Math.round(EST.Z * Math.hypot(EST.DP_GASTO * g.total, EST.DP_COMIDA * t.kcal) / 10) * 10)} kcal para mais ou para menos`); }
  }else h += `<div class="n-item"><span><b>Falta o seu peso</b><small>${CP ? 'Preencha peso e gordura na aba Corpo.' : 'Abra a aba Corpo uma vez, com internet, para buscar peso e basal.'}</small></span><button class="btn" onclick="irAba('corpo')">Corpo</button></div>`;
  if(g && !g.ajuste) h += `<p class="small muted" style="margin:0;padding:10px 0;line-height:1.5;border-top:1px solid var(--line2)">Conta feita por fórmulas, ainda sem balança. Use como referência e siga a meta da dieta; não coma a mais nem a menos por causa deste saldo.</p>`;
  h += '</section>';
  if(!editavel) return h;
  if(gdForm !== dia) return h + `<button class="btn" onclick="gdForm='${dia}';renderDia();document.getElementById('gd-min').focus()">+ Registrar corrida</button>`;
  /* a última corrida mostrada no início do app, se for deste dia e não estiver na lista, já vem preenchida */
  const u = store.get('ultimo', null), n = x => Number(String(x).replace(',', '.')), su = u && u.data === dia.slice(8) + '/' + dia.slice(5, 7) && n(u.media) > 0 && !cor.some(e => Math.abs(e.km - n(u.km)) < .02) ? u : null;
  return h + `<section class="card"><b style="font-size:15px">Corrida na esteira</b>${su ? '<span class="small muted">Preenchido com o último treino feito no app.</span>' : ''}<div class="c-dupla"><label class="small muted">Tempo (min)<input id="gd-min" inputmode="decimal" autocomplete="off" value="${su ? String(Math.round(n(su.km) / n(su.media) * 600) / 10).replace('.', ',') : ''}"></label><label class="small muted">Distância (km)<input id="gd-km" inputmode="decimal" autocomplete="off" placeholder="opcional" value="${su ? su.km : ''}"></label></div>
    <div class="row"><button class="btn escuro" style="flex:1" onclick="salvarCorrida()">Salvar corrida</button><button class="btn" onclick="gdForm=null;renderDia()">Cancelar</button></div></section>`;
}
function salvarCorrida(){
  const min = lerNumC(document.getElementById('gd-min').value), kt = document.getElementById('gd-km').value.trim(), km = kt ? lerNumC(kt) : null;
  if(!min || min > 600){ toast('Confira o tempo, em minutos.'); return; }
  if(kt && (km == null || km <= 0 || km / (min / 60) > 30)){ toast('Confira a distância, em km.'); return; }
  const dia = gdForm; gdForm = null; document.activeElement.blur();
  anotarCorrida({ treino_id: null, fim: dia === diaN() ? new Date().toISOString() : new Date(dia + 'T12:00:00').toISOString(), tempo_s: Math.round(min * 60), km, completo: true });
  toast('Corrida registrada.');
}
async function apagarCorrida(id){
  if(!confirm(ehEscada(id) ? 'Excluir este treino de escada? Ele sai do gasto do dia.' : 'Excluir esta corrida? Ela sai do gasto do dia.')) return;
  const l = corridasL().find(c => c.id === id), noBanco = !l || l.enviado;
  try{ if(noBanco) await n8n('aval-salvar', { method: 'POST', body: JSON.stringify({ secao: 'esteira', id, excluir: true }) }); }
  catch(e){ toast('Não excluiu: ' + erroC(e), 6000); return; }
  store.set('corridas', corridasL().filter(c => c.id !== id));
  if(CP && CP.estimativa){ CP.estimativa.esteira = (CP.estimativa.esteira || []).filter(e => e.id !== id); store.set('corpo', CP); }
  redesenharGasto(); toast(ehEscada(id) ? 'Treino excluído.' : 'Corrida excluída.');
}
