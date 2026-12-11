/* Glyph Garden — engine: renderer, scene effects, simulation helpers
   Loaded in order: engine.js → animals.js → app.js (plain scripts sharing one global scope). */
/* =====================================================================
   Glyph Garden engine
   - Screen is a grid of text-shaped cells (tall rectangles).
   - Each creature is an implicit shape f(u,v) in its own body space.
   - Every cell is sampled 5x: full coverage -> coloured tile + glyph,
     partial coverage -> soft edge glyph. Glyphs are seeded by body
     position, so texture travels with the animal.
   - A diffusing energy field gives trails / wakes / glow dust.
   ===================================================================== */
const $ = s => document.querySelector(s);
const art = $('#art'), ctx = art.getContext('2d');
const gridC = $('#grid'), gctx = gridC.getContext('2d');
const TAU = Math.PI * 2;
const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const sq = x => x * x;

/* ---------- tuning ---------- */
const MOVE = [
  { k: 'density', l: 'Density', min: .1, max: 4, step: .05, h: 'How many animals are on screen.' },
  { k: 'corner', l: 'Corner to corner', toggle: true, h: 'Travel from the bottom-left corner to the top-right, whatever the window shape. Turn off to set Direction yourself.' },
  { k: 'direction', l: 'Direction (°)', min: 0, max: 360, step: 1, off: 'corner', h: 'Which way they travel: 0 is right, 90 is up. Only used when Corner to corner is off.' },
  { k: 'speed', l: 'Speed', min: .1, max: 3, step: .05, h: 'How fast they travel.' },
  { k: 'sway', l: 'Sway', min: 0, max: .6, step: .01, h: 'A slow left-right drift of the whole group\'s heading.' },
  { k: 'spread', l: 'Spread', min: 0, max: .8, step: .01, h: 'How far each animal\'s own path strays from the group\'s.' },
  { k: 'size', l: 'Size', min: .3, max: 2.5, step: .05, h: 'How big they are.' },
  { k: 'farthest', l: 'Farthest depth', min: .1, max: 1, step: .01, h: 'How small and faint the farthest ones get. 1 means everyone is up close.' },
  { k: 'farBias', l: 'Far bias', min: .3, max: 3, step: .05, h: 'How many sit far away. Higher pushes more of them into the distance.' },
  { k: 'grip', l: 'Hold course', min: .2, max: 5, step: .05, h: 'How strongly they steer back onto course after being pushed.' },
  { k: 'separation', l: 'Separation', min: 0, max: 1000, step: 10, h: 'How hard neighbours push apart so they don\'t overlap.' },
];
const LOOK = [
  { k: 'hue', l: 'Hue shift (°)', min: -180, max: 180, step: 1, h: 'Turns the animal\'s colours around the colour wheel.' },
  { k: 'shimmer', l: 'Shimmer', min: 0, max: 1, step: .01, h: 'How much shiny surfaces roll brighter and darker as the animal turns.' },
  { k: 'sparkle', l: 'Sparkle', min: 0, max: .5, step: .01, h: 'How often cells flash, like light catching scales or wings.' },
  { k: 'fog', l: 'Distance fade', min: 0, max: 1, step: .01, h: 'How much far-away animals fade into the background.' },
  { k: 'trail', l: 'Trail', min: 0, max: 4, step: .05, h: 'How much they leave behind: bubbles, wakes or glow.' },
  { k: 'trailFade', l: 'Trail fade', min: .05, max: 6, step: .05, h: 'How quickly the trail fades. Lower lingers longer.' },
  { k: 'grid', l: 'Grid', min: 0, max: 4, step: .05, h: 'How visible the background grid lines are.' },
  { k: 'detail', l: 'ASCII detail', min: .5, max: 2, step: .05, h: 'ASCII resolution. Higher means smaller characters and finer animals.' },
];
const GLASS = [
  { k: 'blur', l: 'Blur (px)', min: 0, max: 30, step: .5, h: 'How frosted the search box is.' },
  { k: 'refraction', l: 'Refraction', min: 0, max: 150, step: 1, h: 'How much the glass bends what is behind it. Chrome and Edge only.' },
  { k: 'ripple', l: 'Ripple', min: .001, max: .04, step: .001, h: 'Size of the ripples in the glass. Higher is finer and busier.' },
  { k: 'tint', l: 'Tint', min: 0, max: 3, step: .05, h: 'How milky the glass is. 0 is perfectly clear.' },
  { k: 'edge', l: 'Edge', min: 0, max: 2, step: .05, h: 'Strength of the glass border and bright rim. 0 hides them.' },
  { k: 'radius', l: 'Corner radius', min: 0, max: 48, step: 1, h: 'How round the corners are.' },
  { k: 'width', l: 'Width', min: 320, max: 960, step: 10, h: 'How wide the search box is.' },
];
const BASE = { density: 1, corner: false, direction: 50, speed: 1, sway: .05, spread: .08, size: 1, farthest: .3, farBias: 1.6, grip: 2.5,
  separation: 400, hue: 0, shimmer: .35, sparkle: .12, fog: .7, trail: 1, trailFade: 1.3, grid: 1, detail: 1.3,
  blur: 6, refraction: 40, ripple: .007, tint: .4, edge: .55, radius: 24, width: 720, palette: '' };

/* ---------- renderer ---------- */
let BG = [6, 7, 12];
/* the two palettes: everything on screen (canvas + interface) follows one of these */
const THEMES = {
  dark: { grid: [255, 255, 255, .055], trailAlpha: .85, trailMul: 1, sparks: [[255, 255, 255], [230, 246, 255], [205, 240, 255]] },
  light: { grid: [30, 34, 60, .07], trailAlpha: .7, trailMul: .78, sparks: [[255, 255, 255], [255, 248, 225], [235, 245, 255]] } };
let TH = THEMES.dark, THEME = 'dark';
/* scene effects shared by engine + UI features */
const FX = { bright: 1, tint: null, night: false, calm: 1, breath: 1, fxMul: 1, trailMul: 1, lite: false, attract: 0 };
const NONE = 0, SOLID = 1, EDGE = 2;
const K = { BODY: 0, SHINE: 1, BRIGHT: 2, MARK: 3, INK: 4, GLOW: 5, GHOST: 6 };
const SUB = [.5, .5, .25, .3, .75, .3, .25, .72, .75, .72];
/* custom colour: recolour every cell along a dark→light ramp built from one chosen colour */
let PAL = null;
const PALETTES = [['', 'Natural'], ['#ff6f8e', 'Coral'], ['#ff9bd7', 'Rose'], ['#4da6ff', 'Ocean'], ['#4fe0b0', 'Mint'], ['#ffc645', 'Gold'], ['#a98bff', 'Violet'], ['#ff7b3a', 'Ember'], ['#e8edf6', 'Ghost']];
const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
function setPalette() {
  const h = T.palette; if (!h || !/^#[0-9a-f]{6}$/i.test(h)) { PAL = null; return; }
  const m = hexRgb(h); PAL = { m, d: m.map(v => v * .22), l: m.map(v => v + (255 - v) * .55), k: .88 };
}
let SPARKS = [[255, 255, 255], [230, 246, 255], [205, 240, 255]];
const M = { r: 0, g: 0, b: 0, k: 0, gl: null, f: 0 };
function mat(r, g, b, k = 0, gl = null, f = 0) { M.r = r; M.g = g; M.b = b; M.k = k; M.gl = gl; M.f = f; return true; }
function hash3(a, b, c) {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296;
}
const c8 = v => v < 0 ? 0 : v > 255 ? 255 : v | 0;
const pack = (r, g, b) => ((c8(r) << 16) | (c8(g) << 8) | c8(b)) >>> 0;
const fadeP = (r, g, b, t) => pack(r + (BG[0] - r) * t, g + (BG[1] - g) * t, b + (BG[2] - b) * t);
const cssCache = new Map();
const css = p => {
  let s = cssCache.get(p);
  if (s === undefined) { if (cssCache.size > 40000) cssCache.clear(); s = 'rgb(' + (p >>> 16) + ',' + ((p >>> 8) & 255) + ',' + (p & 255) + ')'; cssCache.set(p, s); }
  return s;
};
let HM = null;
function setHue(deg) {
  if (deg % 360 === 0) { HM = null; return; }
  const c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180);
  HM = [.213 + c * .787 - s * .213, .715 - c * .715 - s * .715, .072 - c * .072 + s * .928,
        .213 - c * .213 + s * .143, .715 + c * .285 + s * .140, .072 - c * .072 - s * .283,
        .213 - c * .213 - s * .787, .715 - c * .715 + s * .715, .072 + c * .928 + s * .072];
}
const HR = [0, 0, 0];
function turn(r, g, b) {
  if (HM) { const r0 = r, g0 = g; r = HM[0] * r0 + HM[1] * g0 + HM[2] * b; g = HM[3] * r0 + HM[4] * g0 + HM[5] * b; b = HM[6] * r0 + HM[7] * g0 + HM[8] * b; }
  const t = FX.tint;
  if (t) { const L = (.3 * r + .59 * g + .11 * b) / 255 * 1.3, k = t[3]; r += (t[0] * L - r) * k; g += (t[1] * L - g) * k; b += (t[2] * L - b) * k; }
  const br = FX.bright; HR[0] = r * br; HR[1] = g * br; HR[2] = b * br; return HR;
}

let W = 0, H = 0, DPR = 1, cw = 12, ch = 17, cols = 0, rows = 0;
let pflag = new Uint8Array(0), pglyph = new Uint16Array(0), simDt = 1 / 60;
let flag = new Uint8Array(0), fill = new Uint32Array(0), colr = new Uint32Array(0), glyph = new Uint16Array(0);
let energy = new Float32Array(0), energyTmp = new Float32Array(0);
let trailStyles = [];
const TRAIL_LV = 6;

let HIT = new Uint8Array(4096), NEAR = new Uint8Array(4096);
function raster(a, fn, reach) {
  const sp = a.span; if (sp < 2) return;
  const rr = a.rot + (a.spinA || 0), c = Math.cos(rr), s = Math.sin(rr), mu = a.mu, mv = a.mv;
  const R = reach * sp;
  const x0 = Math.max(0, Math.floor((a.x - R) / cw)), x1 = Math.min(cols - 1, Math.floor((a.x + R) / cw));
  const y0 = Math.max(0, Math.floor((a.y - R) / ch)), y1 = Math.min(rows - 1, Math.floor((a.y + R) / ch));
  if (x0 > x1 || y0 > y1) return;
  const fog = Math.min(1, (1 - a.depth) * T.fog + (a.fade || 0)), shim = T.shimmer * FX.fxMul, spk = a.gold || a.pet > 0 ? .3 : T.sparkle * FX.fxMul, tt = time, tf = Math.floor(tt * 6), gq = sp / (cw * .9);
  // pass 1: centre-only probe, then dilate by one cell -> only cells on/near the shape get the full 5-sample test
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1, nb = bw * bh;
  if (HIT.length < nb) { HIT = new Uint8Array(nb * 2); NEAR = new Uint8Array(nb * 2); }
  let any = false;
  for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) {
    const dx = (x0 + i + .5) * cw - a.x, dy = (y0 + j + .5) * ch - a.y;
    const h = fn(a, (dx * c + dy * s) / sp * mu, (-dx * s + dy * c) / sp * mv) ? 1 : 0;
    HIT[j * bw + i] = h; if (h) any = true;
  }
  if (!any) return;
  NEAR.fill(0, 0, nb);
  for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) if (HIT[j * bw + i])
    for (let q = Math.max(0, j - 1); q <= Math.min(bh - 1, j + 1); q++) for (let p = Math.max(0, i - 1); p <= Math.min(bw - 1, i + 1); p++) NEAR[q * bw + p] = 1;
  for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
    const li = cx - x0, lj = cy - y0, bi = lj * bw + li;
    if (!NEAR[bi]) continue;
    // interior cell (it and all 8 neighbours hit at centre): one sample is enough
    const inner = li > 0 && lj > 0 && li < bw - 1 && lj < bh - 1 && HIT[bi] &&
      HIT[bi - 1] && HIT[bi + 1] && HIT[bi - bw] && HIT[bi + bw] && HIT[bi - bw - 1] && HIT[bi - bw + 1] && HIT[bi + bw - 1] && HIT[bi + bw + 1];
    const px = cx * cw, py = cy * ch;
    let hits = 0, center = false, r = 0, g = 0, b = 0, k = 0, gl = null, mf = 0, U = 0, V = 0;
    for (let q = 0, qn = inner ? 2 : 10; q < qn; q += 2) {
      const dx = px + SUB[q] * cw - a.x, dy = py + SUB[q + 1] * ch - a.y;
      const u = (dx * c + dy * s) / sp * mu, v = (-dx * s + dy * c) / sp * mv;
      if (fn(a, u, v)) {
        if (hits === 0) { r = M.r; g = M.g; b = M.b; k = M.k; gl = M.gl; mf = M.f; U = u; V = v; if (q === 0) center = true; }
        hits++;
      }
    }
    if (!hits) continue;
    if (inner) hits = 5;
    const cov = hits / 5, idx = cy * cols + cx;
    const line = k === K.INK || k === K.GHOST;
    const was = pflag[idx] === SOLID, solid = !line && (center || was) && cov >= (was ? .4 : .6);
    if (!solid && flag[idx] === SOLID) continue;
    const t3 = turn(r, g, b); r = t3[0]; g = t3[1]; b = t3[2];
    if (PAL) { const L = (.3 * r + .59 * g + .11 * b) / 255, k = PAL.k; r += (PAL.d[0] + (PAL.l[0] - PAL.d[0]) * L - r) * k; g += (PAL.d[1] + (PAL.l[1] - PAL.d[1]) * L - g) * k; b += (PAL.d[2] + (PAL.l[2] - PAL.d[2]) * L - b) * k; }
    if (a.gold) { const L = (.3 * r + .59 * g + .11 * b) / 255 + .3; r = r * .3 + 255 * L * .7; g = g * .3 + 200 * L * .7; b = b * .3 + 70 * L * .7; }
    if (a.pet > 0) { const gk = Math.min(1, a.pet) * .45; r += (255 - r) * gk; g += (235 - g) * gk; b += (190 - b) * gk; }
    let bri = 1 + (hash3(cx, cy, tf) - .5) * .06;
    if (solid && k === K.SHINE) bri *= 1 - .4 * shim + shim * Math.sin(tt * 2.2 + U * 9 + V * 6 + a.rot * 2);
    r *= bri; g *= bri; b *= bri;
    const gs = (hash3(Math.round(U * gq), Math.round(V * gq), a.id) * 4294967295) >>> 0;
    const fz = Math.min(1, fog + mf);
    if (line) {
      flag[idx] = EDGE;
      colr[idx] = fadeP(r, g, b, Math.min(1, fz + (k === K.GHOST ? .35 : .15) * (1 - cov)));
      const set = gl || (k === K.GHOST ? '.:;' : '.:+*');
      if (gl) glyph[idx] = set.charCodeAt((gs >>> 8) % set.length);
      else { const lum = (.3 * r + .59 * g + .11 * b) / 255; glyph[idx] = set.charCodeAt(clamp(Math.floor(lum * cov * set.length), 0, set.length - 1)); }
      continue;
    }
    if (!solid) {
      flag[idx] = EDGE; colr[idx] = fadeP(r, g, b, Math.min(1, fz + .55 - .45 * cov));
      const pg = pflag[idx] === EDGE ? pglyph[idx] : 0, hi = pg === 58 || pg === 59;
      const set = (hi ? cov >= .35 : cov >= .65) ? ':;' : ".',`"; glyph[idx] = set.charCodeAt((gs >>> 8) % set.length); continue;
    }
    flag[idx] = SOLID;
    const roll = hash3(gs, Math.floor(tt * 2.4 + (gs % 997) / 97), 7);
    if (k === K.GLOW) {
      fill[idx] = fadeP(r * .55, g * .55, b * .55, fz);
      const set = gl || '*+:'; glyph[idx] = set.charCodeAt((gs >>> 8) % set.length);
      colr[idx] = roll < spk ? pack(255, 255, 255) : fadeP(r * 1.1 + 60, g * 1.1 + 60, b * 1.1 + 60, fz); continue;
    }
    const F = fadeP(r, g, b, fz); fill[idx] = F;
    const fr = F >>> 16, fg = (F >>> 8) & 255, fb = F & 255;
    let set, cr, cg, cb, gi;
    if (k === K.BRIGHT) { set = gl || '#%@'; cr = fr * 1.6 + 44; cg = fg * 1.6 + 40; cb = fb * 1.6 + 36; }
    else if (k === K.MARK) { set = gl || 'o*'; cr = fr * .35; cg = fg * .35; cb = fb * .35; }
    else { set = gl || '.:;+=*%#'; cr = fr * .42; cg = fg * .42; cb = fb * .42; }
    if (gl || k === K.BRIGHT || k === K.MARK) gi = (gs >>> 8) % set.length;
    else { const lum = (.3 * fr + .59 * fg + .11 * fb) / 255; gi = clamp(Math.floor((1 - lum) * (set.length - .01)) + ((gs >>> 4) % 3 - 1), 0, set.length - 1); }
    glyph[idx] = set.charCodeAt(gi);
    const sp2 = k === K.SHINE ? spk : k === K.BODY ? spk / 3 : 0;
    if (roll < sp2) { const S0 = SPARKS[gs % 3]; colr[idx] = pack(S0[0], S0[1], S0[2]); } else colr[idx] = pack(cr, cg, cb);
  }
}
function dot(x, y, chr, rgb, f = 0) {
  const cx = Math.floor(x / cw), cy = Math.floor(y / ch);
  if (cx < 0 || cy < 0 || cx >= cols || cy >= rows) return;
  const i = cy * cols + cx; if (flag[i] === SOLID) return;
  const t3 = turn(rgb[0], rgb[1], rgb[2]);
  flag[i] = EDGE; colr[i] = fadeP(t3[0], t3[1], t3[2], f); glyph[i] = chr.charCodeAt(0);
}
function shed(x, y, amt) {
  const cx = Math.floor(x / cw), cy = Math.floor(y / ch);
  if (cx < 0 || cy < 0 || cx >= cols || cy >= rows) return;
  const i = cy * cols + cx; energy[i] = Math.min(1.6, energy[i] + amt * T.trail * FX.trailMul * (FX.lite ? .25 : 1));
}
function stamp(x, y, rad, amt) {
  const ox = Math.floor(x / cw), oy = Math.floor(y / ch);
  for (let j = oy - rad; j <= oy + rad; j++) for (let i = ox - rad; i <= ox + rad; i++) {
    if (i < 0 || j < 0 || i >= cols || j >= rows) continue;
    const d = Math.hypot(i - ox, (j - oy) * 1.4); if (d > rad + .5) continue;
    const n = j * cols + i; energy[n] = Math.min(1.6, energy[n] + amt * (1 - d / (rad + 1)));
  }
}
function diffuse(dt) {
  const e = energy, o = energyTmp, k = Math.exp(-dt * T.trailFade);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const i = y * cols + x;
    const l = x > 0 ? e[i - 1] : e[i], r = x < cols - 1 ? e[i + 1] : e[i], u = y > 0 ? e[i - cols] : e[i], d = y < rows - 1 ? e[i + cols] : e[i];
    o[i] = (e[i] * 4 + l + r + u + d) * .125 * k;
  }
  energy = o; energyTmp = e;
}
function setTrailColor(rgb) {
  if (PAL) rgb = PAL.m;
  if (FX.night) rgb = [rgb[0] * .4 + 90 * .6, rgb[1] * .4 + 230 * .6, rgb[2] * .4 + 255 * .6];
  const t3 = turn(rgb[0] * TH.trailMul, rgb[1] * TH.trailMul, rgb[2] * TH.trailMul); trailStyles = [];
  for (let i = 0; i < TRAIL_LV; i++) trailStyles.push(`rgba(${c8(t3[0])},${c8(t3[1])},${c8(t3[2])},${(TH.trailAlpha * (i + 1) / TRAIL_LV).toFixed(3)})`);
}
function drawTrail() {
  const sz = Math.max(2, Math.round(cw * .19));
  for (let lv = 0; lv < TRAIL_LV; lv++) {
    ctx.fillStyle = trailStyles[lv];
    for (let i = 0; i < energy.length; i++) {
      const e = energy[i]; if (e < .05 || flag[i] === SOLID) continue;
      const x = i % cols, y = (i / cols) | 0;
      const fl = .75 + .25 * Math.sin(time * 5 + hash3(x, y, 3) * 40);
      if (clamp(Math.floor(e * fl * 3.2 * TRAIL_LV) - 1, 0, TRAIL_LV - 1) !== lv) continue;
      const p = e > .6 ? sz + 1 : sz;
      ctx.fillRect(Math.round(x * cw + cw * .5 - p / 2), Math.round(y * ch + ch * .6 - p / 2), p, p);
    }
  }
}
/* cells are grouped by (slightly quantised) colour so the canvas only
   switches fillStyle a few hundred times per frame instead of thousands */
const GLS = []; for (let i = 0; i < 0x3000; i++) GLS.push(String.fromCharCode(i));
const fillGroups = new Map();
function group(map, key, i) { let a = map.get(key); if (!a) { a = []; map.set(key, a); } a.push(i); }
/* glyph atlas: each (glyph, colour) pair is rendered with fillText once,
   then stamped with drawImage — far cheaper than thousands of fillText calls */
const ATL = { c: document.createElement('canvas'), x: null, map: new Map(), n: 0, w: 0, h: 0, key: '' };
const ATL_COLS = 64, ATL_MAX = 64 * 64;
function atlasReset() {
  ATL.w = Math.ceil(cw * DPR); ATL.h = Math.ceil(ch * DPR);
  ATL.c.width = ATL.w * ATL_COLS; ATL.c.height = ATL.h * (ATL_MAX / ATL_COLS);
  ATL.x = ATL.c.getContext('2d');
  ATL.x.font = `600 ${Math.round(ch * .74 * DPR)}px ui-monospace, "SF Mono", Menlo, Consolas, monospace`;
  ATL.x.textAlign = 'center'; ATL.x.textBaseline = 'middle';
  ATL.map.clear(); ATL.n = 0; ATL.key = cw + 'x' + ch + '@' + DPR;
}
function glyphSlot(code, col) {
  const q = ((col >>> 19) & 31) << 10 | ((col >>> 11) & 31) << 5 | ((col >>> 3) & 31), k = code * 32768 + q;
  let s = ATL.map.get(k);
  if (s === undefined) {
    if (ATL.n >= ATL_MAX) { ATL.x.clearRect(0, 0, ATL.c.width, ATL.c.height); ATL.map.clear(); ATL.n = 0; }
    s = ATL.n++;
    const sx = (s % ATL_COLS) * ATL.w, sy = ((s / ATL_COLS) | 0) * ATL.h;
    ATL.x.fillStyle = css(((q >> 10) & 31) << 19 | ((q >> 5) & 31) << 11 | (q & 31) << 3 | 0x070707);
    ATL.x.fillText(GLS[code], sx + ATL.w / 2, sy + ATL.h / 2 + DPR);
    ATL.map.set(k, s);
  }
  return s;
}
function drawCells() {
  const n = cols * rows, Q = 0xFCFCFC;
  for (const a of fillGroups.values()) a.length = 0;
  if (fillGroups.size > 3000) fillGroups.clear();
  for (let i = 0; i < n; i++) if (flag[i] === SOLID) group(fillGroups, fill[i] & Q, i);
  const w = cw - 1, h = ch - 1;
  for (const [k, arr] of fillGroups) {
    if (!arr.length) continue; ctx.fillStyle = css(k);
    for (let j = 0; j < arr.length; j++) { const i = arr[j]; ctx.fillRect((i % cols) * cw + 1, ((i / cols) | 0) * ch + 1, w, h); }
  }
  if (ATL.key !== cw + 'x' + ch + '@' + DPR) atlasReset();
  const C = ATL.c, aw = ATL.w, ah = ATL.h;
  for (let i = 0; i < n; i++) if (flag[i]) {
    const s = glyphSlot(glyph[i], colr[i]);
    ctx.drawImage(C, (s % ATL_COLS) * aw, ((s / ATL_COLS) | 0) * ah, aw, ah, (i % cols) * cw, ((i / cols) | 0) * ch, cw, ch);
  }
}

/* ---------- world ---------- */
let creatures = [], items = [], nextId = 1, base = 120, time = 0;
const mouse = { x: 0, y: 0, on: false };
const acc = { x: 0, y: 0 };
function course() { return T.corner ? Math.atan2(-H, W) : -T.direction * Math.PI / 180; }
function flow() { return course() + T.sway * (Math.sin(time * .13) + .5 * Math.sin(time * .31 + 1.7)); }
function depthOf(roll) { return T.farthest + (1 - T.farthest) * Math.pow(roll, T.farBias); }
function cruise(a) { return A.speed * (.55 + .45 * a.depth) * T.speed * FX.calm; }
function targetCount() { const n = sq(base / A.scale / 160); return clamp(Math.round(W * H / (A.area * n) * T.density * (FX.lite ? .5 : 1)), 1, A.max || 160); }
function spawn() {
  const a = { id: nextId++, roll: Math.random(), x: 0, y: 0, vx: 0, vy: 0, heading: 0, bias: rand(-1, 1), rot: 0, mu: 1, mv: 1, face: 1,
    startled: 0, phase: rand(0, TAU), phase2: rand(0, TAU), state: 0, timer: rand(0, 2), wob: 0, amp: 1, glideUntil: 0, tilt: .4, glow: 0, dhd: 0 };
  a.depth = depthOf(a.roll); a.span = base * a.depth * T.size; a.ax = 0; a.ay = 0; a.av = 0; a.cf = 0; a.fade = 0; reenter(a); return a;
}
function reenter(a) {
  const m = a.span * .6, c = course(), co = Math.cos(c), si = Math.sin(c), h = H * Math.abs(co), w = W * Math.abs(si);
  if (Math.random() * (h + w) < h) { a.x = co >= 0 ? -m : W + m; a.y = rand(0, H); }
  else { a.x = rand(0, W); a.y = si <= 0 ? H + m : -m; }
  const v = cruise(a); a.heading = c; a.vx = co * v; a.vy = si * v; a.face = co >= 0 ? 1 : -1;
}
function insert(a) { const i = creatures.findIndex(b => b.roll > a.roll); creatures.splice(i < 0 ? creatures.length : i, 0, a); }
function populate(init) {
  const n = targetCount();
  let live = 0; for (const a of creatures) if (!a.dying) live++;
  while (live > n) { const a = creatures[(Math.random() * creatures.length) | 0]; if (!a.dying) { a.dying = 1; live--; } }
  while (live < n) {
    const back = creatures.find(a => a.dying); if (back) { back.dying = 0; live++; continue; }
    const a = spawn(); if (init || Math.random() < .5) { a.x = rand(0, W); a.y = rand(0, H); if (!init) a.fade = 1; } insert(a); live++;
  }
  for (const a of creatures) a.fade = a.dying ? Math.min(1, (a.fade || 0) + simDt / .5) : Math.max(0, (a.fade || 0) - simDt / .45);
  for (let i = creatures.length - 1; i >= 0; i--) if (creatures[i].dying && creatures[i].fade >= 1) creatures.splice(i, 1);
}
function passed(a) {
  const s = a.span, c = course(), co = Math.cos(c), si = Math.sin(c);
  return (co > .05 && a.x > W + s) || (co < -.05 && a.x < -s) || (si < -.05 && a.y < -s) || (si > .05 && a.y > H + s) ||
    a.x < -3 * s || a.x > W + 3 * s || a.y < -3 * s || a.y > H + 3 * s;
}
function begin() { acc.x = 0; acc.y = 0; }
function steer(a, hd, sp, grip) { acc.x += (Math.cos(hd) * sp - a.vx) * grip; acc.y += (Math.sin(hd) * sp - a.vy) * grip; }
function separate(a, str = T.separation, k = .42) {
  if (str <= 0) return;
  for (const b of creatures) {
    if (b === a || Math.abs(b.depth - a.depth) > .18) continue;
    const dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy), h = (a.span + b.span) * k;
    if (d < h && d > .001) { const f = (1 - d / h) * str; acc.x += dx / d * f; acc.y += dy / d * f; }
  }
}
function cursor(a, str) {
  const still = P.curious && performance.now() - (mouse.t || 0) > 700;   // a still cursor makes them curious instead
  const dx = a.x - mouse.x, dy = a.y - mouse.y, d = Math.hypot(dx, dy) || 1, R = 170 + a.span * .5;
  const want = mouse.on && str && !still && d < R ? 1 : 0;
  a.cf = (a.cf || 0) + (want - (a.cf || 0)) * Math.min(1, simDt * (want ? 6 : 3));   // ramps up in ~0.3 s, eases off slower
  if (!str || a.cf < .01 || d >= R * 1.3) return;
  const f = Math.max(0, 1 - d / R) * str * 700 * a.cf; acc.x += dx / d * f; acc.y += dy / d * f;
  if (str > 0 && a.cf > .5 && d < R) a.startled = Math.max(a.startled, time + .25);
}
function move(a, dt, max) {
  const sm = Math.min(1, dt * 9); a.ax = (a.ax || 0) + (acc.x - (a.ax || 0)) * sm; a.ay = (a.ay || 0) + (acc.y - (a.ay || 0)) * sm;
  a.vx += a.ax * dt; a.vy += a.ay * dt;
  let v = Math.hypot(a.vx, a.vy); const m = max + (time < a.startled ? 300 : 0);
  if (v > m) { a.vx *= m / v; a.vy *= m / v; v = m; }
  a.x += a.vx * dt; a.y += a.vy * dt; return v;
}
function face(a, dt, rate = 7) {
  if (Math.hypot(a.vx, a.vy) < 3) return;
  const t = Math.atan2(a.vy, a.vx), w = clamp(angDiff(a.heading, t) * 5, -rate, rate);
  a.av = (a.av || 0) + (w - (a.av || 0)) * Math.min(1, dt * 8); a.heading += a.av * dt;
}
function sideFace(a, dt, target) {
  a.face += (target - a.face) * Math.min(1, dt * 7);
  a.mu = (a.face < 0 ? -1 : 1) / Math.max(.22, Math.abs(a.face));
}
function startle(x, y, power = 1) {
  stamp(x, y, 6, 1.4);
  for (const a of creatures) {
    const dx = a.x - x, dy = a.y - y, d = Math.hypot(dx, dy) || 1; if (d > 260) continue;
    const f = (1 - d / 260) * 420 * a.depth * power; a.vx += dx / d * f; a.vy += dy / d * f; a.startled = time + rand(.6, 1.2);
  }
}
function nearest(type, a, range) {
  let best = null, bd = range;
  for (const it of items) { if (it.type !== type) continue; const d = Math.hypot(it.x - a.x, it.y - a.y); if (d < bd) { bd = d; best = it; } }
  return best;
}
