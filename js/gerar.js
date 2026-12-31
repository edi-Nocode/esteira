/* Ritmo · Plano de corrida feito pela IA: a pessoa informa o objetivo e o estágio atual.
   A IA escolhe os treinos de cada semana; as contas (velocidades, longão, volume, dias mais leves e teste final) são deste código.
   O fluxo "Ritmo – plano de corrida" do n8n leva uma cópia do trecho entre as marcas CONTAS. Mudou aqui, gere o fluxo de novo. */

/* CONTAS: início */
const PC_SEM = [4, 24];                                  // semanas aceitas
const pcNum = (v, a, b) => { const n = Number(v); return v !== null && v !== '' && Number.isFinite(n) ? Math.min(b, Math.max(a, n)) : null; };
const pcMeio = x => Math.round(x * 2) / 2;
const pcDec = x => Math.round(x * 10) / 10;
/* deixa o pedido dentro dos limites, venha de onde vier */
function pcPedido(d){
  const p = { km: pcNum(d.km, 1, 42.2), tempo_s: pcNum(d.tempo_s, 180, 36000), semanas: Math.round(pcNum(d.semanas, ...PC_SEM) || 12), dias: Math.round(pcNum(d.dias, 2, 6) || 3),
    corre_km: pcNum(d.corre_km, 0, 60) || 0, corre_s: pcNum(d.corre_s, 60, 36000), km_semana: pcNum(d.km_semana, 0, 150) || 0, max_min: Math.round(pcNum(d.max_min, 20, 120) || 60),
    vel_max: pcNum(d.vel_max, 6, 25) || 16, inclina: d.inclina !== false, dores: String(d.dores || '').slice(0, 300), obs: String(d.obs || '').slice(0, 400) };
  if(!p.km) throw new Error('Escolha a distância do objetivo.');
  p.rua = Math.min(p.dias, Math.round(pcNum(d.rua, 0, 6) ?? 1));
  const v = (km, s) => km / s * 3600;
  if(p.tempo_s && v(p.km, p.tempo_s) > 23) throw new Error('Confira o tempo do objetivo. Para horas, use 1:55:00.');
  if(p.corre_km >= 1 && !p.corre_s) throw new Error('Informe em quanto tempo você corre essa distância hoje.');
  if(p.corre_km >= 1 && (v(p.corre_km, p.corre_s) > 23 || v(p.corre_km, p.corre_s) < 3)) throw new Error('Confira a distância e o tempo que você corre hoje.');
  return p;
}
/* longão de cada semana: sobe no máximo 10% (ou 500 m) por vez, com uma semana mais leve a cada quatro.
   Corrida mais de 10% maior que a mais longa dos últimos 30 dias: 64% mais lesões (BJSM 2025, 5.200 corredores, PMC12421110) */
function pcLongoes(p, n){
  const D = p.km, pico = D <= 10 ? D : D <= 15 ? D * .9 : D <= 22 ? D * .85 : Math.min(32, D * .76), r = [];
  let alto = null;
  for(let w = 1; w <= n; w++){
    const leve = w === n || (D > 15 && w === n - 1) || (w % 4 === 0 && w < n - 1);
    if(!leve) alto = alto == null ? pcMeio(Math.max(2, Math.min(p.corre_km, Math.max(pico, p.corre_km * .8)))) : Math.max(alto, Math.min(pcDec(pico), Math.floor(Math.max(alto + .5, alto * 1.1) * 10 + 1e-6) / 10));
    r.push({ n: w, leve, longo: leve ? pcMeio(alto * .7) : alto, alto });
  }
  return { semanas: r, chega: alto, pronto: alto >= pico * .94 };
}
/* o que dá para prever antes de chamar a IA. v10 = velocidade estimada para 10 km (fórmula de Riegel) */
function pcContas(p){
  const novato = p.corre_km < 1, v10 = novato ? 8.5 : Math.min(21, Math.max(5, p.corre_km / p.corre_s * 3600 * (p.corre_km / 10) ** .06));
  const ganho = w => Math.min(.12, .008 * (w - 1)), naDist = v => v * (10 / p.km) ** .06;
  const l = pcLongoes(p, p.semanas); let minimo = null;
  for(let n = PC_SEM[0]; n <= 60 && !minimo; n++) if(pcLongoes(p, n).pronto) minimo = n;
  const hoje = p.km / naDist(v10) * 3600, fim = hoje / (1 + ganho(p.semanas));
  const forte = !!p.tempo_s && p.tempo_s < fim * .995, tempo = p.tempo_s ? (forte ? Math.ceil(fim / 30) * 30 : p.tempo_s) : null;
  return { novato, v10, ganho, naDist, semanas: l.semanas, pronto: l.pronto, chega: l.chega, minimo, hoje, fim, forte, tempo };
}
const pcTempo = s => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };

/* junta a escolha da IA com as contas e devolve o plano no formato JSON que o app lê */
function pcMontar(p, ia){
  const c = pcContas(p), n = p.semanas, dur = ['tiros', 'ritmo', 'subida'], zonas = { prova: [], tiro: [] };
  if(!ia || !Array.isArray(ia.semanas) || ia.semanas.length < n) throw new Error(`Vieram ${ia && ia.semanas ? ia.semanas.length : 0} semanas em vez de ${n}.`);
  const metaV = c.tempo ? p.km / (c.tempo * .985) * 3600 : null;
  let tetoAlto = null;
  const vel = (parte, w, trab, tipo, rua) => {
    const v = c.v10 * (1 + c.ganho(w)), prova = Math.min(metaV || 99, c.naDist(v) * 1.025);
    const x = { aquecimento: v * .76, desaquecimento: v * .72, continuo: v * (tipo === 'regenerativo' ? .78 : tipo === 'longo' ? .82 : .84), prova, tiros: v * (trab <= 120 ? 1.14 : trab <= 200 ? 1.1 : trab <= 300 ? 1.07 : 1.03), subidas: v * .82,
      alternado: v * .88, pausa: Math.max(5, v * .66), caminhada: 5.3 }[parte];
    return pcDec(Math.max(4.5, rua ? x : Math.min(p.vel_max, x)));
  };
  const fixo = b => !b.vezes, minB = b => fixo(b) ? b.min : b.vezes * (b.trab + b.desc) / 60, soma = (bs, f) => bs.reduce((a, b) => a + f(b), 0);
  const reduzir = (bs, f) => { if(f < 1) for(const b of bs) if(fixo(b)) b.min = Math.max(5, Math.round(b.min * f)); else b.vezes = Math.max(2, Math.round(b.vezes * f)); };
  // encolhe até caber de verdade: primeiro por igual, depois tira do maior bloco
  const caber = (bs, f, limite) => {
    reduzir(bs, limite / soma(bs, f));
    for(let g = 0; g < 200 && soma(bs, f) > limite; g++){ const b = bs.reduce((a, x) => f(x) > f(a) ? x : a);
      if(fixo(b) && b.min > 5) b.min = Math.max(5, b.min - 2); else if(b.vezes > 3) b.vezes--; else if(b.vezes && b.trab > 60) b.trab -= 30; else if(b.vezes > 2) b.vezes--; else if(bs.length > 1) bs.splice(bs.lastIndexOf(b), 1); else break; }
  };
  const semanas = c.semanas.map((s, i) => {
    const w = s.n, fim = w === n, cedo = c.novato && w <= Math.ceil(n / 3), kmB = (b, tipo) => fixo(b) ? vel(b.parte, w, 0, tipo) * b.min / 60 : b.vezes * (vel(b.parte, w, b.trab, tipo) * b.trab + vel(b.parte === 'alternado' ? 'caminhada' : 'pausa', w) * b.desc) / 3600;
    const lista = (ia.semanas[i] || {}).treinos; if(!Array.isArray(lista) || lista.length < p.dias) throw new Error(`A semana ${w} veio com ${Array.isArray(lista) ? lista.length : 0} treinos em vez de ${p.dias}.`);
    let ts = lista.slice(0, p.dias).map(t => ({ tipo: String(t.tipo), titulo: String(t.titulo || '').trim().slice(0, 60), nota: String(t.nota || '').trim().slice(0, 160),
      bs: (Array.isArray(t.blocos) ? t.blocos : []).map(b => ['tiros', 'subidas', 'alternado'].includes(b.parte)
        ? { parte: b.parte, vezes: Math.round(pcNum(b.vezes, 2, 20) || 4), trab: Math.round((pcNum(b.trabalho_s, 20, b.parte === 'subidas' ? 240 : 900) || 120) / 5) * 5, desc: Math.round((pcNum(b.descanso_s, 20, 300) || 90) / 5) * 5, inc: p.inclina ? pcMeio(pcNum(b.inclinacao, 2, 6) || 3) : 1 }
        : { parte: ['aquecimento', 'desaquecimento', 'prova'].includes(b.parte) ? b.parte : 'continuo', min: Math.round(pcNum(b.min, 5, 90) || 10) }) }));
    // um longão por semana, sempre no último dia; na última semana, o teste no lugar dele
    let k = ts.findIndex(t => t.tipo === 'longo'); if(k < 0) k = ts.length - 1;
    const longo = { ...ts[k], tipo: 'longo' }; ts.splice(k, 1); ts = ts.filter(Boolean);
    let duros = fim || s.leve || p.dias <= 3 ? 1 : 2; if(cedo) duros = 0;
    for(const t of ts){
      if(t.tipo === 'longo' || !['leve', 'regenerativo', ...dur].includes(t.tipo)) t.tipo = 'leve';
      if(t.bs.some(b => ['tiros', 'prova', 'subidas'].includes(b.parte)) && !dur.includes(t.tipo)) t.tipo = 'ritmo';
      if(dur.includes(t.tipo) && --duros < 0){ t.bs = [{ parte: 'continuo', min: Math.max(15, Math.round(soma(t.bs, minB))) }]; t.tipo = 'leve'; t.titulo = 'Rodagem leve'; t.nota = ''; }
      if(!t.bs.length) t.bs = [{ parte: 'continuo', min: 25 }];
      if(cedo) t.bs = t.bs.map(b => b.parte === 'continuo' ? { parte: 'alternado', vezes: Math.max(4, Math.round(b.min * 60 / 210)), trab: 120, desc: 90, inc: 1 } : b);
      if(s.leve) reduzir(t.bs, .75);
      caber(t.bs, minB, fim ? Math.min(35, p.max_min) : p.max_min);
    }
    for(const t of ts) caber(t.bs, b => kmB(b, t.tipo), Math.max(3, s.alto));     // nenhum treino passa do longão
    // volume da semana: cresce no máximo 12% (ou 2,5 km) sobre a última semana cheia
    const base = Math.max(p.km_semana * 1.1, s.longo + (p.dias - 1) * (c.novato ? 3.2 : 4)), teto = tetoAlto == null ? base : s.leve ? tetoAlto * .75 : Math.max(tetoAlto * 1.12, tetoAlto + 2.5);
    if(!s.leve) tetoAlto = teto;
    const outros = ts.reduce((a, t) => a + soma(t.bs, b => kmB(b, t.tipo)), 0); if(outros > teto - s.longo) ts.forEach(t => { const f = b => kmB(b, t.tipo); caber(t.bs, f, Math.max(2, soma(t.bs, f) * (teto - s.longo) / outros)); });
    // na rua: primeiro o longão, depois os leves; os tiros só quando não sobra esteira
    const ordem = [longo, ...['leve', 'regenerativo', 'ritmo', 'tiros', 'subida'].flatMap(x => ts.filter(t => t.tipo === x))]; ordem.forEach((t, j) => { t.rua = j < p.rua; });
    const faixa = (v, f = .03) => [pcTempo(3600 / (v * (1 + f))), pcTempo(3600 / (v * (1 - f)))];
    const SEG = { aquecimento: 'warmup', desaquecimento: 'cooldown', continuo: 'main', prova: 'tempo', tiros: 'intervals', subidas: 'incline_intervals', alternado: 'run_walk' }, EF = { prova: 'moderado', tiros: 'forte', subidas: 'moderado' };
    const bloco = (b, t) => {
      const v = vel(b.parte, w, b.trab, t.tipo, t.rua), e = EF[b.parte] || 'facil', o = { segment: SEG[b.parte], effort: e };
      if(b.parte === 'prova') zonas.prova.push(v); if(b.parte === 'tiros') zonas.tiro.push(v);
      if(fixo(b)) return t.rua ? { ...o, durationMin: b.min, targetPaceRange: faixa(v) } : { ...o, durationMin: b.min, targetSpeedKmh: v };
      const d = vel(b.parte === 'alternado' ? 'caminhada' : 'pausa', w, 0, t.tipo, t.rua), r = { ...o, repetitions: b.vezes, workDurationSec: b.trab, restDurationSec: b.desc };
      if(t.rua) return b.parte === 'subidas' ? r : { ...r, workPaceRange: faixa(v) };
      return { ...r, workSpeedKmh: v, restSpeedKmh: d, ...(b.parte === 'subidas' ? { workInclinePercent: b.inc, restInclinePercent: 1 } : {}) };
    };
    const saida = (t, blocks, type) => { if(t.nota) blocks[0].notes = t.nota; return { environment: t.rua ? 'outdoor' : 'treadmill', type: type || t.tipo, title: t.titulo || { leve: 'Rodagem leve', regenerativo: 'Regenerativo', tiros: 'Tiros', ritmo: 'Ritmo de prova', subida: 'Subidas' }[t.tipo], ...(t.rua ? {} : { inclinePercent: 1 }), blocks }; };
    const pronto = ts.map(t => saida(t, t.bs.map(b => bloco(b, t))));
    if(fim){
      const v = Math.min(metaV || 99, vel('prova', n, 0, 'prova', true)), a = Math.max(.5, Math.round(p.km * .3)), partes = p.km < 3 ? [['main', p.km, 1]] : [['start', a, .985], ['middle', pcDec(p.km - 2 * a), 1], ['finish', a, 1.01]];
      pronto.push(saida({ ...longo, titulo: `Teste final: ${String(p.km).replace('.', ',')} km`, nota: 'Comece controlado e aumente só no fim' },
        partes.map(([segment, distanceKm, f]) => ({ segment, distanceKm, effort: 'moderado', ...(longo.rua ? { targetPaceRange: faixa(v * f, c.tempo ? .01 : .04) } : { targetSpeedKmh: pcDec(Math.min(p.vel_max, v * f)) }) })), 'time_trial'));
    }else{
      const alt = longo.bs.find(b => b.parte === 'alternado') || (cedo ? { parte: 'alternado', trab: 120, desc: 90 } : null); let blocks;
      if(alt && (c.novato || p.corre_km < 3)){ const um = kmB({ ...alt, vezes: 1 }, 'longo'), vezes = Math.max(2, Math.min(60, Math.round(s.longo / um))), trab = Math.max(20, Math.round((s.longo * 3600 / vezes - vel('caminhada', w) * alt.desc) / vel('alternado', w, 0, 'longo', longo.rua) / 5) * 5);
        blocks = [bloco({ ...alt, vezes, trab }, longo)]; if(!c.novato && !longo.titulo) longo.titulo = 'Corrida e caminhada'; }
      else{
        const forte = longo.bs.find(b => b.parte === 'prova' && !s.leve), kp = forte ? Math.min(s.longo * .4, pcMeio(vel('prova', w) * forte.min / 60)) : 0, km = pcDec(s.longo - kp), v = vel('continuo', w, 0, 'longo', longo.rua), vp = vel('prova', w, 0, 'longo', longo.rua);
        const um = (segment, d, x, effort) => ({ segment, effort, distanceKm: pcDec(d), ...(longo.rua ? { targetPaceRange: faixa(x) } : { targetSpeedKmh: x }) });
        blocks = kp >= .5 ? [um('easy_part', km, v, 'facil'), um('race_pace_finish', kp, vp, 'moderado')] : [um('main', s.longo, v, 'facil')];
      }
      pronto.push(saida({ ...longo, titulo: longo.titulo || 'Longão' }, blocks, 'long_run'));
    }
    return { week: w, isDeload: s.leve, workouts: pronto.map((t, j) => ({ day: j + 1, ...t })) };
  });
  // fases: valem se cobrirem o plano em ordem
  let fs = (Array.isArray(ia.fases) ? ia.fases : []).map(f => ({ nome: String(f.nome || '').slice(0, 60), objetivo: String(f.objetivo || '').slice(0, 220), ate: Math.round(Number(f.ate_semana) || 0) })).filter(f => f.nome && f.ate > 0).sort((a, b) => a.ate - b.ate).filter((f, i, l) => !i || f.ate > l[i - 1].ate).slice(0, 5);
  fs = fs.filter((f, i) => !i || fs[i - 1].ate < n); if(!fs.length) fs = [{ nome: 'Preparação', objetivo: '', ate: n }]; fs[fs.length - 1].ate = n;
  semanas.forEach(s => { s.phase = fs.findIndex(f => f.ate >= s.week) + 1; });
  const kmT = String(p.km).replace('.', ','), min = (l, x) => l.length ? { min: Math.min(...l), max: Math.max(...l) } : undefined;
  return { planMetadata: { planName: String(ia.nome || '').trim().slice(0, 70) || `${kmT} km em ${n} semanas`, goalDistanceKm: p.km, ...(c.tempo ? { goalTimeMinutes: Math.round(c.tempo / 6) / 10, targetPaceMinPerKm: pcTempo(c.tempo / p.km) } : {}), totalWeeks: n, sessionsPerWeek: p.dias, defaultTreadmillInclinePercent: 1,
      paceAndSpeedZones: { treadmillKmh: { moderateRacePace: min(zonas.prova), hardIntervals: min(zonas.tiro) } } },
    phases: fs.map((f, i) => ({ phaseNumber: i + 1, name: f.nome, weeksRange: [i ? fs[i - 1].ate + 1 : 1, f.ate], objective: f.objetivo })), weeks: semanas };
}
/* CONTAS: fim */

/* ---------- respostas do formulário ---------- */
const PG_DIST = [[5, '5 km'], [10, '10 km'], [15, '15 km'], [21.1, 'Meia'], [42.2, 'Maratona']];
let pgF = null;
function pgIniciar(){
  const r = store.get('pg_form', null); if(r) return r;
  const cs = corridas28().filter(c => c.km >= 1 && c.min > 0), m = cs.reduce((a, c) => !a || Number(c.km) > Number(a.km) ? c : a, null), sem = cs.reduce((a, c) => a + Number(c.km), 0) / 4;
  return { km: 10, outra: '', modo: 'completar', tempo: '', semanas: 12, dias: 4, rua: 1, corre: m ? kmP(m.km) : '', correT: m ? tempoRua(m.min * 60) : '', doApp: !!m, kmSem: sem >= 1 ? String(Math.round(sem)) : '', max: 60, vel: '16', inclina: true, dores: '', obs: '' };
}
const pgLer = v => numP(String(v ?? '').trim());
function pgPedido(){
  const f = pgF, km = f.km || pgLer(f.outra), tempo = f.modo === 'tempo' ? lerTempoP(f.tempo) : null, ct = String(f.correT || '').trim(), corre = pgLer(f.corre) || 0;
  if(!km || km < 1 || km > 42.2) throw new Error('Informe uma distância entre 1 e 42,2 km.');
  if(f.modo === 'tempo' && !tempo) throw new Error('Informe o tempo do objetivo. Exemplo: 59:30 ou 1:55:00.');
  if(ct && corre && !lerTempoP(ct)) throw new Error('Confira o tempo que você corre hoje. Exemplo: 35:00.');
  return pcPedido({ km, tempo_s: tempo, semanas: f.semanas, dias: f.dias, rua: f.rua, corre_km: corre, corre_s: ct ? lerTempoP(ct) : null, km_semana: pgLer(f.kmSem), max_min: f.max, vel_max: pgLer(f.vel), inclina: f.inclina, dores: f.dores, obs: f.obs });
}
function pgMudar(k, v, refaz){ pgF[k] = v; if(k === 'dias') pgF.rua = Math.min(pgF.rua, v); store.set('pg_form', pgF); if(refaz){ const y = scrollY; renderGerar(); scrollTo(0, y); } else pintarContaPlano(); }

/* ---------- tela "Criar plano" ---------- */
function abrirGerar(){ pgF = pgIniciar(); go('pgerar'); }
function renderGerar(){
  if(!pgF) pgF = pgIniciar();
  const f = pgF, seg = (k, ops, rot) => `<div class="pg-ops" role="radiogroup" aria-label="${rot}">${ops.map(([v, t]) => `<button role="radio" aria-checked="${f[k] === v}" onclick="pgMudar('${k}',${typeof v === 'string' ? `'${v}'` : v},true)">${t}</button>`).join('')}</div>`;
  const passo = (k, a, b, un) => `<div class="pg-passo"><button class="m-step" onclick="pgMudar('${k}',${Math.max(a, f[k] - 1)},true)" aria-label="Diminuir ${un}">−</button><b class="cond">${f[k]}</b><button class="m-step" onclick="pgMudar('${k}',${Math.min(b, f[k] + 1)},true)" aria-label="Aumentar ${un}">+</button></div>`;
  const cx = (k, ph, dec) => `<input value="${esc(f[k])}" ${dec ? 'inputmode="decimal"' : ''} autocomplete="off" placeholder="${ph}" oninput="pgMudar('${k}',this.value)">`;
  document.getElementById('pg-corpo').innerHTML = `
    <section class="card"><b class="pg-t">Seu objetivo</b>${seg('km', [...PG_DIST, [0, 'Outra']], 'Distância')}
      ${f.km ? '' : `<label class="small muted">Distância (km)${cx('outra', 'ex.: 8', true)}</label>`}
      ${seg('modo', [['completar', 'Completar'], ['tempo', 'Fazer em um tempo']], 'Tipo de objetivo')}
      ${f.modo === 'tempo' ? `<label class="small muted">Em quanto tempo${cx('tempo', 'ex.: 59:30 ou 1:55:00')}</label>` : ''}
      <div class="pg-l"><span>Semanas até lá</span>${passo('semanas', ...PC_SEM, 'semanas')}</div></section>
    <section class="card"><b class="pg-t">Como você corre hoje</b>
      <div class="c-dupla"><label class="small muted">Maior distância sem parar (km)${cx('corre', '0 se não corre', true)}</label><label class="small muted">Em quanto tempo, no seu melhor${cx('correT', 'ex.: 35:00')}</label></div>
      ${f.doApp ? '<span class="small muted">Preenchido com a sua corrida mais longa dos últimos 28 dias. Troque se já corre mais que isso.</span>' : ''}
      <label class="small muted">Quantos km corre por semana${cx('kmSem', 'opcional', true)}</label></section>
    <section class="card"><b class="pg-t">Sua semana</b>
      <div class="pg-l"><span>Treinos por semana</span>${passo('dias', 2, 6, 'treinos por semana')}</div>
      <div class="pg-l"><span>Desses, na rua<small class="muted">o resto na esteira</small></span>${passo('rua', 0, f.dias, 'treinos na rua')}</div>
      <span class="small muted">Tempo máximo por treino, fora o longão</span>${seg('max', [[30, '30'], [45, '45'], [60, '60'], [90, '90 min']], 'Tempo máximo')}
      ${f.rua < f.dias ? `<label class="small muted">Velocidade máxima da esteira (km/h)${cx('vel', '16', true)}</label><label class="sw"><span>A esteira inclina</span><input type="checkbox" ${f.inclina ? 'checked' : ''} onchange="pgMudar('inclina',this.checked)"></label>` : ''}</section>
    <section class="card"><b class="pg-t">Algo mais?</b>
      <label class="small muted">Dores ou lesões<textarea rows="2" maxlength="300" placeholder="opcional" oninput="pgMudar('dores',this.value)">${esc(f.dores)}</textarea></label>
      <label class="small muted">Preferências<textarea rows="2" maxlength="400" placeholder="opcional. Ex.: não gosto de tiros curtos" oninput="pgMudar('obs',this.value)">${esc(f.obs)}</textarea></label></section>
    <div id="pg-conta" role="status"></div>
    <p class="small muted" style="margin:0;line-height:1.5">Se você tem dor no peito, tontura, doença do coração ou está parado há muito tempo, fale com um médico antes. As respostas desta tela são enviadas à OpenAI para montar o plano.</p>`;
  pintarContaPlano();
}
/* a conta feita na hora, antes de gastar a IA */
function pintarContaPlano(){
  const el = document.getElementById('pg-conta'), b = document.getElementById('pg-ir'); let h = '', ok = false;
  try{
    const p = pgPedido(), c = pcContas(p), kmT = kmP(p.km);
    if(!c.pronto){
      h = c.minimo && c.minimo <= PC_SEM[1] ? `<b>${p.semanas} semanas é pouco para chegar a ${kmT} km com segurança</b><span class="small">Partindo do que você corre hoje, o mínimo são ${c.minimo} semanas.</span><button class="btn escuro" onclick="pgMudar('semanas',${c.minimo},true)">Usar ${c.minimo} semanas</button>`
        : `<b>${kmT} km ainda está longe</b><span class="small">Faça primeiro um plano para uma distância menor e depois crie outro a partir dele.</span>`;
    }else{
      ok = true; const pico = Math.max(...c.semanas.map(s => s.longo));
      h = `<b>O que dá para prever</b>${c.novato ? '<span class="small">Você começa alternando corrida e caminhada.</span>' : `<span class="small">Hoje, você faria ${kmT} km em cerca de ${tempoRua(c.hoje)}. Em ${p.semanas} semanas, estimo ${tempoRua(c.fim)}.</span>`}
        ${c.forte ? `<span class="small err">${tempoRua(p.tempo_s)} é forte para esse prazo. O plano vai mirar ${tempoRua(c.tempo)}.</span>` : ''}<span class="small muted">Maior corrida antes do teste: ${kmP(pico)} km. Estimativa; varia de pessoa para pessoa.</span>`;
    }
  }catch(e){ h = `<span class="small muted">${esc(e.message)}</span>`; }
  el.innerHTML = `<section class="card">${h}</section>`; b.disabled = !ok; b.style.opacity = ok ? 1 : .5;
}

/* ---------- pedido em andamento e rascunho ---------- */
const PG_LIMITE = 15 * 60000;
const pgPend = () => store.get('pg_pend', null);           // { id, em, erro }
let pgRelogio = null, pgEnviando = false;
async function gerarPlano(){
  if(pgEnviando) return;
  let p; try{ p = pgPedido(); }catch(e){ toast(e.message, 5000); return; }
  const b = document.getElementById('pg-ir'), id = uuidL(), cs = corridas28(); pgEnviando = true; b.disabled = true; b.textContent = 'Enviando…';
  store.set('pg_pend', { id, em: Date.now() });   // antes de enviar: se o app fechar agora, ele ainda procura o plano depois
  try{
    const r = await n8n('corrida-plano', { method: 'POST', timeout: 30000, body: JSON.stringify({ id, pedido: p, historico: { corridas: cs.length, km: Math.round(cs.reduce((a, c) => a + (Number(c.km) || 0), 0)) } }) });
    if(!r || !r.ok) throw new Error((r && r.erro) || 'o n8n não respondeu como esperado');
    vigiarGerado(); go('planos');
  }catch(e){ store.del('pg_pend'); toast(e instanceof SemConexao && navigator.onLine !== false ? 'Sem resposta. Veja se o fluxo "Ritmo – plano de corrida" está ativo no n8n.' : 'Não enviou: ' + e.message, 7000); }
  finally{ pgEnviando = false; b.disabled = false; b.textContent = 'Criar plano com IA'; }
}
/* rascunho mais novo que o banco devolveu: fica em aval_perfil como "plg_<código>" até ser usado ou descartado */
function gerado(){ return Object.entries(dadosPlano('plg_')).map(([k, v]) => ({ id: k.slice(4), ...v })).filter(v => v.json || v.erro).sort((a, b) => (b.em || 0) - (a.em || 0))[0] || null; }
function conferirGerado(){
  const p = pgPend(); if(!p) return; const g = dadoPlano('plg_' + p.id);
  if(g){ store.del('pg_pend'); if(g.json && !naTela('pgver') && !emTreino()) toast('Seu plano está pronto para conferir, em Planos.', 5000); if(g.erro){ guardarPlano('plg_' + p.id, null); store.set('pg_pend', { id: p.id, em: p.em, erro: g.erro }); } }
  else if(!p.erro && Date.now() - p.em > PG_LIMITE) store.set('pg_pend', { ...p, erro: 'A resposta da IA não chegou.' });
  else return;
  if(naTela('planos')) pintarGerado(); if(naTela('home')) document.getElementById('h-plano').innerHTML = htmlPlanoInicio();
}
function vigiarGerado(){
  clearTimeout(pgRelogio); const p = pgPend(); if(!p || p.erro) return;
  pgRelogio = setTimeout(async () => { if(document.visibilityState === 'visible') await carregarCorpo(false); conferirGerado(); vigiarGerado(); }, 8000);
}
addEventListener('load', vigiarGerado);
document.addEventListener('visibilitychange', () => { const p = pgPend(); if(document.visibilityState === 'visible' && p && !p.erro) carregarCorpo(false).then(conferirGerado); });
function pintarGerado(){
  const p = pgPend(), g = gerado();
  document.getElementById('pg-estado').innerHTML = g && g.json ? `<section class="pn-prox"><span class="small">Pronto para conferir</span><b class="cond">${esc((g.json.planMetadata || {}).planName || 'Plano novo')}</b><button onclick="go('pgver')">Ver o plano</button></section>`
    : p && p.erro ? `<section class="card"><b>O plano não saiu</b><span class="small">${esc(p.erro)}</span><div class="row"><button class="btn escuro" style="flex:1" onclick="store.del('pg_pend');abrirGerar()">Tentar de novo</button><button class="btn" onclick="store.del('pg_pend');pintarGerado()">Fechar</button></div></section>`
    : p ? '<section class="card"><b>A IA está montando seu plano</b><span class="pn-barra pg-anda"><i></i></span><span class="small muted">Leva alguns minutos. Pode sair do app: o plano fica guardado aqui.</span></section>'
    : '<button class="btn-main" style="width:100%;margin:0" onclick="abrirGerar()">Criar plano com IA</button>';
}

/* ---------- conferir antes de usar ---------- */
function renderGerado(){
  const g = gerado(), el = document.getElementById('pgv-corpo'), pe = document.getElementById('pgv-pe'); let p;
  if(!g || !g.json){ go('planos'); return; }
  try{ p = montarPlano('previa', g.json); }catch(e){ el.innerHTML = `<section class="card"><b>O plano veio com erro</b><span class="small">${esc(e.message)}</span></section>`; pe.innerHTML = '<button class="btn-main" onclick="descartarGerado(true)">Gerar de novo</button>'; return; }
  const km = s => s.treinos.reduce((a, t) => a + kmTreino(t), 0), kms = p.semanas.map(km);
  document.getElementById('pgv-titulo').textContent = p.nome;
  el.innerHTML = `<section class="card">${g.avaliacao ? `<span style="font-size:15px;line-height:1.5">${esc(g.avaliacao)}</span>` : ''}
      <div class="ru-tres"><div><b>${p.semanas.length}</b><span>semanas</span></div><div><b>${treinosDe(p).length}</b><span>treinos</span></div><div><b>${Math.round(kms[0])}–${Math.round(Math.max(...kms))}</b><span>km por semana</span></div></div>
      ${p.min ? `<span class="small muted">O plano mira ${kmP(p.km)} km em ${tempoRua(p.min * 60)}.</span>` : ''}</section>
    ${p.fases.map(f => `<section class="pn-fase"><h2>Fase ${f.n} · ${esc(f.nome)}</h2>${f.objetivo ? `<p class="small muted">${esc(f.objetivo)}</p>` : ''}${p.semanas.filter(s => s.fase === f.n).map(s => `<details class="pn-sem"${s.n === 1 ? ' open' : ''}><summary><span><b>Semana ${s.n}</b>${s.leve ? '<span class="m-chip">mais leve</span>' : ''}</span><span class="muted small">${fmtNum(pcDec(km(s)))} km</span></summary>
      <div class="pn-lista">${s.treinos.map(t => `<div class="nv-item"><span class="nv-badge" style="background:var(--bg)">${t.rua ? ICO_RUA : ICO_ESTEIRA}</span><span class="nv-txt"><b>${esc(t.nome)}</b><span class="muted small">${resumoTreino(t)}</span></span></div>`).join('')}</div></details>`).join('')}</section>`).join('')}
    <p class="small muted" style="margin:0;line-height:1.5">Pare se sentir dor. O plano é uma sugestão e não substitui um profissional.</p>`;
  pe.innerHTML = '<div class="row" style="padding:0 20px"><button class="btn" style="flex:1" onclick="descartarGerado(true)">Mudar respostas</button><button class="btn danger" style="flex:1" onclick="descartarGerado(false)">Descartar</button></div><button class="btn-main" onclick="usarGerado()">Usar este plano</button>';
}
function limparGerados(){ Object.keys(dadosPlano('plg_')).forEach(k => guardarPlano(k, null)); }
function usarGerado(){
  const g = gerado(); if(!g || !g.json) return;
  guardarPlano('pla_' + g.id, { em: Date.now(), json: g.json, ia: true }); limparGerados(); abrirPlano(g.id); toast('Plano adicionado.');
}
function descartarGerado(refazer){ if(!confirm(refazer ? 'Descartar este plano e voltar às respostas?' : 'Descartar este plano?')) return; limparGerados(); if(refazer) abrirGerar(); else go('planos'); }
