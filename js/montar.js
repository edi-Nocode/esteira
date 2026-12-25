/* Ritmo · Montar treino: escolhe exercícios, séries, repetições e descanso por regras fixas.
   Mesmas respostas = mesmo treino. Volume, frequência e esforço seguem o ACSM 2026 e as revisões citadas na tela. */

/* Movimentos, com os exercícios em ordem de preferência */
const MV = {
  supino:       ['supino-reto-barra', 'supino-reto-halteres', 'supino-maquina', 'supino-declinado', 'flexao-de-bracos'],
  inclinado:    ['supino-inclinado-halteres', 'supino-inclinado-barra'],
  peito_iso:    ['voador-peck-deck', 'crossover-polia', 'crucifixo-halteres'],
  puxada:       ['puxada-frontal-aberta', 'puxada-triangulo', 'barra-fixa', 'puxada-supinada', 'barra-fixa-graviton'],
  remada:       ['remada-baixa-polia', 'remada-maquina', 'remada-curvada-barra', 'remada-unilateral-halter'],
  costas_iso:   ['pulldown-braco-estendido'],
  desenvolver:  ['desenvolvimento-halteres', 'desenvolvimento-maquina', 'desenvolvimento-barra'],
  lateral:      ['elevacao-lateral', 'elevacao-lateral-polia'],
  ombro_post:   ['crucifixo-inverso', 'face-pull'],
  biceps:       ['rosca-direta-barra', 'rosca-inclinada', 'rosca-martelo', 'rosca-scott', 'rosca-polia', 'rosca-alternada'],
  triceps:      ['triceps-corda', 'triceps-testa', 'triceps-pulley-barra', 'triceps-frances', 'triceps-coice', 'mergulho-banco'],
  agachar:      ['agachamento-livre', 'leg-press-45', 'agachamento-smith', 'hack-machine', 'agachamento-goblet'],
  unilateral:   ['agachamento-bulgaro', 'afundo'],
  quad_iso:     ['cadeira-extensora'],
  quadril:      ['stiff', 'levantamento-terra'],
  flexora:      ['cadeira-flexora', 'mesa-flexora'],
  gluteo:       ['elevacao-pelvica', 'gluteo-polia', 'cadeira-abdutora', 'kettlebell-swing'],
  panturrilha:  ['panturrilha-em-pe', 'panturrilha-sentado'],
  abdomen:      ['abdominal-polia', 'prancha', 'abdominal-infra', 'abdominal-supra', 'abdominal-obliquo']
};
const MV_GRUPO = { supino: 'peito', inclinado: 'peito', peito_iso: 'peito', puxada: 'costas', remada: 'costas', costas_iso: 'costas', desenvolver: 'ombros', lateral: 'ombros', ombro_post: 'ombros', biceps: 'biceps', triceps: 'triceps', agachar: 'quadriceps', unilateral: 'quadriceps', quad_iso: 'quadriceps', quadril: 'posterior', flexora: 'posterior', gluteo: 'gluteos', panturrilha: 'panturrilha', abdomen: 'abdomen' };
/* Divisões: todo grupo grande aparece pelo menos 2 vezes na semana. Em cada treino, o mais importante vem primeiro */
const SUP_A = ['supino', 'remada', 'desenvolver', 'puxada', 'triceps', 'biceps', 'lateral'], SUP_B = ['puxada', 'inclinado', 'remada', 'peito_iso', 'lateral', 'biceps', 'triceps', 'ombro_post'];
const INF_A = ['agachar', 'flexora', 'gluteo', 'panturrilha', 'quad_iso', 'abdomen'], INF_B = ['quadril', 'unilateral', 'agachar', 'panturrilha', 'flexora', 'abdomen'];
const EMP_A = ['supino', 'desenvolver', 'inclinado', 'triceps', 'lateral', 'peito_iso'], EMP_B = ['inclinado', 'desenvolver', 'peito_iso', 'lateral', 'triceps', 'supino'];
const PUX_A = ['puxada', 'remada', 'biceps', 'ombro_post', 'costas_iso', 'abdomen'], PUX_B = ['remada', 'puxada', 'biceps', 'ombro_post', 'costas_iso', 'abdomen'];
const DIVISOES = {
  2: [['Corpo todo A', ['agachar', 'supino', 'remada', 'flexora', 'desenvolver', 'biceps', 'triceps', 'panturrilha', 'abdomen']], ['Corpo todo B', ['quadril', 'puxada', 'inclinado', 'agachar', 'lateral', 'triceps', 'biceps', 'panturrilha', 'abdomen']]],
  3: [['Corpo todo A', ['agachar', 'supino', 'remada', 'flexora', 'lateral', 'triceps', 'panturrilha', 'abdomen']], ['Corpo todo B', ['quadril', 'puxada', 'inclinado', 'unilateral', 'biceps', 'lateral', 'abdomen', 'panturrilha']], ['Corpo todo C', ['agachar', 'desenvolver', 'remada', 'peito_iso', 'gluteo', 'biceps', 'triceps', 'panturrilha']]],
  4: [['Superiores A', SUP_A], ['Inferiores A', INF_A], ['Superiores B', SUP_B], ['Inferiores B', INF_B]],
  5: [['Superiores', SUP_A], ['Inferiores A', INF_A], ['Empurrar', EMP_B], ['Puxar', PUX_A], ['Inferiores B', INF_B]],
  6: [['Empurrar A', EMP_A], ['Puxar A', PUX_A], ['Pernas A', INF_A], ['Empurrar B', EMP_B], ['Puxar B', PUX_B], ['Pernas B', INF_B]]
};
/* Exercícios que costumam incomodar em cada região */
const DORES = {
  joelho: ['Joelho', ['cadeira-extensora', 'agachamento-bulgaro', 'afundo', 'hack-machine', 'agachamento-livre']],
  ombro: ['Ombro', ['desenvolvimento-barra', 'desenvolvimento-halteres', 'supino-reto-barra', 'supino-inclinado-barra', 'supino-declinado', 'mergulho-banco', 'barra-fixa', 'crucifixo-halteres', 'elevacao-frontal']],
  lombar: ['Lombar', ['levantamento-terra', 'stiff', 'remada-curvada-barra', 'agachamento-livre', 'kettlebell-swing', 'hiperextensao-lombar', 'desenvolvimento-barra']],
  cotovelo: ['Cotovelo ou punho', ['triceps-testa', 'triceps-frances', 'rosca-direta-barra', 'mergulho-banco', 'flexao-de-bracos', 'barra-fixa', 'puxada-supinada']],
  quadril: ['Quadril', ['agachamento-bulgaro', 'afundo', 'levantamento-terra', 'kettlebell-swing', 'agachamento-livre']]
};
const FOCOS = { hipertrofia: 'Ganhar músculo', emagrecimento: 'Perder gordura', forca: 'Ganhar força', resistencia: 'Ter mais resistência' };
/* repetições e descanso: [compostos, isolados] */
const DOSES = {
  hipertrofia: [['6-10', 120], ['10-15', 75]], emagrecimento: [['8-12', 90], ['12-15', 60]], forca: [['3-6', 180], ['8-12', 90]], resistencia: [['15-20', 60], ['15-20', 45]]
};
const ORDEM_NIVEL = ['iniciante', 'intermediario', 'avancado'];
/* metas de circunferência para aumentar: que músculos ganham prioridade */
const META_MUSCULO = { braco_d: ['biceps', 'triceps'], braco_e: ['biceps', 'triceps'], deltoide: ['ombros'], torax: ['peito', 'costas'], coxa_d: ['quadriceps', 'posterior'], coxa_e: ['quadriceps', 'posterior'], perna_d: ['panturrilha'], perna_e: ['panturrilha'], quadril: ['gluteos'] };
const ISO_DE = { biceps: 'biceps', triceps: 'triceps', ombros: 'lateral', peito: 'peito_iso', costas: 'costas_iso', quadriceps: 'quad_iso', posterior: 'flexora', panturrilha: 'panturrilha', gluteos: 'gluteo' };

function prioridades(metas){ return [...new Set((metas || []).filter(m => m.alvo > m.atual).flatMap(m => META_MUSCULO[m.metrica] || []))]; }
/* quando o foco não foi escolhido: gordura ou peso para baixo, sem meta de aumento, sugere perder gordura */
function focoSugerido(metas){
  const sobe = (metas || []).some(m => m.alvo > m.atual && (m.metrica === 'massa_muscular' || m.metrica === 'peso' || META_MUSCULO[m.metrica]));
  const desce = (metas || []).some(m => m.alvo < m.atual && ['peso', 'gordura_pct', 'massa_gordura', 'cintura', 'abdominal'].includes(m.metrica));
  return desce && !sobe ? 'emagrecimento' : 'hipertrofia';
}
const alvoSemanal = (g, nivel, prio) => (['panturrilha', 'abdomen', 'gluteos'].includes(g) ? 6 : { iniciante: 8, intermediario: 10, avancado: 12 }[nivel]) + (prio.includes(g) ? 4 : 0);
const segundosDe = x => 60 + x.series * (40 + x.descanso_s);             // 1 min para trocar de aparelho e aquecer; 40 s por série
const minutosDe = t => Math.round((300 + t.exercicios.reduce((s, x) => s + segundosDe(x), 0)) / 60);
/* séries por músculo na semana: a série conta 1 para o músculo principal e meia para os que ajudam */
function volumeSemanal(treinos, exDe){
  const v = {};
  for(const t of treinos) for(const x of t.exercicios){ const e = exDe(x.exercicio_id); v[e.grupo] = (v[e.grupo] || 0) + x.series; for(const s of e.secundarios || []) v[s] = (v[s] || 0) + x.series / 2; }
  return v;
}
/* exercícios que servem para um movimento, já sem os que não pode ou não quer fazer */
function opcoesMov(mv, p, exercicios){
  const fora = new Set([...(p.evitar || []), ...(p.dores || []).flatMap(d => (DORES[d] || [, []])[1])]), nivel = ORDEM_NIVEL.indexOf(p.nivel);
  const serve = e => e && !fora.has(e.id) && p.equipamentos.includes(e.equipamento) && ORDEM_NIVEL.indexOf(e.nivel) <= nivel, por = id => exercicios.find(e => e.id === id);
  const certos = MV[mv].map(por).filter(serve);
  if(certos.length) return certos;
  return Object.keys(MV).filter(k => MV_GRUPO[k] === MV_GRUPO[mv]).flatMap(k => MV[k]).map(por).filter(serve);   // sem opção: outro exercício do mesmo músculo
}

/* p = { foco, dias, minutos, nivel, equipamentos[], dores[], evitar[] }; atuais = ids da ficha em uso; bloco = trocar os isolados */
function montarTreino(p, metas, exercicios, atuais, bloco){
  const exDe = id => exercicios.find(e => e.id === id), prio = prioridades(metas), avisos = [], semOpcao = new Set(), vezes = {}, limite = p.minutos * 60 - 300;
  const [comp, iso] = DOSES[p.foco], inic = p.nivel === 'iniciante';
  const treinos = DIVISOES[p.dias].map(([nome, movs], i) => {
    // músculo com meta de aumento: o exercício dele sobe na ordem (depois dos dois primeiros) ou entra no treino
    const l = movs.slice();
    for(const g of prio){ const m = ISO_DE[g], k = l.indexOf(m), tem = l.some(x => MV_GRUPO[x] === g); if(k > 2){ l.splice(k, 1); l.splice(2, 0, m); } else if(k < 0 && tem) l.splice(3, 0, m); }
    const t = { letra: 'ABCDEF'[i], nome, exercicios: [] };
    for(const mv of l){
      const ops = opcoesMov(mv, p, exercicios).filter(e => !t.exercicios.some(x => x.exercicio_id === e.id));
      if(!ops.length){ semOpcao.add(MV_GRUPO[mv]); continue; }
      const nota = (e, k) => k + (vezes[e.id] || 0) * 4 + (atuais.includes(e.id) ? (bloco && e.tipo === 'isolado' ? 6 : -3) : 0);
      const e = ops.map((x, k) => [nota(x, k), k, x]).sort((a, b) => a[0] - b[0] || a[1] - b[1])[0][2]; vezes[e.id] = (vezes[e.id] || 0) + 1;
      const c = e.tipo === 'composto', dose = c ? comp : iso, pesado = p.foco === 'forca' && c && t.exercicios.filter(x => x.composto).length < 2;
      t.exercicios.push({ exercicio_id: e.id, mv, composto: c, series: c && !inic ? 3 : c ? 3 : 2, descanso_s: p.foco === 'forca' && c && !pesado ? 120 : dose[1],
        reps: e.id === 'prancha' ? '30 s' : p.foco === 'forca' && c && !pesado ? '6-8' : inic && c && p.foco === 'forca' ? '5-8' : inic && c && p.foco === 'hipertrofia' ? '8-12' : dose[0] });
      if(pesado && !inic) t.exercicios[t.exercicios.length - 1].series = 4;
    }
    return t;
  });
  const usado = t => t.exercicios.reduce((s, x) => s + segundosDe(x), 0);
  // passou do tempo: sai o último da lista, que é o menos importante
  for(const t of treinos) while(usado(t) > limite && t.exercicios.length > 3) t.exercicios.pop();
  for(const t of treinos) while(usado(t) > limite && t.exercicios.some(x => x.series > 2)) t.exercicios.slice().reverse().find(x => x.series > 2).series--;
  // sobrou tempo: mais uma série para o músculo que está mais longe do alvo da semana
  const grupos = [...new Set(Object.values(MV_GRUPO))], falta = v => grupos.map(g => [g, (v[g] || 0) / alvoSemanal(g, p.nivel, prio)]).filter(x => x[1] < 1).sort((a, b) => a[1] - b[1]);
  for(let n = 0; n < 200; n++){
    let deu = false;
    for(const [g] of falta(volumeSemanal(treinos, exDe))){
      const c = treinos.flatMap(t => t.exercicios.filter(x => exDe(x.exercicio_id).grupo === g && x.series < (inic ? 3 : 4) && usado(t) + 40 + x.descanso_s <= limite).map(x => [usado(t), x])).sort((a, b) => a[1].series - b[1].series || a[0] - b[0])[0];
      if(c){ c[1].series++; deu = true; break; }
    }
    if(!deu) break;
  }
  // ordem de execução: primeiro os compostos; entre os isolados, os do músculo com meta vêm antes
  const peso = x => x.composto ? 0 : prio.includes(MV_GRUPO[x.mv]) ? 1 : x.mv === 'abdomen' ? 3 : 2;
  for(const t of treinos) t.exercicios = t.exercicios.map((x, i) => [peso(x), i, x]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]);
  const v = volumeSemanal(treinos, exDe), abaixo = grupos.filter(g => (v[g] || 0) < alvoSemanal(g, p.nivel, prio) * .8);
  return { treinos, prio, volume: v, abaixo, semOpcao: [...semOpcao], alvo: Object.fromEntries(grupos.map(g => [g, alvoSemanal(g, p.nivel, prio)])) };
}

/* Progressão dupla: todas as séries no topo da faixa na última vez = hora de subir a carga */
function dicaCarga(x, ultimas){
  const f = /^(\d+)\s*-\s*(\d+)$/.exec(x.reps || ''), u = (ultimas || {})[x.exercicio_id]; if(!f || !u || !u.length) return '';
  const cargas = u.map(s => Number(s[1])), c = Math.max(...cargas); if(!c || u.length < x.series || x.carga_kg != null && Number(x.carga_kg) !== c) return '';
  if(u.every((s, i) => cargas[i] === c && s[0] >= +f[2])) return `Na última vez você fez ${f[2]} ou mais em todas as séries com ${fmtNum(c)} kg. Suba um pouco a carga hoje.`;
  return '';
}
if(typeof module !== 'undefined') module.exports = { montarTreino, volumeSemanal, minutosDe, DORES, MV, focoSugerido, dicaCarga };
