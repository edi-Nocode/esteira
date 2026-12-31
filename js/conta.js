/* Ritmo · Conta: entrar com usuário e senha, convite da família, sair do aparelho.
   A senha nunca fica guardada: o aparelho recebe uma entrada só dele, que o banco pode cortar. */
const enEl = id => document.getElementById('en-' + id);
let modoEntrada = null;                 // null | entrar | convite | criar
const aparelhoNome = () => { const u = navigator.userAgent; return /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android' : 'Computador'; };
const pedirConta = (secao, d = {}) => n8n('ritmo-conta', { method: 'POST', body: JSON.stringify({ secao, aparelho: aparelhoNome(), ...d }), semEntrada: true });
/* treino acontecendo agora: a tela de entrada espera ele acabar */
const emTreino = () => !!run || !!store.get('musc_sessao', null) || !!(RU && RU.fase === 'corrida');

function abrirEntrada(m, aviso){
  modoEntrada = m; const c = m === 'criar', v = m === 'convite';
  enEl('titulo').textContent = c ? 'Crie seu usuário e senha' : v ? 'Seu primeiro acesso' : 'Entrar';
  enEl('texto').textContent = c ? 'A partir de agora cada pessoa da família entra no Ritmo com o próprio acesso. Tudo o que já existe continua no seu.'
    : v ? 'Digite o código que você recebeu e escolha seu usuário e sua senha.' : 'Use o seu usuário e a sua senha. É só na primeira vez neste aparelho.';
  enEl('l-convite').style.display = v ? '' : 'none';
  enEl('l-rep').style.display = c || v ? '' : 'none';
  enEl('dica').style.display = c || v ? '' : 'none';
  enEl('senha').autocomplete = c || v ? 'new-password' : 'current-password';
  verSenha(false); avisarArroba();
  enEl('ok').textContent = c || v ? 'Criar acesso' : 'Entrar';
  enEl('troca').textContent = c ? 'Agora não' : v ? 'Já tenho usuário e senha' : 'Tenho um código de convite';
  enEl('esqueci').style.display = m === 'entrar' ? '' : 'none';
  enEl('st').innerHTML = aviso ? `<span class="muted">${esc(aviso)}</span>` : '';
  if(m === 'entrar' && CONTA && CONTA.login && !enEl('login').value) enEl('login').value = CONTA.login;
  document.getElementById('entrada').classList.add('on');
}
/* o celular costuma preencher o e-mail sozinho; o usuário não aceita @ */
function avisarArroba(){
  const v = enEl('login').value, tem = v.includes('@'), nome = v.split('@')[0].trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
  const ex = nome.split(/[._-]/).find(x => x.length > 2 && x.length < 31 && !/^\d+$/.test(x));
  enEl('arroba').textContent = tem ? `O usuário não pode ter @. Em vez do e-mail, use um nome simples${ex ? ', como ' + ex : ''}.` : '';
  enEl('login').setAttribute('aria-invalid', tem);
  return tem;
}
function verSenha(ver = enEl('senha').type === 'password'){
  ['senha', 'rep'].forEach(k => { enEl(k).type = ver ? 'text' : 'password'; });
  enEl('ver').textContent = ver ? 'Ocultar' : 'Mostrar'; enEl('ver').setAttribute('aria-pressed', ver);
}
function trocarEntrada(){ if(modoEntrada === 'criar'){ modoEntrada = null; document.getElementById('entrada').classList.remove('on'); } else abrirEntrada(modoEntrada === 'convite' ? 'entrar' : 'convite'); }

/* Antes de aposentar a chave antiga, confere se cada fluxo do n8n já aceita a entrada por pessoa */
const FLUXOS = [['esteira-catalogo', 'Esteira – app de treino com música por BPM'], ['musc-dados', 'Ritmo – musculação'], ['aval-dados', 'Ritmo – corpo (avaliações)'],
  ['leit-dados', 'Ritmo – leitura'], ['nutr-dados', 'Ritmo – nutrição'], ['zap-config', 'Ritmo – WhatsApp']];
async function fluxosAntigos(){
  const { token } = await pedirConta('teste');
  const abre = (p, chave) => n8n(p, { chave, semEntrada: true }).then(() => true, () => false);
  const r = await Promise.all(FLUXOS.map(async ([p, nome]) => await abre(p, token) || !await abre(p) ? null : nome));   // não abre nem com a chave antiga: não está instalado
  return r.filter(Boolean);
}
async function enviarEntrada(){
  const b = enEl('ok'), st = enEl('st'), m = modoEntrada, login = enEl('login').value.trim(), senha = enEl('senha').value;
  const erro = t => { st.innerHTML = `<span class="err">${esc(t)}</span>`; };
  if(m === 'convite' && !enEl('convite').value.trim()) return erro('Digite o código de convite.');
  if(avisarArroba()){ st.innerHTML = ''; enEl('login').focus(); enEl('login').scrollIntoView({ block: 'center' }); return; }
  if(!login) return erro('Digite o usuário.');
  if(!senha) return erro('Digite a senha.');
  if(m !== 'entrar' && senha.length < 8) return erro('A senha precisa ter pelo menos 8 caracteres.');
  if(m !== 'entrar' && senha !== enEl('rep').value) return erro('As duas senhas estão diferentes.');
  b.disabled = true; st.innerHTML = '<span class="muted">Um instante…</span>';
  try{
    if(m === 'criar'){
      const falta = await fluxosAntigos();
      if(falta.length) return erro('Antes, atualize no n8n: ' + falta.join('; ') + '. Se já atualizou, veja se o fluxo está ativo.');
    }
    const r = await pedirConta(m === 'convite' ? 'aceitar' : m, { login, senha, convite: enEl('convite').value });
    if(!r || !r.ok) return erro((r && r.erro) || 'O n8n não respondeu como esperado.');
    entrarComo(r);
  }catch(e){ erro(e instanceof SemConexao && navigator.onLine !== false ? 'Sem resposta do n8n. Veja se o fluxo "Ritmo – conta" está ativo.' : 'Não entrou: ' + e.message); }
  finally{ b.disabled = false; }
}
/* Cada pessoa tem a sua gaveta no aparelho (PREFIXO, em comum.js); recarregar abre a gaveta certa */
function entrarComo(r){
  const { codigo, nome, login, dono, tem_senha } = r;
  localStorage.setItem('ritmo_conta', JSON.stringify({ codigo, nome, login, dono, tem_senha }));
  localStorage.setItem(prefixoDe(codigo) + 'n8n_chave', JSON.stringify(r.token));
  location.reload();
}

/* ---------- entrada cortada ou vencida ---------- */
let esperaFim = null;
function entradaCaiu(){
  store.del('n8n_chave');                 // os registros ainda não enviados ficam guardados e saem quando a mesma pessoa entrar
  if(!emTreino()) return abrirEntrada('entrar', 'Sua entrada neste aparelho terminou.');
  if(esperaFim) return;
  toast('Sua entrada terminou. O treino continua e fica guardado; depois é só entrar de novo.', 6000);
  esperaFim = setInterval(() => { if(!emTreino()){ clearInterval(esperaFim); esperaFim = null; abrirEntrada('entrar', 'Entre de novo para enviar o treino.'); } }, 3000);
}
let contaEm = 0;
async function conferirConta(){
  if(Date.now() - contaEm < 30000 || !store.get('n8n_chave', '')) return;
  contaEm = Date.now();
  let r; try{ r = await pedirConta('eu'); }catch(e){ return; }      // sem internet, ou o fluxo novo ainda não foi instalado: segue como está
  if(!r) return;
  if(r.sair) return entradaCaiu();
  if(!r.ok) return;
  const { codigo, nome, login, dono, tem_senha } = r;
  CONTA = { codigo, nome, login, dono, tem_senha }; try{ localStorage.setItem('ritmo_conta', JSON.stringify(CONTA)); }catch(e){}
  document.body.classList.toggle('nao-dono', !dono); if(naTela('config')) renderConta();
  if(!tem_senha && !emTreino() && !modoEntrada && !adiado){ adiado = true; abrirEntrada('criar'); }
}
/* o n8n falhou sem dizer por quê: a entrada ainda vale? Na dúvida, o registro continua na fila */
async function entradaVale(){
  try{ const r = await pedirConta('eu'); if(r && r.sair){ entradaCaiu(); return false; } return true; }
  catch(e){ return !(CONTA && CONTA.tem_senha); }
}
let adiado = false;                      // "Agora não" vale até reabrir o app
addEventListener('ritmo-falhou', conferirConta);

/* ---------- configurações ---------- */
function renderConta(){
  const tem = !!store.get('n8n_chave', ''), eu = CONTA || {};
  const e = document.getElementById('ct-est'); e.textContent = tem ? 'Conectada' : 'Fora'; e.classList.toggle('on', tem);
  document.getElementById('ct-nome').innerHTML = eu.nome ? `<b style="font-size:17px">${esc(eu.nome)}</b><span class="small muted">${eu.login ? 'usuário ' + esc(eu.login) : 'ainda sem usuário e senha'}</span>` : '<span class="small muted">Este aparelho ainda usa a chave antiga.</span>';
  document.getElementById('ct-senha').textContent = eu.tem_senha ? 'Trocar senha' : 'Criar usuário e senha';
  document.getElementById('ct-sair').style.display = eu.tem_senha ? '' : 'none';
  const f = document.getElementById('familia'); f.style.display = eu.dono && eu.tem_senha ? '' : 'none';
  if(eu.dono && eu.tem_senha) carregarFamilia();
}
function senhaConta(){
  if(!CONTA || !CONTA.tem_senha){ if(!CONTA) return toast('Instale antes o fluxo "Ritmo – conta" no n8n.', 5000); return abrirEntrada('criar'); }
  const f = document.getElementById('ct-form'); f.style.display = f.style.display === 'none' ? 'flex' : 'none';
}
async function trocarSenha(){
  const v = id => document.getElementById('ct-' + id).value, st = document.getElementById('ct-st'), erro = t => { st.innerHTML = `<span class="err">${esc(t)}</span>`; };
  if(v('nova').length < 8) return erro('A senha nova precisa ter pelo menos 8 caracteres.');
  if(v('nova') !== v('nova2')) return erro('As duas senhas novas estão diferentes.');
  try{ const r = await pedirConta('senha', { atual: v('atual'), senha: v('nova') }); if(!r || !r.ok) return erro((r && r.erro) || 'Não trocou.');
    store.set('n8n_chave', r.token); ['atual', 'nova', 'nova2'].forEach(k => document.getElementById('ct-' + k).value = ''); document.getElementById('ct-form').style.display = 'none';
    st.innerHTML = '<span class="ok">Senha trocada. Os seus outros aparelhos precisam entrar de novo.</span>'; }
  catch(e){ erro('Não trocou: ' + e.message); }
}
/* o que ainda não chegou ao banco */
const naoEnviados = () => (store.get('fila_n8n', []) || []).length + (store.get('leit_fila', []) || []).length + corridasL().filter(c => !c.enviado).length + planosPend().filter(x => !x.enviadoEm).length + varsL().filter(x => !x.enviadoEm).length + agPend().length;
async function sairDaConta(){
  if(emTreino()) return toast('Termine o treino antes de sair.');
  const n = naoEnviados();
  if(!confirm((n ? `Atenção: ${n} registro(s) ainda não foram para o banco e serão perdidos.\n\n` : '') + 'Sair do Ritmo neste aparelho? Os seus dados saem daqui, incluindo o login do Spotify, e continuam no banco.')) return;
  let endpoint = null;
  try{ const reg = 'serviceWorker' in navigator && await navigator.serviceWorker.getRegistration(), sub = reg && await reg.pushManager.getSubscription(); endpoint = sub ? sub.endpoint : null; }catch(e){}
  try{ await pedirConta('sair', { endpoint }); }catch(e){ if(!confirm('Sem conexão com o banco. Sair só deste aparelho mesmo assim?')) return; }
  const meu = k => PREFIXO ? k.startsWith(PREFIXO) : !/^u_[0-9a-f]{12}:/.test(k) && !DE_TODOS.includes(k);
  Object.keys(localStorage).filter(meu).forEach(k => localStorage.removeItem(k)); localStorage.removeItem('ritmo_conta');
  location.reload();
}

/* ---------- família (só o dono) ---------- */
let familia = null;
async function carregarFamilia(){
  const el = document.getElementById('fa-lista'); if(!familia) el.innerHTML = '<span class="small muted">Carregando…</span>';
  try{ const r = await pedirConta('pessoas'); if(!r || !r.ok) throw new Error((r && r.erro) || 'sem resposta'); familia = r.pessoas; }
  catch(e){ el.innerHTML = `<span class="small err">Não carregou: ${esc(e.message)}</span>`; return; }
  el.innerHTML = familia.map((p, i) => `<div class="fa-p"><span><b>${esc(p.nome)}</b><small class="muted">${!p.ativo ? 'acesso desligado' : p.dono ? 'você' : p.login ? 'usuário ' + esc(p.login) + (p.usado_em ? ' · usou em ' + new Date(p.usado_em).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : '') : p.convite ? 'convite enviado, ainda não entrou' : 'convite vencido'}</small></span>`
    + (p.dono ? '' : (p.ativo ? `<button class="btn" onclick="convidar(${i})">${p.login ? 'Nova senha' : 'Novo convite'}</button>` : '') + `<button class="btn${p.ativo ? ' danger' : ''}" onclick="ligarPessoa(${i})">${p.ativo ? 'Desligar' : 'Religar'}</button>`) + '</div>').join('');
}
async function acaoFamilia(secao, d){
  const st = document.getElementById('fa-st'); st.innerHTML = '<span class="muted">Um instante…</span>'; document.getElementById('fa-convite').innerHTML = '';
  try{ const r = await pedirConta(secao, d); if(!r || !r.ok) throw new Error((r && r.erro) || 'sem resposta'); st.innerHTML = ''; carregarFamilia(); return r; }
  catch(e){ st.innerHTML = `<span class="err">${esc(e.message)}</span>`; }
}
let conviteTexto = '';
function mostrarConvite(r){
  if(!r) return;
  const cod = r.convite.slice(0, 5) + '-' + r.convite.slice(5), end = location.origin + location.pathname;
  conviteTexto = `${r.nome}, este é o seu acesso ao Ritmo:\n\n1. No celular, abra ${end}\n2. No iPhone: Compartilhar › Adicionar à Tela de Início. No Android: menu › Adicionar à tela inicial.\n3. Abra o Ritmo pelo ícone novo e toque em "Tenho um código de convite".\n4. Código: ${cod}\n\nO código vale 7 dias e uma vez.`;
  document.getElementById('fa-convite').innerHTML = `<div class="fa-cod"><span class="small muted">Código de ${esc(r.nome)}, vale 7 dias e uma vez</span><b class="cond">${cod}</b><button class="btn escuro" onclick="mandarConvite()">Mandar o convite</button></div>`;
}
async function mandarConvite(){
  try{ if(navigator.share) await navigator.share({ text: conviteTexto }); else { await navigator.clipboard.writeText(conviteTexto); toast('Convite copiado. Cole na conversa.'); } }
  catch(e){ if(e.name !== 'AbortError') toast('Não deu para compartilhar. Anote o código.'); }
}
async function cadastrarPessoa(){
  const i = document.getElementById('fa-nome'), nome = i.value.trim(); if(!nome) return toast('Digite o nome.');
  const r = await acaoFamilia('cadastrar', { nome }); if(r){ i.value = ''; mostrarConvite(r); }
}
async function convidar(i){
  const p = familia[i]; if(p.login && !confirm(`Gerar um código para ${p.nome} escolher uma senha nova? A atual vale até o código ser usado.`)) return;
  mostrarConvite(await acaoFamilia('convidar', { codigo: p.codigo }));
}
function ligarPessoa(i){
  const p = familia[i]; if(p.ativo && !confirm(`Desligar o acesso de ${p.nome}? Os registros continuam guardados e dá para religar depois.`)) return;
  acaoFamilia('ativar', { codigo: p.codigo, ativo: !p.ativo });
}
