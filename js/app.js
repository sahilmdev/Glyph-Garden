/* Glyph Garden — app: state, layout, main loop and every interface feature
   Loaded in order: engine.js → animals.js → app.js (plain scripts sharing one global scope). */
/* ---------- state + persistence ---------- */
const ORDER = ['minnow', 'hatchling', 'turtle', 'manta', 'hammerhead', 'orca', 'puffer', 'angler', 'nudibranch', 'penguin', 'owl', 'eagle', 'dove', 'swallow', 'colony', 'moth', 'ant', 'snake', 'chameleon', 'fox', 'seeds', 'dragon'];
const KEYS = ORDER.filter(k => ANIMALS[k]).concat(Object.keys(ANIMALS).filter(k => !ORDER.includes(k)));
let cur = KEYS[0], A = ANIMALS[cur], T = {};
function defaultsFor(k) { return Object.assign({}, BASE, ANIMALS[k].defaults); }
function load(k) { let s = {}; try { s = JSON.parse(localStorage.getItem('ascii-zoo6:t:' + k) || '{}'); } catch (e) {} return Object.assign(defaultsFor(k), s); }
function save() { try { localStorage.setItem('ascii-zoo6:t:' + cur, JSON.stringify(T)); } catch (e) {} }

/* ---------- layout ---------- */
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight;
  for (const c of [art, gridC]) { c.width = Math.round(W * DPR); c.height = Math.round(H * DPR); c.style.width = W + 'px'; c.style.height = H + 'px'; }
  cw = clamp(Math.round(W / 124 / T.detail * (typeof QF === 'number' ? QF : 1)), 5, 24); ch = Math.round(cw * 1.45);
  const nc = Math.ceil(W / cw), nr = Math.ceil(H / ch);
  if (nc !== cols || nr !== rows) {
    cols = nc; rows = nr; const n = cols * rows;
    pflag = new Uint8Array(n); pglyph = new Uint16Array(n); flag = new Uint8Array(n); fill = new Uint32Array(n); colr = new Uint32Array(n); glyph = new Uint16Array(n);
    energy = new Float32Array(n); energyTmp = new Float32Array(n);
  }
  base = clamp(Math.min(W, H) * .2, 80, 190) * A.scale;
  drawGrid();
}
function drawGrid() {
  const g = gctx; g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = `rgb(${BG})`; g.fillRect(0, 0, gridC.width, gridC.height);
  if (FX.tint) { const gr = g.createRadialGradient(gridC.width / 2, 0, 0, gridC.width / 2, 0, gridC.height * .9); gr.addColorStop(0, `rgba(${FX.tint[0]},${FX.tint[1]},${FX.tint[2]},${(FX.tint[3] * .45).toFixed(3)})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, gridC.width, gridC.height); }
  g.strokeStyle = `rgba(${TH.grid[0]},${TH.grid[1]},${TH.grid[2]},${Math.min(1, TH.grid[3] * T.grid).toFixed(3)})`; g.lineWidth = 1; g.beginPath();
  for (let i = 0; i <= cols; i++) { const x = Math.round(i * cw * DPR) + .5; g.moveTo(x, 0); g.lineTo(x, H * DPR); }
  for (let j = 0; j <= rows; j++) { const y = Math.round(j * ch * DPR) + .5; g.moveTo(0, y); g.lineTo(W * DPR, y); }
  g.stroke();
}
const CHROMIUM = !!(navigator.userAgentData && navigator.userAgentData.brands && navigator.userAgentData.brands.some(b => /Chrom|Edge/.test(b.brand))) ||
  (/Chrome\//.test(navigator.userAgent) && !/Firefox|Edg\/[0-9]+.*Mobile/.test(navigator.userAgent));
function applyGlass() {
  const r = document.documentElement.style, sw = A.swatch;
  r.setProperty('--blur', T.blur + 'px'); r.setProperty('--tint', T.tint); r.setProperty('--edge', T.edge);
  const g = document.getElementById('search');
  if (g) {
    const base = `blur(${T.blur}px) saturate(1.5)`;
    const f = CHROMIUM && T.refraction > 0 ? `url(#liquid-glass) ${base}` : base;   // SVG backdrop filters only work in Chromium
    g.style.backdropFilter = f; g.style.webkitBackdropFilter = base;
    document.getElementById('lgDisp').setAttribute('scale', T.refraction);
    document.getElementById('lgTurb').setAttribute('baseFrequency', `${T.ripple} ${(T.ripple * 1.5).toFixed(4)}`);
  }
  r.setProperty('--radius', T.radius + 'px'); r.setProperty('--width', T.width + 'px');
  const ac = PAL ? PAL.m : sw, t3 = turn(ac[0], ac[1], ac[2]); r.setProperty('--accent', `rgb(${c8(t3[0])},${c8(t3[1])},${c8(t3[2])})`);
}

/* ---------- loop ---------- */
function step(dt) {
  time += dt; populate(false);
  for (const a of creatures) { a.depth = depthOf(a.roll); a.span = base * a.depth * T.size * (a.big || 1) * FX.breath; }
  fxStep(dt);
  for (const a of creatures) {
    A.update(a, dt); if (passed(a)) { reenter(a); if (a._p) snap(a); }
    if (a.pet > 0) { a.pet -= dt; const k = 1 - Math.max(0, a.pet) / 1.6; a.spinA = (k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2) * TAU; }
    else a.spinA = 0;
  }
  for (const it of items) {
    if (it.type === 'food') { it.y += it.vy * dt; it.x += Math.sin(time * 1.4 + it.seed * 9) * 8 * dt; }
    if (it.type === 'light' && Math.random() < dt * 8) shed(it.x + rand(-20, 20), it.y + rand(-20, 20), .4);
    if (time - it.born > it.life) it.life = 0;
  }
  items = items.filter(i => i.life > 0);
}
function render(dt) {
  { const f = pflag; pflag = flag; flag = f.length === pflag.length ? f : new Uint8Array(pflag.length); const g = pglyph; pglyph = glyph; glyph = g.length === pglyph.length ? g : new Uint16Array(pglyph.length); }
  flag.fill(0);
  for (const it of items) {
    const age = time - it.born, k = Math.min(1, age * 2.5) * Math.min(1, (it.life - age) * 1.5);
    if (it.type === 'food') dot(it.x, it.y, '*', [255, 205, 130], 1 - k);
    else {
      const o = { x: it.x, y: it.y, span: it.size * (it.type === 'flower' ? Math.min(1, age * 2.5) : 1), rot: 0, mu: 1, mv: 1, depth: .3 + .7 * k, id: it.id, seed: it.seed || 0 };
      raster(o, it.type === 'flower' ? flowerShape : lightShape, 1);
    }
  }
  for (const a of creatures) raster(a, A.shape, A.reachOf ? A.reachOf(a) : A.reach);
  fxRender();
  diffuse(dt);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.clearRect(0, 0, W, H);
  drawTrail();
  ctx.font = `600 ${Math.round(ch * .74)}px ui-monospace, "SF Mono", Menlo, Consolas, monospace`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  drawCells();
}
let last = performance.now();
/* auto quality: if work per frame stays over budget, enlarge cells a little (never below the user's choice by more than 40%) */
let QF = 1, slowT = 0, workEma = 8;
const STEP = 1 / 60; let simAcc = 0;
const LERP = ['x', 'y', 'rot', 'heading', 'span', 'face', 'mu'];
function snap(a) { const o = a._p || (a._p = {}); for (const k of LERP) o[k] = a[k]; }
function frame(now) {
  const dt = Math.min(.1, (now - last) / 1000); last = now;
  if (W !== innerWidth || H !== innerHeight) resize();
  if (cols && rows) {
    const t0 = performance.now();
    simAcc = Math.min(simAcc + dt, STEP * 4); simDt = STEP;
    while (simAcc >= STEP) { for (const a of creatures) snap(a); step(STEP); simAcc -= STEP; }
    // draw between the last two simulation states so motion never stutters on uneven frames
    const k = simAcc / STEP, saved = [];
    for (const a of creatures) {
      const p = a._p; if (!p || Math.abs(a.x - p.x) + Math.abs(a.y - p.y) > Math.max(120, a.span)) continue; const cur = {}; for (const q of LERP) cur[q] = a[q]; saved.push([a, cur]);
      a.x = p.x + (a.x - p.x) * k; a.y = p.y + (a.y - p.y) * k; a.rot = p.rot + angDiff(p.rot, a.rot) * k;
      a.span = p.span + (a.span - p.span) * k; a.face = p.face + (a.face - p.face) * k;
      if (Math.sign(p.mu) === Math.sign(a.mu)) a.mu = p.mu + (a.mu - p.mu) * k;
      // idle breathing: a slow, slightly irregular swell and bob so nothing ever looks frozen
      const br = Math.sin(time * .8 + a.phase2) + .45 * Math.sin(time * 2.1 + a.phase2 * 3.7);
      a.span *= 1 + .014 * br; a.y += a.span * .018 * Math.sin(time * 1.15 + a.phase2 * 1.9);
    }
    render(dt);
    for (const [a, cur] of saved) Object.assign(a, cur);
    workEma += (performance.now() - t0 - workEma) * .05;
    if (workEma > 14 && QF < 1.5 && !document.hidden) { slowT += dt; if (slowT > 2) { QF = Math.min(1.5, QF * 1.1); slowT = 0; workEma = 8; resize(); } } else slowT = 0;
  }
  requestAnimationFrame(frame);
}

/* ---------- interaction ---------- */
addEventListener('pointermove', e => { mouse.x = e.clientX; mouse.y = e.clientY; mouse.on = true; mouse.t = performance.now(); });
document.addEventListener('pointerleave', () => mouse.on = false);
addEventListener('blur', () => mouse.on = false);
/* click an animal to pet it (it spins and glows); click empty space for the animal's own reaction */
function hitAnimal(x, y) {
  for (let i = creatures.length - 1; i >= 0; i--) { const a = creatures[i]; if (Math.hypot(a.x - x, a.y - y) < Math.max(16, a.span * .34)) return a; }
  return null;
}
function petAnimal(a) {
  a.pet = 1.6; a.vx *= .3; a.vy *= .3; stamp(a.x, a.y, 3, 1.2);
  for (let i = 0; i < 6; i++) parts.push({ kind: 'confetti', x: a.x + rand(-12, 12), y: a.y - a.span * .25, vx: rand(-40, 40), vy: rand(-140, -80), ch: '♥', col: [255, 120, 170], lcol: [225, 70, 120], f: 0, life: rand(1.1, 1.6), g: 60 });
}
document.addEventListener('pointerdown', e => {
  if (e.target !== art) return;
  const hit = hitAnimal(e.clientX, e.clientY);
  if (hit) petAnimal(hit); else A.tap(e.clientX, e.clientY);
});

/* ---------- UI ---------- */
const panel = $('#panel'), pbody = $('#pbody'), settings = $('#settings');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (v, st) => st >= 1 ? String(Math.round(v)) : (+v).toFixed(st < .01 ? 3 : 2);
function buildPanel() {
  $('#ptitle').textContent = A.name + ' tweaks'; pbody.innerHTML = '<div class="mnote">Hover a control for what it does. Double-click a name to reset it.</div>';
  const groups = [['MOVEMENT', MOVE], ...A.controls, ['LOOK', LOOK], ['SEARCH GLASS', GLASS]];
  const rowsByKey = {};
  for (const [title, list] of groups) {
    const h = document.createElement('div'); h.className = 'sec'; h.textContent = title; pbody.appendChild(h);
    for (const c of list) {
      if (c.toggle) {
        const t = document.createElement('div'); t.className = 'tog' + (T[c.k] ? ' on' : ''); t.tabIndex = 0; t.setAttribute('role', 'switch'); t.title = c.h || '';
        t.innerHTML = `<span>${c.l}</span><span class="sw"></span>`;
        t.onclick = () => { T[c.k] = !T[c.k]; t.classList.toggle('on', T[c.k]); save(); refreshOff(); };
        t.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); t.click(); } };
        pbody.appendChild(t); continue;
      }
      const row = document.createElement('div'); row.className = 'row'; row.title = c.h || '';
      row.innerHTML = `<label><span>${c.l}</span><output>${fmt(T[c.k], c.step)}</output></label><input type="range" min="${c.min}" max="${c.max}" step="${c.step}" value="${T[c.k]}" aria-label="${c.l}">`;
      const inp = row.querySelector('input'), out = row.querySelector('output');
      const fillBar = () => inp.style.setProperty('--p', ((inp.value - c.min) / (c.max - c.min) * 100) + '%'); fillBar();
      row.querySelector('label').ondblclick = () => { inp.value = defaultsFor(cur)[c.k]; inp.dispatchEvent(new Event('input')); };
      inp.addEventListener('input', () => {
        T[c.k] = parseFloat(inp.value); out.textContent = fmt(T[c.k], c.step); fillBar(); save();
        if (c.k === 'detail') resize();
        if (c.k === 'grid') drawGrid();
        if (c.k === 'hue') { setHue(T.hue); setTrailColor(A.trail); applyGlass(); }
        if (GLASS.some(g => g.k === c.k)) applyGlass();
      });
      if (c.off) rowsByKey[c.k] = [row, c.off];
      pbody.appendChild(row);
    }
  }
  // colour palette row at the top of LOOK
  const lookSec = [...pbody.querySelectorAll('.sec')].find(x => x.textContent === 'LOOK');
  if (lookSec) {
    const row = document.createElement('div'); row.className = 'palrow'; row.title = 'Recolour the animal. Natural keeps its real colours.';
    const draw = () => {
      row.innerHTML = '<label class="pallab">Colour</label><div class="pals">' + PALETTES.map(([h, n]) =>
        `<button class="pal${(T.palette || '') === h ? ' on' : ''}" data-h="${h}" title="${n}" aria-label="${n}" style="${h ? 'background:' + h : ''}">${h ? '' : '◐'}</button>`).join('') +
        `<label class="pal custom${T.palette && !PALETTES.some(p => p[0] === T.palette) ? ' on' : ''}" title="Pick any colour"><input type="color" value="${T.palette || '#7aa7ff'}" aria-label="Custom colour">+</label></div>`;
      row.querySelectorAll('button.pal').forEach(b => b.onclick = () => apply(b.dataset.h));
      row.querySelector('input').oninput = e => apply(e.target.value);
    };
    const apply = h => { T.palette = h; save(); setPalette(); setTrailColor(A.trail); applyGlass(); draw(); };
    draw(); lookSec.after(row);
  }
  function refreshOff() { for (const k in rowsByKey) { const [row, dep] = rowsByKey[k]; row.classList.toggle('off', !!T[dep]); } }
  refreshOff();
}

/* ---------- preferences ---------- */
const PKEY = 'ascii-zoo5:prefs';
function readJSON(k) { try { return JSON.parse(localStorage.getItem(k) || '{}') || {}; } catch (e) { return {}; } }
const DEF_LINKS = [
  { t: 'YouTube', u: 'https://www.youtube.com' }, { t: 'Gmail', u: 'https://mail.google.com' }, { t: 'GitHub', u: 'https://github.com' },
  { t: 'Wikipedia', u: 'https://www.wikipedia.org' }, { t: 'Reddit', u: 'https://www.reddit.com' }, { t: 'Maps', u: 'https://maps.google.com' }];
const P = Object.assign({ name: '', weather: false, city: '', lat: null, lon: null, place: '', units: 'c', tod: 'auto', season: 'auto',
  visitors: true, typing: true, light: false, theme: 'auto', keywords: [], hotkeys: {}, numKeys: false, suggest: 'google', history: true, recent: [], curious: true,
  clock: { fmt: 'auto', sec: false, date: false, big: false }, greetMode: 'sometimes', greetCustom: [], tipsSeen: false, rotate: 'off', favs: KEYS.slice(), links: [], note: '', welcomed: false, sightings: 0 }, readJSON(PKEY));
if (!Array.isArray(P.links) || JSON.stringify(P.links) === JSON.stringify(DEF_LINKS)) P.links = []; // old builds pre-filled these
if (!Array.isArray(P.recent)) P.recent = []; if (!Array.isArray(P.greetCustom)) P.greetCustom = [];
P.clock = Object.assign({ fmt: 'auto', sec: false, date: false, big: false }, P.clock);
if (!Array.isArray(P.keywords)) P.keywords = []; if (!P.hotkeys || typeof P.hotkeys !== 'object') P.hotkeys = {};
P.favs = (P.favs || []).filter(k => ANIMALS[k]); if (!P.favs.length) P.favs = KEYS.slice();
function nice(n) { n = (n || '').trim(); return n && n[0].toLocaleUpperCase() + n.slice(1); }
function saveP() { try { localStorage.setItem(PKEY, JSON.stringify(P)); } catch (e) {} }

let toastT;
function toast(msg, ms = 3200, action, fn) {
  const t = $('#toast'); t.textContent = msg; t.classList.toggle('act', !!action);
  if (action) { const b = document.createElement('button'); b.className = 'tbtn'; b.textContent = action; b.onclick = () => { fn(); t.classList.remove('show'); }; t.appendChild(b); }
  t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms);
}

/* ---------- animal picker + rotation ---------- */
function buildAnimalMenu() {
  const g = $('#agrid'); g.innerHTML = '';
  KEYS.forEach((k, i) => {
    const a = ANIMALS[k], fav = P.favs.includes(k), d = document.createElement('div');
    d.className = 'aitem' + (k === cur ? ' on' : '');
    d.innerHTML = `<button class="apick" data-k="${k}" role="menuitem"><span class="dot" style="background:rgb(${a.swatch})"></span>${a.name}<kbd>${P.numKeys && i < 9 ? i + 1 : ''}</kbd></button>` +
      `<button class="star${fav ? ' on' : ''}" data-k="${k}" aria-pressed="${fav}" aria-label="Include ${a.name} in rotation">${fav ? '★' : '☆'}</button>`;
    g.appendChild(d);
  });
  for (const b of $('#rotateSeg').children) b.classList.toggle('on', b.dataset.v === P.rotate);
}
function toggleMenu(force) {
  const m = $('#animalMenu'), open = force !== undefined ? force : m.hidden;
  m.hidden = !open; $('#animalBtn').setAttribute('aria-expanded', open); if (open) buildAnimalMenu();
}
$('#animalBtn').onclick = () => toggleMenu();
$('#agrid').onclick = e => {
  const p = e.target.closest('.apick'), s = e.target.closest('.star');
  if (p) { select(p.dataset.k); buildAnimalMenu(); }
  if (s) {
    const k = s.dataset.k, i = P.favs.indexOf(k);
    if (i >= 0) { if (P.favs.length > 1) P.favs.splice(i, 1); else toast('Keep at least one animal in the rotation'); } else P.favs.push(k);
    saveP(); buildAnimalMenu();
  }
};
$('#rotateSeg').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  P.rotate = b.dataset.v; saveP(); buildAnimalMenu();
  toast({ off: 'You will always see ' + A.name, tab: 'A new starred animal on every tab', daily: 'A new starred animal each day' }[P.rotate]);
};
function pickStart() {
  let saved = null; try { saved = localStorage.getItem('ascii-zoo5:current'); } catch (e) {}
  const pool = P.favs.length ? P.favs : KEYS;
  if (P.rotate === 'tab') { const o = pool.filter(k => k !== saved); return (o.length ? o : pool)[(Math.random() * (o.length || pool.length)) | 0]; }
  if (P.rotate === 'daily') { const d = new Date(), day = Math.floor((d - d.getTimezoneOffset() * 6e4) / 864e5); return pool[day % pool.length]; }
  return ANIMALS[saved] ? saved : KEYS[0];
}
function select(k) {
  cur = k; A = ANIMALS[k]; T = load(k);
  creatures = []; items = []; parts = parts.filter(p => !p.life); setHue(T.hue);
  resize(); energy.fill(0); energyTmp.fill(0);
  setPalette(); applyGlass(); buildPanel(); populate(true); applyScene(true);
  $('#animalName').textContent = A.name; $('#animalDot').style.background = `rgb(${A.swatch})`;
  try { localStorage.setItem('ascii-zoo5:current', k); } catch (e) {}
  if (P.welcomed) setTimeout(() => maybeVisitor(.12), 1500);
}

/* ---------- tweaks panel ---------- */
$('#tweaksBtn').onclick = () => { settings.classList.remove('open'); panel.classList.toggle('open'); };
$('#closeBtn').onclick = () => panel.classList.remove('open');
$('#resetBtn').onclick = () => { try { localStorage.removeItem('ascii-zoo6:t:' + cur); } catch (e) {} select(cur); };
$('#copyBtn').onclick = async () => {
  try { await navigator.clipboard.writeText(JSON.stringify({ animal: cur, ...T }, null, 2)); $('#copyBtn').textContent = 'Copied'; }
  catch (e) { $('#copyBtn').textContent = 'Failed'; }
  setTimeout(() => $('#copyBtn').textContent = 'Copy', 1200);
};

/* ---------- search + shortcuts ---------- */
/* search keywords are entirely user-defined: { k: 'yt', u: 'https://…%s' } */
const KW_IDEAS = [
  ['yt', 'https://www.youtube.com/results?search_query=%s', 'YouTube'], ['gh', 'https://github.com/search?q=%s', 'GitHub'],
  ['w', 'https://en.wikipedia.org/w/index.php?search=%s', 'Wikipedia'], ['r', 'https://www.reddit.com/search/?q=%s', 'Reddit'],
  ['maps', 'https://www.google.com/maps/search/%s', 'Google Maps'], ['img', 'https://www.google.com/search?tbm=isch&q=%s', 'Google Images']];
function parseShort(q) {
  const m = q.match(/^(\S+)\s+(.+)$/); if (!m) return null;
  const kw = P.keywords.find(x => x.k === m[1].toLowerCase());
  return kw ? { name: host(kw.u), url: kw.u.split('%s').join(encodeURIComponent(m[2])) } : null;
}
const looksLikeUrl = q => !/\s/.test(q) && /^(https?:\/\/)?[\w-]+(\.[\w-]+)+(:\d+)?(\/\S*)?$/i.test(q);
$('#q').addEventListener('input', () => {
  const q = $('#q').value.trim(), s = parseShort(q);
  const chip = s ? '→ ' + s.name : looksLikeUrl(q) ? '→ Open site' : '';
  $('#chip').textContent = chip; $('#chip').hidden = !chip;
  if (P.typing && q) FX.attract = 2.5;
});
function searchBoxCenter() { const r = $('#search').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }
$('#search').addEventListener('submit', e => {
  e.preventDefault(); const q = $('#q').value.trim(); if (!q) return;
  rememberSearch(q); closeSugg();
  if (P.typing) { const [x, y] = searchBoxCenter(); startle(x, y, 1); }
  const s = parseShort(q);
  if (s) { location.href = s.url; return; }
  if (looksLikeUrl(q)) { location.href = /^https?:\/\//i.test(q) ? q : 'https://' + q; return; }
  try {
    if (typeof browser !== 'undefined' && browser.search && browser.search.search) { browser.search.search({ query: q }); return; }
    if (typeof chrome !== 'undefined' && chrome.search && chrome.search.query) { chrome.search.query({ text: q, disposition: 'CURRENT_TAB' }); return; }
  } catch (err) {}
  location.href = 'https://www.google.com/search?q=' + encodeURIComponent(q);
});

/* ---------- suggestions + recent searches ---------- */
let suggItems = [], suggActive = -1, suggTimer = 0, suggSeq = 0;
function rememberSearch(q) {
  if (!P.history) return;
  P.recent = [q, ...P.recent.filter(x => x.toLowerCase() !== q.toLowerCase())].slice(0, 10); saveP();
}
/* Google works from a plain web page via JSONP; inside the extension both providers can be fetched directly */
function jsonp(url, ms = 3000) {
  return new Promise((res, rej) => {
    const cb = '__sg' + Math.random().toString(36).slice(2), sc = document.createElement('script');
    const done = () => { delete window[cb]; sc.remove(); };
    const to = setTimeout(() => { done(); rej(new Error('timeout')); }, ms);
    window[cb] = d => { clearTimeout(to); done(); res(d); };
    sc.onerror = () => { clearTimeout(to); done(); rej(new Error('blocked')); };
    sc.src = url + '&callback=' + cb; document.head.appendChild(sc);
  });
}
async function fetchSuggestions(q) {
  const enc = encodeURIComponent(q), inExt = location.protocol.endsWith('-extension:');
  if (P.suggest === 'duckduckgo' && inExt) {
    const j = await (await fetch('https://duckduckgo.com/ac/?type=list&q=' + enc)).json(); return j[1] || [];
  }
  if (inExt) { const j = await (await fetch('https://suggestqueries.google.com/complete/search?client=chrome&q=' + enc)).json(); return j[1] || []; }
  const j = await jsonp('https://suggestqueries.google.com/complete/search?client=chrome&q=' + enc); return j[1] || [];
}
function renderSugg(header) {
  const box = $('#sugg');
  if (!suggItems.length) { closeSugg(); return; }
  box.innerHTML = (header ? `<div class="shead"><span>${header}</span><button class="sclear" type="button">Clear</button></div>` : '') +
    suggItems.map((it, i) => `<div class="si${i === suggActive ? ' on' : ''}" role="option" id="si${i}" aria-selected="${i === suggActive}" data-i="${i}">
      <span class="sico">${it.recent ? '↺' : '⌕'}</span><span class="stxt">${esc(it.text)}</span>${it.recent ? `<button class="sx" type="button" data-i="${i}" aria-label="Forget ${esc(it.text)}">×</button>` : ''}</div>`).join('');
  box.hidden = false; $('#q').setAttribute('aria-expanded', 'true');
  box.style.maxHeight = Math.max(120, innerHeight - box.getBoundingClientRect().top - 72) + 'px';
  $('#q').setAttribute('aria-activedescendant', suggActive >= 0 ? 'si' + suggActive : '');
}
function closeSugg() { suggItems = []; suggActive = -1; $('#sugg').hidden = true; $('#q').setAttribute('aria-expanded', 'false'); }
function updateSugg() {
  const q = $('#q').value.trim(), seq = ++suggSeq;
  const rec = P.history ? P.recent : [];
  if (!q) { suggItems = rec.slice(0, 6).map(text => ({ text, recent: true })); suggActive = -1; return renderSugg(rec.length ? 'Recent searches' : ''); }
  const lq = q.toLowerCase(), mine = rec.filter(x => x.toLowerCase().includes(lq) && x.toLowerCase() !== lq).slice(0, 3).map(text => ({ text, recent: true }));
  suggItems = mine; suggActive = -1; renderSugg();
  if (P.suggest === 'off' || parseShort(q) || looksLikeUrl(q)) return;
  clearTimeout(suggTimer);
  suggTimer = setTimeout(async () => {
    try {
      const list = await fetchSuggestions(q); if (seq !== suggSeq) return;   // a newer keystroke won
      const seen = new Set(mine.map(m => m.text.toLowerCase()));
      suggItems = mine.concat(list.filter(t => !seen.has(String(t).toLowerCase())).slice(0, 8 - mine.length).map(text => ({ text: String(text) })));
      renderSugg();
    } catch (e) {}
  }, 140);
}
$('#q').addEventListener('input', updateSugg);
$('#q').addEventListener('focus', updateSugg);
$('#q').addEventListener('blur', () => setTimeout(closeSugg, 160));
$('#q').addEventListener('keydown', e => {
  if ($('#sugg').hidden) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault(); const n = suggItems.length;
    suggActive = e.key === 'ArrowDown' ? (suggActive + 1) % n : (suggActive - 1 + n) % n;
    $('#q').value = suggItems[suggActive].text; renderSugg($('#sugg .shead') ? 'Recent searches' : '');
  } else if (e.key === 'Escape') { e.stopPropagation(); closeSugg(); }
});
$('#sugg').addEventListener('mousedown', e => e.preventDefault());   // keep focus in the box
$('#sugg').addEventListener('click', e => {
  const x = e.target.closest('.sx'), c = e.target.closest('.sclear'), it = e.target.closest('.si');
  if (c) { P.recent = []; saveP(); closeSugg(); return; }
  if (x) { const t = suggItems[+x.dataset.i].text; P.recent = P.recent.filter(r => r !== t); saveP(); updateSugg(); return; }
  if (it) { $('#q').value = suggItems[+it.dataset.i].text; $('#search').requestSubmit(); }
});

/* ---------- quick links ---------- */
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return u; } };
function tileColor(s) { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return `hsl(${h % 360} 52% 42%)`; }
function favUrl(u) {
  try { const c = typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id && chrome.runtime.getManifest && chrome.runtime.getManifest();
    if (c && (c.permissions || []).includes('favicon')) return chrome.runtime.getURL('/_favicon/') + '?pageUrl=' + encodeURIComponent(u) + '&size=64'; } catch (e) {}
  return '';
}
function buildLinks() {
  const L = $('#links'); L.innerHTML = '';
  P.links.forEach((l, i) => {
    const a = document.createElement('a'); a.className = 'lk'; a.href = l.u; a.title = l.u;
    const label = l.t || host(l.u);
    const fav = favUrl(l.u);
    a.innerHTML = `<span class="ic" style="background:${tileColor(host(l.u))}">${esc(label[0].toUpperCase())}${fav ? `<img src="${esc(fav)}" alt="" onload="this.parentNode.classList.add('fv')" onerror="this.remove()">` : ''}</span><span class="lt">${esc(label)}</span><button class="x" data-i="${i}" aria-label="Remove ${esc(label)}">×</button>`;
    L.appendChild(a);
  });
  const solo = !P.links.length, b = document.createElement('button'); b.className = 'lk add' + (solo ? ' solo' : '');
  b.innerHTML = solo ? '<span class="ic">+</span><span class="lt">Add a shortcut</span>' : '<span class="ic">+</span><span class="lt">Add</span>';
  b.onclick = openAddLink; L.appendChild(b);
}
$('#links').addEventListener('click', e => {
  const x = e.target.closest('.x'); if (!x) return; e.preventDefault();
  const i = +x.dataset.i, [it] = P.links.splice(i, 1); saveP(); buildLinks();
  toast(`Removed ${it.t}`, 6000, 'Undo', () => { P.links.splice(i, 0, it); saveP(); buildLinks(); });
});
/* import from the browser's own bookmarks (extension only) */
function extApi() { return [typeof browser !== 'undefined' && browser, typeof chrome !== 'undefined' && chrome].find(x => x && x.bookmarks) || null; }
async function readBookmarks(api) {
  const groups = [], web = u => /^https?:/i.test(u || '');
  const walk = (node, path) => {
    const kids = node.children || [], items = kids.filter(k => web(k.url)).map(k => ({ t: k.title || host(k.url), u: k.url }));
    if (items.length) groups.push({ name: path.join(' › ') || 'Bookmarks', items });
    for (const k of kids) if (k.children) walk(k, path.concat(k.title || []));
  };
  for (const r of await api.bookmarks.getTree()) walk(r, []);
  if (api.topSites) try {
    const top = (await api.topSites.get()).filter(x => web(x.url)).map(x => ({ t: x.title || host(x.url), u: x.url }));
    if (top.length) groups.push({ name: 'Most visited', items: top });
  } catch (e) {}
  return groups;
}
async function openImport(api = extApi()) {
  if (!api || $('#import')) return;
  let groups; try { groups = await readBookmarks(api); } catch (e) { toast('Could not read your bookmarks'); return; }
  if (!groups.length) { toast('No bookmarks found in this browser'); return; }
  const have = new Set(P.links.map(l => l.u)), m = document.createElement('div'); m.className = 'modal'; m.id = 'import';
  m.innerHTML = `<div class="card imp" role="dialog" aria-modal="true" aria-label="Import bookmarks"><h2>Import bookmarks</h2><p>Tick the ones you want as shortcuts.</p>
    <div class="imphead"><input id="impQ" placeholder="Filter…" aria-label="Filter bookmarks"><button type="button" class="pbtn" id="impAll">Select all</button></div>
    <div class="implist">${groups.map((g, gi) => `<section><button type="button" class="impg" data-g="${gi}"><span>${esc(g.name)}</span><span>Select all</span></button>${g.items.map((it, k) => {
      const old = have.has(it.u);
      return `<label class="impi" data-s="${esc((it.t + ' ' + it.u).toLowerCase())}"><input type="checkbox" data-g="${gi}" data-k="${k}"${old ? ' checked disabled' : ''}><span>${esc(it.t)}</span><small>${old ? 'already added' : esc(host(it.u))}</small></label>`; }).join('')}</section>`).join('')}</div>
    <div class="wfoot"><button type="button" class="pbtn" id="impNo">Cancel</button><button type="button" class="btn" id="impOk" disabled>Add shortcuts</button></div></div>`;
  document.body.appendChild(m);
  const all$ = q => [...m.querySelectorAll(q)], live = box => !box.disabled && !box.closest('.impi').hidden;
  const picked = () => { const u = new Map(); for (const b of all$('.impi input:checked:not(:disabled)')) { const it = groups[b.dataset.g].items[b.dataset.k]; if (!u.has(it.u)) u.set(it.u, it); } return [...u.values()]; };
  const sync = () => {
    const n = picked().length; $('#impOk').disabled = !n; $('#impOk').textContent = n ? `Add ${n} shortcut${n === 1 ? '' : 's'}` : 'Add shortcuts';
    const all = bs => bs.length > 0 && bs.every(b => b.checked);
    $('#impAll').textContent = all(all$('.impi input').filter(live)) ? 'Clear all' : 'Select all';
    for (const g of all$('.impg')) g.lastChild.textContent = all([...g.parentNode.querySelectorAll('.impi input')].filter(live)) ? 'Clear' : 'Select all';
  };
  const flip = bs => { bs = bs.filter(live); const on = !bs.every(b => b.checked); for (const b of bs) b.checked = on; sync(); };
  const close = () => { m.remove(); document.removeEventListener('keydown', key, true); };
  const key = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
  document.addEventListener('keydown', key, true);
  m.addEventListener('change', sync);
  m.addEventListener('click', e => {
    const g = e.target.closest('.impg');
    if (e.target === m || e.target.id === 'impNo') close();
    else if (g) flip([...g.parentNode.querySelectorAll('.impi input')]);
    else if (e.target.id === 'impAll') flip(all$('.impi input'));
    else if (e.target.id === 'impOk') {
      const before = P.links.slice(), add = picked(); P.links = before.concat(add.map(x => ({ t: x.t.slice(0, 40), u: x.u }))); saveP(); buildLinks(); close();
      toast(`Added ${add.length} shortcut${add.length === 1 ? '' : 's'}`, 7000, 'Undo', () => { P.links = before; saveP(); buildLinks(); });
    }
  });
  $('#impQ').oninput = e => {
    const q = e.target.value.trim().toLowerCase();
    for (const l of all$('.impi')) l.hidden = !!q && !l.dataset.s.includes(q);
    for (const x of all$('section')) x.hidden = ![...x.querySelectorAll('.impi')].some(l => !l.hidden);
    sync();
  };
  sync(); $('#impQ').focus();
}
function openAddLink() {
  const L = $('#links'), f = document.createElement('form'); f.className = 'addform';
  f.innerHTML = '<input name="t" placeholder="Name" maxlength="20" aria-label="Link name"><input name="u" placeholder="example.com" aria-label="Link address" required><button class="pbtn">Add</button>' + (extApi() ? '<button type="button" class="pbtn" data-import>Import bookmarks</button>' : '') + '<button type="button" class="pbtn" data-c aria-label="Cancel">✕</button>';
  L.querySelector('.add').replaceWith(f); f.u.focus();
  f.querySelector('[data-c]').onclick = buildLinks;
  const im = f.querySelector('[data-import]'); if (im) im.onclick = () => { buildLinks(); openImport(); };
  f.onsubmit = e => {
    e.preventDefault(); let u = f.u.value.trim(); if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
    let url; try { url = new URL(u); } catch (_) { toast('That address does not look right'); return; }
    if (!/^https?:$/.test(url.protocol)) return;
    P.links.push({ t: f.t.value.trim() || host(url.href), u: url.href }); saveP(); buildLinks();
  };
}

const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };

/* ---------- notes ---------- */
function noteLabel() { $('#noteBtn').textContent = P.note.trim() && $('#note').hidden ? '✎ Note •' : '✎ Note'; }
$('#note').value = P.note || '';
$('#noteBtn').onclick = () => { const t = $('#note'); t.hidden = !t.hidden; $('#noteBtn').setAttribute('aria-expanded', !t.hidden); if (!t.hidden) t.focus(); noteLabel(); };
let noteT; $('#note').addEventListener('input', e => { clearTimeout(noteT); noteT = setTimeout(() => { P.note = e.target.value; saveP(); }, 300); });

/* ---------- focus timer + breathing ---------- */
const TM = { mode: 'idle', end: 0, left: 25 * 60, run: false };
const mmss = s => { s = Math.max(0, Math.ceil(s)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
function timerLabel() {
  $('#timerTxt').textContent = TM.mode === 'idle' ? 'Focus 25:00' : (TM.mode === 'focus' ? 'Focus ' : 'Break ') + mmss(TM.left) + (TM.run ? '' : ' ❚❚');
  $('#timerReset').hidden = TM.mode === 'idle'; $('#timerBtn').classList.toggle('on', TM.run);
}
$('#timerBtn').onclick = () => {
  if (TM.mode === 'idle') { TM.mode = 'focus'; TM.left = 25 * 60; TM.end = Date.now() + TM.left * 1000; TM.run = true; toast('Focus time — the animals will keep calm'); }
  else if (TM.run) { TM.left = (TM.end - Date.now()) / 1000; TM.run = false; }
  else { TM.end = Date.now() + TM.left * 1000; TM.run = true; }
  timerLabel(); updateFX();
};
$('#timerReset').onclick = () => { TM.mode = 'idle'; TM.run = false; timerLabel(); updateFX(); };
setInterval(() => {
  if (!TM.run) return;
  TM.left = (TM.end - Date.now()) / 1000;
  if (TM.left <= 0) {
    if (TM.mode === 'focus') { celebrate(); toast('25 minutes done! Take a 5-minute break.', 5000); TM.mode = 'break'; TM.left = 5 * 60; TM.end = Date.now() + TM.left * 1000; }
    else { toast('Break over — ready for another round?', 5000); TM.mode = 'idle'; TM.run = false; }
    updateFX();
  }
  timerLabel();
}, 250);
let breathing = false, breathT = 0, breathPhase = '';
$('#breathBtn').onclick = () => {
  breathing = !breathing; breathT = 0; breathPhase = '';
  $('#breathBtn').classList.toggle('on', breathing); $('#breathBtn').setAttribute('aria-pressed', breathing);
  $('#breathTxt').classList.toggle('show', breathing); if (!breathing) $('#breathTxt').textContent = '';
  updateFX();
};

/* ---------- motion, battery saver, reduced motion ---------- */
const RM = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
let batteryLow = false, party = 0;
function updateFX() {
  const wasLite = FX.lite;
  FX.lite = P.light || batteryLow;
  FX.calm = (RM.matches ? .5 : 1) * (TM.run && TM.mode === 'focus' ? .45 : 1) * (breathing ? .6 : 1);
  FX.fxMul = (RM.matches ? .3 : 1) * (FX.lite ? 0 : 1) * (party > 0 ? 3 : 1);
  // battery saver: half the animals, bigger cells (far fewer to draw), no shimmer/sparkle, short trails
  if (FX.lite !== wasLite) { QF = FX.lite ? 1.35 : 1; slowT = 0; if (cols) { resize(); populate(false); } }
}
if (RM.addEventListener) RM.addEventListener('change', updateFX);
if (navigator.getBattery) navigator.getBattery().then(b => {
  const f = () => { const was = batteryLow; batteryLow = b.level < .2 && !b.charging; if (batteryLow && !was) toast('Battery low — battery saver on'); updateFX(); };
  f(); b.addEventListener('levelchange', f); b.addEventListener('chargingchange', f);
}).catch(() => {});

/* ---------- light / dark theme ---------- */
const DARKQ = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : { matches: true };
const themeName = () => P.theme === 'auto' ? (DARKQ.matches ? 'dark' : 'light') : P.theme;
function applyTheme() {
  THEME = themeName(); TH = THEMES[THEME];
  document.documentElement.dataset.theme = THEME;
  const m = document.querySelector('meta[name="color-scheme"]'); if (m) m.content = THEME;
  $('#themeBtn').innerHTML = THEME === 'dark' ? ICON_SUN : ICON_MOON;
  $('#themeBtn').setAttribute('aria-label', THEME === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
  $('#themeBtn').title = $('#themeBtn').getAttribute('aria-label');
  if (A) applyScene(true);
}
const ICON_SUN = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
const ICON_MOON = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
let themeVT = null;
function fadeTheme(fn) {
  if (themeVT || !document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return fn();
  try { themeVT = document.startViewTransition(fn); } catch (e) { themeVT = null; return fn(); }
  themeVT.ready.catch(() => {}); themeVT.updateCallbackDone.catch(() => {});
  themeVT.finished.catch(() => {}).then(() => { themeVT = null; });
}
function toggleTheme() { P.theme = THEME === 'dark' ? 'light' : 'dark'; saveP(); fadeTheme(applyTheme); if (settings.classList.contains('open')) buildSettings(); }
if (DARKQ.addEventListener) DARKQ.addEventListener('change', () => { if (P.theme === 'auto') applyTheme(); });

/* ---------- time of day ---------- */
const SCENES = {
  dark: {
    morning: { bright: 1.06, tint: [170, 215, 255, .08], bg: [7, 10, 18], night: false },
    day: { bright: 1, tint: null, bg: [6, 7, 12], night: false },
    sunset: { bright: .97, tint: [255, 140, 90, .2], bg: [12, 7, 10], night: false },
    night: { bright: .78, tint: [70, 110, 255, .14], bg: [3, 4, 10], night: true } },
  light: {
    morning: { bright: 1, tint: [120, 170, 255, .05], bg: [243, 246, 250], night: false },
    day: { bright: 1, tint: null, bg: [246, 243, 236], night: false },
    sunset: { bright: .98, tint: [255, 150, 90, .1], bg: [250, 239, 229], night: false },
    night: { bright: .95, tint: [90, 110, 210, .08], bg: [234, 236, 244], night: false } } };
function sceneName() {
  if (P.tod === 'off') return 'day'; if (P.tod !== 'auto') return P.tod;
  const h = new Date().getHours(); return h >= 21 || h < 5 ? 'night' : h < 10 ? 'morning' : h < 17 ? 'day' : 'sunset';
}
let curScene = '';
function applyScene(force) {
  const n = sceneName(); if (n === curScene && !force) return; curScene = n;
  const S = SCENES[THEME][n]; FX.bright = S.bright; FX.tint = S.tint; BG = S.bg; FX.night = S.night; FX.trailMul = S.night ? 1.6 : 1;
  document.body.style.background = `rgb(${BG})`; SPARKS = TH.sparks; drawGrid(); setTrailColor(A.trail);
}

/* ---------- weather ---------- */
let WX = null;
function wxInfo(c, day) {
  if (c === 0) return [day ? '☀' : '☾', 'Clear', null];
  if (c <= 3) return [day ? '⛅' : '☁', 'Cloudy', null];
  if (c <= 48) return ['≋', 'Fog', null];
  if (c <= 67 || (c >= 80 && c <= 82)) return ['☂', 'Rain', 'rain'];
  if (c <= 77 || c === 85 || c === 86) return ['❄', 'Snow', 'snow'];
  return ['⚡', 'Thunderstorm', 'rain'];
}
const wxEffect = () => WX ? wxInfo(WX.code, WX.isDay)[2] : null;
async function loadWeather(force) {
  const el = $('#wx');
  $('#wxAsk').hidden = !!(P.weather && P.lat != null);
  if (!P.weather || P.lat == null) { el.hidden = true; WX = null; return; }
  const c = readJSON('ascii-zoo5:wx');
  if (!force && c.at && Date.now() - c.at < 30 * 6e4 && c.lat === P.lat && c.units === P.units) WX = c;
  else {
    try {
      const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${P.lat}&longitude=${P.lon}&current=temperature_2m,weather_code,is_day&temperature_unit=${P.units === 'f' ? 'fahrenheit' : 'celsius'}`);
      const j = await r.json();
      WX = { temp: j.current.temperature_2m, code: j.current.weather_code, isDay: j.current.is_day, at: Date.now(), lat: P.lat, units: P.units };
      try { localStorage.setItem('ascii-zoo5:wx', JSON.stringify(WX)); } catch (e) {}
    } catch (e) { el.hidden = true; return; }
  }
  const [ic, label] = wxInfo(WX.code, WX.isDay);
  el.hidden = false; el.textContent = `${ic} ${Math.round(WX.temp)}°${P.units.toUpperCase()}`; el.title = `${label} · ${P.place}`;
}
/* ask the browser for the current position, then fetch weather for it */
function useMyLocation(onStatus = () => {}) {
  return new Promise(resolve => {
    if (!navigator.geolocation) { onStatus('Location is not available in this browser — type a city in Settings.'); return resolve(false); }
    onStatus('Asking your browser for your location…');
    navigator.geolocation.getCurrentPosition(async p => {
      P.lat = +p.coords.latitude.toFixed(2); P.lon = +p.coords.longitude.toFixed(2); P.geo = true; P.weather = true; P.city = ''; P.place = 'your location';
      try {
        const r = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${P.lat}&longitude=${P.lon}&localityLanguage=en`);
        const j = await r.json(); const n = j.city || j.locality || j.principalSubdivision; if (n) P.place = [n, j.countryCode].filter(Boolean).join(', ');
      } catch (e) {}
      saveP(); await loadWeather(true); onStatus('Showing weather for ' + P.place + '.'); resolve(true);
    }, err => {
      onStatus(err && err.code === 1 ? 'Location permission was blocked — you can type a city in Settings instead.' : 'Could not get your location — try typing a city in Settings.');
      resolve(false);
    }, { timeout: 12000, maximumAge: 30 * 6e4 });
  });
}
async function geocode(city) {
  const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1`);
  const j = await r.json(); if (!j.results || !j.results.length) throw new Error('not found');
  const g = j.results[0]; P.lat = g.latitude; P.lon = g.longitude; P.place = [g.name, g.country_code].filter(Boolean).join(', ');
  P.city = city; P.weather = true; saveP(); return P.place;
}
setInterval(() => loadWeather(), 30 * 6e4);
async function refreshGeo() {
  if (!P.geo || !navigator.permissions || !navigator.geolocation) return;
  try { const st = await navigator.permissions.query({ name: 'geolocation' }); if (st.state === 'granted') useMyLocation(); } catch (e) {}
}
$('#wxAsk').onclick = () => useMyLocation(m => toast(m, 4000));

/* ---------- particles: rain, snow, seasonal, confetti (drawn as ASCII cells) ---------- */
let parts = [];
const PK = {
  rain: { den: 2600, make: () => ({ x: rand(0, W + 200), y: rand(-H, 0), vx: -90, vy: rand(480, 620), ch: '/', col: [150, 190, 255], lcol: [70, 110, 190], f: .35 }) },
  snow: { den: 5000, make: () => ({ x: rand(0, W), y: rand(-H, 0), vx: 0, vy: rand(30, 70), ch: Math.random() < .4 ? '*' : '.', col: [235, 242, 255], lcol: [130, 150, 195], f: .15, wob: rand(0, TAU) }) },
  heart: { den: 26000, make: () => ({ x: rand(0, W), y: H + rand(0, H), vx: 0, vy: -rand(25, 45), ch: '♥', col: [255, 105, 160], f: .1, wob: rand(0, TAU) }) },
  bat: { den: 45000, make: () => ({ x: -rand(20, W), y: rand(0, H * .6), vx: rand(70, 120), vy: 0, ch: 'v', col: [175, 120, 255], f: .1, wob: rand(0, TAU), bat: 1 }) },
  pumpkin: { den: 60000, make: () => ({ x: rand(0, W), y: rand(-H, 0), vx: 0, vy: rand(18, 30), ch: 'o', col: [255, 140, 40], f: .05, wob: rand(0, TAU) }) },
};
function seasonName() {
  if (P.season === 'off') return null; if (P.season !== 'auto') return P.season;
  const d = new Date(), m = d.getMonth() + 1, day = d.getDate();
  return m === 2 && day <= 14 ? 'valentine' : m === 10 && day >= 15 ? 'halloween' : m === 12 ? 'winter' : null;
}
function wantedKinds() {
  const k = [], w = wxEffect(), s = seasonName(); if (w) k.push(w);
  if (s === 'valentine') k.push('heart'); if (s === 'halloween') k.push('bat', 'pumpkin'); if (s === 'winter' && !k.includes('snow')) k.push('snow');
  return k;
}
function celebrate() {
  party = 2.5; updateFX();
  const cols = [[255, 209, 102], [6, 214, 160], [239, 71, 111], [118, 200, 255], [200, 150, 255]];
  for (let i = 0; i < 140; i++) {
    const a = rand(0, TAU), s = rand(150, 520);
    parts.push({ kind: 'confetti', x: W / 2 + rand(-60, 60), y: H * .45, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 200, ch: '*+o.x'[i % 5], col: cols[i % 5], f: 0, life: rand(1.6, 2.8), g: 380 });
  }
  for (let i = 0; i < 6; i++) stamp(rand(W * .2, W * .8), rand(H * .2, H * .8), 6, 1.5);
}
let curK = 0;
function fxStep(dt) {
  // typing reaction: drift toward the search box, stopping short of it
  if (FX.attract > 0) {
    FX.attract -= dt; const [cx, cy] = searchBoxCenter();
    for (const a of creatures) { const dx = cx - a.x, dy = cy - a.y, d = Math.hypot(dx, dy) || 1; if (d < 560 && d > 170) { const f = (1 - d / 560) * 260 * dt; a.vx += dx / d * f; a.vy += dy / d * f; } }
  }
  if (party > 0) { party -= dt; if (party <= 0) updateFX(); }
  // curiosity: when the cursor rests, nearby animals drift over for a look (and stop short)
  const cWant = P.curious && mouse.on && performance.now() - (mouse.t || 0) > 700 && !FX.attract ? 1 : 0;
  curK += (cWant - curK) * Math.min(1, dt * (cWant ? 1.6 : 4));
  if (curK > .01) {
    for (const a of creatures) { const dx = mouse.x - a.x, dy = mouse.y - a.y, d = Math.hypot(dx, dy) || 1; if (d < 340 && d > 60 + a.span * .3) { const f = (1 - d / 340) * 220 * dt * curK; a.vx += dx / d * f; a.vy += dy / d * f; } }
  }
  // breathing: everything gently grows and shrinks over an 8 s cycle
  if (breathing) {
    breathT += dt; const ph = (breathT % 8) / 8, e = x => (1 - Math.cos(Math.PI * x)) / 2;
    FX.breath = 1 + .12 * (ph < .5 ? e(ph * 2) : e(2 - ph * 2));
    const label = ph < .5 ? 'Breathe in…' : 'Breathe out…'; if (label !== breathPhase) { breathPhase = label; $('#breathTxt').textContent = label; }
  } else FX.breath += (1 - FX.breath) * Math.min(1, dt * 2);
  // keep each wanted particle kind at its target density
  const want = wantedKinds(), scale = (FX.lite ? .5 : 1) * (RM.matches ? .4 : 1);
  for (const k of want) {
    const n = Math.round(W * H / PK[k].den * scale); let have = 0;
    for (const p of parts) if (p.kind === k) have++;
    for (let i = 0; i < Math.min(6, n - have); i++) parts.push(Object.assign({ kind: k }, PK[k].make()));
  }
  for (const p of parts) {
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.wob !== undefined) p.x += Math.sin(time * 1.5 + p.wob) * 22 * dt;
    if (p.bat) { p.ch = Math.sin(time * 12 + p.wob) > 0 ? 'v' : '^'; p.y += Math.sin(time * 2 + p.wob) * 30 * dt; }
    if (p.g) { p.vy += p.g * dt; p.vx *= Math.pow(.4, dt); }
    if (p.life !== undefined) p.life -= dt;
  }
  parts = parts.filter(p => (p.life === undefined || p.life > 0) && (p.kind === 'confetti' || want.includes(p.kind)) &&
    p.y < H + 30 && p.y > -H * 1.2 && p.x < W + 260 && p.x > -W * 1.2);
}
function fxRender() {
  for (const p of parts) dot(p.x, p.y, p.ch, THEME === 'light' && p.lcol ? p.lcol : p.col, p.life !== undefined ? Math.max(0, .9 - p.life / 1.2) : p.f);
  if (seasonName() === 'winter') {
    const L = [[255, 80, 80], [80, 230, 120], [255, 210, 80], [120, 180, 255]];
    for (let i = 1; i < cols; i += 3) { const c = L[(((i / 3) | 0) + Math.floor(time * 1.5)) % 4]; dot(i * cw + cw / 2, ch * 1.5 + Math.sin(i * .4) * ch * .6, '*', c, 0); }
  }
}

/* ---------- rare visitors ---------- */
function maybeVisitor(chance) {
  if (!P.visitors || !creatures.length || creatures.some(a => a.gold) || Math.random() > chance) return;
  const a = creatures[(Math.random() * creatures.length) | 0];
  a.gold = true; a.big = 1.35; a.roll = Math.max(a.roll, .9); creatures.sort((p, q) => p.roll - q.roll);
  a.x = rand(W * .15, W * .85); a.y = rand(H * .15, H * .85);
  P.sightings = (P.sightings || 0) + 1; saveP();
  toast(`✨ A golden ${A.name.toLowerCase()} appeared`, 3500);
}
setInterval(() => { if (!document.hidden) maybeVisitor(.06); }, 60000);

/* ---------- zen mode ---------- */
function setZen(on) { document.body.classList.toggle('zen', on); if (on) toast('Press Esc to bring everything back', 2500); }
$('#zenBtn').onclick = () => setZen(true);
$('#themeBtn').onclick = () => toggleTheme();

/* ---------- settings panel ---------- */
function buildSettings() {
  const b = $('#sbody');
  const opt = (v, l, cur) => `<option value="${v}"${v === cur ? ' selected' : ''}>${l}</option>`;
  b.innerHTML = `
  <div class="sec">APPEARANCE</div>
  <div class="seg" id="sTheme"><button data-v="dark" class="${P.theme === 'dark' ? 'on' : ''}">Dark</button><button data-v="light" class="${P.theme === 'light' ? 'on' : ''}">Light</button><button data-v="auto" class="${P.theme === 'auto' ? 'on' : ''}">Auto</button></div>
  <div class="mnote">Auto follows your computer's light / dark setting.</div>
  <div class="sec">YOU</div>
  <label class="fld">Your name<input id="sName" maxlength="30" placeholder="For the greeting" value="${esc(P.name)}"></label>
  <div class="sec">WEATHER</div>
  <div class="tog${P.weather ? ' on' : ''}" id="sWx" tabindex="0" role="switch"><span>Show weather</span><span class="sw"></span></div>
  <label class="fld">City<div class="inrow"><input id="sCity" placeholder="e.g. Mumbai" value="${esc(P.city)}"><button class="pbtn" id="sFind">Set</button></div></label>
  <button class="pbtn wide" id="sGeo">Use my location</button>
  <div class="seg sm" id="sUnits"><button data-v="c" class="${P.units === 'c' ? 'on' : ''}">°C</button><button data-v="f" class="${P.units === 'f' ? 'on' : ''}">°F</button></div>
  <div class="mnote" id="sWxNote">${P.place ? 'Showing weather for ' + esc(P.place) + '.' : 'Rain and snow show up as falling ASCII.'} Uses the free Open-Meteo service.</div>
  <div class="sec">SCENE</div>
  <label class="fld">Time of day<select id="sTod">${opt('auto', 'Follow the clock', P.tod)}${opt('morning', 'Morning', P.tod)}${opt('day', 'Day', P.tod)}${opt('sunset', 'Sunset', P.tod)}${opt('night', 'Night (glowing eyes)', P.tod)}${opt('off', 'Off', P.tod)}</select></label>
  <label class="fld">Seasonal effects<select id="sSeason">${opt('auto', 'Automatic by date', P.season)}${opt('valentine', 'Valentine’s hearts', P.season)}${opt('halloween', 'Halloween', P.season)}${opt('winter', 'Winter snow + lights', P.season)}${opt('off', 'Off', P.season)}</select></label>
  <div class="tog${P.visitors ? ' on' : ''}" id="sVis" tabindex="0" role="switch"><span>Rare golden visitors</span><span class="sw"></span></div>
  <div class="mnote">Spotted so far: <b>${P.sightings || 0}</b></div>
  <div class="tog${P.typing ? ' on' : ''}" id="sTyping" tabindex="0" role="switch"><span>Animals react to typing</span><span class="sw"></span></div>
  <div class="sec">PERFORMANCE</div>
  <div class="tog${P.light ? ' on' : ''}" id="sLite" tabindex="0" role="switch"><span>Battery saver</span><span class="sw"></span></div>
  <div class="mnote">Half the animals, no sparkle, short trails. Turns on by itself when your battery is low${RM.matches ? '. Your system asks for reduced motion, so animals move calmly' : ''}.</div>
  <div class="sec">SEARCH</div>
  <label class="fld">Suggestions as you type<div class="seg" id="sSug"><button type="button" data-v="google" class="${P.suggest === 'google' ? 'on' : ''}">Google</button><button type="button" data-v="duckduckgo" class="${P.suggest === 'duckduckgo' ? 'on' : ''}">DuckDuckGo</button><button type="button" data-v="off" class="${P.suggest === 'off' ? 'on' : ''}">Off</button></div></label>
  <div class="mnote">What you type is sent to the chosen service to get suggestions.${location.protocol.endsWith('-extension:') ? '' : ' DuckDuckGo works in the extension; this web page uses Google.'}</div>
  <div class="tog${P.history ? ' on' : ''}" id="sHist" tabindex="0" role="switch"><span>Remember recent searches</span><span class="sw"></span></div>
  <button class="pbtn wide" id="sClearHist" type="button">Clear recent searches (${P.recent.length})</button>
  <div class="sec">CLOCK</div>
  <div class="seg" id="sFmt"><button type="button" data-v="auto" class="${P.clock.fmt === 'auto' ? 'on' : ''}">Auto</button><button type="button" data-v="12" class="${P.clock.fmt === '12' ? 'on' : ''}">12-hour</button><button type="button" data-v="24" class="${P.clock.fmt === '24' ? 'on' : ''}">24-hour</button></div>
  <div class="tog${P.clock.sec ? ' on' : ''}" id="sSec" tabindex="0" role="switch"><span>Show seconds</span><span class="sw"></span></div>
  <div class="tog${P.clock.date ? ' on' : ''}" id="sDate" tabindex="0" role="switch"><span>Show the date</span><span class="sw"></span></div>
  <div class="tog${P.clock.big ? ' on' : ''}" id="sBig" tabindex="0" role="switch"><span>Big clock</span><span class="sw"></span></div>
  <div class="sec">GREETING MESSAGES</div>
  <div class="seg" id="sGreet"><button type="button" data-v="off" class="${P.greetMode === 'off' ? 'on' : ''}">Off</button><button type="button" data-v="sometimes" class="${P.greetMode === 'sometimes' ? 'on' : ''}">Sometimes</button><button type="button" data-v="always" class="${P.greetMode === 'always' ? 'on' : ''}">Every tab</button></div>
  <label class="fld">Your own messages — one per line<textarea id="sMsgs" rows="3" placeholder="Drink some water, {name}.">${esc(P.greetCustom.join('\n'))}</textarea></label>
  <div class="mnote"><b>{name}</b> becomes your name. Your messages show up more often than the built-in ones.</div>
  <div class="sec">ANIMALS</div>
  <div class="tog${P.curious ? ' on' : ''}" id="sCur" tabindex="0" role="switch"><span>Curious when the cursor rests</span><span class="sw"></span></div>
  <div class="mnote">Click an animal to pet it — it spins and glows.</div>
  <div class="sec">SEARCH KEYWORDS</div>
  <div class="mnote">Type a keyword, a space, then your search — for example <b>yt cats</b>. None are set up until you add them.</div>
  <div id="kwList"></div>
  <form class="kwform" id="kwForm" autocomplete="off">
    <input name="k" placeholder="keyword" maxlength="12" aria-label="Keyword">
    <input name="u" placeholder="https://site.com/search?q=%s" aria-label="Search address, %s marks the search words">
    <button class="pbtn">Add</button>
  </form>
  <div class="mnote">Put <b>%s</b> where the search words go. Ideas: ${KW_IDEAS.map((x, i) => `<button type="button" class="idea" data-i="${i}">${x[2]}</button>`).join(' ')}</div>
  <div class="mnote">Typing an address like <b>github.com</b> always opens the site.</div>
  <div class="sec">KEYBOARD SHORTCUTS</div>
  <div class="mnote">None are set. Click <b>Set</b>, then press a key (or a combo like Alt+K). Backspace clears. Esc always closes panels.</div>
  ${ACTIONS.map(([a, l]) => `<div class="hk"><span>${l}</span><button class="pbtn hkb${capturing === a ? ' cap' : ''}" data-a="${a}">${capturing === a ? 'Press a key…' : P.hotkeys[a] ? esc(P.hotkeys[a]) : 'Set'}</button></div>`).join('')}
  <div class="tog${P.numKeys ? ' on' : ''}" id="sNum" tabindex="0" role="switch"><span>Number keys 1–${KEYS.length} pick animals</span><span class="sw"></span></div>
  <div class="sec">BACKUP</div>
  <div class="mnote">Move your shortcuts, name and settings between the website and the extension, or to another computer.</div>
  <div class="bkrow"><button class="pbtn wide" id="sExport">Save backup file</button><button class="pbtn wide" id="sImport">Restore from file</button></div>
  <div class="sec">ABOUT</div>
  <button class="pbtn wide" id="sWelcome">Show the welcome again</button>`;
  const tog = (id, key, after) => { const t = $(id); const fn = () => { P[key] = !P[key]; t.classList.toggle('on', P[key]); saveP(); after && after(); }; t.onclick = fn; t.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); } }; };
  $('#sName').oninput = e => { P.name = e.target.value.trim(); saveP(); headSlot = ''; tick(); };
  tog('#sWx', 'weather', () => { if (P.weather && P.lat == null) useMyLocation(m => { $('#sWxNote').textContent = m; }); else loadWeather(); });
  const setCity = async () => {
    const c = $('#sCity').value.trim(); if (!c) return; P.geo = false; $('#sWxNote').textContent = 'Looking up…';
    try { const pl = await geocode(c); $('#sWx').classList.add('on'); $('#sWxNote').textContent = 'Showing weather for ' + pl + '.'; loadWeather(true); }
    catch (e) { $('#sWxNote').textContent = 'Could not find that city.'; }
  };
  $('#sFind').onclick = setCity; $('#sCity').onkeydown = e => { if (e.key === 'Enter') setCity(); };
  $('#sGeo').onclick = () => {
    useMyLocation(m => { $('#sWxNote').textContent = m; if (P.weather) $('#sWx').classList.add('on'); });
  };
  $('#sUnits').onclick = e => { const b = e.target.closest('button'); if (!b) return; P.units = b.dataset.v; saveP(); buildSettings(); loadWeather(true); };
  $('#sTod').onchange = e => { P.tod = e.target.value; saveP(); applyScene(true); };
  $('#sSeason').onchange = e => { P.season = e.target.value; saveP(); };
  tog('#sVis', 'visitors', () => { if (!P.visitors) creatures.forEach(a => { a.gold = false; a.big = 1; }); }); tog('#sTyping', 'typing');
  tog('#sNum', 'numKeys'); tog('#sHist', 'history'); tog('#sCur', 'curious');
  const seg = (id, fn) => { $(id).onclick = e => { const t = e.target.closest('button'); if (!t) return; fn(t.dataset.v); saveP(); buildSettings(); }; };
  seg('#sSug', v => P.suggest = v);
  seg('#sFmt', v => { P.clock.fmt = v; tick(); });
  seg('#sGreet', v => { P.greetMode = v; pickMessage(); });
  const ctog = (id, key) => { const t = $(id); const fn = () => { P.clock[key] = !P.clock[key]; t.classList.toggle('on', P.clock[key]); saveP(); tick(); }; t.onclick = fn; t.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); } }; };
  ctog('#sSec', 'sec'); ctog('#sDate', 'date'); ctog('#sBig', 'big');
  $('#sClearHist').onclick = () => { const old = P.recent; P.recent = []; saveP(); buildSettings(); toast('Recent searches cleared', 6000, 'Undo', () => { P.recent = old; saveP(); if (settings.classList.contains('open')) buildSettings(); }); };
  let msgT; $('#sMsgs').oninput = e => { clearTimeout(msgT); msgT = setTimeout(() => { P.greetCustom = e.target.value.split('\n').map(x => x.trim()).filter(Boolean).slice(0, 30); saveP(); }, 300); };
  $('#sTheme').onclick = e => { const t = e.target.closest('button'); if (!t) return; P.theme = t.dataset.v; saveP(); fadeTheme(applyTheme); buildSettings(); };
  const kwRender = () => {
    $('#kwList').innerHTML = P.keywords.map((x, i) => `<div class="kwrow"><code>${esc(x.k)}</code><span title="${esc(x.u)}">${esc(host(x.u))}</span><button class="kwx" data-i="${i}" aria-label="Remove ${esc(x.k)}">×</button></div>`).join('');
  };
  kwRender();
  $('#kwList').onclick = e => {
    const x = e.target.closest('.kwx'); if (!x) return;
    const i = +x.dataset.i, [it] = P.keywords.splice(i, 1); saveP(); kwRender();
    toast(`Removed keyword “${it.k}”`, 6000, 'Undo', () => { P.keywords.splice(i, 0, it); saveP(); if (settings.classList.contains('open')) buildSettings(); });
  };
  const kf = $('#kwForm');
  kf.onsubmit = e => {
    e.preventDefault();
    const k = kf.k.value.trim().toLowerCase(); let u = kf.u.value.trim();
    if (!/^\S{1,12}$/.test(k)) return toast('Keyword: one word, up to 12 characters');
    if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
    let url; try { url = new URL(u.split('%s').join('QUERY')); } catch (_) { return toast('That address does not look right'); }
    if (!/^https?:$/.test(url.protocol)) return;
    if (!u.includes('%s')) u += '%s';
    P.keywords = P.keywords.filter(x => x.k !== k); P.keywords.push({ k, u }); saveP(); kf.reset(); kwRender();
    toast(`Added: ${k} …`);
  };
  b.querySelectorAll('.idea').forEach(btn => btn.onclick = () => { const [k, u] = KW_IDEAS[+btn.dataset.i]; kf.k.value = k; kf.u.value = u; kf.k.focus(); });
  b.querySelectorAll('.hkb').forEach(btn => btn.onclick = () => { capturing = capturing === btn.dataset.a ? null : btn.dataset.a; buildSettings(); });
  tog('#sLite', 'light', () => { updateFX(); toast(FX.lite ? 'Battery saver on — fewer animals and effects' : batteryLow ? 'Still on: battery is low' : 'Battery saver off'); });
  $('#sWelcome').onclick = () => { settings.classList.remove('open'); showWelcome(); };
  $('#sExport').onclick = exportSettings;
  $('#sImport').onclick = importSettings;
}
function exportSettings() {
  const data = { app: 'ascii-zoo', v: 1, at: new Date().toISOString(), keys: {} };
  try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^ascii-zoo/.test(k) && !/:wx$/.test(k)) data.keys[k] = localStorage.getItem(k); } } catch (e) {}
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }));
  const a = document.createElement('a'); a.href = url; a.download = 'glyph-garden-backup.json'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000); toast('Backup saved');
}
function importSettings() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
  inp.onchange = async () => {
    const f = inp.files && inp.files[0]; if (!f) return;
    let d; try { d = JSON.parse(await f.text()); } catch (e) { d = null; }
    if (!d || d.app !== 'ascii-zoo' || !d.keys || typeof d.keys !== 'object') return toast('That isn’t an Glyph Garden backup file');
    try { Object.entries(d.keys).forEach(([k, v]) => { if (/^ascii-zoo/.test(k) && typeof v === 'string') localStorage.setItem(k, v); }); } catch (e) { return toast('Couldn’t restore — storage is full or blocked'); }
    toast('Restored — reloading…'); setTimeout(() => location.reload(), 700);
  };
  inp.click();
}
$('#setBtn').onclick = () => { panel.classList.remove('open'); if (!settings.classList.contains('open')) buildSettings(); settings.classList.toggle('open'); };
$('#setClose').onclick = () => settings.classList.remove('open');

/* ---------- first-time tips: small bubbles pointing at the controls, shown once ---------- */
function showTips() {
  if (P.tipsSeen || document.querySelector('.coach')) return;
  const tips = [['#animalBtn', 'Pick an animal here, or let them rotate'], ['#themeBtn', 'Switch between light and dark'], ['#zenBtn', 'Hide everything except the animals'],
    ['#setBtn', 'Settings: name, weather, clock, keys and more'], ['#tweaksBtn', 'Fine-tune how this animal moves and looks'],
    ['#timerBtn', 'A 25-minute focus timer'], ['#noteBtn', 'A sticky note that saves itself']].filter(([sel]) => { const el = $(sel); return el && el.getBoundingClientRect().width; });
  const wrap = document.createElement('div'); wrap.className = 'coach';
  const tip = document.createElement('div'); tip.className = 'tip'; tip.setAttribute('role', 'dialog'); wrap.appendChild(tip);
  document.body.appendChild(wrap);
  let i = 0;
  const close = () => { P.tipsSeen = true; saveP(); wrap.remove(); removeEventListener('keydown', onKey, true); };
  const show = () => {
    const [sel, text] = tips[i], r = $(sel).getBoundingClientRect(), below = r.top < innerHeight / 2;
    tip.className = 'tip ' + (below ? 'below' : 'above');
    tip.innerHTML = `<div class="tiptxt">${text}</div><div class="tipnav"><span>${i + 1} / ${tips.length}</span><button class="tskip" type="button">Skip</button><button class="tnext" type="button">${i === tips.length - 1 ? 'Done' : 'Next'}</button></div>`;
    const w = tip.offsetWidth, cx = r.left + r.width / 2, left = Math.min(innerWidth - w - 12, Math.max(12, cx - w / 2));
    tip.style.left = left + 'px'; tip.style.setProperty('--ax', (cx - left) + 'px');
    tip.style.top = (below ? r.bottom + 12 : r.top - 12 - tip.offsetHeight) + 'px';
    tip.querySelector('.tnext').onclick = e => { e.stopPropagation(); if (++i >= tips.length) close(); else show(); };
    tip.querySelector('.tskip').onclick = e => { e.stopPropagation(); close(); };
    tip.querySelector('.tnext').focus();
  };
  const onKey = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
  addEventListener('keydown', onKey, true);
  wrap.onclick = e => { if (e.target === wrap) close(); };
  if (tips.length) show(); else close();
}
new MutationObserver(() => { if ($('#welcome').hidden && P.welcomed && !P.tipsSeen) setTimeout(showTips, 500); })
  .observe($('#welcome'), { attributes: true, attributeFilter: ['hidden'] });

/* ---------- first-run welcome ---------- */
function showWelcome() {
  const m = $('#welcome'), c = $('#wcard'); m.hidden = false; let stepN = 0;
  const draft = { name: P.name, rotate: P.rotate, city: P.city };
  const scheme = navigator.brave ? 'brave' : /Edg/.test(navigator.userAgent) ? 'edge' : /OPR/.test(navigator.userAgent) ? 'opera' : /Vivaldi/.test(navigator.userAgent) ? 'vivaldi' : 'chrome', isEdge = /Edg\//.test(navigator.userAgent), isFF = /Firefox\//.test(navigator.userAgent);
  const done = () => {
    P.name = draft.name.trim(); P.rotate = draft.rotate; P.welcomed = true; saveP(); m.hidden = true; headSlot = ''; tick();
    if (draft.city && draft.city !== P.city) geocode(draft.city).then(() => loadWeather(true)).catch(() => toast('Could not find that city — you can set it in Settings'));
    toast(P.name ? `Welcome, ${nice(P.name)}!` : 'Welcome to Glyph Garden!');
  };
  const render = () => {
    const dots = `<div class="steps">${[0, 1, 2].map(i => `<i class="${i <= stepN ? 'on' : ''}"></i>`).join('')}</div>`;
    let body = '';
    if (stepN === 0) body = `<h2>Welcome to Glyph Garden</h2><p>Your new tab, with a little company swimming behind it.</p>
      <label class="fld">What should we call you?<input id="wName" maxlength="30" placeholder="Your name" value="${esc(draft.name)}"></label>`;
    if (stepN === 1) body = `<h2>Pick your animal</h2><p>You can change this any time from the top-left menu.</p>
      <div class="wgrid">${KEYS.map(k => `<button data-k="${k}" class="${k === cur ? 'on' : ''}">${ANIMALS[k].name}</button>`).join('')}</div>
      <div class="seg" id="wRot"><button data-v="off" class="${draft.rotate === 'off' ? 'on' : ''}">Keep it</button><button data-v="tab" class="${draft.rotate === 'tab' ? 'on' : ''}">New each tab</button><button data-v="daily" class="${draft.rotate === 'daily' ? 'on' : ''}">New each day</button></div>`;
    if (stepN === 2) body = `<h2>Make it your start page</h2><p>New tabs already open here. To also see it when the browser starts:</p>
      <ol>${isFF ? '<li>Settings → Home → set <b>Homepage and new windows</b> to Glyph Garden</li>' :
        `<li>Open <b>${scheme}://settings</b></li><li><b>${isEdge ? 'Start, home, and new tabs' : 'On startup'}</b> → choose <b>Open the New Tab page</b></li>`}</ol>
      <div class="fld">Local weather (optional)<button class="btn wide" id="wGeo" type="button">⌖ Use my current location</button><div class="mnote" id="wGeoNote">${P.weather && P.place ? "Showing weather for " + esc(P.place) + "." : "Your browser will ask for permission. Your location stays on this device."}</div></div>
      <label class="fld">…or type a city<input id="wCity" placeholder="e.g. Mumbai" value="${esc(draft.city)}"></label>`;
    c.innerHTML = '<button class="wclose" id="wClose" aria-label="Close">✕</button>' + dots + body + `<div class="wfoot"><button class="skip" id="wSkip">${stepN ? 'Back' : 'Skip'}</button><button class="btn primary" id="wNext">${stepN === 2 ? 'Done' : 'Next'}</button></div>`;
    const nm = $('#wName'); if (nm) { nm.oninput = e => draft.name = e.target.value; nm.onkeydown = e => { if (e.key === 'Enter') $('#wNext').click(); }; setTimeout(() => nm.focus(), 50); }
    const ct = $('#wCity'); if (ct) ct.oninput = e => draft.city = e.target.value.trim();
    const wg = $('#wGeo'); if (wg) wg.onclick = () => useMyLocation(msg => { const n = $('#wGeoNote'); if (n) n.textContent = msg; });
    c.querySelectorAll('.wgrid button').forEach(b => b.onclick = () => { select(b.dataset.k); render(); });
    const rot = $('#wRot'); if (rot) rot.onclick = e => { const b = e.target.closest('button'); if (b) { draft.rotate = b.dataset.v; render(); } };
    $('#wClose').onclick = () => { P.welcomed = true; saveP(); m.hidden = true; };
    $('#wSkip').onclick = () => { if (stepN) { stepN--; render(); } else { P.welcomed = true; saveP(); m.hidden = true; } };
    $('#wNext').onclick = () => { if (stepN < 2) { stepN++; render(); } else done(); };
  };
  m.onclick = e => { if (e.target === m) { P.welcomed = true; saveP(); m.hidden = true; } };
  render();
}

/* ---------- keyboard: nothing is bound until the user assigns it ---------- */
const ACTIONS = [
  ['search', 'Focus the search box'], ['tweaks', 'Open Tweaks'], ['settings', 'Open Settings'], ['theme', 'Switch light / dark'],
  ['zen', 'Hide everything'], ['next', 'Next animal'], ['prev', 'Previous animal'], ['timer', 'Start / pause focus timer'],
  ['breathe', 'Breathing mode'], ['note', 'Open the note']];
let capturing = null;
function comboOf(e) {
  if (['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Tab'].includes(e.key)) return null;
  let k = e.key === ' ' ? 'Space' : e.key.length === 1 ? e.key.toUpperCase() : e.key;
  return (e.ctrlKey ? 'Ctrl+' : '') + (e.altKey ? 'Alt+' : '') + (e.metaKey ? 'Meta+' : '') + (e.shiftKey && e.key.length > 1 ? 'Shift+' : '') + k;
}
const ACT = {
  search: () => $('#q').focus(),
  tweaks: () => { settings.classList.remove('open'); panel.classList.toggle('open'); },
  settings: () => $('#setBtn').click(),
  theme: () => toggleTheme(),
  zen: () => setZen(!document.body.classList.contains('zen')),
  next: () => select(KEYS[(KEYS.indexOf(cur) + 1) % KEYS.length]),
  prev: () => select(KEYS[(KEYS.indexOf(cur) - 1 + KEYS.length) % KEYS.length]),
  timer: () => $('#timerBtn').click(),
  breathe: () => $('#breathBtn').click(),
  note: () => $('#noteBtn').click() };
addEventListener('keydown', e => {
  if (capturing) {                                   // recording a new shortcut in Settings
    e.preventDefault(); e.stopPropagation();
    if (e.key === 'Escape') { capturing = null; return buildSettings(); }
    if (e.key === 'Backspace' || e.key === 'Delete') { delete P.hotkeys[capturing]; capturing = null; saveP(); return buildSettings(); }
    const c = comboOf(e); if (!c) return;
    for (const a in P.hotkeys) if (P.hotkeys[a] === c) delete P.hotkeys[a];
    P.hotkeys[capturing] = c; capturing = null; saveP(); return buildSettings();
  }
  const typing = /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.target.isContentEditable;
  if (e.key === 'Escape') {
    if (!$('#welcome').hidden) { P.welcomed = true; saveP(); $('#welcome').hidden = true; return; }
    if (document.body.classList.contains('zen')) return setZen(false);
    toggleMenu(false); panel.classList.remove('open'); settings.classList.remove('open'); if (typing) e.target.blur(); return;
  }
  if (!$('#welcome').hidden) return;
  const combo = comboOf(e); if (!combo) return;
  const plain = !e.ctrlKey && !e.altKey && !e.metaKey;
  if (typing && plain) return;                       // let people type normally
  const action = Object.keys(P.hotkeys).find(a => P.hotkeys[a] === combo);
  if (action) { e.preventDefault(); ACT[action](); return; }
  if (P.numKeys && plain && !typing) { const n = '123456789'.indexOf(e.key); if (n >= 0 && n < KEYS.length) select(KEYS[n]); }
});
document.addEventListener('pointerdown', e => { if (!e.target.closest('#animalMenu,#animalBtn')) toggleMenu(false); });

/* ---------- greeting + clock ---------- */
/* the big headline: warm, short, picked once per tab (and again only when the part of the day changes) */
let headSlot = '';
function pickHeadline(d) {
  const n = nice(P.name), day = d.getDay(), part = dayPart(d.getHours());
  // [with a name, without]
  const pool = {
    late: [['Still up, {n}?', 'Still up?'], ['Hello, night owl', 'Hello, night owl'], ['The quiet hours, {n}', 'The quiet hours'], ['Can’t sleep, {n}?', 'Can’t sleep?']],
    morning: [['Morning, {n}', 'Good morning'], ['Coffee first, {n}?', 'Coffee first?'], ['Rise and shine, {n}', 'Rise and shine'], ['What’s the plan, {n}?', 'What’s the plan today?']],
    afternoon: [['Afternoon, {n}', 'Good afternoon'], ['Back at it, {n}', 'Back at it'], ['How’s the day going, {n}?', 'How’s the day going?'], ['Where were we, {n}?', 'Where were we?']],
    evening: [['Evening, {n}', 'Good evening'], ['How was your day, {n}?', 'How was your day?'], ['Evening plans, {n}?', 'Evening plans?']],
    night: [['Hello, night owl', 'Hello, night owl'], ['What’s on your mind tonight, {n}?', 'What’s on your mind tonight?'], ['Up late, {n}?', 'Up late?'], ['Moonlit browsing, {n}?', 'Moonlit browsing?'], ['One more tab, {n}?', 'One more tab?']],
  }[part].slice();
  if (part !== 'late') {
    if (day === 5) pool.push(['Happy Friday, {n}', 'Happy Friday'], ['That Friday feeling, {n}', 'That Friday feeling']);
    if (day === 6 || day === 0) pool.push([part === 'night' ? 'Weekend mode, {n}' : 'Happy ' + (day ? 'Saturday' : 'Sunday') + ', {n}', part === 'night' ? 'Weekend mode' : 'Happy ' + (day ? 'Saturday' : 'Sunday')]);
    if (day === 1 && part === 'morning') pool.push(['Happy Monday, {n}', 'Happy Monday']);
  }
  const o = pool[(Math.random() * pool.length) | 0];
  return n ? o[0].split('{n}').join(n) : o[1];
}
const dayPart = h => h < 5 ? 'late' : h < 12 ? 'morning' : h < 17 ? 'afternoon' : h < 21 ? 'evening' : 'night';
function tick() {
  const d = new Date(), h = d.getHours(), C = P.clock;
  const o = { hour: '2-digit', minute: '2-digit' }; if (C.sec) o.second = '2-digit'; if (C.fmt !== 'auto') o.hour12 = C.fmt === '12';
  $('#clock').textContent = d.toLocaleTimeString([], o);
  $('#date').hidden = !C.date; if (C.date) $('#date').textContent = d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
  document.body.classList.toggle('bigclock', !!C.big);
  const slot = dayPart(h) + d.getDay();
  if (slot !== headSlot) { headSlot = slot; $('#greet').textContent = pickHeadline(d); }
  if (curScene) applyScene();
}
/* little messages under the greeting: picked once per new tab */
function builtInMessages() {
  // only things worth saying: no stats, no advice. Nothing to say = no line.
  const m = [];
  const e = wxEffect();
  if (e === 'rain') m.push('Rainy out there. Good day to stay in.');
  if (e === 'snow') m.push('It’s snowing outside.');
  return m;
}
function pickMessage() {
  const el = $('#sub');
  const show = P.greetMode === 'always' || (P.greetMode === 'sometimes' && Math.random() < .4);
  const mine = P.greetCustom.filter(x => x.trim());
  if (!show) { el.hidden = true; return; }
  const pool = mine.length ? mine.concat(mine, mine, builtInMessages(new Date())) : builtInMessages(new Date());
  if (!pool.length) { el.hidden = true; return; }
  el.textContent = pool[(Math.random() * pool.length) | 0].split('{name}').join(nice(P.name) || 'friend');
  el.hidden = false;
}

/* ---------- start ---------- */
const start = pickStart();
T = load(start); W = innerWidth; H = innerHeight;
applyTheme(); buildLinks(); noteLabel(); timerLabel(); updateFX();
select(start); tick(); setInterval(tick, 1000); pickMessage();
loadWeather(); refreshGeo();
if (!P.welcomed) setTimeout(showWelcome, 600); else if (!P.tipsSeen) setTimeout(showTips, 1200);
requestAnimationFrame(frame);
