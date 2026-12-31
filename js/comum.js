/* Ritmo · Base: armazenamento, constantes, navegação, n8n e utilidades */
/* ---------- armazenamento (com fallback em memória) ---------- */
/* Quem está usando este aparelho. Cada pessoa tem a sua gaveta; a do dono é a que o app sempre usou, sem prefixo. */
let CONTA = null; try{ CONTA = JSON.parse(localStorage.getItem('ritmo_conta')); }catch(e){}
const prefixoDe = codigo => codigo && codigo !== 'eu' ? codigo + ':' : '';
const PREFIXO = prefixoDe(CONTA && CONTA.codigo), DE_TODOS = ['n8n_base', 'sp_client', 'ritmo_conta'];
const mem = {}, gaveta = k => DE_TODOS.includes(k) ? k : PREFIXO + k;
const store = {
  get(k, d){ try{ const v = localStorage.getItem(gaveta(k)); return v==null ? (k in mem ? mem[k] : d) : JSON.parse(v); }catch(e){ return k in mem ? mem[k] : d; } },
  set(k, v){ mem[k] = v; try{ localStorage.setItem(gaveta(k), JSON.stringify(v)); }catch(e){} },
  del(k){ delete mem[k]; try{ localStorage.removeItem(gaveta(k)); }catch(e){} }
};

/* Classes de esforço (o nome NIVEIS ficou por compatibilidade com o resto do código) */
const NIVEIS = { facil:'Fácil', moderado:'Moderado', moderado_alto:'Moderado Alto', forte:'Forte', maximo:'Máximo' };
const ORDEM_ESF = ['facil','moderado','moderado_alto','forte','maximo'];
/* Músicas: três ritmos. Moderado Alto, Forte e Máximo tocam o mesmo grupo (rápidas). */
const GRUPOS = ['facil','moderado','maximo'];
const NOME_GRUPO = { facil:'Fácil', moderado:'Moderado', maximo:'Rápida' };
const grupo = e => ({ moderado_alto:'maximo', forte:'maximo' })[e] || e;
const ALTURA = { facil:36, moderado:52, moderado_alto:68, forte:84, maximo:100 };
document.documentElement.style.setProperty('--ma', '#ffc107');
document.documentElement.style.setProperty('--fo', '#f28c28');

/* Velocidade de cada etapa: um número em km/h (a maior do intervalo). */
function velMax(v){
  if(typeof v === 'number') return v;
  const nums = String(v || '').replace(/,/g, '.').match(/\d+(\.\d+)?/g);
  return nums ? Math.max(...nums.map(Number)) : 0;
}
const fmtNum = (n, casas=1) => (Number.isInteger(n) ? String(n) : n.toFixed(casas)).replace('.', ',');
const fmtVel = v => fmtNum(velMax(v)) + ' km/h';
const falaVel = v => fmtNum(velMax(v)) + ' quilômetros por hora';
let atual = null, editando = null;   // atual = treino escolhido (id do catálogo)
let durSel = store.get('dur_sel', 15);   // duração escolhida (10, 15 ou 25)
let nivelSel = store.get('nivel_sel', null);
let som = store.get('som', true);          // bipes
let voltarDe = 'home';                     // de onde se abriu a lista de músicas
/* preenchimento (fundo) de cada esforço: barras, faixa do treino, etiquetas */
const FILL = { facil:'#4A90C2', moderado:'#2E9C8F', moderado_alto:'#E3A21A', forte:'#EE7A2B', maximo:'#D63A22' };
const ICO_SOM_ON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5L6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 010 7M19 5a10 10 0 010 14"/></svg>';
const ICO_SOM_OFF = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5L6 9H2v6h4l5 4z"/><path d="M22 9l-6 6M16 9l6 6"/></svg>';
const ICO_PAUSA = '<svg width="26" height="26" viewBox="0 0 24 24" fill="#fff" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1.5"/><rect x="14" y="4" width="4" height="16" rx="1.5"/></svg>';
const ICO_PLAY = '<svg width="28" height="28" viewBox="0 0 24 24" fill="#fff" aria-hidden="true"><path d="M7 4l13 8-13 8z"/></svg>';
/* texto escuro ou claro, conforme o fundo (cores de nível vêm do banco) */
function corTexto(hex){
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex||'')); if(!m) return 'var(--ink)';
  const [r,g,b] = [0,2,4].map(i => { const c = parseInt(m[1].substr(i,2),16)/255; return c <= .03928 ? c/12.92 : ((c+.055)/1.055)**2.4; });
  const L = .2126*r + .7152*g + .0722*b;
  return (L + .05) / (0.011 + .05) >= (1.05) / (L + .05) ? 'var(--ink)' : '#FFFFFF';
}
/* gráfico em degraus: largura = duração, altura = velocidade */
function barrasPerfil(segs, opac){
  const max = Math.max(...segs.map(x => velMax(x.vel) || 0), 1);
  return segs.map((x,i) => `<i data-i="${i}" style="flex:${x.dur} 1 0;height:${Math.max(8, Math.round((velMax(x.vel)||0)/max*100))}%;background:${FILL[x.nivel]};opacity:${opac ? opac(i) : 1}"></i>`).join('');
}

/* ---------- navegação ---------- */
function go(s){
  const antes = document.querySelector('.screen.on');
  if(s==='musicas' && antes && antes.id !== 's-musica' && antes.id !== 's-musicas') voltarDe = antes.id.slice(2);
  if(antes && antes.id === 's-leitor' && s !== 'leitor') aoSairDoLeitor();
  if(antes && antes.id === 's-rua' && s !== 'rua') aoSairDaRua();
  document.querySelectorAll('.screen').forEach(e=>e.classList.remove('on'));
  document.getElementById('s-'+s).classList.add('on');
  window.scrollTo(0,0);
  if(s==='home') renderHome();
  if(s==='hit') renderHit();
  if(s==='params') renderParams();
  if(s==='config') renderConfig();
  if(s==='musicas') renderMusicas();
  if(s==='musc') renderMusc();
  if(s==='leitura') renderLeitura();
  if(s==='nutricao') renderNutricao();
  if(s==='nref') renderRefeicao();
  if(s==='ndia') renderDia();
  if(s==='ncomer') renderComer();
  if(s==='ntabela'){ document.getElementById('nb-busca').value = ''; renderTabela(); }
  if(s==='nrev') renderRevisao();
  if(s==='nconfig') renderNConfig();
  if(s==='corpo') renderCorpo();
  if(s==='cmet') renderMedidaC();
  if(s==='crev') renderRevC();
  if(s==='ccomp') renderComposicao();
  if(s==='cobj') renderObjetivos();
  if(s==='cmontar') renderMontar();
  if(s==='cplano') renderPlano();
  if(s==='mcasa') renderCasa();
  if(s==='cdist') renderDist();
  if(s==='rua') renderRua();
  if(s==='escada') renderEscada();
  if(s==='plano') renderPlanoTreinos();
  if(s==='planos') renderPlanos();
  if(s==='pgerar') renderGerar();
  if(s==='pgver') renderGerado();
  pintarFaixa();
}


/* Valores padrão embutidos na página: valem em qualquer aparelho, sem precisar preencher.
   O que for digitado na configuração tem prioridade sobre eles. */
const N8N_PADRAO = 'https://n8n.c2m2.tech/webhook';
const CLIENT_ID_PADRAO = '0e5338340a0d4a8cbd958f7a7d63a98b';
const clientId = () => (store.get('sp_client', '') || '').trim() || CLIENT_ID_PADRAO;
function n8nUrl(p){
  const base = (store.get('n8n_base', '') || '').trim() || N8N_PADRAO;
  return base.replace(/\/$/, '') + '/' + p;
}
class SemConexao extends Error {}
async function n8n(p, opts={}){
  const chave = opts.chave || (store.get('n8n_chave', '') || '').trim();
  if(!chave && !opts.semEntrada) throw new SemConexao('entre com o seu usuário e a sua senha');
  // text/plain evita a pré-verificação de CORS (OPTIONS); o n8n lê o JSON do corpo
  const headers = opts.body ? { 'Content-Type':'text/plain;charset=UTF-8' } : {};
  let url = n8nUrl(p), body = opts.body;
  // a chave vai no corpo dos POST e na URL dos GET (cabeçalho próprio exigiria pré-verificação de CORS)
  if(body){ const o = JSON.parse(body); o.chave = chave; body = JSON.stringify(o); }
  else url += (url.includes('?') ? '&' : '?') + 'chave=' + encodeURIComponent(chave);
  const ctl = new AbortController(), limite = setTimeout(() => ctl.abort(), opts.timeout || 15000);
  let r;
  try{ r = await fetch(url, { method: opts.method, body, headers, signal: ctl.signal }); }
  catch(e){
    const msg = navigator.onLine === false ? 'sem internet no momento'
      : 'sem resposta válida do n8n em ' + url.split('?')[0] + '. Veja se o endereço abre no Safari do celular e se o fluxo está ativo; em Executions do n8n aparece o erro, se houver.';
    if(!opts.semEntrada) dispatchEvent(new Event('ritmo-falhou'));       // pode ser a entrada que terminou: js/conta.js confere
    throw new SemConexao(msg);
  }finally{ clearTimeout(limite); }
  const txt = await r.text(); let j = null; try{ j = txt ? JSON.parse(txt) : null; }catch(e){}
  const erro = r.ok ? '' : (j && (j.erro || j.message)) || ('n8n respondeu HTTP ' + r.status);
  if(!opts.semEntrada && /Entre de novo no app/.test(erro)){ dispatchEvent(new Event('ritmo-falhou')); throw new SemConexao('entre de novo com o seu usuário e a sua senha'); }   // conta como sem conexão: a gravação espera na fila
  if(r.status >= 500 && !opts.semEntrada && !await entradaVale()) throw new SemConexao('entre de novo com o seu usuário e a sua senha');   // musculação e esteira não dizem o motivo: sem isto, a fila descartaria o registro
  if(erro) throw new Error(erro);
  return j;
}

/* ---------- fila de gravações (modo offline) ----------
   Gravações feitas sem conexão ficam guardadas no aparelho, na ordem em que
   foram feitas, e são enviadas ao n8n assim que a conexão voltar. */
const fila = () => store.get('fila_n8n', []) || [];
function contarFila(){
  const n = fila().length;
  document.querySelectorAll('[data-fila]').forEach(el => {
    el.textContent = n ? (n === 1 ? '1 alteração guardada no aparelho, aguardando conexão' : n + ' alterações guardadas no aparelho, aguardando conexão') : '';
    el.style.display = n ? '' : 'none';
  });
}
/* Grava pelo n8n; sem conexão, guarda na fila e devolve { naFila: true } */
async function gravar(p, dados){
  if(fila().length){ enfileirar(p, dados); enviarFila(); return { naFila: true }; } // mantém a ordem
  try{ return await n8n(p, { method:'POST', body:JSON.stringify(dados) }); }
  catch(e){ if(e instanceof SemConexao){ enfileirar(p, dados); return { naFila: true }; } throw e; }
}
function enfileirar(p, dados){
  const f = fila(); f.push({ p, dados, em: Date.now() }); store.set('fila_n8n', f); contarFila();
}
let enviandoFila = false;
async function enviarFila(){
  if(enviandoFila || !fila().length) return;
  enviandoFila = true;
  let enviados = 0, recusados = 0;
  try{
    while(fila().length){
      const item = fila()[0];
      try{ enviados++; await n8n(item.p, { method:'POST', body:JSON.stringify(item.dados) }); }
      catch(e){
        if(e instanceof SemConexao){ enviados--; break; }            // ainda sem conexão: tenta de novo depois
        recusados++; console.warn('Gravação recusada pelo n8n', item, e.message); // erro do servidor: não adianta repetir
      }
      store.set('fila_n8n', fila().slice(1));
    }
  }finally{ enviandoFila = false; contarFila(); }
  const ok = enviados - recusados;
  if(recusados) toast(`${ok} alteração(ões) guardada(s) enviadas ao banco; ${recusados} recusada(s) pelo n8n (veja em Executions).`, 6000);
  else if(enviados && !fila().length) toast(enviados === 1 ? 'A alteração guardada foi enviada ao banco.' : enviados + ' alterações guardadas foram enviadas ao banco.');
}
addEventListener('online', enviarFila);
document.addEventListener('visibilitychange', () => { if(document.visibilityState === 'visible') enviarFila(); });
const MSG_FILA = 'Sem conexão: guardado no aparelho. Vai para o banco quando a internet voltar.';

function toast(msg, ms=3500){ const t=document.getElementById('toast'); t.textContent=msg; t.style.display='block'; clearTimeout(t._h); t._h=setTimeout(()=>t.style.display='none', ms); }
const mmss = s => { s=Math.max(0,Math.ceil(s)); return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0'); };
const minLabel = s => { const m=s/60; return (Number.isInteger(m)? m : m.toFixed(1).replace('.',','))+"'"; };
const esc = s => String(s).replace(/[&<>"]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
