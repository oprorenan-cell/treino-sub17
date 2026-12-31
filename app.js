'use strict';
const KEY = 'sub17-2027', BASE = 1100, META = 1019;
const DAYS = DATA.days, BYDATE = new Map(DAYS.map((x, i) => [x.d, i]));
const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const SEM = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const COR = { Descanso: '#8C96A0', Regenerativo: '#8DBF9B', Leve: '#4E9C6B', Longão: '#3F7FB5', Limiar: '#D69A1C', Tiros: '#DD6B2F', Subida: '#9560A8', Velocidade: '#CF4F74', Prova: '#C8402B', Teste: '#5F7388' };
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
  const r = S.dias[d] || {}, novo = r.s === s ? undefined : s;
  if (novo) r.s = novo; else delete r.s;
  if (novo === 'nao') delete r.km;
  if (!novo || novo === 'nao') delete r.dor;
  if (Object.keys(r).length) S.dias[d] = r; else delete S.dias[d];
  if (salvar() && !(tab === 'hoje' && novo)) aviso(!novo ? 'Marcação desfeita' : novo === 'ok' ? 'Treino concluído' : novo === 'parcial' ? 'Marcado como parcial' : 'Marcado como não feito');
}

function passos(x) {
  const forte = ['Tiros', 'Limiar', 'Velocidade', 'Subida'].includes(x.tp);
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
  let o = `<div class="brand"><b>Planilha do Renan</b><span class="mut">${contagem()}</span></div><div class="daynav"><button data-a="ant" aria-label="Dia anterior" ${dia ? '' : 'disabled'}>‹</button><div><strong>${quando[0].toUpperCase() + quando.slice(1)}, ${curta(x.d)}</strong><span class="mut">${h < DAYS[0].d && dia === 0 ? 'O plano começa neste dia' : `Semana ${x.w} de 53`}</span></div><button data-a="prox" aria-label="Próximo dia" ${dia < DAYS.length - 1 ? '' : 'disabled'}>›</button></div>`;
  if (dia !== inicial()) o += '<button class="back" data-a="hoje">Voltar para hoje</button>';
  o += `<section class="hero ${t ? '' : 'rest'}"><h1>${esc(x.nm)}</h1>`;
  if (t) o += `<div class="nums"><div><b>${br(x.km)} km</b><span>no total</span></div>` + (p ? `<div><b>${mmss(p.goal)}</b><span>meta</span></div><div><b>${mmss(Math.floor(p.goal / p.m * 1000))}</b><span>por km</span></div>` : x.z ? `<div><b>${ritmo(x.z, x.d)}</b><span>por km</span></div>` : '') + '</div>';
  o += '</section>';
  if (p && !r.s && DAYS.slice(Math.max(0, dia - 3), dia).some(y => (S.dias[y.d] || {}).dor >= 3)) o += '<p class="alert" role="alert"><b>Renan, você marcou dor nos últimos dias.</b> Adie esta prova e descanse. Faça só quando ficar 2 dias seguidos sem dor.</p>';
  o += passos(x);
  if (p) o += `<div class="card" style="margin-top:14px"><h3>Seu tempo na prova</h3>${campoTempo(p.w, 'h')}</div>`;
  o += `<button class="done ${r.s === 'ok' ? 'on' : ''}" data-a="ok" aria-pressed="${r.s === 'ok'}">${r.s === 'ok' ? '✓ Concluído' : 'Concluir'}</button>`;
  if (t && r.s && r.s !== 'nao') o += `<p class="lab" style="text-align:center">${r.s === 'ok' ? 'Boa, Renan! ' : ''}Sentiu dor?</p><div class="tri">${[[0, 'Não'], [3, 'Um pouco'], [5, 'Forte']].map(([v, l]) => `<button class="sec ${r.dor === v ? 'on' : ''}" data-a="dor" data-v="${v}" aria-pressed="${r.dor === v}">${l}</button>`).join('')}</div>`;
  if (r.dor >= 4) o += '<p class="alert" role="alert"><b>Pare de correr por enquanto.</b> Volte só depois de 2 dias seguidos sem dor. Se fizer mancar, doer à noite ou não melhorar em 1 semana, procure um médico.</p>';
  else if (r.dor === 3) o += '<p class="alert">Troque o próximo treino forte por um leve ou descanse.</p>';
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
      o += `<div class="wk"><div><b>Semana ${sem}</b></div><span class="mut">${br(ds.reduce((a, y) => a + kmFeito(y), 0))} de ${br(ds.reduce((a, y) => a + y.km, 0))} km</span></div><div class="list">`;
    }
    const s = (S.dias[x.d] || {}).s, lb = { ok: 'concluído', parcial: 'parcial', nao: 'não feito' }[s] || 'não marcado';
    o += `<div class="row ${x.d === h ? 'now' : ''}"><button class="open" data-a="abrir" data-v="${i}"><span class="dt">${SEM[dt(x.d).getDay()].slice(0, 3)}<b>${+x.d.slice(8)}</b></span><span class="bar" style="background:${COR[x.tp]}"></span><span class="nm">${esc(x.nm)}${treino(x) && !x.nm.includes(br(x.km) + ' km') ? `<small>${br(x.km)} km no total</small>` : ''}</span></button>` +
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
  const best = Math.min(BASE, ...DATA.races.filter(p => p.m === 5000 && S.provas[p.w]).map(p => S.provas[p.w]));
  const px = DATA.races.find(p => p.d >= h && !S.provas[p.w]), falta = px && Math.round((dt(px.d) - dt(h)) / 864e5);
  let o = `<h1>Evolução do Renan</h1><section class="hero" style="margin-top:14px"><div class="nums"><div><b>${mmss(best)}</b><span>melhor 5 km</span></div><div><b>${best <= META ? 'Sub-17!' : best - META + ' s'}</b><span>${best <= META ? 'meta batida' : 'para o sub-17'}</span></div></div></section>`;
  o += `<div class="stats"><div class="card"><b>${feitos}</b><span class="mut">de ${tr.length} treinos</span></div><div class="card"><b>${br(km)}</b><span class="mut">de ${br(tot)} km</span></div></div>`;
  o += `<button class="card go" data-a="ir-provas"><span><b>Provas</b><small>${px ? `Próxima: ${esc(px.nm)}, ${falta === 0 ? 'hoje' : falta === 1 ? 'amanhã' : 'em ' + falta + ' dias'}` : 'Resultados do ano'}</small></span><i>›</i></button>`;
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
addEventListener('popstate', e => { tab = e.state?.t || 'hoje'; abertos.clear(); render(true); });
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
    const d = DAYS[dia].d, t = e.target.value.trim().replace(',', '.'), n = Number(t), r = S.dias[d] || (S.dias[d] = {});
    if (t && !(n >= 0 && n <= 60)) { e.target.value = r.km !== undefined ? String(r.km).replace('.', ',') : ''; aviso('Digite um valor entre 0 e 60 km.'); }
    else { if (t) r.km = n; else delete r.km; if (salvar()) aviso('Km salvo'); }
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
    const p = DATA.races.find(q => q.w === +f.dataset.prova), k = p.m / 1000, t = tempo(f.elements, 150 * k, 480 * k);
    if (Number.isNaN(t)) return aviso(`Confira o tempo. Exemplo: ${Math.floor(p.goal / 60)} e ${p.goal % 60}.`);
    if (t) { S.provas[p.w] = t; if (p.d <= hoje()) S.dias[p.d] = { ...S.dias[p.d], s: 'ok' }; } else delete S.provas[p.w];
    if (salvar()) aviso(!t ? 'Resultado removido' : t <= p.goal ? 'Meta batida, Renan! Resultado salvo.' : 'Resultado salvo');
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
  if (document.hidden || hoje() === ultimo) return;
  ultimo = hoje(); dia = inicial(); mes = null; render(true);
});
history.replaceState({ t: 'hoje' }, '');
render(true);
navigator.storage?.persist?.();
if ('serviceWorker' in navigator) {
  const tinha = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => tinha && location.reload());
  navigator.serviceWorker.register('sw.js');
}
