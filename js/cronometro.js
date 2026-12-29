/* Ritmo · Cronômetro das séries de tempo (prancha, cadeirinha, ou qualquer exercício com "s" nas repetições).
   Contagem para se posicionar, tempo até o alvo e, no fim, a série é concluída sozinha e o descanso começa.
   "Por lado" conta os dois lados. O estado fica na sessão (ses.crono), então segue valendo se a tela for recarregada. */
const CRONO_PREPARO = 5, RE_TEMPO = /\d\s*(s|seg|segs|segundos?|min|minutos?)(?![a-zà-ú])/i;
const sempreTempo = id => CASA_TEMPO.includes(id);
const ehTempo = x => sempreTempo(x.exercicio_id) || RE_TEMPO.test(x.reps || '');
const ladosDe = x => /lado/i.test(x.reps || '') || x.exercicio_id === 'prancha-lateral' ? 2 : 1;
/* alvo da série: segundos nos exercícios de tempo, repetições nos outros. Número sem unidade e baixo ("10-12") é o padrão antigo de repetições: vira 30 s */
function alvoDe(x){
  const n = alvoReps(x.reps); if(!ehTempo(x)) return n;
  if(/\d\s*min/i.test(x.reps || '')) return n * 60;
  return RE_TEMPO.test(x.reps || '') || n >= 15 ? n : 30;
}
const textoReps = x => ehTempo(x) && !RE_TEMPO.test(x.reps || '') ? alvoDe(x) + ' s' + (ladosDe(x) > 1 ? ' por lado' : '') : x.reps;
/* "45" digitado num exercício que é sempre de tempo vira "45 s" */
function normReps(id, v){ v = String(v).trim(); return v && sempreTempo(id) && !RE_TEMPO.test(v) && /^\d+(\s*-\s*\d+)?$/.test(v) ? v + ' s' + (id === 'prancha-lateral' ? ' por lado' : '') : v; }
/* uma série feita: "30 s", "30 s × 5" ou "10 × 20" */
const textoFeita = (x, reps, carga, sep = ' × ') => ehTempo(x) ? `${reps ?? '—'} s${carga ? sep + fmtNum(carga) : ''}` : `${reps ?? '—'}${sep}${carga == null ? '—' : fmtNum(carga)}`;
/* alvo ao voltar para um exercício: o maior entre a ficha e a última série, para uma parada antes da hora não baixar a próxima */
const alvoSeguinte = (x, ultima) => !ultima ? alvoDe(x) : ehTempo(x) ? Math.max(alvoDe(x), ultima.reps || 0) : ultima.reps;

let cronoBipe = null;   // último segundo que já tocou
const cronoResta = c => Math.max(0, Math.ceil((c.ini + c.dur * 1000 - Date.now()) / 1000));
const cronoNome = c => (c.fase === 'vale' ? 'Segure' : c.fase === 'troca' ? 'Troque de lado' : 'Prepare-se') + (c.lados > 1 && c.fase !== 'troca' ? ` · lado ${c.lado} de 2` : '');
function iniciarCrono(){
  desbloquearAudio(); pedirWakeLock();
  const ses = store.get('musc_sessao', null), e = ses.exs[ses.atual];
  if(ses.crono || e.feitas.length >= e.series) return;
  cancelarAviso(ses); ses.descanso = null; cronoBipe = null;
  ses.crono = { fase: 'prepara', ini: Date.now(), dur: CRONO_PREPARO, alvo: Math.max(1, ses.repsProx || alvoDe(e)), lado: 1, lados: ladosDe(e) };
  store.set('musc_sessao', ses);
  falar('Prepare-se.'); renderSessao();
}
function cancelarCrono(){
  const ses = store.get('musc_sessao', null); if(!ses || !ses.crono) return;
  ses.crono = null; store.set('musc_sessao', ses); renderSessao();
}
/* passa para a próxima fase; em = instante em que a anterior acabou. Devolve false quando a série terminou */
function faseCrono(c, em){
  if(c.fase === 'vale' && c.lado >= c.lados) return false;
  if(c.fase === 'vale') Object.assign(c, { fase: 'troca', lado: 2, dur: CRONO_PREPARO, ini: em });
  else Object.assign(c, { fase: 'vale', dur: c.alvo, ini: em });
  cronoBipe = null;
  if(Date.now() - em < 1500){
    bip(990, .35); try{ navigator.vibrate && navigator.vibrate(200); }catch(e){}
    falar(c.fase === 'troca' ? 'Troque de lado.' : 'Valendo!');
  }
  return true;
}
/* botão da contagem: "Começar já" no preparo, "Parar" durante o tempo (grava o que foi feito) */
function avancarCrono(){
  desbloquearAudio();
  const ses = store.get('musc_sessao', null), c = ses && ses.crono; if(!c) return;
  if(c.fase === 'vale'){
    const s = Math.min(c.alvo, Math.floor((Date.now() - c.ini) / 1000));
    if(s < 1){ cancelarCrono(); return; }
    c.alvo = s;   // no segundo lado, o mesmo tempo do primeiro
  }
  if(faseCrono(c, Date.now())){ store.set('musc_sessao', ses); renderSessao(); }
  else concluirSerie(c.alvo);
}
/* chamado a cada 250 ms por tickSessao; true = a tela foi refeita */
function tickCrono(ses){
  const c = ses.crono; let mudou = false;
  if(Date.now() - (c.ini + c.dur * 1000) > 600e3){ cancelarCrono(); toast('O cronômetro ficou parado e a série não foi contada.'); return true; }
  for(let fim; Date.now() >= (fim = c.ini + c.dur * 1000); mudou = true){
    if(faseCrono(c, fim)) continue;
    const e = ses.exs[ses.atual];
    if(Date.now() - fim < 1500){
      bip(990, .5); try{ navigator.vibrate && navigator.vibrate([200, 100, 200]); }catch(x){}
      falar('Tempo!' + (e.descanso_s > 0 ? ` Descanse ${e.descanso_s} segundos.` : ''));
    }
    concluirSerie(c.alvo, fim); return true;
  }
  if(mudou){ store.set('musc_sessao', ses); renderSessao(); return true; }
  const r = cronoResta(c), n = document.getElementById('mt-crono');
  if(r !== cronoBipe){
    if(r > 0 && r <= 3) bip(660, .1);
    if(r === 10 && c.fase === 'vale' && c.dur >= 20) falar('Faltam 10 segundos.');
    cronoBipe = r;
  }
  if(n){ n.textContent = mmss(r); document.getElementById('mt-crono-bar').style.width = cronoPct(c) + '%'; }
  return false;
}
const cronoPct = c => Math.min(100, Math.max(0, (Date.now() - c.ini) / (c.dur * 10)));
function htmlCrono(c){
  return `<div class="m-crono${c.fase === 'vale' ? ' vale' : ''}" role="timer" aria-label="Cronômetro da série">
    <span>${cronoNome(c)}</span><b class="cond" id="mt-crono">${mmss(cronoResta(c))}</b>
    <div class="m-crono-trilho"><i id="mt-crono-bar" style="width:${cronoPct(c)}%"></i></div>
    <div class="row"><button class="btn" onclick="cancelarCrono()">Cancelar</button><button class="btn forte" onclick="avancarCrono()">${c.fase === 'vale' ? 'Parar' : 'Começar já'}</button></div></div>`;
}
