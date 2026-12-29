/* Ritmo · Corrida na rua: teste do GPS
   Mede distância e pace pelo GPS do aparelho. O resumo e o trajeto da última corrida ficam só neste aparelho. No fim, o mapa (js/mapa.js) pede ao OpenStreetMap as imagens da região. */
const RUA_PRECISAO = 35;      // metros: leitura pior que isso não entra na conta
const RUA_VEL_MAX = 10;       // m/s (36 km/h): acima disso é salto do GPS
const RUA_JANELA = 15;        // segundos usados no pace de agora
let ruaPlano = null;           // treino do plano personalizado que está aberto (js/planos.js); null = corrida livre
let RU = null;                // teste aberto: { fase: 'inicio'|'sinal'|'corrida'|'fim', ... }

const paceTxt = s => !Number.isFinite(s) || s <= 0 || s >= 3600 ? '--:--' : Math.floor(Math.round(s) / 60) + ':' + String(Math.round(s) % 60).padStart(2, '0');
const tempoRua = s => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + ':' : '') + String(m).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
const kmTxt = m => (Math.floor(m / 10) / 100).toFixed(2).replace('.', ',');
const naTelaInicio = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const telaAcesa = () => !!(wakeLock && !wakeLock.released);

function metrosEntre(a, b){
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 12742000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/* ---------- conta da corrida (sem tela, para poder ser testada) ---------- */
function novaMedida(inicio, ancora){
  const m = { pontos: [], inicio, ancora: ancora || null, metros: 0, kms: [], janela: [], saltos: 0, leituras: 0, usadas: 0, ruins: 0, somaPrec: 0, ultima: inicio, maiorFalha: 0 };
  if(ancora) anotarPonto(m, ancora);
  return m;
}
function medirRua(m, p){            // p = { lat, lon, prec, vel (m/s ou null), t (ms) }
  if(p.t <= m.ultima && m.leituras) return;
  m.leituras++; m.somaPrec += p.prec;
  m.maiorFalha = Math.max(m.maiorFalha, (p.t - m.ultima) / 1000); m.ultima = p.t;
  if(p.prec > RUA_PRECISAO){ m.ruins++; return; }
  m.usadas++;
  if(!m.ancora){ m.ancora = p; anotarPonto(m, p); }
  const d = metrosEntre(m.ancora, p), dt = (p.t - m.ancora.t) / 1000;
  // só soma depois de sair da margem de erro: parado, o ponto do GPS "passeia" e inflaria a distância
  if(d >= Math.max(5, p.prec / 2) && !(p.vel != null && p.vel < .3)){
    if(dt <= 0 || d / dt > RUA_VEL_MAX){ if(++m.saltos % 5 === 0){ m.ancora = p; anotarPonto(m, p, 2); } }   // salto; se insistir, recomeça dali sem somar
    else{
      const antes = m.metros; m.metros += d; anotarPonto(m, p, dt > 20 && d > 40 ? 1 : 0);
      for(let k = Math.floor(antes / 1000) + 1; k * 1000 <= m.metros; k++)
        m.kms.push((m.ancora.t + (k * 1000 - antes) / d * (p.t - m.ancora.t) - m.inicio) / 1000);
      m.ancora = p;
    }
  }
  m.janela.push({ t: p.t, vel: p.vel, metros: m.metros });
  while(m.janela.length && p.t - m.janela[0].t > RUA_JANELA * 1000) m.janela.shift();
}
function paceAgora(m, agora){    // segundos por km
  const j = m.janela.filter(x => agora - x.t <= RUA_JANELA * 1000);
  if(j.length < 3 || agora - j[j.length - 1].t > 8000) return NaN;
  const vs = j.map(x => x.vel).filter(v => v != null);
  const v = vs.length >= j.length / 2 ? vs.reduce((a, b) => a + b, 0) / vs.length
    : (j[j.length - 1].metros - j[0].metros) / ((j[j.length - 1].t - j[0].t) / 1000);
  return v < .6 ? NaN : 1000 / v;
}

/* ---------- GPS ---------- */
function rotuloErroGps(cod){
  return { 1: 'Localização negada', 2: 'O iPhone não conseguiu achar a posição', 3: 'O GPS demorou a responder' }[cod] || 'Este aparelho não oferece localização ao app';
}
/* O Safari responde "negada" tanto por bloqueio guardado quanto por "Não Permitir" na hora. O tempo até a resposta e o texto dele ajudam a separar. */
function htmlNegadoRua(){
  if(RU.erro === 9) return `<section class="card"><b>${rotuloErroGps(9)}</b><span class="small">Abra o Ritmo pelo Safari ou pelo ícone da Tela de Início.</span></section>`;
  const site = esc(location.hostname);
  return `<section class="card"><b>${RU.espera < 1 ? 'O iPhone recusou sem perguntar' : 'Localização negada'}</b>
      <span class="small">${RU.espera < 1 ? 'Deve haver um bloqueio guardado nos Ajustes. Confira estes três lugares:' : 'Se apareceu a pergunta, toque em "Tentar de novo" e escolha "Permitir". Se ela não apareceu, confira estes três lugares:'}</span>
      <ol class="small" style="margin:0;padding-left:20px;display:flex;flex-direction:column;gap:8px">
        <li><b>Safari:</b> Ajustes › Apps › Safari › Localização. Se ${site} aparecer na lista, ponha em "Permitir". Deixe "Outros Sites" em "Perguntar" ou "Permitir".</li>
        <li><b>Sistema:</b> Ajustes › Privacidade e Segurança › Serviços de Localização ligado, com "Sites do Safari" em "Durante o Uso".</li>
        <li><b>Tempo de Uso:</b> se estiver ligado, veja em Conteúdo e Privacidade se os Serviços de Localização estão permitidos.</li></ol>
      <span class="small">Depois feche o Ritmo por completo e abra de novo.</span>
      <span class="small muted">Resposta do iPhone em ${RU.espera.toFixed(1).replace('.', ',')} s: ${esc(RU.motivo || 'sem texto')}</span></section>`;
}
function procurarSinal(){
  pararGps();
  RU = { fase: 'sinal', erro: 0, fix: null, watch: null, pedido: Date.now() };
  if(!('geolocation' in navigator)){ RU.erro = 9; renderRua(); return; }
  const meu = RU;
  (telaAcesa() ? Promise.resolve() : pedirWakeLock()).then(() => { if(RU === meu) renderRua(); else if(!RU) soltarTela(); });
  RU.watch = navigator.geolocation.watchPosition(pos => { if(RU === meu) aoReceberGps(pos); }, e => {
    if(RU !== meu) return;
    RU.erro = e.code; RU.motivo = e.message || ''; RU.espera = (Date.now() - RU.pedido) / 1000;
    if(e.code === 1){ navigator.geolocation.clearWatch(RU.watch); RU.watch = null; }
    renderRua();
  }, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
  renderRua();
}
function aoReceberGps(pos){
  const c = pos.coords, agora = Date.now();
  const t = Math.abs(pos.timestamp - agora) < 60000 ? pos.timestamp : agora;
  const p = { lat: c.latitude, lon: c.longitude, prec: c.accuracy, vel: c.speed != null && c.speed >= 0 ? c.speed : null, t };
  RU.fix = p; RU.erro = 0;
  if(RU.fase === 'corrida'){ const antes = { m: RU.m.metros, t: RU.m.ancora ? RU.m.ancora.t : RU.m.inicio }; medirRua(RU.m, p); guiarRua(antes); pintarCorrida(); } else renderRua();
}
function pararGps(){
  if(!RU) return;
  if(RU.watch != null) navigator.geolocation.clearWatch(RU.watch);
  clearInterval(RU.relogio); clearTimeout(RU.segura);
  RU.watch = null;
}
function soltarTela(){
  if(!run && !store.get('musc_sessao', null)) try{ wakeLock && wakeLock.release(); }catch(e){}
}
function aoSairDaRua(){ pararGps(); soltarTela(); RU = null; ruaPlano = null; }

/* ---------- corrida ---------- */
function comecarRua(){
  const agora = Date.now(), f = RU.fix;
  if(!f || f.prec > RUA_PRECISAO) return;
  RU.fase = 'corrida'; RU.m = novaMedida(agora, agora - f.t < 5000 ? { ...f, t: agora } : null);
  RU.guia = ruaPlano ? { blocos: ruaPlano.blocos, i: 0, iniM: 0, iniT: agora, marcas: [], kms: 0 } : null; desbloquearAudio();
  avisarInicio('aerobico', 'rua-' + agora, ruaPlano ? 'Corrida na rua · ' + ruaPlano.nome : 'Corrida na rua', agora);
  RU.fora = 0; RU.foraDesde = null; RU.saidas = 0; RU.apagou = !telaAcesa(); RU.salvo = agora;
  RU.relogio = setInterval(() => {
    if(!telaAcesa() && document.visibilityState === 'visible') RU.apagou = true;
    if(Date.now() - RU.salvo > 10000){ RU.salvo = Date.now(); store.set('rua_ultimo', resumoRua(true)); }
    guiarRua(null); pintarCorrida();
  }, 1000);
  renderRua();
}
function resumoRua(parcial){
  const m = RU.m, s = (Date.now() - m.inicio) / 1000;
  return { em: m.inicio, s, metros: m.metros, pontos: m.pontos, kms: m.kms, leituras: m.leituras, usadas: m.usadas, ruins: m.ruins, saltos: m.saltos,
    prec: m.leituras ? m.somaPrec / m.leituras : null, falha: Math.max(m.maiorFalha, (Date.now() - m.ultima) / 1000),
    fora: RU.fora + (RU.foraDesde ? (Date.now() - RU.foraDesde) / 1000 : 0), saidas: RU.saidas, acesa: !RU.apagou, instalado: naTelaInicio(), parcial, ...(ruaPlano ? { plano: ruaPlano.id, marcas: RU.guia.marcas } : {}) };
}
function terminarRua(){
  const r = resumoRua(false);
  pararGps(); soltarTela(); store.set('rua_ultimo', r);
  RU = { fase: 'fim', r }; if(r.plano && r.s >= 60) registrarRua(); else renderRua(); scrollTo(0, 0);
}
/* ---------- corrida de um plano: blocos com distância (ou tempo) e ritmo alvo ---------- */
function avancarGuia(g, m, antes, agora){          // devolve true se mudou de bloco
  const i = g.i;
  while(g.i < g.blocos.length){
    const b = g.blocos[g.i]; let t, met;
    if(b.m){ met = g.iniM + b.m; if(m.metros < met) break; t = antes && m.metros > antes.m ? antes.t + (met - antes.m) / (m.metros - antes.m) * (m.ancora.t - antes.t) : agora; }
    else{ t = g.iniT + b.s * 1000; if(agora < t) break; met = m.metros; }
    t = Math.max(t, g.iniT); g.marcas.push({ s: (t - g.iniT) / 1000, m: met - g.iniM }); g.iniM = met; g.iniT = t; g.i++;
  }
  return g.i > i;
}
const falaPace = s => { s = Math.round(s); return `${Math.floor(s / 60)} e ${String(s % 60).padStart(2, '0')}`; };
const medidaBloco = b => b.m ? kmP(b.m / 1000) + ' km' : minP(b.s);
function guiarRua(antes){
  const g = RU.guia, m = RU.m; if(!g) return;
  const mudou = avancarGuia(g, m, antes, Date.now()), b = g.blocos[g.i];
  if(mudou){ bip(880, .3); falar(b ? `Agora, ${b.nome}: ${medidaBloco(b).replace('km', 'quilômetros')}${b.pace ? `, ritmo de ${falaPace(b.pace[0])} a ${falaPace(b.pace[1])}` : ''}.` : `Treino do plano cumprido em ${tempoRua(g.marcas.reduce((a, x) => a + x.s, 0))}. Segure o botão para terminar.`); }
  else if(m.kms.length > g.kms) falar(`Quilômetro ${m.kms.length}, em ${falaPace(m.kms[m.kms.length - 1] - (m.kms[m.kms.length - 2] || 0))}.`);
  g.kms = m.kms.length;
}
function pintarAlvo(){
  const g = RU.guia, el = document.getElementById('ru-alvo'); el.classList.toggle('on', !!g); if(!g) return;
  const b = g.blocos[g.i], p = paceAgora(RU.m, Date.now());
  if(!b){ el.innerHTML = `<div><b>Treino cumprido</b><b>${tempoRua(g.marcas.reduce((a, x) => a + x.s, 0))}</b></div>`; return; }
  const falta = b.m ? kmTxt(g.iniM + b.m - RU.m.metros + 9.99) + ' km' : tempoRua(b.s - (Date.now() - g.iniT) / 1000 + .99);
  const s = !b.pace || !Number.isFinite(p) ? null : p > b.pace[1] + 5 ? ['Acelere', '#E3A21A'] : p < b.pace[0] - 5 ? ['Segure', '#7FB8E0'] : ['No ritmo', '#5CC4B7'];
  el.innerHTML = `<div><span>${esc(b.nome)}${g.blocos.length > 1 ? ` · ${g.i + 1} de ${g.blocos.length}` : ''}</span><span>faltam ${falta}</span></div><div><b>Alvo ${paceFaixa(b.pace)}</b>${s ? `<span class="chip-esf" style="background:${s[1]}">${s[0]}</span>` : ''}</div>`;
}
/* cumprido: todos os blocos, com 2% de folga para a imprecisão do GPS */
const cumpriuRua = (t, r) => (r.marcas || []).length >= t.blocos.length || (t.blocos.every(b => b.m) && r.metros >= totalRua(t) * 980);
function registrarRua(){
  const r = RU.r, t = treinoPlano(r.plano); if(!t || r.registrado) return;
  const todos = r.marcas.length >= t.blocos.length, km = Math.round(r.metros / 10) / 100;
  const corrida = anotarCorrida({ treino_id: null, fim: new Date(r.em + r.s * 1000).toISOString(), tempo_s: Math.round(r.s), km, completo: cumpriuRua(t, r) });
  // no plano vale o tempo até a distância do treino; o que correu depois só conta no gasto
  const s = todos ? r.marcas.reduce((a, x) => a + x.s, 0) : r.s, m = todos ? r.marcas.reduce((a, x) => a + x.m, 0) : r.metros;
  marcarFeito(t, { em: new Date(r.em).toISOString(), s: Math.round(s), km: Math.round(m / 10) / 100, completo: cumpriuRua(t, r), corrida });
  RU.r = { ...r, registrado: true }; store.set('rua_ultimo', RU.r); renderRua();
}
function voltarRua(){ if(ruaPlano){ planoSemana = null; go('plano'); } else irAba('home'); }
function htmlTreinoRua(t){
  const seg = i => t.blocos.reduce((a, b) => a + (b.s || (b.pace ? b.m / 1000 * b.pace[i] : NaN)), 0), a = seg(0), b = seg(1), km = totalRua(t);
  return `<p class="muted" style="margin:0;font-size:14px">${ondeTreino(t)}</p><section class="card"><div class="ru-tres" style="grid-template-columns:auto 1fr;gap:20px">${km ? `<div><b>${kmP(km)}</b><span>km</span></div>` : ''}${a ? `<div><b>${a === b ? tempoRua(a) : `${tempoRua(a)} a ${tempoRua(b)}`}</b><span>tempo previsto</span></div>` : ''}</div>
    <ol class="ru-blocos">${t.blocos.map(x => `<li><b>${esc(x.nome)}</b><span class="cond">${paceFaixa(x.pace)}</span><small>${medidaBloco(x)}${x.nota ? ' · ' + esc(x.nota) : ''}</small><small>${x.pace ? 'min/km' : ''}</small></li>`).join('')}</ol></section>`;
}
function htmlFimRua(r, t){
  const f = feitoDe(t), todos = r.marcas.length >= t.blocos.length;
  return `<section class="card" style="border:2px solid ${cumpriuRua(t, r) ? '#2E9C8F' : 'var(--line)'}"><b>${cumpriuRua(t, r) ? 'Treino cumprido' : 'Treino incompleto'}</b><span class="small">${esc(t.nome)}</span>
    ${todos ? linhaRua('Tempo até ' + kmP(r.marcas.reduce((a, x) => a + x.m, 0) / 1000) + ' km', tempoRua(r.marcas.reduce((a, x) => a + x.s, 0))) : ''}
    ${t.blocos.map((b, i) => { const x = r.marcas[i], p = x && x.m >= 50 ? x.s / x.m * 1000 : NaN; return linhaRua(`${esc(b.nome)}, alvo ${paceFaixa(b.pace)}`, x ? paceTxt(p) : 'não terminou', x ? !b.pace || p <= b.pace[1] + 1 : false); }).join('')}
    ${r.registrado ? (f && !f.completo ? '<button class="btn escuro" onclick="considerarFeito()">Considerar feito</button>' : '<span class="small muted">Marcado no plano e no gasto do dia.</span>') : r.s >= 60 ? '<button class="btn escuro" onclick="registrarRua()">Guardar no plano</button>' : '<span class="small muted">Menos de 1 minuto: não entra no plano.</span>'}</section>`;
}
/* Segurar para terminar: um toque sem querer, com o celular na mão, não faz nada */
function segurarRua(on){
  if(!RU || RU.fase !== 'corrida') return;
  clearTimeout(RU.segura);
  document.getElementById('ru-segurar').classList.toggle('on', on);
  if(on) RU.segura = setTimeout(() => { segurarRua(false); document.getElementById('ru-confirma').style.display = 'flex'; }, 1500);
}
document.addEventListener('visibilitychange', () => {
  if(!RU || !['sinal', 'corrida'].includes(RU.fase)) return;
  if(document.visibilityState === 'hidden'){ if(RU.fase === 'corrida'){ RU.foraDesde = Date.now(); RU.saidas++; store.set('rua_ultimo', resumoRua(true)); } return; }
  if(RU.foraDesde){ RU.fora += (Date.now() - RU.foraDesde) / 1000; RU.foraDesde = null; }
  if(!telaAcesa()) pedirWakeLock();
});

/* ---------- telas ---------- */
const linhaRua = (rot, val, bom) => `<div class="ru-linha"><span>${rot}</span><b class="${bom === true ? 'ok' : bom === false ? 'err' : ''}">${val}</b></div>`;
function renderRua(){
  const el = document.getElementById('ru-corpo'), pe = document.getElementById('ru-pe');
  if(!RU) RU = { fase: 'inicio' };
  document.getElementById('ru-titulo').textContent = ruaPlano ? ruaPlano.nome : 'Corrida na rua';
  document.getElementById('ru-corrida').style.display = RU.fase === 'corrida' ? 'flex' : 'none';
  if(RU.fase === 'corrida'){ document.getElementById('ru-confirma').style.display = 'none'; pintarCorrida(); return; }
  if(RU.fase === 'inicio'){
    const u = store.get('rua_ultimo', null);
    if(ruaPlano){
      el.innerHTML = `${htmlTreinoRua(ruaPlano)}${u && u.parcial && u.plano === ruaPlano.id && !u.registrado ? `<button class="lista-link" style="border:2px solid var(--ink)" onclick="RU={fase:'fim',r:store.get('rua_ultimo')};renderRua()"><span><b>Corrida interrompida</b><small class="muted">O app fechou antes do fim: ${kmTxt(u.metros)} km em ${tempoRua(u.s)}. Toque para ver e guardar.</small></span><span aria-hidden="true" style="flex:none">›</span></button>` : ''}
        ${htmlRegistro(ruaPlano)}<p class="small muted" style="margin:0">Corra com o Ritmo aberto. Se você bloquear o celular ou abrir outro app, o GPS para até você voltar. No fim aparece o mapa do trajeto.</p>`;
      pe.innerHTML = '<button class="btn-main" onclick="procurarSinal()">Ligar GPS</button>'; return;
    }
    el.innerHTML = `<section class="card"><b>Primeiro, um teste curto</b>
        <span class="small">Vá para um lugar aberto, toque em "Ligar GPS" e permita a localização. Depois corra ou caminhe por uns 10 minutos com o Ritmo aberto.</span>
        <span class="small">O Ritmo mantém a tela acesa. Se você bloquear o celular ou abrir outro app, o GPS para até você voltar.</span>
        <span class="small muted">No fim aparece o mapa do trajeto, que fica guardado só neste aparelho até a próxima corrida. Esta corrida ainda não entra no gasto do dia.</span></section>
      ${naTelaInicio() ? '' : '<section class="card"><b>Você está no navegador</b><span class="small">Para o teste valer, abra o Ritmo pelo ícone da Tela de Início.</span></section>'}
      ${u ? `<button class="lista-link" onclick="RU={fase:'fim',r:store.get('rua_ultimo')};renderRua()"><span><b>Última corrida</b><small class="muted">${kmTxt(u.metros)} km em ${tempoRua(u.s)}</small></span><span aria-hidden="true" style="flex:none">›</span></button>` : ''}`;
    pe.innerHTML = '<button class="btn-main" onclick="procurarSinal()">Ligar GPS</button>';
    return;
  }
  if(RU.fase === 'sinal'){
    const f = RU.fix, bom = !!f && f.prec <= RUA_PRECISAO, negado = RU.erro === 1 || RU.erro === 9;
    const ajuda = negado ? htmlNegadoRua()
      : f && f.prec > 500 ? '<section class="card"><b>Localização aproximada</b><span class="small">A posição está muito imprecisa. Em Ajustes › Privacidade e Segurança › Serviços de Localização › Sites do Safari, ligue "Localização Precisa".</span></section>'
      : RU.erro && !f ? `<section class="card"><b>${rotuloErroGps(RU.erro)}</b><span class="small">Vá para um lugar aberto, longe de prédios. O Ritmo continua tentando.</span></section>` : '';
    el.innerHTML = `<section class="card">
        ${linhaRua('Localização', f ? 'Permitida' : negado ? 'Negada' : 'Aguardando', f ? true : negado ? false : null)}
        ${linhaRua('Sinal do GPS', f ? (bom ? 'Bom' : 'Fraco') + ', erro de ' + Math.round(f.prec) + ' m' : 'Procurando', f ? bom : null)}
        ${linhaRua('Tela sempre acesa', telaAcesa() ? 'Ligada' : 'Não ligou', telaAcesa())}
        ${linhaRua('Aberto pela Tela de Início', naTelaInicio() ? 'Sim' : 'Não', naTelaInicio())}</section>${ajuda}
      ${telaAcesa() ? '' : '<p class="small muted" style="margin:0">Sem a tela sempre acesa, o celular pode bloquear sozinho. Durante o teste, ponha Ajustes › Tela e Brilho › Bloqueio Automático em "Nunca".</p>'}`;
    pe.innerHTML = negado ? '<button class="btn-main" onclick="procurarSinal()">Tentar de novo</button>'
      : `<button class="btn-main" onclick="comecarRua()" ${bom ? '' : 'disabled style="opacity:.5"'}>${bom ? 'Começar' : 'Esperando o sinal'}</button>`;
    return;
  }
  const r = RU.r, tp = r.plano ? treinoPlano(r.plano) : null, ant = i => r.kms[i] - (i ? r.kms[i - 1] : 0);
  el.innerHTML = `${r.parcial ? '<p class="small muted" style="margin:0">O app fechou antes do fim. Estes são os últimos dados guardados.</p>' : ''}${tp ? htmlFimRua(r, tp) : ''}
    <section class="card"><div class="ru-tres">
      <div><b>${kmTxt(r.metros)}</b><span>km</span></div><div><b>${tempoRua(r.s)}</b><span>tempo</span></div><div><b>${paceTxt(r.metros >= 50 ? r.s / r.metros * 1000 : NaN)}</b><span>pace médio /km</span></div></div></section>
    ${htmlMapa(r)}
    ${r.kms.length ? `<section class="card"><b>Pace por km</b>${r.kms.map((k, i) => linhaRua('Km ' + (i + 1), paceTxt(ant(i)))).join('')}</section>` : ''}
    <section class="card"><b>Como o GPS se saiu</b>
      ${linhaRua('Leituras usadas', r.usadas + ' de ' + r.leituras, r.leituras > 0 && r.usadas / r.leituras > .8)}
      ${linhaRua('Erro médio', r.prec == null ? 'sem dados' : Math.round(r.prec) + ' m', r.prec != null && r.prec <= 15)}
      ${linhaRua('Maior tempo sem sinal', Math.round(r.falha) + ' s', r.falha <= 10)}
      ${linhaRua('Fora do app', r.saidas ? Math.round(r.fora) + ' s' : 'Nenhuma vez', !r.saidas)}
      ${linhaRua('Tela sempre acesa', r.acesa ? 'Sim' : 'Falhou', r.acesa)}</section>
    <p class="small muted" style="margin:0">Copie o resultado e cole na conversa com o Claude, junto com a distância real, se souber.</p>`;
  pe.innerHTML = tp && ruaPlano ? '<button class="btn" style="display:block;width:calc(100% - 40px);margin:0 20px" onclick="copiarRua()">Copiar resultado do GPS</button><button class="btn-main" onclick="voltarRua()">Concluir</button>' : '<button class="btn-main" onclick="copiarRua()">Copiar resultado</button>';
}
function pintarCorrida(){
  if(!RU || RU.fase !== 'corrida') return;
  const m = RU.m, agora = Date.now(), s = (agora - m.inicio) / 1000, semSinal = agora - m.ultima > 8000;
  pintarAlvo();
  const por = (id, v) => { document.getElementById(id).textContent = v; };
  por('ru-pace', paceTxt(paceAgora(m, agora)));
  por('ru-km', kmTxt(m.metros)); por('ru-tempo', tempoRua(s));
  por('ru-medio', paceTxt(m.metros >= 50 ? s / m.metros * 1000 : NaN));
  por('ru-sinal', semSinal ? 'Sem sinal do GPS' : RU.fix && RU.fix.prec > RUA_PRECISAO ? 'Sinal fraco, erro de ' + Math.round(RU.fix.prec) + ' m' : 'GPS bom');
  document.getElementById('ru-sinal').style.color = semSinal ? '#F2B84B' : '#C9CCD3';
}
function textoRua(r){
  return ['Teste de GPS do Ritmo', new Date(r.em).toLocaleString('pt-BR'),
    `Distância ${kmTxt(r.metros)} km, tempo ${tempoRua(r.s)}, pace médio ${paceTxt(r.metros >= 50 ? r.s / r.metros * 1000 : NaN)}/km`,
    `Leituras usadas ${r.usadas} de ${r.leituras} (${r.ruins} imprecisas, ${r.saltos} saltos), erro médio ${r.prec == null ? '-' : Math.round(r.prec)} m`,
    `Maior tempo sem sinal ${Math.round(r.falha)} s, fora do app ${r.saidas} vez(es), ${Math.round(r.fora)} s`,
    `Tela sempre acesa: ${r.acesa ? 'sim' : 'falhou'}. Tela de Início: ${r.instalado ? 'sim' : 'não'}${r.parcial ? '. Interrompido' : ''}`].join('\n');
}
async function copiarRua(){
  const txt = textoRua(RU.r);
  try{ await navigator.clipboard.writeText(txt); toast('Resultado copiado.'); }
  catch(e){ prompt('Copie o texto:', txt.replace(/\n/g, ' | ')); }
}
