/* Ritmo · Aviso pelo WhatsApp quando um treino começa. O número e a mensagem ficam no banco; quem envia é o n8n, pela uazapi. */
const ZAP_PADRAO = 'Comecei o treino agora, às {hora}: {treino}.';
const ZAP_VALE = 10 * 60000;            // sem internet, tenta de novo só por 10 minutos: avisar muito depois confundiria quem recebe
const zapCfg = () => store.get('zap_cfg', null);

async function carregarZap(){
  if(!store.get('n8n_chave', '')) return;
  const c = await n8n('zap-config'); if(c && c.ok) store.set('zap_cfg', c);
}

/* ---------- início do treino ----------
   Chamada quando o treino começa de verdade. O id é o do treino: recarregar o app no meio dele não avisa outra vez. */
function avisarInicio(tipo, id, treino, em){
  const vistos = store.get('zap_vistos', {}) || {}; if(vistos[tipo] === id) return;
  store.set('zap_vistos', { ...vistos, [tipo]: id });
  const c = zapCfg(); if(!c || !c.numero || !c[tipo] || Date.now() - em > ZAP_VALE) return;
  store.set('zap_pend', [...(store.get('zap_pend', []) || []), { id, tipo, treino, em }]);
  enviarZap();
}
/* Fila própria: se o fluxo do WhatsApp estiver fora do ar, as gravações dos treinos não ficam presas atrás dele. */
let enviandoZap = false;
async function enviarZap(){
  if(enviandoZap) return;
  enviandoZap = true;
  try{
    for(let p; (p = (store.get('zap_pend', []) || [])[0]); ){
      const tirar = () => store.set('zap_pend', (store.get('zap_pend', []) || []).filter(x => x.id !== p.id));
      if(Date.now() - p.em > ZAP_VALE){ tirar(); toast('O aviso de WhatsApp não saiu: faltou conexão no começo do treino.', 5000); continue; }
      try{
        const r = await n8n('zap-enviar', { method: 'POST', body: JSON.stringify(p), timeout: 30000 });
        tirar();
        if(r && r.enviado) toast('Aviso de treino enviado pelo WhatsApp.');
        else if(r && r.erro) toast('O aviso de WhatsApp não saiu: ' + r.erro, 7000);
      }catch(e){
        if(e instanceof SemConexao) break;      // tenta de novo quando a conexão voltar
        tirar(); toast('O aviso de WhatsApp não saiu: ' + e.message, 7000);
      }
    }
  }finally{ enviandoZap = false; }
}
addEventListener('online', enviarZap);
document.addEventListener('visibilitychange', () => { if(document.visibilityState === 'visible') enviarZap(); });
setInterval(() => { if((store.get('zap_pend', []) || []).length) enviarZap(); }, 60000);

/* ---------- configurações ---------- */
const zEl = id => document.getElementById('z-' + id);
const numeroBonito = n => { const m = /^55(\d\d)(\d{4,5})(\d{4})$/.exec(n || ''); return m ? `(${m[1]}) ${m[2]}-${m[3]}` : n ? '+' + n : ''; };
function previaZap(){
  const t = zEl('msg').value.trim() || ZAP_PADRAO, soMusc = zEl('musc').checked && !zEl('aero').checked;
  const hora = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
  zEl('previa').textContent = t.replaceAll('{hora}', hora).replaceAll('{tipo}', soMusc ? 'musculação' : 'aeróbico').replaceAll('{treino}', soMusc ? 'Treino A · Peito e tríceps' : 'Corrida na rua');
}
function pintarZap(){
  const c = zapCfg() || {}, on = !!(c.numero && (c.aerobico || c.musculacao));
  zEl('est').textContent = on ? 'Ligado' : 'Desligado'; zEl('est').classList.toggle('on', on);
  zEl('num').value = numeroBonito(c.numero); zEl('msg').value = c.mensagem || ZAP_PADRAO;
  zEl('aero').checked = !!c.aerobico; zEl('musc').checked = !!c.musculacao;
  const u = c.ultimo;
  zEl('ultimo').innerHTML = !u ? '' : `Último envio: ${new Date(u.em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}, ${esc(u.tipo === 'teste' ? 'teste' : u.treino || '')}. ` +
    (u.situacao === 'falhou' ? `<span class="err">Não saiu: ${esc(u.erro || '')}</span>` : u.situacao === 'enviado' ? '<span class="ok">Aceito pelo WhatsApp.</span>' : 'Sem confirmação.');
  previaZap();
}
let zapMexido = false;
function renderZap(){
  zapMexido = false; zEl('status').innerHTML = ''; pintarZap();
  ['num', 'msg', 'aero', 'musc'].forEach(k => zEl(k).oninput = () => { zapMexido = true; previaZap(); });
  carregarZap().then(() => { if(!zapMexido) pintarZap(); }).catch(() => {});
}
function inserirZap(marca){
  const m = zEl('msg'), i = m.selectionStart ?? m.value.length, f = m.selectionEnd ?? i;
  m.setRangeText(marca, i, f, 'end'); m.focus(); zapMexido = true; previaZap();
}
async function salvarZap(quieto){
  const st = zEl('status'); st.innerHTML = '<span class="muted">Salvando…</span>';
  try{
    const c = await n8n('zap-salvar', { method: 'POST', body: JSON.stringify({ numero: zEl('num').value, mensagem: zEl('msg').value, aerobico: zEl('aero').checked, musculacao: zEl('musc').checked }) });
    if(!c || !c.ok) throw new Error('o n8n não devolveu a configuração');
    store.set('zap_cfg', c); zapMexido = false; pintarZap();
    if(!quieto) st.innerHTML = `<span class="ok">Salvo. ${c.aerobico && c.musculacao ? 'Avisa em todos os treinos.' : c.aerobico ? 'Avisa nos treinos aeróbicos.' : c.musculacao ? 'Avisa nos treinos de musculação.' : 'Nenhum treino marcado: o aviso fica desligado.'}</span>`;
    return true;
  }catch(e){ st.innerHTML = `<span class="err">Não salvou: ${esc(e.message)}</span>`; return false; }
}
async function testarZap(b){
  const st = zEl('status'); b.disabled = true;
  try{
    if(!await salvarZap(true)) return;
    st.innerHTML = '<span class="muted">Enviando o teste…</span>';
    const r = await n8n('zap-enviar', { method: 'POST', timeout: 30000, body: JSON.stringify({ id: novoId('teste'), tipo: 'teste', treino: 'Teste do Ritmo', em: Date.now() }) });
    await carregarZap().catch(() => {}); if(!zapMexido) pintarZap();
    st.innerHTML = r && r.enviado ? '<span class="ok">Teste enviado. Confira no WhatsApp de quem recebe.</span>' : `<span class="err">O teste não saiu: ${esc((r && (r.erro || r.motivo)) || 'sem resposta')}</span>`;
  }catch(e){ st.innerHTML = `<span class="err">O teste não saiu: ${esc(e.message)}</span>`; }
  finally{ b.disabled = false; }
}
