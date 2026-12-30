/* Ritmo · Distância até os objetivos: quanto falta e em quanto tempo, no ritmo atual.
   Só contas, sem tela e sem rede. Fontes:
   - densidade de energia, repartição gordura/massa livre (Forbes) e ajuste do gasto: Hall 2008 (PMC2376744) e Hall 2011 (Lancet, apêndice)
   - rotina: FAO/OMS/UNU 2001; musculação: 3,5 MET (Compendium 2024, 02054); esteira: equações do ACSM
   Escolhas do app, sem estudo que dê o número exato: DP_GASTO, DP_COMIDA, DP_PESAGEM e metade da perda de massa livre com musculação. */
const EST = {
  RF: 9441, RL: 1816,            // kcal por kg de gordura e de massa livre (39,5 e 7,6 MJ)
  NF: 179, NL: 229,              // custo de formar ou desfazer cada kg
  GF: 3.1, GL: 22,               // gasto de repouso por kg de cada uma, por dia
  COMPENSA: .28,                 // parte do gasto dos treinos que o corpo economiza no resto do dia: média de 28% (Careau 2021, PMC8551017)
  FORBES: 10.4,                  // kg
  TEF: .1, ADAPTA: .14, TAU: 14, // digestão e ajuste do corpo quando se come mais ou menos do que gasta
  DP_GASTO: .08, DP_COMIDA: .08, DP_PESAGEM: .5, Z: 1.28,   // faixa: cerca de 8 em cada 10 casos
  MIN_COMPLETOS: 5, MIN_PESAGENS: 6, MIN_DIAS: 14, MAX_DIAS: 730
};
/* fator da rotina SEM treino, porque os treinos são somados à parte (FAO, tabela 5.1): 1,4 é o piso de quem é sedentário; 1,53 é o dia sentado que já tem
   1 hora de caminhada e 1 de tarefas de casa; 1,64 é o dia em pé (1,76) com a hora de exercício trocada por lazer leve */
const ROTINAS = { sentado: ['Quase sempre sentado', 1.4], misto: ['Sentado, com caminhadas', 1.53], em_pe: ['Em pé ou andando', 1.64], pesado: ['Trabalho físico pesado', 1.95] };
const diasEntre = (a, b) => Math.round((new Date(b + 'T12:00:00Z') - new Date(a + 'T12:00:00Z')) / 864e5);
/* reta por mínimos quadrados: [[x, y]] → inclinação e erro dela */
function reta(ps, dpMin = 0){
  const n = ps.length, mx = ps.reduce((s, p) => s + p[0], 0) / n, my = ps.reduce((s, p) => s + p[1], 0) / n;
  const sxx = ps.reduce((s, p) => s + (p[0] - mx) ** 2, 0), b = ps.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / sxx;
  const dp = Math.sqrt(ps.reduce((s, p) => s + (p[1] - my - b * (p[0] - mx)) ** 2, 0) / Math.max(1, n - 2));
  return { b, erro: Math.max(dp, dpMin) / Math.sqrt(sxx), noDia: x => my + b * (x - mx) };
}
/* gasto extra da esteira, sem o repouso: 0,5 kcal/kg/km andando (até 6 km/h) e 1,0 correndo (desde 8); no meio, proporcional */
/* escada: 9,3 MET (Compendium 2024, 02065), menos o repouso. O registro é reconhecido pelo começo do código, que o banco guarda e devolve */
const ESCADA_ID = 'e5cada00', ehEscada = id => String(id || '').startsWith(ESCADA_ID + '-'), kcalEscada = (min, peso) => 8.3 * peso * min / 60;
function kcalEsteira(e, peso){
  if(ehEscada(e.id)) return kcalEscada(e.min, peso);
  if(!e.km) return 6 * peso * e.min / 60;      // sem distância: intervalado moderado, 7 MET
  return peso * e.km * (.5 + .5 * Math.max(0, Math.min(1, (e.km / (e.min / 60) - 6) / 2)));
}
/* quanto tirar do gasto dos treinos: o tempo de treino já estava pago na rotina, e o corpo compensa parte do resto */
function descontoTreino(kcal, min, basal, fator){
  const liquido = Math.max(0, kcal - basal * (fator - 1) * min / 1440);
  return kcal - liquido * (1 - EST.COMPENSA);
}
/* massa livre que acompanha cada kg de gordura. parte = 1 é a curva de Forbes; 0 é só gordura */
const razaoL = (F, parte) => parte * EST.FORBES / Math.max(F, 2);

/* d.series: { medida: [{ dia, v }] } do mais antigo ao mais novo; d.dados: resumo do banco; d.rotina */
function prepararEstimativa({ series, dados, rotina }){
  const S = c => series[c] || [], ult = c => S(c)[S(c).length - 1], hoje = dados.hoje, falta = [];
  /* ponto de partida: último dia com peso e gordura juntos */
  const base = S('gordura_pct').slice().reverse().map(g => ({ dia: g.dia, g: g.v, p: (S('peso').find(p => p.dia === g.dia) || {}).v })).find(x => x.p);
  if(!base) falta.push('composicao');
  const comida = dados.comida || {}, registro = comida.completos >= EST.MIN_COMPLETOS && comida.kcal > 0, entra = registro ? Number(comida.kcal) : Number(dados.plano_kcal) || null;
  if(!entra) falta.push('comida');
  if(falta.length) return { ok: false, falta, hoje };
  let F = base.p * base.g / 100, L = base.p - F; const F0 = F, L0 = L;
  const basalEx = ult('tmb'), basal = basalEx ? basalEx.v : 370 + 21.6 * L;
  const rot = ROTINAS[rotina] ? rotina : 'sentado', pes = S('peso').filter(p => p.dia > base.dia);
  /* pesagens depois do exame: acerta o ponto de partida */
  const janela = S('peso').filter(p => p.dia <= hoje && diasEntre(p.dia, hoje) <= 28), vao = janela.length > 1 ? diasEntre(janela[0].dia, janela[janela.length - 1].dia) : 0;
  const calibra = janela.length >= EST.MIN_PESAGENS && vao >= EST.MIN_DIAS, rt = calibra ? reta(janela.map(p => [diasEntre(janela[0].dia, p.dia), p.v]), EST.DP_PESAGEM) : null;
  const sess = dados.musc || {}, semMusc = (sess.sessoes || 0) / dados.dias_treino * 7, treina = semMusc >= 2;
  const peso = !pes.length ? base.p : rt ? rt.noDia(vao) : pes[pes.length - 1].v;
  const parteDe = saldo => treina && saldo < 0 ? .5 : 1;
  if(peso !== base.p){ const dP = peso - base.p, r = razaoL(F0, parteDe(dP)); F = Math.max(1, F0 + dP / (1 + r)); L = peso - F; }
  /* gasto calculado */
  const kRot = basal * (ROTINAS[rot][1] - 1), kMusc = 2.5 * peso * (sess.minutos || 0) / 60 / dados.dias_treino, kEst = (dados.esteira || []).reduce((s, e) => s + kcalEsteira(e, peso), 0) / dados.dias_treino;
  const minDia = ((Number(sess.minutos) || 0) + (dados.esteira || []).reduce((s, e) => s + Number(e.min), 0)) / dados.dias_treino, desconto = descontoTreino(kMusc + kEst, minDia, basal, ROTINAS[rot][1]);
  const formula = basal + kRot + kMusc + kEst - desconto, s0 = entra - formula, dp0 = Math.hypot(EST.DP_GASTO * formula, EST.DP_COMIDA * entra);
  /* a balança mede o saldo de verdade. As duas contas entram juntas, cada uma com o peso da sua precisão */
  let saldo = s0, dp = dp0, medido = null, w = 0;
  if(rt){
    const rho = parte => { const r = razaoL(F, parte); return (EST.RF + r * EST.RL) / (1 + r); };
    const m = rt.b * rho(parteDe(rt.b)), dpM = Math.hypot(rt.erro * rho(parteDe(rt.b)), rt.b * (rho(0) - rho(1)) / 4);
    w = dp0 ** 2 / (dp0 ** 2 + dpM ** 2); saldo = s0 * (1 - w) + m * w; dp = dp0 * dpM / Math.hypot(dp0, dpM);
    medido = { saldo: m, pesagens: janela.length, dias: vao, porSemana: rt.b * 7, peso: w };
  }
  const margem = EST.Z * dp;
  const cen = { meio: [saldo, parteDe(saldo)], baixo: [saldo - margem, parteDe(saldo - margem)], alto: [saldo + margem, parteDe(saldo + margem)] };
  const proj = {}; for(const k in cen) proj[k] = simular(F, L, cen[k][0], cen[k][1], 1 - w);
  /* quanto da mudança é gordura também é incerto: alarga a faixa do peso */
  proj.b2 = simular(F, L, cen.baixo[0], 1, 1 - w); proj.a2 = simular(F, L, cen.alto[0], treina ? .5 : 1, 1 - w);
  if(treina){ proj.b3 = simular(F, L, cen.baixo[0], 0, 1 - w); }
  return { ok: true, hoje, base, F, L, peso, comExame: peso === base.p, basal, basalDia: basalEx && basalEx.dia, rotina: rot, entra, registro, comida, gasto: entra - saldo, formula, partes: { basal, rotina: kRot, musc: kMusc, esteira: kEst, desconto }, saldo, margem, medido, faltaBalanca: { pesagens: janela.length, dias: vao }, treina, semMusc, seriesSem: (sess.series || 0) / dados.dias_treino * 7, proj, S };
}
/* dia a dia: o gasto acompanha o corpo e se ajusta ao que se come. livre = 1 sem balança; com ela, o ajuste já está dentro do medido */
function simular(F, L, saldo, parte, livre = 1, n = EST.MAX_DIAS){
  const F0 = F, L0 = L, P0 = F + L, saida = [[F, L]]; let ad = 0;
  for(let i = 1; i <= n; i++){
    ad += (EST.ADAPTA * saldo * livre - ad) / EST.TAU;
    const e = saldo - EST.TEF * saldo * livre - ad - EST.GF * (F - F0) - EST.GL * (L - L0) - 7 * (F + L - P0);   // 7 kcal/kg/dia: mexer um corpo mais leve ou mais pesado (Hall, PAL 1,5)
    const r = razaoL(F, parte), dF = e / (EST.RF + EST.NF + r * (EST.RL + EST.NL));
    F = Math.max(1, F + dF); L += r * dF; saida.push([F, L]);
  }
  return saida;
}
const VAL_EST = { peso: s => s[0] + s[1], massa_gordura: s => s[0], gordura_pct: s => s[0] / (s[0] + s[1]) * 100, massa_livre: null };
/* faixa de uma medida daqui a n dias */
function preverEm(E, c, n){
  const f = VAL_EST[c], v = Object.values(E.proj).map(p => f(p[Math.min(n, p.length - 1)]));
  return { meio: f(E.proj.meio[Math.min(n, E.proj.meio.length - 1)]), min: Math.min(...v), max: Math.max(...v) };
}
/* t de Student para a faixa de 80%, por graus de liberdade */
const T80 = [0, 3.08, 1.89, 1.64, 1.53, 1.48, 1.44, 1.41, 1.4, 1.38, 1.37];
/* situação de uma meta: { tipo: 'chegou' | 'prazo' | 'sem_ritmo' | 'afasta' | 'manter' | 'faltam_exames' | 'sem_dados', dias, min, max (null = pode não chegar), via, hoje } */
function estimarMeta(E, meta, serie){
  const ult = serie[serie.length - 1], c = meta.metrica;
  if(VAL_EST[c]){
    if(!E.ok) return { tipo: 'sem_dados', via: 'saldo' };
    const f = VAL_EST[c], agora = f([E.F, E.L]), sobe = meta.alvo > agora, passo = .05, comum = { via: 'saldo', hoje: agora };
    if(meta.sentido === 'manter') return { ...comum, tipo: 'manter', em12: preverEm(E, c, 84) };
    if((meta.alvo < meta.inicio && agora <= meta.alvo + passo) || (meta.alvo > meta.inicio && agora >= meta.alvo - passo)) return { ...comum, tipo: 'chegou' };
    const chega = p => { const i = p.findIndex(s => sobe ? f(s) >= meta.alvo : f(s) <= meta.alvo); return i < 0 ? null : Math.max(1, i); };
    const todos = Object.values(E.proj).map(chega), ok = todos.filter(x => x != null), meio = chega(E.proj.meio);
    if(!ok.length){ const v = Object.values(E.proj).map(p => f(p[84]) - agora); return { ...comum, tipo: v.every(x => sobe ? x < 0 : x > 0) ? 'afasta' : 'sem_ritmo', contra: (f(E.proj.meio[84]) - agora) * (sobe ? 1 : -1) < 0 }; }
    return { ...comum, tipo: meio == null ? 'talvez' : 'prazo', dias: meio, min: Math.min(...ok), max: ok.length === todos.length ? Math.max(...ok) : null };
  }
  /* músculo e circunferências: calorias não preveem, vale a tendência dos exames do último ano */
  if(!ult) return { tipo: 'sem_dados', via: 'tendencia' };
  const hoje = E.hoje, r = serie.filter(p => diasEntre(p.dia, ult.dia) <= 365), vao = diasEntre(r[0].dia, ult.dia), sobe = meta.alvo > ult.v, comum = { via: 'tendencia', hoje: ult.v, n: r.length, desde: r[0].dia };
  if(meta.sentido === 'manter') return { ...comum, tipo: 'manter' };
  if((meta.alvo < meta.inicio && ult.v <= meta.alvo) || (meta.alvo > meta.inicio && ult.v >= meta.alvo)) return { ...comum, tipo: 'chegou' };
  if(r.length < 3 || vao < 60) return { ...comum, tipo: 'faltam_exames' };
  const t = reta(r.map(p => [diasEntre(r[0].dia, p.dia), p.v])), folga = t.erro * (T80[r.length - 2] || 1.35), dist = Math.abs(meta.alvo - ult.v), v = (sobe ? 1 : -1) * t.b;
  comum.porMes = t.b * 30.4;
  if(v + folga <= 0) return { ...comum, tipo: 'afasta' };
  if(v - folga <= 0) return { ...comum, tipo: 'sem_ritmo' };
  const passados = Math.max(0, diasEntre(ult.dia, hoje)), dias = x => Math.max(1, Math.round(dist / x - passados)), meio = dias(v);
  return meio > EST.MAX_DIAS ? { ...comum, tipo: 'sem_ritmo' } : { ...comum, tipo: 'prazo', dias: meio, min: dias(v + folga), max: dias(v - folga) > EST.MAX_DIAS ? null : dias(v - folga) };
}
if(typeof module !== 'undefined') module.exports = { EST, ROTINAS, prepararEstimativa, simular, preverEm, estimarMeta, reta, kcalEsteira, descontoTreino, diasEntre };
