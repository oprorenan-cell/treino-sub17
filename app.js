'use strict';
const KEY = 'sub17-2027', BASE = 1100, META = 1019;
const DAYS = DATA.days, BYDATE = new Map(DAYS.map((x, i) => [x.d, i]));
const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const SEM = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const COR = { Descanso: '#8593A1', Regenerativo: '#7F9DB8', Leve: '#84AFD4', Longão: '#9AA3D6', Limiar: '#D6C79C', Tiros: '#D99A88', Subida: '#BBA2C8', Velocidade: '#D497A8', Prova: '#CDAA62', Teste: '#8593A1' };
const view = document.getElementById('view');

const vazio = () => ({ v: 1, dias: {}, provas: {}, ajuste: null });
function ler() {
  try { return valido(JSON.parse(localStorage.getItem(KEY))) || vazio(); } catch { return vazio(); }
}
function valido(o) {
  if (!o || typeof o !== 'object' || !o.dias || typeof o.dias !== 'object' || !o.provas || typeof o.provas !== 'object') return null;
  const num = (x, a, b) => typeof x === 'number' && x >= a && x <= b, r = vazio();
  for (const [k, d] of Object.entries(o.dias)) {
    if (!BYDATE.has(k) || !d || typeof d !== 'object') continue;
    const n = {};
    if (['ok', 'parcial', 'nao'].includes(d.s)) n.s = d.s;
    if (num(d.km, 0, 60)) n.km = d.km;
    if (num(d.dor, 0, 10)) n.dor = d.dor;
    if (typeof d.nota === 'string' && d.nota) n.nota = d.nota.slice(0, 500);
    if (Object.keys(n).length) r.dias[k] = n;
  }
  for (const p of DATA.races) if (num(o.provas[p.w], 300, 6000)) r.provas[p.w] = o.provas[p.w];
  if (o.ajuste && BYDATE.has(o.ajuste.d) && num(o.ajuste.s, 720, 2400)) r.ajuste = { d: o.ajuste.d, s: o.ajuste.s };
  return r;
}
let S = ler();
function salvar() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); return true; }
  catch { aviso('Não consegui salvar. Libere espaço no celular e tente de novo.'); return false; }
}

const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mmss = s => { s = Math.round(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const br = n => (Math.round(n * 10) / 10).toLocaleString('pt-BR');
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hoje = () => iso(new Date());
const dt = s => { const [a, m, d] = s.split('-').map(Number); return new Date(a, m - 1, d); };
const curta = s => `${+s.slice(8)} ${MES[+s.slice(5, 7) - 1]}`;
const treino = x => x.km > 0;
const kmFeito = x => { const r = S.dias[x.d]; return !r || !r.s || r.s === 'nao' ? 0 : r.km ?? (r.s === 'ok' ? x.km : 0); };

// Tempo de 5 km que vale para um dia: resultados e ajuste anteriores a ele, em ordem de data.
function ref(dia) {
  const ev = DATA.races.filter(p => p.m !== 3000 && S.provas[p.w] && p.d < dia).map(p => ({ d: p.d, s: p.m === 10000 ? S.provas[p.w] / 2.1 : S.provas[p.w], fixo: p.w === 1 }));
  if (S.ajuste && S.ajuste.d <= dia) ev.push({ d: S.ajuste.d, s: S.ajuste.s, fixo: true });
  ev.sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
  return ev.reduce((c, e) => e.fixo ? e.s : Math.min(c, e.s), BASE);
}
function ritmo(z, dia, m = 1000) {
  const r = ref(dia) / 5, k = m / 1000, f = v => m <= 400 ? Math.round(v) : mmss(v), u = m <= 400 ? ' s' : '';
  if (z === 'META') return f(Math.floor(Math.max(META / 5, r * .95) * k)) + u;
  const a = f(r * DATA.zones[z].lo * k), b = f(r * DATA.zones[z].hi * k);
  return (a === b ? a : a + '-' + b) + u;
}

let tab = 'hoje', dia = null, mes = null, timer;
const inicial = () => { const h = hoje(); return h < DAYS[0].d ? 0 : h > DAYS.at(-1).d ? DAYS.length - 1 : BYDATE.get(h); };
function aviso(t) {
  const e = document.getElementById('toast'); e.textContent = t; e.classList.add('on');
  clearTimeout(timer); timer = setTimeout(() => e.classList.remove('on'), 2600);
}
function marcar(d, s) {
  const r = S.dias[d] || {}, novo = r.s === s ? undefined : s, antes = ganhas();
  if (novo) r.s = novo; else delete r.s;
  if (novo === 'nao') delete r.km;
  if (!novo || novo === 'nao') delete r.dor;
  if (Object.keys(r).length) S.dias[d] = r; else delete S.dias[d];
  if (!salvar()) return;
  const nova = novaMedalha(antes);
  if (tab === 'hoje' && novo === 'ok' && treino(DAYS[BYDATE.get(d)])) festa(nova);
  else if (!(tab === 'hoje' && novo)) aviso((!novo ? 'Marcação desfeita' : novo === 'ok' ? 'Concluído' : novo === 'parcial' ? 'Marcado como parcial' : 'Marcado como não feito') + (nova ? `. Medalha: ${nova}` : ''));
}

// Nível de esforço (altura) e cor de cada zona no gráfico do treino.
const NIVEL = { REG: [.3, COR.Leve], E: [.36, COR.Leve], MOD: [.55, COR.Limiar], T: [.7, COR.Limiar], R10: [.78, COR.Tiros], R5: [.86, COR.Tiros], META: [.92, COR.Tiros], REP: [1, COR.Velocidade] };
const FORTE = ['Tiros', 'Limiar', 'Velocidade', 'Subida'];
const segKm = (z, d) => { const r = ref(d) / 5; return z === 'META' ? Math.max(META / 5, r * .95) : r * (DATA.zones[z].lo + DATA.zones[z].hi) / 2; };

// Sequência de tiros e descansos. "seg" só existe quando a etapa é por tempo; "est" é a duração estimada para o gráfico.
function etapas(x) {
  const e = [];
  if (x.tp === 'Subida') {
    const n = +x.nm.match(/(\d+) x/)[1];
    for (let i = 1; i <= n; i++) {
      e.push({ tiro: true, nome: `Subida ${i} de ${n}`, seg: 45, est: 45, alvo: 'Esforço 8 de 10', z: 'R5' });
      if (i < n) e.push({ nome: 'Volte trotando', est: 60 });
    }
    return e;
  }
  x.p.forEach(([n, d, z, rec], k) => {
    if (k) e.push({ nome: 'Leve até a próxima parte', est: 150 });
    const m = typeof d === 'number', seg = m ? undefined : parseInt(d) * 60;
    for (let i = 1; i <= n; i++) {
      e.push({ tiro: true, nome: (n > 1 ? `Tiro ${i} de ${n}` : 'Bloco único') + `, ${m ? d + ' m' : d}`, seg, est: m ? segKm(z, x.d) * d / 1000 : seg, alvo: m ? ritmo(z, x.d, d) : ritmo(z, x.d) + ' por km', z });
      if (i < n) {
        const t = rec.match(/^(\d+) min(?: (\d+))?/), s = t && t[1] * 60 + +(t[2] || 0);
        e.push(t ? { nome: 'Descanso', seg: s, est: s } : { nome: `Descanso: ${rec}`, est: parseInt(rec) * .33 });
      }
    }
  });
  return e;
}
function blocos(x) {
  const b = (s, z) => ({ s, h: NIVEL[z][0], c: NIVEL[z][1] }), leve = km => b(km * segKm('E', x.d), 'E');
  if (FORTE.includes(x.tp)) return [leve(2.5), ...etapas(x).map(e => e.tiro ? b(e.est, e.z) : { s: e.est, h: .2, c: '#4A5966' }), leve(1.5)];
  if (x.r) {
    const km = r => +(x.ds.match(r)?.[1] || '1').replace(',', '.'), p = DATA.races.find(q => q.w === x.r);
    return [leve(km(/Aquecimento ([\d,]+) km/)), { s: p.goal, h: 1, c: COR.Prova }, leve(km(/Solto ([\d,]+) km/))];
  }
  if (x.p.length) return [leve(x.km - x.p[0][1] / 1000), b(x.p[0][1] / 1000 * segKm(x.p[0][2], x.d), x.p[0][2])];
  const a = x.ds.match(/(\d+) acelerações de (\d+) s/);
  if (!a) return [];
  const o = [leve(x.km)];
  for (let i = 0; i < +a[1]; i++) o.push({ s: 60, h: .2, c: '#4A5966' }, { s: +a[2] * 2, h: 1, c: COR.Velocidade });
  return o;
}
function grafico(x) {
  const b = blocos(x); if (b.length < 2) return '';
  const pontas = x.r || FORTE.includes(x.tp);
  return `<div class="graf" role="img" aria-label="Gráfico de esforço do treino">${b.map(q => `<i style="flex:${q.s.toFixed(0)} 1 0;height:${q.h * 100}%;background:${q.c}"></i>`).join('')}</div>` + (pontas ? '<div class="leg"><span>Aquecer</span><span>Soltar</span></div>' : '');
}
const PISTA = '<svg class="pista" viewBox="0 0 270 200" aria-hidden="true">' + [0, 14, 28, 42].map(i => `<rect x="${2 + i}" y="${2 + i}" width="${266 - 2 * i}" height="${196 - 2 * i}" rx="${98 - i}"/>`).join('') + '</svg>';

function topo(x) {
  const ds = DAYS.filter(y => y.w === x.w), a = ds.reduce((s, y) => s + kmFeito(y), 0), b = ds.reduce((s, y) => s + y.km, 0), f = Math.min(1, a / b), c = 2 * Math.PI * 19, h = hoje();
  const cel = Array.from({ length: 7 }, (_, i) => {
    const y = ds.find(q => (dt(q.d).getDay() + 6) % 7 === i); if (!y) return '<span></span>';
    const s = (S.dias[y.d] || {}).s || '', n = SEM[dt(y.d).getDay()];
    return `<button data-a="dia" data-v="${BYDATE.get(y.d)}" class="${s} ${y === x ? 'sel' : ''} ${y.d === h ? 'hj' : ''}" style="--c:${COR[y.tp]}" ${y === x ? 'aria-current="date"' : ''} aria-label="${n}, ${curta(y.d)}: ${esc(y.nm)}${{ ok: ', concluído', parcial: ', parcial', nao: ', não feito' }[s] || ''}">${n[0].toUpperCase()}<i>${+y.d.slice(8)}</i><u></u></button>`;
  }).join('');
  return `<div class="brand"><div><b>Planilha do Renan</b><span class="mut">${contagem()}</span></div><div class="wkring"><span><b>${br(a)} de ${br(b)} km</b>na semana</span><svg viewBox="0 0 46 46" aria-hidden="true"><circle cx="23" cy="23" r="19"/>${f ? `<circle class="v" cx="23" cy="23" r="19" stroke-dasharray="${(f * c).toFixed(1)} ${c.toFixed(1)}"/>` : ''}</svg></div></div><div class="strip">${cel}</div>`;
}

const melhor5 = () => Math.min(Infinity, ...DATA.races.filter(p => p.m === 5000 && S.provas[p.w]).map(p => S.provas[p.w]));
function medalhas() {
  const km = DAYS.reduce((a, x) => a + kmFeito(x), 0), t = melhor5();
  return [['5K', 'Primeiro teste', t < Infinity], ['100', '100 km', km >= 100], ['500', '500 km', km >= 500], ['1000', '1.000 km', km >= 1000], ['18', 'Sub-18', t < 1080], ['17', 'Sub-17', t < 1020]];
}
const ganhas = () => medalhas().filter(m => m[2]).map(m => m[1]);
const novaMedalha = antes => ganhas().filter(m => !antes.includes(m)).at(-1);
const telaMedalhas = () => '<h2>Medalhas</h2><div class="card meds">' + medalhas().map(([t, n, ok]) => `<div class="med ${ok ? 'on' : ''}"><svg viewBox="0 0 66 66" aria-hidden="true"><rect x="2" y="10" width="62" height="46" rx="23"/><rect x="7" y="15" width="52" height="36" rx="18"/><text x="33" y="40">${t}</text></svg>${n}<span class="mut">${ok ? '<br>conquistada' : ''}</span></div>`).join('') + '</div>';

function linhaMeta() {
  const res = DATA.races.filter(p => p.m === 5000 && S.provas[p.w]).map(p => [p.d, S.provas[p.w]]), plano = DATA.races.filter(p => p.m === 5000).map(p => [p.d, p.goal]);
  const v = res.map(r => r[1]), max = Math.max(1112, ...v.map(q => q + 12)), min = Math.min(1008, ...v.map(q => q - 12));
  const X = d => 46 + BYDATE.get(d) / 364 * 262, Y = s => 12 + (max - s) / (max - min) * 108, pts = a => a.map(([d, s]) => X(d).toFixed(1) + ',' + Y(s).toFixed(1)).join(' ');
  const ini = [DAYS[0].d, BASE], ult = res.at(-1);
  let o = `<svg class="linha" viewBox="0 0 320 146" role="img" aria-label="Caminho de 18:20 até 16:59 nos 5 km. ${ult ? 'Último resultado: ' + mmss(ult[1]) : 'Ainda sem resultados'}"><line class="meta" x1="46" x2="312" y1="${Y(META)}" y2="${Y(META)}"/><line x1="46" x2="312" y1="124" y2="124"/><text x="0" y="${Y(BASE) + 4}">18:20</text><text x="0" y="${Y(META) + 4}">16:59</text>`;
  for (const m of [1, 4, 7, 10]) o += `<text x="${X(`2027-${String(m).padStart(2, '0')}-01`)}" y="142">${MES[m - 1]}</text>`;
  o += `<text x="312" y="142" text-anchor="end">dez</text><polyline class="plan" points="${pts([ini, ...plano])}"/>`;
  if (res.length) o += `<polyline class="real" points="${pts([ini, ...res])}"/>`;
  o += `<circle class="ini" cx="${X(ini[0])}" cy="${Y(BASE)}" r="5"/>` + res.map(([d, s]) => `<circle cx="${X(d)}" cy="${Y(s)}" r="5.5"/>`).join('');
  if (ult) { const x = X(ult[0]); o += `<text class="res" x="${x > 270 ? x - 9 : x + 9}" y="${Math.max(13, Y(ult[1]) - 7)}" ${x > 270 ? 'text-anchor="end"' : ''}>${mmss(ult[1])}</text>`; }
  return o + '</svg><div class="chave"><span>Seus tempos</span><span>Plano</span></div>';
}

let festaT;
function festa(medalha) {
  navigator.vibrate?.([35, 60, 35]);
  document.getElementById('festa')?.remove(); clearTimeout(festaT);
  const e = document.createElement('div'); e.id = 'festa'; e.setAttribute('role', 'status');
  e.innerHTML = `<div><svg viewBox="0 0 300 200"><rect x="8" y="8" width="284" height="184" rx="92"/><rect x="26" y="26" width="248" height="148" rx="74"/><path class="volta" pathLength="1" d="M150 17H200A83 83 0 0 1 200 183H100A83 83 0 0 1 100 17H150"/></svg><p>Boa, Renan!${medalha ? `<small>Medalha: ${esc(medalha)}</small>` : ''}</p></div>`;
  document.body.append(e); festaT = setTimeout(() => e.remove(), 2100);
}

async function compartilhar() {
  const x = DAYS[dia], p = x.r && DATA.races.find(q => q.w === x.r), tempoP = p && S.provas[p.w];
  await Promise.all(['600 80px "Barlow Condensed"', '400 40px Barlow'].map(f => document.fonts.load(f))).catch(() => {});
  const cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.width = 1080; cv.height = 1920;
  const cond = t => `600 ${t}px "Barlow Condensed", sans-serif-condensed, sans-serif`, txt = (s, y, f, c) => { g.font = f; g.fillStyle = c; g.fillText(s, 540, y); };
  g.fillStyle = '#11161C'; g.fillRect(0, 0, 1080, 1920); g.textAlign = 'center';
  for (let i = 0; i < 4; i++) { g.beginPath(); g.roundRect(70 + i * 26, 290 + i * 26, 940 - i * 52, 1180 - i * 52, 470 - i * 26); g.lineWidth = i ? 3 : 10; g.strokeStyle = i ? '#2C3742' : '#8FD3B6'; g.stroke(); }
  txt(x.tp, 520, '400 44px Barlow, sans-serif', COR[x.tp]);
  g.font = cond(80); const linhas = [''];
  for (const w of x.nm.split(' ')) { const t = (linhas.at(-1) + ' ' + w).trim(); if (g.measureText(t).width > 680 && linhas.at(-1)) linhas.push(w); else linhas[linhas.length - 1] = t; }
  linhas.forEach((l, i) => txt(l, 615 + i * 84, cond(80), '#EEF2F5'));
  const y = 615 + (linhas.length - 1) * 84;
  txt(tempoP ? mmss(tempoP) : br(kmFeito(x)), y + 270, cond(270), '#EEF2F5');
  txt(tempoP ? `${mmss(Math.floor(tempoP / p.m * 1000))} por km` : 'km', y + 345, '400 52px Barlow, sans-serif', '#9DAAB6');
  const b = blocos(x), tot = b.reduce((a, q) => a + q.s, 0);
  if (b.length > 1) { let px = 260; for (const q of b) { const w = q.s / tot * 560, h = q.h * 120; g.fillStyle = q.c; g.beginPath(); g.roundRect(px, y + 545 - h, Math.max(3, w - 4), h, 4); g.fill(); px += w; } }
  txt(`${+x.d.slice(8)} de ${['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'][+x.d.slice(5, 7) - 1]}`, 1370, '400 42px Barlow, sans-serif', '#9DAAB6');
  txt('Planilha do Renan', 1555, cond(60), '#EEF2F5'); txt('Rumo ao sub-17 nos 5 km', 1612, '400 38px Barlow, sans-serif', '#8FD3B6');
  const blob = await new Promise(r => cv.toBlob(r, 'image/png')), nome = `treino-renan-${x.d}.png`, f = new File([blob], nome, { type: 'image/png' });
  if (navigator.canShare?.({ files: [f] })) {
    try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000);
  aviso('Imagem salva em Downloads');
}

// Cronômetro: etapas por tempo avançam sozinhas; etapas por distância esperam o toque.
let T = null, trava = null, som = null;
const elT = document.getElementById('timer');
const temTimer = x => FORTE.includes(x.tp) && etapas(x).length > 1;
const rodando = () => T && T.i >= 0 && T.i < T.e.length;
async function acesa() { try { trava = await navigator.wakeLock?.request('screen'); if (!T) trava?.release(); } catch {} }
function bipe(f, d) {
  if (!som) return;
  const o = som.createOscillator(), g = som.createGain(), t = som.currentTime;
  o.frequency.value = f; g.gain.setValueAtTime(.25, t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g).connect(som.destination); o.start(t); o.stop(t + d);
}
function abrirTimer() {
  T = { x: DAYS[dia], e: etapas(DAYS[dia]), i: -1, t0: 0, pausa: 0, tempos: [], seg: -1 };
  history.pushState({ t: 'hoje' }, '');
  elT.hidden = false; document.body.style.overflow = 'hidden'; view.inert = document.getElementById('tabs').inert = true;
  T.loop = setInterval(tique, 200); desenharT(); elT.querySelector('.done').focus();
}
function fecharT() {
  clearInterval(T.loop); T = null; trava?.release(); trava = null; som?.close(); som = null;
  elT.hidden = true; elT.innerHTML = ''; document.body.style.overflow = ''; view.inert = document.getElementById('tabs').inert = false;
}
function avancar(quando) {
  T.i++; T.t0 = quando; T.seg = -1;
  const e = T.e[T.i]; navigator.vibrate?.(e?.tiro ? [250, 100, 250] : 500); bipe(e?.tiro ? 1050 : 620, .45);
}
function tique() {
  if (!rodando() || T.pausa) return;
  let mudou = false; const agora = Date.now();
  while (rodando() && T.e[T.i].seg && agora - T.t0 >= T.e[T.i].seg * 1000) { avancar(T.t0 + T.e[T.i].seg * 1000); mudou = true; }
  if (mudou) desenharT(); else relogio();
}
function relogio() {
  const e = T.e[T.i], el = ((T.pausa || Date.now()) - T.t0) / 1000, n = e.seg ? Math.ceil(e.seg - el) : Math.floor(el), r = elT.querySelector('.rel');
  if (r) r.textContent = mmss(Math.max(0, n));
  if (e.seg && n <= 3 && n > 0 && n !== T.seg && !T.pausa) { T.seg = n; bipe(620, .1); }
}
function desenharT() {
  const { x, e, i } = T, c = e[i], px = e[i + 1], tiros = e.filter(q => q.tiro).length, feitos = e.slice(0, Math.max(0, i)).filter(q => q.tiro).length;
  let o = `<div class="tm" style="--c:${c?.tiro ? NIVEL[c.z][1] : 'var(--mut)'}"><header><span>${esc(x.nm)}</span><button class="x" data-t="sair" aria-label="Fechar cronômetro">×</button></header><div class="prog" aria-hidden="true">${Array.from({ length: tiros }, (_, k) => `<i class="${k < feitos ? 'f' : ''}"></i>`).join('')}</div><div class="centro">`;
  const lista = T.tempos.length ? `<div class="tempos">${T.tempos.map(t => `<div><span>${esc(t.n)}</span><b>${mmss(t.s)}</b></div>`).join('')}</div>` : '';
  if (i < 0) o += `<h1>Já aqueceu?</h1><p class="mut">Corra 2,5 km leves antes. Quando estiver no ponto de largada, toque em Começar.</p><p class="alvo" style="margin-top:22px;color:var(--mint)">${esc(e[0].nome)}<br>${esc(e[0].alvo)}</p></div><button class="done" data-t="ir">Começar</button>`;
  else if (!c) o += `<h1>Série completa!</h1><p class="mut">Agora solte: 1,5 km bem leves.</p>${lista}</div><button class="done" data-t="sair">Voltar ao treino</button>`;
  else {
    const ant = T.tempos.at(-1);
    o += `<h1>${esc(c.nome)}</h1><div class="rel" role="timer"></div>` + (c.tiro ? `<p class="alvo">${c.alvo.startsWith('Esf') ? '' : 'Alvo: '}${esc(c.alvo)}</p>` : `<p class="mut">${ant ? `Último tiro: ${mmss(ant.s)}. ` : ''}Depois: ${esc(px.nome)}</p>`) + '</div>';
    o += `<button class="done" data-t="ir">${c.tiro ? c.seg ? 'Pular' : 'Terminei' : c.seg ? 'Pular descanso' : 'Começar o próximo'}</button><button class="sec" style="margin-top:12px" data-t="pausa">${T.pausa ? 'Continuar' : 'Pausar'}</button>`;
  }
  elT.innerHTML = o + '</div>'; if (c) relogio();
}
elT.addEventListener('click', ev => {
  const a = ev.target.closest('[data-t]')?.dataset.t, agora = Date.now(); if (!a || !T) return;
  if (a === 'sair') return history.back();
  if (a === 'pausa') { if (T.pausa) { T.t0 += agora - T.pausa; T.pausa = 0; } else T.pausa = agora; }
  if (a === 'ir') {
    if (T.i < 0) { acesa(); try { som = new AudioContext(); } catch {} }
    else {
      if (agora - T.t0 < 1000) return;
      const c = T.e[T.i], fim = T.pausa || agora;
      if (c.tiro && !c.seg) T.tempos.push({ n: c.nome, s: (fim - T.t0) / 1000 });
      T.pausa = 0;
    }
    avancar(agora);
  }
  desenharT();
});

function passos(x) {
  const forte = FORTE.includes(x.tp);
  let li = '';
  if (forte) {
    li += '<li><h3>Aquecimento: 2,5 km leves</h3><p class="mut">Depois, educativos: 2 x 20 m de cada (veja o Guia)</p></li>';
    if (x.tp === 'Subida') li += `<li class="main"><p class="big">${esc(x.nm)}</p><p>Forte na subida, esforço 8 de 10. Volte trotando.</p></li>`;
    for (const [n, d, z, rec] of x.p) {
      const q = typeof d === 'number' ? d + ' m' : d;
      li += `<li class="main"><p class="big">${n > 1 ? n + ' x ' + q : q + (typeof d === 'number' ? '' : ' sem parar')}</p><p>${esc(DATA.zones[z].n)}</p><div class="pace">` +
        (typeof d === 'number' ? `<span>Cada tiro: <b>${ritmo(z, x.d, d)}</b></span>` : '') + `<span>Por km: <b>${ritmo(z, x.d)}</b></span></div>` +
        (rec ? `<p class="mut">Entre um e outro: ${esc(rec)}</p>` : '') + '</li>';
    }
    li += '<li><h3>Soltar: 1,5 km bem leves</h3></li>';
  } else {
    li += `<li>${esc(x.ds)}</li>`;
    for (const [, , z] of x.p) li += `<li class="main"><h3>Parte final em ritmo ${esc(DATA.zones[z].n.toLowerCase())}</h3><div class="pace"><span>Por km: <b>${ritmo(z, x.d)}</b></span></div></li>`;
  }
  if (x.x) li += `<li><h3>${esc(x.x)}</h3><button class="link" data-a="forca">Ver exercícios</button></li>`;
  return `<ul class="steps">${li}</ul>`;
}
const campoTempo = (w, id) => {
  const s = S.provas[w];
  return `<form class="time" data-prova="${w}"><input inputmode="numeric" maxlength="2" name="m" id="${id}m" aria-label="Minutos" placeholder="min" value="${s ? Math.floor(s / 60) : ''}"><input inputmode="numeric" maxlength="2" name="s" id="${id}s" aria-label="Segundos" placeholder="seg" value="${s ? String(s % 60).padStart(2, '0') : ''}"><button>Salvar</button></form>`;
};
const abertos = new Set();
const dobra = (k, t, c) => `<details data-k="${k}" ${abertos.has(k) ? 'open' : ''}><summary>${t}</summary><div class="it">${c}</div></details>`;
const voltar = '<button class="link" data-a="voltar">‹ Voltar</button>';

function contagem() {
  if (DATA.races.some(p => p.m === 5000 && S.provas[p.w] <= META)) return 'Sub-17 batido!';
  const p = DATA.races.find(q => q.m === 5000 && q.goal === META && q.d >= hoje());
  if (!p) return 'Rumo ao sub-17';
  const n = Math.round((dt(p.d) - dt(hoje())) / 864e5);
  return n === 0 ? 'Sub-17 é hoje!' : n === 1 ? 'Sub-17 é amanhã' : `Sub-17 em ${n} dias`;
}
function telaHoje() {
  if (dia === null) dia = inicial();
  const x = DAYS[dia], r = S.dias[x.d] || {}, h = hoje(), p = x.r && DATA.races.find(q => q.w === x.r), t = treino(x);
  const quando = x.d === h ? 'Hoje' : SEM[dt(x.d).getDay()];
  let o = topo(x) + `<div class="daynav"><button data-a="ant" aria-label="Dia anterior" ${dia ? '' : 'disabled'}>‹</button><div><strong>${quando[0].toUpperCase() + quando.slice(1)}, ${curta(x.d)}</strong><span class="mut">${h < DAYS[0].d && dia === 0 ? 'O plano começa neste dia' : `Semana ${x.w} de 53`}</span></div><button data-a="prox" aria-label="Próximo dia" ${dia < DAYS.length - 1 ? '' : 'disabled'}>›</button></div>`;
  if (dia !== inicial()) o += '<button class="back" data-a="hoje">Voltar para hoje</button>';
  o += `<section class="hero" style="--c:${COR[x.tp]}">${PISTA}<div class="tipo">${esc(x.tp)}</div><h1>${esc(x.nm)}</h1>`;
  if (t) o += `<div class="nums"><div><b>${br(x.km)} km</b><span>no total</span></div>` + (p ? `<div><b>${mmss(p.goal)}</b><span>meta</span></div><div><b>${mmss(Math.floor(p.goal / p.m * 1000))}</b><span>por km</span></div>` : x.z ? `<div><b>${ritmo(x.z, x.d)}</b><span>por km</span></div>` : '') + '</div>';
  o += grafico(x) + '</section>';
  if (temTimer(x) && r.s !== 'ok') o += '<button class="sec wide" data-a="timer"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9.5 2.5h5"/></svg>Abrir cronômetro</button>';
  if (p && !r.s && DAYS.slice(Math.max(0, dia - 3), dia).some(y => (S.dias[y.d] || {}).dor >= 3)) o += '<p class="alert" role="alert"><b>Renan, você marcou dor nos últimos dias.</b> Adie esta prova e descanse. Faça só quando ficar 2 dias seguidos sem dor.</p>';
  o += passos(x);
  if (p) o += `<div class="card" style="margin-top:14px"><h3>Seu tempo na prova</h3>${campoTempo(p.w, 'h')}</div>`;
  o += `<button class="done ${r.s === 'ok' ? 'on' : ''}" data-a="ok" aria-pressed="${r.s === 'ok'}">${r.s === 'ok' ? '✓ Concluído' : 'Concluir'}</button>`;
  if (t && r.s && r.s !== 'nao') o += `<p class="lab" style="text-align:center">Sentiu dor?</p><div class="tri">${[[0, 'Não'], [3, 'Um pouco'], [5, 'Forte']].map(([v, l]) => `<button class="sec ${r.dor === v ? 'on' : ''}" data-a="dor" data-v="${v}" aria-pressed="${r.dor === v}">${l}</button>`).join('')}</div>`;
  if (r.dor >= 4) o += '<p class="alert" role="alert"><b>Pare de correr por enquanto.</b> Volte só depois de 2 dias seguidos sem dor. Se fizer mancar, doer à noite ou não melhorar em 1 semana, procure um médico.</p>';
  else if (r.dor === 3) o += '<p class="alert">Troque o próximo treino forte por um leve ou descanse.</p>';
  if (t && kmFeito(x) > 0) o += '<button class="sec wide" data-a="share"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3.5M7.5 8 12 3.5 16.5 8M5 13v7h14v-7"/></svg>Compartilhar treino</button>';
  if (t) o += dobra('mais', 'Mais opções', `<div class="pair" style="margin-top:0"><button class="sec ${r.s === 'parcial' ? 'on' : ''}" data-a="parcial">Fiz uma parte</button><button class="sec ${r.s === 'nao' ? 'on' : ''}" data-a="nao">Não fiz</button></div>` +
    (r.s === 'nao' ? '' : `<label for="km">Km que você correu</label><input id="km" inputmode="decimal" placeholder="${br(x.km)}" value="${r.km !== undefined ? String(r.km).replace('.', ',') : ''}">`) +
    `<label for="nota">Anotação</label><textarea id="nota" maxlength="500">${esc(r.nota || '')}</textarea>`);
  return o;
}

function telaPlano() {
  if (mes === null) mes = +DAYS[inicial()].d.slice(5, 7);
  let o = '<h1>Plano do ano</h1><div class="months">' + MES.map((m, i) => `<button data-a="mes" data-v="${i + 1}" class="${mes === i + 1 ? 'on' : ''}">${m}</button>`).join('') + '</div>';
  let sem = 0; const h = hoje();
  DAYS.forEach((x, i) => {
    if (+x.d.slice(5, 7) !== mes) return;
    if (x.w !== sem) {
      if (sem) o += '</div>';
      sem = x.w; const ds = DAYS.filter(y => y.w === sem);
      const fk = ds.reduce((a, y) => a + kmFeito(y), 0), tk = ds.reduce((a, y) => a + y.km, 0);
      o += `<div class="wk"><div><b>Semana ${sem}</b></div><span class="mut">${br(fk)} de ${br(tk)} km</span></div><div class="meter"><i style="width:${Math.min(100, fk / tk * 100)}%"></i></div><div class="list">`;
    }
    const s = (S.dias[x.d] || {}).s, lb = { ok: 'concluído', parcial: 'parcial', nao: 'não feito' }[s] || 'não marcado';
    o += `<div class="row ${x.d === h ? 'now' : ''} ${x.r ? 'pv' : ''}"><button class="open" data-a="abrir" data-v="${i}"><span class="dt">${SEM[dt(x.d).getDay()].slice(0, 3)}<b>${+x.d.slice(8)}</b></span><span class="bar" style="background:${COR[x.tp]}"></span><span class="nm">${esc(x.nm)}${treino(x) && !x.nm.includes(br(x.km) + ' km') ? `<small>${br(x.km)} km no total</small>` : ''}</span></button>` +
      `<button class="check ${s || ''}" data-a="check" data-v="${i}" aria-label="${curta(x.d)}: ${lb}. Tocar para marcar"><i>${{ ok: '✓', parcial: '½', nao: '×' }[s] || ''}</i></button></div>`;
  });
  return o + '</div>';
}

function telaProvas() {
  const h = hoje(), d = DAYS[inicial()].d;
  let o = voltar + '<h1>Provas</h1><p class="mut" style="margin:6px 0 12px">Toque na prova para anotar seu tempo. Os próximos treinos se ajustam sozinhos.</p>';
  for (const p of DATA.races) {
    const s = S.provas[p.w];
    o += dobra('p' + p.w, `<span class="rl"><span>${esc(p.nm)}<small>${curta(p.d)}</small></span><b>${s ? mmss(s) + (s <= p.goal ? ' ✓' : '') : 'meta ' + mmss(p.goal)}</b></span>`,
      `<p>${esc(p.st)}.</p>${campoTempo(p.w, 'p' + p.w)}` + (s ? `<p style="margin-top:8px">${s <= p.goal ? 'Meta batida!' : 'Faltaram ' + (s - p.goal) + ' s para a meta de ' + mmss(p.goal) + '.'}</p>` : ''));
  }
  o += '<p class="mut" style="margin-top:12px">As datas são sugestões. Sem prova por perto? Faça o teste sozinho, em percurso plano ou pista.</p>';
  o += dobra('ritmos', 'Meus ritmos', `<p class="mut">Calculados com 5 km em ${mmss(ref(d))}. Tempos por km.</p>` + Object.entries(DATA.zones).map(([k, z]) => `<div class="zone"><span>${esc(z.n)}</span><b>${ritmo(k, d)}</b></div>`).join(''));
  o += dobra('ajuste', 'Voltei de lesão ou doença', `<p>Coloque quanto você faria hoje nos 5 km, e os treinos passam a usar esse tempo.</p><form class="time" id="ajuste"><input inputmode="numeric" maxlength="2" name="m" aria-label="Minutos" placeholder="min" value="${S.ajuste ? Math.floor(S.ajuste.s / 60) : ''}"><input inputmode="numeric" maxlength="2" name="s" aria-label="Segundos" placeholder="seg" value="${S.ajuste ? String(S.ajuste.s % 60).padStart(2, '0') : ''}"><button>Salvar</button></form>${S.ajuste ? `<p class="mut" style="margin-top:8px">Valendo desde ${curta(S.ajuste.d)}. Para tirar, apague os números e salve.</p>` : ''}`);
  return o;
}

function telaProgresso() {
  const h = hoje(), tr = DAYS.filter(treino), feitos = tr.filter(x => (S.dias[x.d] || {}).s === 'ok').length;
  const km = tr.reduce((a, x) => a + kmFeito(x), 0), tot = tr.reduce((a, x) => a + x.km, 0);
  const best = Math.min(BASE, melhor5());
  const px = DATA.races.find(p => p.d >= h && !S.provas[p.w]), falta = px && Math.round((dt(px.d) - dt(h)) / 864e5);
  let o = `<h1>Evolução do Renan</h1><section class="hero" style="margin-top:14px">${PISTA}<div class="nums"><div><b>${mmss(best)}</b><span>melhor 5 km</span></div><div><b>${best <= META ? 'Sub-17!' : best - META + ' s'}</b><span>${best <= META ? 'meta batida' : 'para o sub-17'}</span></div></div>${linhaMeta()}</section>`;
  o += `<div class="stats"><div class="card"><b>${feitos}</b><span class="mut">de ${tr.length} treinos</span></div><div class="card"><b>${br(km)}</b><span class="mut">de ${br(tot)} km</span></div></div>` + telaMedalhas();
  o += `<button class="card go" style="margin-top:22px" data-a="ir-provas"><span><b>Provas</b><small>${px ? `Próxima: ${esc(px.nm)}, ${falta === 0 ? 'hoje' : falta === 1 ? 'amanhã' : 'em ' + falta + ' dias'}` : 'Resultados do ano'}</small></span><i>›</i></button>`;
  o += '<button class="card go" data-a="ir-guia"><span><b>Exercícios e guia</b><small>Força, mobilidade e o que fazer com dor</small></span><i>›</i></button>';
  o += dobra('meses', 'Km por mês', MES.map((m, i) => {
    const ds = DAYS.filter(x => +x.d.slice(5, 7) === i + 1), a = ds.reduce((s, x) => s + kmFeito(x), 0), b = ds.reduce((s, x) => s + x.km, 0);
    return `<div class="mrow"><span>${m}</span><div class="meter"><i style="width:${Math.min(100, a / b * 100)}%"></i></div><span>${br(a)} de ${br(b)}</span></div>`;
  }).join(''));
  return o + dobra('copia', 'Cópia de segurança', '<p>Suas marcações ficam só neste celular. Salve uma cópia antes de trocar de aparelho ou limpar os dados do Chrome.</p><div class="pair"><button class="sec" data-a="exportar">Salvar cópia</button><button class="sec" data-a="importar">Restaurar</button></div><input type="file" id="arq" accept=".json,application/json" hidden>');
}

function telaGuia() {
  const it = r => `<div class="ex"><h3>${esc(r[0])}</h3><p>${esc(r[1])}${r[2] !== '-' && r.length > 3 ? ', descanso de ' + esc(r[2]) : ''}.</p><p class="mut">${esc(r.length > 3 ? r[3] : r[2])}.</p></div>`;
  let o = voltar + '<h1>Exercícios e guia</h1><h2>Exercícios</h2><p class="mut">Depois da corrida. Força leve: 2 séries em vez de 3, sem carga.</p>';
  DATA.forca.forEach(([t, rows], i) => { o += dobra('f' + i, esc(t), rows.map(it).join('')); });
  o += '<h2>Guia</h2>';
  DATA.guia.forEach(([t, rows], i) => { o += dobra('g' + i, esc(t), rows.map(it).join('')); });
  return o;
}

const TELAS = { hoje: telaHoje, plano: telaPlano, provas: telaProvas, progresso: telaProgresso, guia: telaGuia };
function render(topo) {
  const y = scrollY, mx = document.querySelector('.months')?.scrollLeft;
  view.innerHTML = TELAS[tab]();
  document.querySelectorAll('#tabs button').forEach(b => { const on = b.dataset.tab === (tab === 'provas' || tab === 'guia' ? 'progresso' : tab); b.classList.toggle('on', on); on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); });
  const m = document.querySelector('.months');
  if (m) { if (mx !== undefined) m.scrollLeft = mx; else { const b = m.querySelector('.on'); m.scrollLeft = b.offsetLeft - m.clientWidth / 2 + b.offsetWidth / 2; } }
  scrollTo(0, topo ? 0 : y);
}
function ir(t, estado = true) {
  if (estado && t !== tab) history.pushState({ t }, '');
  abertos.clear();
  tab = t; render(true);
}
addEventListener('popstate', e => {
  if (T) {
    if (rodando() && !confirm('Sair do cronômetro? A contagem será perdida.')) return history.pushState({ t: 'hoje' }, '');
    return fecharT();
  }
  tab = e.state?.t || 'hoje'; abertos.clear(); render(true);
});
document.getElementById('tabs').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.tab === 'hoje') dia = inicial();
  if (b.dataset.tab === 'plano') mes = null;
  ir(b.dataset.tab);
});

view.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const a = b.dataset.a, v = +b.dataset.v;
  if (a === 'ant' || a === 'prox') { dia += a === 'ant' ? -1 : 1; abertos.clear(); render(true); }
  else if (a === 'dia') { dia = v; abertos.clear(); render(true); }
  else if (a === 'timer') abrirTimer();
  else if (a === 'share') compartilhar();
  else if (a === 'hoje') { dia = inicial(); render(true); }
  else if (['ok', 'parcial', 'nao'].includes(a)) { marcar(DAYS[dia].d, a); render(); view.querySelector('.tri')?.scrollIntoView({ block: 'nearest' }); }
  else if (a === 'dor') {
    const r = S.dias[DAYS[dia].d];
    if (r.dor === v) delete r.dor; else r.dor = v;
    salvar(); render(); view.querySelector('.alert')?.scrollIntoView({ block: 'nearest' });
  }
  else if (a === 'mes') { mes = v; render(true); }
  else if (a === 'abrir') { dia = v; ir('hoje'); }
  else if (a === 'check') { const d = DAYS[v].d, s = (S.dias[d] || {}).s; marcar(d, s || 'ok'); render(); }
  else if (a === 'forca') {
    const x = DAYS[dia].x; ir('guia'); abertos.add(/rotina A/.test(x) ? 'f0' : /rotina B/.test(x) ? 'f1' : 'f2'); render(true);
  }
  else if (a === 'ir-provas') ir('provas');
  else if (a === 'ir-guia') ir('guia');
  else if (a === 'voltar') history.back();
  else if (a === 'exportar') exportar();
  else if (a === 'importar') document.getElementById('arq').click();
});

view.addEventListener('toggle', e => {
  const k = e.target.dataset?.k;
  if (k && e.target.isConnected) e.target.open ? abertos.add(k) : abertos.delete(k);
}, true);
view.addEventListener('input', e => {
  if (e.target.id !== 'nota') return;
  const d = DAYS[dia].d, r = S.dias[d] || (S.dias[d] = {}), t = e.target.value;
  if (t.trim()) r.nota = t; else delete r.nota;
  if (!Object.keys(r).length) delete S.dias[d];
  salvar();
});
view.addEventListener('change', async e => {
  if (e.target.id === 'km') {
    const antes = ganhas();
    const d = DAYS[dia].d, t = e.target.value.trim().replace(',', '.'), n = Number(t), r = S.dias[d] || (S.dias[d] = {});
    if (t && !(n >= 0 && n <= 60)) { e.target.value = r.km !== undefined ? String(r.km).replace('.', ',') : ''; aviso('Digite um valor entre 0 e 60 km.'); }
    else { if (t) r.km = n; else delete r.km; if (salvar()) aviso('Km salvo' + (novaMedalha(antes) ? `. Medalha: ${novaMedalha(antes)}` : '')); }
    if (!Object.keys(r).length) delete S.dias[d];
  }
  if (e.target.id === 'arq' && e.target.files[0]) {
    const f = e.target.files[0]; e.target.value = '';
    let n = null; try { n = valido(JSON.parse(await f.text())); } catch {}
    if (!n) return aviso('Esse arquivo não é uma cópia deste app.');
    if (!confirm('Substituir as marcações deste celular pelas da cópia?')) return;
    S = n; if (salvar()) aviso('Cópia restaurada'); render();
  }
});
function tempo(f, min, max) {
  const m = f.m.value.trim(), s = f.s.value.trim();
  if (!m && !s) return null;
  if (!/^\d{1,2}$/.test(m) || !/^\d{0,2}$/.test(s) || +s > 59) return NaN;
  const t = +m * 60 + +s; return t >= min && t <= max ? t : NaN;
}
view.addEventListener('submit', e => {
  e.preventDefault(); const f = e.target;
  if (f.id === 'ajuste') {
    const t = tempo(f.elements, 720, 2400); if (Number.isNaN(t)) return aviso('Confira o tempo. Exemplo: 18 e 40.');
    S.ajuste = t ? { d: DAYS[inicial()].d, s: t } : null;
    if (salvar()) aviso(t ? 'Ritmos ajustados' : 'Ajuste removido');
  } else {
    const p = DATA.races.find(q => q.w === +f.dataset.prova), k = p.m / 1000, t = tempo(f.elements, 150 * k, 480 * k), antes = ganhas();
    if (Number.isNaN(t)) return aviso(`Confira o tempo. Exemplo: ${Math.floor(p.goal / 60)} e ${p.goal % 60}.`);
    if (t) { S.provas[p.w] = t; if (p.d <= hoje()) S.dias[p.d] = { ...S.dias[p.d], s: 'ok' }; } else delete S.provas[p.w];
    if (salvar()) aviso(!t ? 'Resultado removido' : t <= p.goal ? 'Meta batida, Renan! Resultado salvo.' : 'Resultado salvo') || novaMedalha(antes) && aviso(`Resultado salvo. Medalha: ${novaMedalha(antes)}`);
  }
  document.activeElement?.blur(); render();
});

function exportar() {
  const u = URL.createObjectURL(new Blob([JSON.stringify(S)], { type: 'application/json' })), a = document.createElement('a');
  a.href = u; a.download = `treino-sub17-${hoje()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000);
  aviso('Cópia salva em Downloads');
}

let ultimo = hoje();
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && rodando()) acesa();
  if (document.hidden || hoje() === ultimo) return;
  ultimo = hoje(); dia = inicial(); mes = null; render(true);
});
history.replaceState({ t: 'hoje' }, '');
render(true);
navigator.storage?.persist?.();
if ('serviceWorker' in navigator) {
  const tinha = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => tinha && !T && location.reload());
  navigator.serviceWorker.register('sw.js');
}
