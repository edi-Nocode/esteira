/* Ritmo · Treino em andamento (esteira e escada): faixa para voltar ao treino a partir de qualquer tela
   e cópia no aparelho, para o treino continuar se o iPhone fechar o app no meio (acontece ao abrir a câmera, por exemplo). */
let treinoFim = null;   // treino que acabou enquanto outra tela estava aberta: o resumo espera o toque na faixa

function guardarAndamento(){
  if(!run) return;
  const { id, nome, orig, escada, segs, total, inicio, pausadoEm, acumuladoPausa } = run;
  store.set('treino_andamento', { id, nome, orig, escada, segs, total, inicio, pausadoEm, acumuladoPausa });
}
/* chamada quando o treino acaba, antes do resumo: outra tela pode ter aberto outro treino nesse meio-tempo */
function encerrarAndamento(id){
  store.del('treino_andamento'); atual = id;
  treinoFim = naTela('treino') || naTela('leitor') ? null : id;
}
function voltarAoTreino(){
  desbloquearAudio();
  if(!run && treinoFim) atual = treinoFim;
  treinoFim = null; go('treino');
}
function pintarFaixa(){
  const f = document.getElementById('andamento'), fora = !naTela('treino') && !naTela('leitor');
  if(!fora) treinoFim = null;
  f.classList.toggle('on', fora && !!(run || treinoFim));
  if(!fora || !(run || treinoFim)) return;
  const tx = (a, b, c) => { document.getElementById('an-nome').textContent = a; document.getElementById('an-sub').textContent = b; document.getElementById('an-tempo').textContent = c; };
  if(!run){ f.style.background = '#F2B84B'; tx('Treino concluído', 'Toque para ver o resumo', ''); return; }
  const el = decorrido(), i = Math.max(0, run.idx), s = run.segs[i], p = run.segs[i + 1];
  f.style.background = FILL[s.nivel];
  if(el < 0){ tx('Prepare-se', 'O treino vai começar', Math.ceil(-el)); return; }
  const resta = run.segs.slice(0, i + 1).reduce((a, x) => a + x.dur, 0) - el, v = x => run.escada ? x.vel : fmtVel(x.vel);
  tx(run.escada ? `${nomeE(s)} · velocidade ${s.vel}` : `${fmtVel(s.vel)} · ${NIVEIS[s.nivel]}`, run.pausadoEm ? 'Treino pausado · toque para voltar' : (p ? `A seguir: ${v(p)}` : 'Última etapa') + ' · voltar ao treino', mmss(resta).replace(/^0(\d):/, '$1:'));
}
function bater(){ atualizar(); pintarFaixa(); }

/* ao abrir o app: retoma o treino que estava em andamento */
function retomarTreino(){
  const a = store.get('treino_andamento', null); if(!a || run) return;
  const ate = a.pausadoEm || Date.now();
  if(Date.now() - ate > 2 * 3600e3 || (ate - a.inicio - a.acumuladoPausa) / 1000 >= a.total){ store.del('treino_andamento'); return; }
  run = { ...a, idx: -1, avisado: -1, contAvisado: null }; atual = a.id;
  montarTelaTreino(treinoPorId(a.id) || { nome: a.nome, plano: true });
  const el = decorrido();
  if(el >= 0){
    let ac = 0, i = 0; while(el >= ac + run.segs[i].dur) ac += run.segs[i++].dur;
    run.idx = run.antecipado = i;                       // a música que já toca continua
    run.esforcoEsperado = run.segs[i].nivel;
    pintarEtapa(run.segs[i], i, run.segs.length);
    document.getElementById('t-bars').innerHTML = barrasPerfil(run.segs, k => k <= i ? 1 : .35);
  }
  if(run.pausadoEm){ document.getElementById('s-treino').classList.add('paused'); document.getElementById('t-pausa').innerHTML = ICO_PLAY; }
  else pedirWakeLock();
  run.tick = setInterval(bater, 250);
  if(!naTela('config')) go('treino');
  bater();
}
