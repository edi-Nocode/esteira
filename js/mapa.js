/* Ritmo · Mapa do trajeto da corrida na rua
   Desenha o caminho sobre o mapa do OpenStreetMap. Sem internet, fica só o desenho.
   Regras do serviço: https://operations.osmfoundation.org/policies/tiles/ (crédito à vista, sem baixar mapa para uso offline) */
const MAPA_L = 340, MAPA_A = 340, MAPA_BORDA = 30, MAPA_LADO = 256;

/* pontos da corrida: [lat, lon, falha]. falha: 1 = trecho sem GPS, em linha reta, que entrou na distância; 2 = salto, que não entrou */
function anotarPonto(m, p, falha){ m.pontos.push([Math.round(p.lat * 1e5) / 1e5, Math.round(p.lon * 1e5) / 1e5, ...(falha ? [falha] : [])]); }

/* posição no mapa do mundo (Mercator), de 0 a 1 */
function noMundo([lat, lon]){ const s = Math.sin(lat * Math.PI / 180); return [lon / 360 + .5, .5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)]; }

function enquadrar(pontos){
  const w = pontos.map(noMundo), xs = w.map(p => p[0]), ys = w.map(p => p[1]), lim = a => a.reduce(([i, f], v) => [Math.min(i, v), Math.max(f, v)], [Infinity, -Infinity]);
  const [x0, x1] = lim(xs), [y0, y1] = lim(ys);
  const zoom = Math.min(17.4, Math.log2(Math.min((MAPA_L - 2 * MAPA_BORDA) / Math.max(x1 - x0, 1e-9), (MAPA_A - 2 * MAPA_BORDA) / Math.max(y1 - y0, 1e-9)) / MAPA_LADO));
  const mundo = MAPA_LADO * 2 ** zoom, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const z = Math.max(0, Math.round(zoom)), lado = mundo / 2 ** z, esq = cx * mundo - MAPA_L / 2, topo = cy * mundo - MAPA_A / 2, quadros = [];
  for(let x = Math.floor(esq / lado); x * lado < esq + MAPA_L; x++)
    for(let y = Math.floor(topo / lado); y * lado < topo + MAPA_A; y++)
      if(y >= 0 && y < 2 ** z) quadros.push({ url: `https://tile.openstreetmap.org/${z}/${(x + 2 ** z) % 2 ** z}/${y}.png`, x: x * lado - esq, y: y * lado - topo });
  return { quadros, lado, xy: w.map(([x, y]) => [x * mundo - esq, y * mundo - topo]) };
}
/* onde cada quilômetro se completou, com a mesma conta da distância */
function marcosKm(pontos, xy){
  const out = []; let m = 0;
  for(let i = 1; i < pontos.length; i++){
    if(pontos[i][2] === 2) continue;
    const g = p => ({ lat: p[0], lon: p[1] }), d = metrosEntre(g(pontos[i - 1]), g(pontos[i]));
    for(let k = Math.floor(m / 1000) + 1; k * 1000 <= m + d; k++){ const f = (k * 1000 - m) / d; out.push([k, ...[0, 1].map(e => xy[i - 1][e] + (xy[i][e] - xy[i - 1][e]) * f)]); }
    m += d;
  }
  return out;
}
function htmlMapa(r){
  const ps = r.pontos || [];
  if(ps.length < 2 || r.metros < 50) return '';
  const { quadros, lado, xy } = enquadrar(ps), n = v => v.toFixed(1), pc = (v, t) => (v / t * 100).toFixed(3) + '%';
  let cheio = 'M' + xy[0].map(n), falha = '';
  xy.slice(1).forEach((p, i) => { if(ps[i + 1][2]){ falha += 'M' + xy[i].map(n) + 'L' + p.map(n); cheio += 'M' + p.map(n); } else cheio += 'L' + p.map(n); });
  const kms = marcosKm(ps, xy), passo = Math.ceil(kms.length / 10), bola = ([x, y], cor, raio) => `<circle cx="${n(x)}" cy="${n(y)}" r="${raio}" fill="${cor}" stroke="#fff" stroke-width="2.5"/>`;
  return `<section class="card"><b>Trajeto</b>
    <div class="mapa" id="mapa" role="img" aria-label="Mapa com o trajeto da corrida, ${kmTxt(r.metros)} km">
      ${quadros.map(q => `<img alt="" src="${q.url}" referrerpolicy="strict-origin-when-cross-origin" onload="quadroMapa(this,true)" onerror="quadroMapa(this,false)" style="left:${pc(q.x, MAPA_L)};top:${pc(q.y, MAPA_A)};width:calc(${pc(lado, MAPA_L)} + .6px);height:calc(${pc(lado, MAPA_A)} + .6px)">`).join('')}
      <svg viewBox="0 0 ${MAPA_L} ${MAPA_A}" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round">
        <path d="${cheio}" stroke="#fff" stroke-width="7.5"/><path d="${cheio}" stroke="#D63A22" stroke-width="4"/>
        ${falha ? `<path d="${falha}" stroke="#fff" stroke-width="6"/><path d="${falha}" stroke="#16181D" stroke-width="3" stroke-dasharray="1 6"/>` : ''}
        ${kms.filter(k => k[0] % passo === 0).map(([k, x, y]) => `<circle cx="${n(x)}" cy="${n(y)}" r="8.5" fill="#fff" stroke="#16181D" stroke-width="1.5"/><text x="${n(x)}" y="${n(y + 3.6)}">${k}</text>`).join('')}
        ${bola(xy[0], '#1F7A6F', 7)}${bola(xy[xy.length - 1], '#16181D', 7)}</svg>
      <a class="mapa-credito" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a></div>
    <div class="mapa-legenda"><span><i style="background:#1F7A6F"></i>Início</span><span><i style="background:#16181D"></i>Fim</span>${kms.length ? '<span><i class="km"></i>Km</span>' : ''}${falha ? '<span><i class="falha"></i>Sem GPS</span>' : ''}</div>
    <span class="small muted" id="mapa-aviso" style="display:none">O mapa de ruas não carregou. O desenho do trajeto está completo.</span></section>`;
}
function quadroMapa(img, ok){
  const el = img.closest('.mapa'); if(!el) return;
  if(ok){ img.classList.add('ok'); el.classList.add('com-mapa'); } else img.remove();
  document.getElementById('mapa-aviso').style.display = el.querySelector('img') ? 'none' : '';
}
addEventListener('online', () => { if(RU && RU.fase === 'fim' && naTela('rua') && document.getElementById('mapa') && !document.querySelector('#mapa img')) renderRua(); });
