/* Ritmo · Planos personalizados: programas de várias semanas, separados dos treinos HIT da esteira.
   O treino de esteira roda na tela da esteira e o de rua na tela da rua; aqui ficam o plano, o andamento e a importação do JSON.
   Vai para o banco em aval_perfil, pelo fluxo aval-salvar que já existe, uma chave para cada coisa (assim dois aparelhos não se atropelam):
     "pla_<código>" = plano adicionado (o JSON); "plf_<código>_<semana>_<treino>" = treino feito;
   "plx_<código>" = plano que vem no app e a pessoa excluiu. null = apagado. */
const PLANO_PRONTO = '10km-sub60';

/* ---------- guardar no aparelho e enviar ---------- */
const planosPend = () => store.get('planos_pend', []) || [];
function dadoPlano(k){ const l = planosPend().find(x => x.k === k); return l ? l.v : perfilC()[k] || null; }
function dadosPlano(prefixo){
  const m = {};
  for(const [k, v] of Object.entries(perfilC())) if(k.startsWith(prefixo) && v) m[k] = v;
  for(const x of planosPend()) if(x.k.startsWith(prefixo)){ if(x.v) m[x.k] = x.v; else delete m[x.k]; }
  return m;
}
function guardarPlano(k, v){
  store.set('planos_pend', [...planosPend().filter(x => x.k !== k), { k, v, em: Date.now() }]);
  enviarPlanos();
}
let enviandoP = false;
async function enviarPlanos(){
  if(enviandoP || !store.get('n8n_chave', '')) return;
  enviandoP = true; let mudou = false;
  // só marca a versão enviada: ela pode ter mudado enquanto o envio corria
  const marcar = (x, y) => store.set('planos_pend', planosPend().map(z => z.k === x.k && z.em === x.em ? { ...z, ...y } : z));
  try{
    const vistos = new Set(); let x;
    while((x = planosPend().find(y => !y.enviadoEm && !vistos.has(y.k + y.em)))){
      vistos.add(x.k + x.em);
      try{ await salvarC({ secao: 'perfil', dados: { [x.k]: x.v } }); marcar(x, { enviadoEm: Date.now(), erro: null }); mudou = true; }
      catch(e){ if(e instanceof SemConexao) break; marcar(x, { erro: e.message }); }
    }
  }finally{ enviandoP = false; }
  if(mudou) carregarCorpo(false);
}
/* o banco respondeu a um pedido feito em t0: o que foi enviado antes disso já está lá */
function conferirPlanos(t0){
  store.set('planos_pend', planosPend().filter(x => !x.enviadoEm || x.enviadoEm > t0));
  conferirGerado();
  if(naTela('plano')) renderPlanoTreinos(); if(naTela('planos') && !document.getElementById('pn-texto').value) renderPlanos();
}
addEventListener('online', enviarPlanos);
addEventListener('load', enviarPlanos);

/* ---------- ler o JSON ---------- */
/* Texto copiado de uma conversa costuma vir com cercas de código, frases soltas no meio e campos vazios */
function lerJsonPlano(txt){
  let t = String(txt || '').replace(/[\u201C\u201D]/g, '"').replace(/\u00A0/g, ' ');
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if(a < 0 || b < a) throw new Error('Não achei um plano em JSON nesse texto.');
  t = t.slice(a, b + 1);
  try{ return JSON.parse(t); }catch(e){}
  t = t.split('\n').filter(l => !/^\s*```/.test(l) && !(/\p{L}/u.test(l) && !/[{}\[\]":]/.test(l) && !/^\s*(true|false|null)\s*,?\s*$/.test(l))).join('\n')
    .replace(/("[A-Za-z_]\w*"\s*:)(\s*)(?=[,}\]])/g, '$1 null').replace(/,(\s*[}\]])/g, '$1');
  try{ return JSON.parse(t); }
  catch(e){ throw new Error('O JSON está incompleto ou com erro de escrita. Copie o plano inteiro, da primeira chave { até a última }.'); }
}
const lerPace = v => { if(typeof v === 'number') return v > 0 ? v * 60 : null; const m = /^(\d{1,2}):([0-5]\d)$/.exec(String(v || '').trim()); return m ? +m[1] * 60 + +m[2] : null; };
const numP = v => { const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : null; };
const NOME_PARTE = { warmup: 'Aquecimento', cooldown: 'Desaquecimento', start: 'Início controlado', middle: 'Ritmo alvo', finish: 'Final', main: 'Corrida contínua', main_flat: 'Corrida no plano', tempo: 'Ritmo de prova', easy_part: 'Parte leve', race_pace_finish: 'Final em ritmo de prova', recovery: 'Recuperação' };
function nomeParte(s){
  const k = /^km_(\d+)_to_(\d+)$/.exec(s || ''); if(k) return `Km ${k[1]} a ${k[2]}`;
  const n = NOME_PARTE[s] || String(s || 'Corrida').replace(/_/g, ' ').slice(0, 40); return n[0].toUpperCase() + n.slice(1);
}
/* cor e música da etapa: pelas faixas de velocidade do próprio plano */
function esforcoPlano(parte, vel, zonas, forte){
  const z = zonas || {}, lim = x => x && numP(x.min);
  if(['warmup', 'cooldown', 'rest'].includes(parte)) return 'facil';
  const duro = lim(z.hardIntervals), prova = lim(z.moderateRacePace);
  if(duro ? vel >= duro : forte && parte !== 'incline_intervals') return 'forte';
  return (prova && vel >= prova) || forte || parte === 'tempo' ? 'moderado' : 'facil';
}
const ROT_SERIE = { intervals: ['Tiro', 'Recuperação'], incline_intervals: ['Subida', 'Recuperação'], run_walk: ['Corrida', 'Caminhada'] };
const rotSerie = b => ROT_SERIE[b.segment] || ROT_SERIE.intervals;
const esforcoDito = b => ORDEM_ESF.includes(b.effort) ? b.effort : null;     // os planos da IA dizem o esforço de cada bloco
function montarPlano(id, j){
  const mt = j && j.planMetadata || {}, semanas = j && j.weeks;
  if(!Array.isArray(semanas) || !semanas.length) throw new Error('O plano não tem a lista de semanas ("weeks").');
  if(semanas.length > 60) throw new Error('O plano tem mais de 60 semanas.');
  const zonas = (mt.paceAndSpeedZones || {}).treadmillKmh, incPadrao = numP(mt.defaultTreadmillInclinePercent);
  const p = { id, nome: String(mt.planName || 'Plano sem nome').slice(0, 80), km: numP(mt.goalDistanceKm), min: numP(mt.goalTimeMinutes), pace: lerPace(mt.targetPaceMinPerKm), semanas: [], fases: [] };
  semanas.forEach((s, i) => {
    const ws = s && s.workouts; if(!Array.isArray(ws) || !ws.length) throw new Error(`Semana ${i + 1}: não há treinos ("workouts").`);
    p.semanas.push({ n: i + 1, fase: s.phase ?? null, leve: !!s.isDeload, treinos: ws.map((w, k) => {
      const erro = x => { throw new Error(`Semana ${i + 1}, treino ${k + 1}: ${x}`); };
      if(!w || !Array.isArray(w.blocks) || !w.blocks.length) erro('não há blocos ("blocks").');
      if(!['treadmill', 'outdoor'].includes(w.environment)) erro('o ambiente ("environment") precisa ser "treadmill" ou "outdoor".');
      const t = { id: `plano:${id}:${i + 1}:${k + 1}`, plano: id, semana: i + 1, dia: k + 1, dias: ws.length, nome: String(w.title || 'Treino ' + (k + 1)).slice(0, 80), rua: w.environment === 'outdoor', nivel: 0,
        observacao: w.blocks.map(b => b && b.notes).filter(Boolean).join('. ') };
      if(t.rua) t.blocos = w.blocks.flatMap(b => {
        const faixaP = x => { const l = (Array.isArray(x) ? x : [x]).map(lerPace).filter(Boolean).sort((a, c) => a - c); return l.length ? [l[0], l[l.length - 1]] : null; };
        if(b.repetitions != null){
          const n = numP(b.repetitions), km = numP(b.workDistanceKm), s = numP(b.workDurationSec), d = numP(b.restDurationSec), [a, c] = rotSerie(b);
          if(!(n >= 1 && n <= 60)) erro('confira as repetições.'); if(!(km > 0 && km <= 20) && !(s >= 5 && s <= 7200)) erro('falta a duração ("workDurationSec") ou a distância ("workDistanceKm") dos tiros.');
          return Array.from({ length: Math.round(n) }, (_, r) => [{ nome: `${a} ${r + 1} de ${n}`, m: km > 0 ? Math.round(km * 1000) : null, s: km > 0 ? null : Math.round(s), pace: faixaP(b.workPaceRange), nota: !r && b.notes ? String(b.notes) : '' },
            ...(d > 0 ? [{ nome: c, m: null, s: Math.round(d), pace: faixaP(b.restPaceRange), nota: '', pausa: true }] : [])]).flat();
        }
        const km = numP(b.distanceKm), min = numP(b.durationMin), r = (Array.isArray(b.targetPaceRange) ? b.targetPaceRange : [b.targetPace]).map(lerPace).filter(Boolean).sort((x, y) => x - y);
        if(!(km > 0 && km <= 100) && !(min > 0 && min <= 600)) erro('falta a distância ("distanceKm") ou a duração ("durationMin") de um bloco.');
        return { nome: nomeParte(b.segment), m: km > 0 ? Math.round(km * 1000) : null, s: km > 0 ? null : Math.round(min * 60), pace: r.length ? [r[0], r[r.length - 1]] : null, nota: b.notes ? String(b.notes) : '' };
      });
      else{
        t.etapas = [];
        const por = (parte, rot, dur, vel, inc, forte, dito) => {
          vel = numP(vel); inc = numP(inc); if(!(vel > 0 && vel <= 30)) erro('falta uma velocidade entre 0 e 30 km/h.');
          if(!(dur >= 5 && dur <= 36000)) erro('falta a duração de uma etapa.'); if(inc != null && !(inc >= 0 && inc <= 40)) erro('confira a inclinação.');
          t.etapas.push({ duracao_s: Math.round(dur), vel, inc, rot, esforco: dito || esforcoPlano(parte, vel, zonas, forte) });
        };
        for(const b of w.blocks){
          const inc = b.inclinePercent ?? w.inclinePercent ?? incPadrao;
          if(b.repetitions != null){
            const n = numP(b.repetitions), [ra, rb] = rotSerie(b); if(!(n >= 1 && n <= 60)) erro('confira as repetições.');
            for(let r = 1; r <= n; r++){
              por(b.segment, `${ra} ${r} de ${n}`, numP(b.workDurationSec), b.workSpeedKmh, b.workInclinePercent ?? inc, true, esforcoDito(b));
              if(numP(b.restDurationSec) > 0) por('rest', rb, numP(b.restDurationSec), b.restSpeedKmh, b.restInclinePercent ?? inc);
            }
          }else{
            const v = numP(b.targetSpeedKmh), km = numP(b.distanceKm);
            por(b.segment, nomeParte(b.segment), b.durationMin != null ? numP(b.durationMin) * 60 : km > 0 && v > 0 ? km / v * 3600 : null, v, inc, false, esforcoDito(b));
          }
        }
        if(t.etapas.length > 200) erro('há mais de 200 etapas.');
        t.duracao_min = t.etapas.reduce((a, e) => a + e.duracao_s, 0) / 60;
      }
      return t;
    }) });
  });
  // semanas de cada fase: pelo campo "phase" das semanas, que vale mesmo se "weeksRange" vier vazio
  (Array.isArray(j.phases) ? j.phases : []).forEach((f, i) => {
    const n = f.phaseNumber ?? i + 1, ss = p.semanas.filter(s => s.fase === n);
    if(ss.length) p.fases.push({ n, nome: String(f.name || 'Fase ' + n), objetivo: String(f.objective || ''), de: ss[0].n, ate: ss[ss.length - 1].n });
  });
  return p;
}

/* ---------- planos e andamento ---------- */
const planosProntos = new Map();     // já convertidos
const semPronto = () => !!dadoPlano('plx_' + PLANO_PRONTO);
function planoPorId(id){
  const bruto = id === PLANO_PRONTO ? (semPronto() ? null : PLANO_10K) : (dadoPlano('pla_' + id) || {}).json; if(!bruto) return null;
  if(!planosProntos.has(id)) try{ planosProntos.set(id, montarPlano(id, bruto)); }catch(e){ return null; }
  return planosProntos.get(id);
}
const todosPlanos = () => [PLANO_PRONTO, ...Object.entries(dadosPlano('pla_')).sort((a, b) => (a[1].em || 0) - (b[1].em || 0)).map(([k]) => k.slice(4))].map(planoPorId).filter(Boolean);
const planoAberto = () => planoPorId(store.get('plano_atual', PLANO_PRONTO)) || todosPlanos()[0] || null;     // null = a pessoa excluiu todos
function treinoPlano(id){
  const [, pid, s, d] = String(id).split(':'), p = planoPorId(pid);
  return p && p.semanas[s - 1] && p.semanas[s - 1].treinos[d - 1] || null;
}
const chaveFeito = t => `plf_${t.plano}_${t.semana}_${t.dia}`;
const feitoDe = t => dadoPlano(chaveFeito(t));
const treinosDe = p => p.semanas.flatMap(s => s.treinos);
/* o próximo é o primeiro depois do último já tentado; um treino pulado não prende o plano */
function proximoDoPlano(p){
  const ts = treinosDe(p), fs = ts.map(feitoDe); let u = -1;
  fs.forEach((f, i) => { if(f && f.completo) u = i; });
  return ts.find((t, i) => i > u && !(fs[i] && fs[i].completo)) || ts.find((t, i) => !(fs[i] && fs[i].completo)) || null;
}
function andamento(p){ const ts = treinosDe(p); return { feitos: ts.filter(t => (feitoDe(t) || {}).completo).length, total: ts.length }; }
function marcarFeito(t, f){
  const antes = feitoDe(t); if(antes && antes.completo && !f.completo) return;   // tentativa curta não apaga um treino feito
  guardarPlano(chaveFeito(t), { em: new Date().toISOString(), rua: t.rua, ...f });
}
/* corrida do gasto do dia que foi feita na rua */
const ehCorridaRua = id => Object.values(dadosPlano('plf_')).some(f => f.rua && f.corrida === id);

/* ---------- textos ---------- */
const kmP = km => (Math.round(km * 100) / 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const ondeTreino = t => `Semana ${t.semana} · Treino ${t.dia} de ${t.dias}`;
const paceFaixa = r => r ? r[0] === r[1] ? paceTxt(r[0]) : `${paceTxt(r[0])} a ${paceTxt(r[1])}` : 'livre';
const minP = s => fmtNum(Math.round(s / 6) / 10) + ' min';
const totalRua = t => t.blocos.reduce((a, b) => a + (b.m || 0), 0) / 1000;
/* distância prevista; na rua, os blocos por tempo contam pelo ritmo alvo (pausa: caminhada a 5,3 km/h) */
const kmTreino = t => t.rua ? t.blocos.reduce((a, b) => a + (b.m ? b.m / 1000 : b.s / (b.pace ? (b.pace[0] + b.pace[1]) / 2 : 680)), 0) : previsto(segsDe(t)).km;
function resumoTreino(t){
  if(t.rua && t.blocos.some(b => b.pausa)){ const n = t.blocos.filter(b => /^(Tiro|Subida|Corrida) 1 de /.test(b.nome)).map(b => b.nome.replace(/^(\S+) 1 de (\d+)$/, (_, x, q) => q + ' × ' + (b.m ? kmP(b.m / 1000) + ' km' : tempoRua(b.s))));
    const tot = t.blocos.reduce((a, b) => a + (b.s || b.m / 1000 * (b.pace ? b.pace[1] : 420)), 0); return `Rua · cerca de ${Math.round(tot / 60)} min · ${n.join(' e ')}`; }
  if(t.rua){ const km = totalRua(t), s = t.blocos.reduce((a, b) => a + (b.s || 0), 0), ult = t.blocos[t.blocos.length - 1];
    return `Rua · ${[km && kmP(km) + ' km', s && minP(s)].filter(Boolean).join(' + ')} · ${t.blocos.length > 1 ? 'final a ' : ''}${paceFaixa(ult.pace)}${ult.pace ? '/km' : ''}`; }
  const segs = segsDe(t), r = previsto(segs), vs = segs.map(s => s.vel), subida = Math.max(...segs.map(s => s.inc || 0));
  return `Esteira · ${minP(r.tempo)} · ${kmP(r.km)} km · até ${fmtNum(Math.max(...vs))} km/h${subida > (segs[0].inc || 0) ? ` e ${fmtNum(subida)}%` : ''}`;
}
const dataCurta = iso => new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
const textoFeito = f => [f.km ? kmP(f.km) + ' km' : '', f.s ? tempoRua(f.s) : '', f.rua && f.km && f.s ? paceTxt(f.s / f.km) + '/km' : ''].filter(Boolean).join(' · ');
const ICO_FEITO = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5L19 7"/></svg>';
const ICO_ESTEIRA = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 17h18M5 17l3-9h10l2 9M8 8l1-4"/></svg>';
const ICO_LIXO = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/></svg>';
const ICO_RUA = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-6.2-7-11a7 7 0 0114 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>';

/* ---------- início ---------- */
function htmlPlanoInicio(){
  const p = planoAberto(); if(!p) return '<h2>Planos personalizados</h2>' + htmlCriarInicio() + '<button class="btn" onclick="go(\'planos\')">Ver planos</button>'; const a = andamento(p), t = proximoDoPlano(p);
  return `<h2>Planos personalizados</h2><button class="pn-ini" onclick="abrirPlano('${esc(p.id)}')"><span class="nv-txt"><b>${esc(p.nome)}</b>
    <span class="small">${t ? `${ondeTreino(t)}: ${esc(t.nome)}` : 'Plano concluído'}</span><span class="pn-barra"><i style="width:${a.feitos / a.total * 100}%"></i></span></span><span aria-hidden="true" style="flex:none">›</span></button>${htmlCriarInicio()}`;
}

/* o que a pessoa pode fazer agora com a IA, no início */
function htmlCriarInicio(){
  const g = gerado(), p = pgPend();
  return `<button class="btn" onclick="${g || p ? "go('planos')" : 'abrirGerar()'}">${g && g.json ? 'Seu plano novo está pronto: conferir' : p ? (p.erro ? 'O plano da IA não saiu: ver' : 'A IA está montando seu plano…') : 'Criar plano com IA'}</button>`;
}

/* ---------- tela do plano ---------- */
function abrirPlano(id){ store.set('plano_atual', id); planoSemana = null; go('plano'); }
let planoSemana = null;     // semanas abertas pelo toque (null = só a do próximo treino)
function renderPlanoTreinos(){
  const p = planoAberto(); if(!p){ go('planos'); return; }
  const a = andamento(p), prox = proximoDoPlano(p), pend = planosPend().filter(x => !x.enviadoEm && x.k.startsWith(`plf_${p.id}_`)), erro = pend.find(x => x.erro);
  if(!planoSemana) planoSemana = new Set([prox ? prox.semana : p.semanas.length]);
  const linha = t => {
    const f = feitoDe(t), ok = f && f.completo;
    return `<button class="nv-item${ok ? ' pn-feito' : ''}" ${t === prox ? 'style="border-color:var(--ink)"' : ''} onclick="abrirTreinoPlano('${esc(t.id)}')">
      <span class="nv-badge" style="${ok ? 'background:#2E9C8F;color:#fff' : 'background:var(--bg)'}">${ok ? ICO_FEITO : t.rua ? ICO_RUA : ICO_ESTEIRA}</span>
      <span class="nv-txt"><b>${esc(t.nome)}</b><span class="muted small">${f ? `${ok ? 'Feito' : 'Incompleto'} em ${dataCurta(f.em)}${textoFeito(f) ? ' · ' + textoFeito(f) : ''}` : resumoTreino(t)}</span></span>
      ${t.rua ? '' : `<span class="spark perfil pn-spark" aria-hidden="true">${barrasPerfil(segsDe(t))}</span>`}</button>`;
  };
  const semana = s => { const n = s.treinos.filter(t => (feitoDe(t) || {}).completo).length, km = s.treinos.reduce((x, t) => x + kmTreino(t), 0);
    return `<details class="pn-sem" ${planoSemana.has(s.n) ? 'open' : ''} ontoggle="planoSemana[this.open?'add':'delete'](${s.n})"><summary><span><b>Semana ${s.n}</b>${s.leve ? '<span class="m-chip">mais leve</span>' : ''}</span><span class="muted small">${fmtNum(Math.round(km * 10) / 10)} km · ${n} de ${s.treinos.length}</span></summary>
      <div class="pn-lista">${s.treinos.map(linha).join('')}</div></details>`; };
  const soltas = p.semanas.filter(s => !p.fases.some(f => f.n === s.fase));
  document.getElementById('pn-titulo').textContent = p.nome;
  document.getElementById('pn-corpo').innerHTML = `
    <section class="card"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:10px"><b>${a.feitos} de ${a.total} treinos</b><span class="muted small">${p.semanas.length} semanas</span></div>
      <span class="pn-barra"><i style="width:${a.feitos / a.total * 100}%"></i></span>
      ${p.km ? `<span class="small muted">Meta: ${kmP(p.km)} km${p.min ? ` em menos de ${kmP(p.min)} min` : ''}${p.pace ? `, ritmo de ${paceTxt(p.pace)}/km` : ''}</span>` : ''}</section>
    ${prox ? `<section class="pn-prox"><span class="small">Próximo · ${ondeTreino(prox)}</span><b class="cond">${esc(prox.nome)}</b><span class="small">${resumoTreino(prox)}</span><button onclick="abrirTreinoPlano('${esc(prox.id)}')">Abrir treino</button></section>` : '<section class="card"><b>Plano concluído. Parabéns!</b></section>'}
    ${pend.length ? `<p class="small" style="margin:0;color:#8A5F00">${pend.length === 1 ? '1 registro guardado' : pend.length + ' registros guardados'} só no aparelho${erro ? ': ' + esc(erro.erro.slice(0, 140)) : ''}</p>` : ''}
    ${p.fases.map(f => `<section class="pn-fase"><h2>Fase ${esc(f.n)} · ${esc(f.nome)}</h2>${f.objetivo ? `<p class="small muted">${esc(f.objetivo)}</p>` : ''}${p.semanas.filter(s => s.fase === f.n).map(semana).join('')}</section>`).join('')}
    ${soltas.length ? `<section class="pn-fase">${p.fases.length ? '<h2>Outras semanas</h2>' : ''}${soltas.map(semana).join('')}</section>` : ''}
    <button class="btn danger" onclick="excluirPlano('${esc(p.id)}')">Excluir plano</button>`;
}
function abrirTreinoPlano(id){
  const t = treinoPlano(id); if(!t) return; pnForm = false;
  if(t.rua){ ruaPlano = t; go('rua'); } else abrir(id);
}
function excluirPlano(id){
  const p = planoPorId(id); if(!p) return;
  if((run && String(atual).startsWith(`plano:${id}:`)) || (RU && RU.fase === 'corrida' && ruaPlano && ruaPlano.plano === id)){ toast('Termine o treino deste plano antes de excluir.'); return; }
  const n = andamento(p).feitos, pronto = id === PLANO_PRONTO;
  if(!confirm(`Excluir o plano "${p.nome}"?${n ? ` O andamento (${n} ${n === 1 ? 'treino feito' : 'treinos feitos'}) também sai. As corridas continuam no gasto do dia.` : ''}${pronto ? ' Dá para trazer este plano de volta depois, do começo.' : ' Não dá para desfazer.'}`)) return;
  for(const [k, f] of Object.entries(dadosPlano(`plf_${id}_`))){
    if(f.rua && f.corrida) guardarPlano('plf_fora_' + f.corrida, { rua: true, corrida: f.corrida });   // o gasto do dia ainda precisa saber que foi na rua
    guardarPlano(k, null);
  }
  if(pronto) guardarPlano('plx_' + id, { em: Date.now() }); else guardarPlano('pla_' + id, null);
  planosProntos.delete(id); if(store.get('plano_atual', PLANO_PRONTO) === id) store.del('plano_atual'); go('planos'); toast('Plano excluído.');
}
function voltarPronto(){ guardarPlano('plx_' + PLANO_PRONTO, null); renderPlanos(); toast('Plano de 10 km de volta.'); }

/* ---------- registro do treino (nas telas da esteira e da rua) ---------- */
let pnForm = false;
function refazTreinoPlano(){ if(naTela('resumo')){ const y = scrollY; abrir(atual); scrollTo(0, y); } else if(naTela('rua')) renderRua(); }
const treinoPlanoAberto = () => naTela('rua') ? ruaPlano : treinoPlano(atual);
function htmlRegistro(t){
  const f = feitoDe(t);
  if(f) return `<section class="card" style="border:2px solid ${f.completo ? '#2E9C8F' : 'var(--line)'}"><b style="font-size:15px">${f.completo ? 'Feito' : 'Incompleto'} em ${dataCurta(f.em)}</b>${textoFeito(f) ? `<span class="small">${textoFeito(f)}</span>` : ''}
    <div class="row">${f.completo ? '' : '<button class="btn escuro" style="flex:1" onclick="considerarFeito()">Considerar feito</button>'}<button class="btn" style="flex:1" onclick="desfazerFeito()">Desmarcar</button></div></section>`;
  if(!pnForm) return '<div class="row"><button class="btn" style="flex:1" onclick="pnForm=true;refazTreinoPlano()">Já fiz: registrar à mão</button></div>';
  const r = t.rua ? null : previsto(segsDe(t));
  return `<section class="card"><b style="font-size:15px">Registrar à mão</b>
    <label class="small muted">Dia<input id="pn-dia" type="date" max="${diaN()}" value="${diaN()}"></label>
    <div class="c-dupla"><label class="small muted">Tempo (min)<input id="pn-min" autocomplete="off" placeholder="ex.: 58:40" value="${r ? mmss(r.tempo) : ''}"></label><label class="small muted">Distância (km)<input id="pn-km" inputmode="decimal" autocomplete="off" value="${kmP(r ? r.km : kmTreino(t)).replace('.', '')}"></label></div>
    <div class="row"><button class="btn escuro" style="flex:1" onclick="salvarRegistro()">Salvar</button><button class="btn" onclick="pnForm=false;refazTreinoPlano()">Cancelar</button></div></section>`;
}
/* aceita "35", "58:40" e "1:02:10" */
function lerTempoP(v){
  v = String(v || '').trim().replace(',', '.'); if(/^\d+(\.\d+)?$/.test(v)) return Math.round(Number(v) * 60);
  const m = /^(?:(\d):)?(\d{1,3}):([0-5]\d)$/.exec(v); return m ? (+m[1] || 0) * 3600 + +m[2] * 60 + +m[3] : null;
}
function salvarRegistro(){
  const t = treinoPlanoAberto(), val = id => document.getElementById(id).value.trim(), s = lerTempoP(val('pn-min')), km = numP(val('pn-km')), dia = val('pn-dia');
  if(!s || s > 36000){ toast('Confira o tempo. Exemplo: 35 ou 58:40.'); return; }
  if(!(km > 0) || km / (s / 3600) > 30){ toast('Confira a distância, em km.'); return; }
  if(!/^\d{4}-\d\d-\d\d$/.test(dia) || dia > diaN()){ toast('Confira o dia.'); return; }
  const fim = dia === diaN() ? new Date().toISOString() : new Date(dia + 'T12:00:00').toISOString();
  pnForm = false; document.activeElement.blur();
  const corrida = anotarCorrida({ treino_id: null, fim, tempo_s: s, km: Math.round(km * 100) / 100, completo: true });
  marcarFeito(t, { em: fim, s, km: Math.round(km * 100) / 100, completo: true, corrida }); refazTreinoPlano(); toast('Treino registrado. Também entrou no gasto do dia.');
}
function considerarFeito(){ const t = treinoPlanoAberto(); marcarFeito(t, { ...feitoDe(t), completo: true }); if(naTela('treino')) pintarFimPlano(t); else refazTreinoPlano(); }
function desfazerFeito(){ if(!confirm('Desmarcar este treino? A corrida continua no gasto do dia.')) return; guardarPlano(chaveFeito(treinoPlanoAberto()), null); refazTreinoPlano(); }
/* fim do treino na esteira: ocupa o lugar do "salvar com outro nome" */
function pintarFimPlano(t){
  const f = feitoDe(t), a = andamento(planoPorId(t.plano));
  document.getElementById('rs-salvar').innerHTML = !f ? '' : `<section class="card" style="color:var(--txt)"><b style="font-size:16px">${f.completo ? 'Treino marcado no plano' : 'Treino incompleto no plano'}</b><span class="small muted">${a.feitos} de ${a.total} treinos feitos</span>
    ${f.completo ? '' : '<button class="btn escuro" onclick="considerarFeito()">Considerar feito</button>'}</section>`;
  document.getElementById('rs-fim').textContent = 'Concluir';
}

/* ---------- lista de planos e "Adicionar plano" ---------- */
function renderPlanos(){
  pintarGerado();
  document.getElementById('pn-planos').innerHTML = todosPlanos().map(p => { const a = andamento(p);
    return `<div class="pn-linha"><button class="nv-item" onclick="abrirPlano('${esc(p.id)}')"><span class="nv-txt"><b>${esc(p.nome)}</b><span class="muted small">${p.semanas.length} semanas · ${a.feitos} de ${a.total} treinos</span><span class="pn-barra"><i style="width:${a.feitos / a.total * 100}%"></i></span></span></button><button class="pn-x" onclick="excluirPlano('${esc(p.id)}')" aria-label="Excluir o plano ${esc(p.nome)}">${ICO_LIXO}</button></div>`; }).join('') || '<p class="small muted" style="margin:0">Nenhum plano por aqui. Crie um com a IA ou cole um em JSON.</p>';
  document.getElementById('pn-volta').style.display = semPronto() ? '' : 'none';
}
async function lerArquivoPlano(inp){ const f = inp.files[0]; inp.value = ''; if(f) document.getElementById('pn-texto').value = await f.text(); }
function adicionarPlano(){
  const cx = document.getElementById('pn-texto'), st = document.getElementById('pn-status'), id = uuidL();
  try{
    const json = lerJsonPlano(cx.value), p = montarPlano(id, json);
    const igual = todosPlanos().find(x => x.nome.toLowerCase() === p.nome.toLowerCase());
    if(igual && !confirm(`Já existe o plano "${igual.nome}". Adicionar outro com o mesmo nome?`)) return;
    guardarPlano('pla_' + id, { em: Date.now(), json }); cx.value = ''; st.textContent = ''; document.activeElement.blur();
    abrirPlano(id); toast(`Plano adicionado: ${p.semanas.length} semanas, ${treinosDe(p).length} treinos.`);
  }catch(e){ st.innerHTML = `<span class="err">${esc(e.message)}</span>`; }
}
