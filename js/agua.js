/* Ritmo · Água: garrafas de 500 ml marcadas no dia. Os avisos saem do banco (nutr_agua_alertas), pelo mesmo caminho da hora de comer. */
const AGUA_PADRAO = { alertas: true, inicio: '08:00', fim: '20:00', intervalo: 120, meta: null };
/* { garrafas: [{ id, dia, em }], config }: última cópia vinda do banco. O que ainda não chegou lá fica em agua_pend */
let AG = store.get('agua', null), agVer = 0, agFalta = false, agEnviando = false;
const agPend = () => store.get('agua_pend', []) || [];
const cfgAgua = () => agPend().filter(x => x.acao === 'config').reduce((c, x) => ({ ...c, ...x }), { ...AGUA_PADRAO, ...(AG && AG.config) });
function garrafasDe(dia){
  let l = (AG && AG.garrafas || []).slice();
  for(const x of agPend()){ if(x.acao === 'tomei' && !l.some(g => g.id === x.id)) l.push(x); if(x.acao === 'tirar') l = l.filter(g => g.id !== x.id); }
  return l.filter(g => g.dia === dia);
}
const litros = n => fmtNum(n * .5) + '\u00a0L';
function guardarAgua(a){ AG = a; agFalta = false; store.set('agua', a); }

/* Fila própria: marca na hora, mesmo sem internet, e envia na ordem. Cada garrafa tem o seu código, então reenviar não conta duas vezes. */
function mandarAgua(x){ store.set('agua_pend', [...agPend(), x]); enviarAgua(); }
async function enviarAgua(){
  if(agEnviando || !agPend().length || !store.get('n8n_chave', '')) return;
  agEnviando = true;
  try{
    for(let x; (x = agPend()[0]); ){
      let r;
      try{ r = await salvarN({ secao: 'config', agua: x }); }        // rota da nutrição: assim o fluxo do n8n não precisa mudar
      catch(e){
        if(e instanceof SemConexao) break;
        store.set('agua_pend', agPend().slice(1)); toast('A água não foi salva: ' + e.message, 6000); redesenharAgua(); continue;
      }
      if(!r || !r.agua){ agFalta = true; redesenharAgua(); break; }  // banco sem o agua_supabase.sql: fica guardado até ele rodar
      agVer++; store.set('agua_pend', agPend().slice(1)); guardarAgua(r.agua);
    }
  }finally{ agEnviando = false; }
}
addEventListener('online', enviarAgua);
document.addEventListener('visibilitychange', () => { if(document.visibilityState === 'visible') enviarAgua(); });

function redesenharAgua(){ document.querySelectorAll('[data-agua]').forEach(e => { e.outerHTML = htmlAgua(e.dataset.agua); }); }
function tomeiAgua(dia){
  mandarAgua({ acao: 'tomei', id: uuidL(), dia, em: dia === diaN() ? new Date().toISOString() : null }); redesenharAgua();
}
function tirarAgua(dia){
  const l = garrafasDe(dia); if(!l.length) return;
  const u = l.reduce((a, b) => (b.em || '') >= (a.em || '') ? b : a);
  mandarAgua({ acao: 'tirar', id: u.id }); redesenharAgua();
}
/* próximo horário de aviso de hoje, ou null */
function proximoAvisoAgua(c, n){
  if(!c.alertas || (c.meta && n >= c.meta)) return null;
  const d = new Date(), agora = d.getHours() * 60 + d.getMinutes();
  for(let m = minDe(c.inicio); m <= minDe(c.fim); m += c.intervalo) if(m > agora) return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  return null;
}
const garrafaSvg = cheia => `<svg width="20" height="38" viewBox="0 0 20 38" aria-hidden="true"><path d="M7 2h6v5c0 2 4 3 4 7v19a3 3 0 01-3 3H6a3 3 0 01-3-3V14c0-4 4-5 4-7z" fill="${cheia ? '#4A90C2' : 'none'}" stroke="${cheia ? '#4A90C2' : '#B9B4AA'}" stroke-width="2" stroke-linejoin="round"/></svg>`;
function htmlAgua(dia){
  const hoje = dia === diaN(), c = cfgAgua(), n = garrafasDe(dia).length, ult = garrafasDe(dia).map(g => g.em).filter(Boolean).sort().pop(), prox = hoje && proximoAvisoAgua(c, n);
  const vagas = Math.max(0, (c.meta || 0) - n), sub = [];
  if(hoje && c.meta && n >= c.meta) sub.push('Meta do dia batida');
  if(ult && hoje) sub.push('última às ' + new Date(ult).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
  if(prox && pushAtivo()) sub.push('próximo aviso às ' + prox);
  const txt = sub.join(' · ').replace(/^./, x => x.toUpperCase());
  return `<section class="card" data-agua="${dia}" aria-label="Água"><div class="row" style="justify-content:space-between;align-items:baseline"><b style="font-size:16px">Água</b><span class="small muted">garrafa de 500 ml</span></div>
    <div class="row" style="align-items:flex-end;justify-content:space-between" role="status"><span><b class="cond ag-n">${n}${c.meta ? `<small> de ${c.meta}</small>` : `<small> ${n === 1 ? 'garrafa' : 'garrafas'}</small>`}</b></span><b class="cond ag-l">${litros(n)}</b></div>
    ${n + vagas ? `<div class="ag-fila">${garrafaSvg(true).repeat(n)}${garrafaSvg(false).repeat(vagas)}</div>` : ''}
    ${txt ? `<span class="small muted">${txt}</span>` : ''}
    <div class="row"><button class="btn ag-mais" onclick="tomeiAgua('${dia}')">${hoje ? 'Tomei uma garrafa' : 'Somar uma garrafa'}</button><button class="btn" onclick="tirarAgua('${dia}')" aria-label="Tirar uma garrafa" ${n ? '' : 'disabled'}>Tirar</button></div>
    ${agFalta ? '<span class="small err">Guardado só neste aparelho: falta rodar o agua_supabase.sql no Supabase.</span>' : ''}
    ${hoje && c.alertas && !pushAtivo() && pushSuportado() ? '<button class="btn" onclick="ligarAlertaN()">Ativar os avisos neste aparelho</button>' : ''}</section>`;
}

/* ---------- ajustes (tela Dieta e alertas) ---------- */
function htmlCfgAgua(){
  const c = cfgAgua(), on = c.alertas, op = (l, v) => l.map(([k, t]) => `<option value="${k}" ${String(k) === String(v ?? '') ? 'selected' : ''}>${t}</option>`).join('');
  return `<section class="card" id="nc-agua"><div class="card-h"><b>Água</b><span class="estado${on && pushAtivo() ? ' on' : ''}">${!on ? 'Desligado' : pushAtivo() ? 'Ligado' : 'Falta ativar'}</span></div>
    <label class="sw">Avisar a hora de beber água<input type="checkbox" ${on ? 'checked' : ''} onchange="mudarAgua({alertas:this.checked})"></label>
    <label class="n-campo-h ag-campo">Primeiro aviso<input type="time" id="ag-ini" value="${c.inicio}" onchange="mudarAgua({inicio:this.value})"></label>
    <label class="n-campo-h ag-campo">Último aviso até<input type="time" id="ag-fim" value="${c.fim}" onchange="mudarAgua({fim:this.value})"></label>
    <label class="small muted" for="ag-int">De quanto em quanto tempo</label><select id="ag-int" onchange="mudarAgua({intervalo:+this.value})">${op([[60, 'A cada 1 hora'], [90, 'A cada 1 hora e meia'], [120, 'A cada 2 horas'], [180, 'A cada 3 horas']], c.intervalo)}</select>
    <label class="small muted" for="ag-meta">Meta do dia</label><select id="ag-meta" onchange="mudarAgua({meta:+this.value||null})">${op([['', 'Sem meta'], ...[...Array(12)].map((_, i) => [i + 1, `${i + 1} ${i ? 'garrafas' : 'garrafa'} (${litros(i + 1)})`])], c.meta)}</select>
    ${on && !pushAtivo() ? (pushSuportado() ? '<button class="btn escuro" onclick="ligarAlertaN()">Ativar neste aparelho</button>' : '<span class="small muted">No iPhone, abra o Ritmo pelo ícone da tela inicial para ativar.</span>') : ''}
    <span class="small muted">Com meta, os avisos param no dia em que ela é batida.</span></section>`;
}
function mudarAgua(v){
  const { alertas, inicio, fim, intervalo, meta } = { ...cfgAgua(), ...v };
  if(!inicio || !fim || fim < inicio) toast('O último aviso precisa ser depois do primeiro.');
  else mandarAgua({ acao: 'config', alertas, inicio, fim, intervalo, meta });
  document.getElementById('nc-agua').outerHTML = htmlCfgAgua();
}
