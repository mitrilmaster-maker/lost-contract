// Lost Contract, izometrik deneme: eğik kamera, ıslak zemin, neon ve siperli çatışma. three.js dışında kütüphane yok; bütün dokular ve modeller kodla üretilir.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const $ = id => document.getElementById(id);
const { PI, sin, cos, hypot, atan2, min, max, abs, floor, ceil, random, round, sqrt } = Math;
const rnd = (a, b) => a + random() * (b - a), clamp = (v, a, b) => max(a, min(b, v)), pick = a => a[floor(random() * a.length)];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), lerp = (a, b, t) => a + (b - a) * t, adiff = (a, b) => atan2(sin(a - b), cos(a - b));
function seeded(s) { return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, coarse = matchMedia('(pointer:coarse)').matches;
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };

/* ---- üretilen karakter geometrisinin önbelleği (IndexedDB) ---- */
const GC = { db: null, m: new Map() };
const hashS = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };
const idbq = q => new Promise((ok, no) => { q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
async function gcOpen() {
  try {
    const db = await Promise.race([new Promise((ok, no) => { const r = indexedDB.open('lost-contract-iso', 1); r.onupgradeneeded = () => r.result.createObjectStore('geo'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }), new Promise((ok, no) => setTimeout(() => no('zaman aşımı'), 2500))]);
    const st = db.transaction('geo').objectStore('geo'), [ks, vs] = await Promise.all([idbq(st.getAllKeys()), idbq(st.getAll())]); ks.forEach((k, i) => GC.m.set(k, vs[i])); GC.db = db;
  } catch (e) { GC.db = null; }
}
function cachedGeo(key, make) {
  const o = GC.m.get(key);
  if (o) try { const g = new THREE.BufferGeometry(); for (const k in o.a) { const [arr, n, nm] = o.a[k]; g.setAttribute(k, new THREE.BufferAttribute(arr, n, nm)); } if (o.i) g.setIndex(new THREE.BufferAttribute(o.i, 1)); return g; } catch (e) {}
  const g = make();
  if (GC.db) try { const a = {}; for (const k in g.attributes) { const b = g.attributes[k]; a[k] = [b.array, b.itemSize, b.normalized]; } GC.db.transaction('geo', 'readwrite').objectStore('geo').put({ a, i: g.index ? g.index.array : null }, key); } catch (e) {}
  return g;
}

/* ---- denge değerlerinin hepsi burada ---- */
// res: taşınabilen yedek mermi. Hasar, şarjör ve doldurma hızı geliştirmelerle artar (07b_prog.js)
const GUN = {
  pistol: { n: 'Tabanca', auto: false, rate: 5.5, dmg: 19, pel: 1, mag: 12, res: 60, reload: 1.05, spread: .018, v: 52, kick: .3, col: [3, 1.7, .6], loud: .12 },
  rifle: { n: 'Tüfek', auto: true, rate: 9.5, dmg: 15, pel: 1, mag: 32, res: 128, reload: 1.35, spread: .028, v: 58, kick: .22, col: [3.2, 1.5, .4], loud: .10 },
  shotgun: { n: 'Pompalı', auto: false, rate: 1.5, dmg: 13, pel: 9, mag: 6, res: 24, reload: 1.7, spread: .15, v: 46, kick: .9, col: [3.4, .9, .25], loud: .32 },
  rail: { n: 'Raylı', auto: false, rate: 1.15, dmg: 95, pel: 1, mag: 5, res: 15, reload: 1.9, spread: .004, v: 0, kick: 1, col: [.5, 2.4, 4], loud: .42 },
};
const CFG = {
  hp: 100, speed: 5.4, low: 2.5, aimSlow: .62, dashV: 15, dashT: .24, dashCd: .75, r: .34,
  foe: {
    runner: { hp: 45, v: 5.6, r: .34, dmg: 13, h: 1.7 }, gunner: { hp: 74, v: 3.5, r: .34, dmg: 8, h: 1.75 },
    bomber: { hp: 130, v: 2.1, r: .42, dmg: 30, h: 1.85 }, boss: { hp: 1700, v: 2.7, r: .8, dmg: 9, h: 2.9 }, baron: { hp: 2600, v: 3, r: .8, dmg: 8, h: 2.9 },
  },
  nade: { r: 4.2, dmg: 130, fuse: .7 },
};

/* ---- ses: örnek dosya yok, hepsi sentez ---- */
let RAIN = null, LEVEL = null, AC, master, nbuf, mute = store.get('lci-mute', false), heat = 0;
function audio() {
  if (AC) { if (AC.state !== 'running') AC.resume().catch(() => {}); return; }
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)(); master = AC.createGain(); const comp = AC.createDynamicsCompressor(); master.gain.value = mute ? 0 : .55; master.connect(comp).connect(AC.destination);
    nbuf = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate); const d = nbuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = random() * 2 - 1;
    // istasyon uğultusu
    const n = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain(); n.buffer = nbuf; n.loop = true; f.type = 'lowpass'; f.frequency.value = 130; g.gain.value = .22; n.connect(f).connect(g).connect(master); n.start();
    for (const [q, v] of [[41, .05], [61.7, .03]]) { const o = AC.createOscillator(), a = AC.createGain(); o.type = 'sawtooth'; o.frequency.value = q; const lf = AC.createBiquadFilter(); lf.type = 'lowpass'; lf.frequency.value = 160; a.gain.value = v; o.connect(lf).connect(a).connect(master); o.start(); }
    const rn = AC.createBufferSource(), rf = AC.createBiquadFilter(); RAIN = AC.createGain(); rn.buffer = nbuf; rn.loop = true; rf.type = 'highpass'; rf.frequency.value = 2600; RAIN.gain.value = LEVEL && LEVEL.rain ? .05 : 0; rn.connect(rf).connect(RAIN).connect(master); rn.start();
  } catch (e) { AC = null; }
}
function noise(t, f, v, type = 'lowpass', f2 = f * .3, at = 0) { if (!AC) return; const n = AC.currentTime + at, s = AC.createBufferSource(), fl = AC.createBiquadFilter(), a = AC.createGain(); s.buffer = nbuf; fl.type = type; fl.frequency.setValueAtTime(f, n); fl.frequency.exponentialRampToValueAtTime(max(30, f2), n + t); a.gain.setValueAtTime(v, n); a.gain.exponentialRampToValueAtTime(.001, n + t); s.connect(fl).connect(a).connect(master); s.start(n, random(), t); }
function tone(f, f2, t, v, type = 'square', at = 0) { if (!AC) return; const n = AC.currentTime + at, o = AC.createOscillator(), a = AC.createGain(); o.type = type; o.frequency.setValueAtTime(f, n); o.frequency.exponentialRampToValueAtTime(f2, n + t); a.gain.setValueAtTime(v, n); a.gain.exponentialRampToValueAtTime(.001, n + t); o.connect(a).connect(master); o.start(n); o.stop(n + t); }
const SFX = {
  pistol() { noise(.1, 4200, .32, 'lowpass', 420); tone(rnd(215, 240), 60, .08, .3, 'triangle'); noise(.02, 6500, .12, 'highpass', 3200); }, cash() { tone(880, 890, .05, .08, 'triangle'); tone(1320, 1330, .1, .08, 'triangle', .05); }, gun() { [440, 660, 880].forEach((f, i) => tone(f, f * 1.01, .14, .1, 'triangle', i * .08)); }, no() { tone(180, 140, .12, .09); },
  rifle() { noise(.11, 5200, .36, 'lowpass', 500); tone(rnd(170, 190), 48, .09, .34, 'triangle'); noise(.03, 6000, .14, 'highpass', 3000); },
  shotgun() { noise(.34, 3400, .75, 'lowpass', 160); tone(120, 32, .26, .5, 'triangle'); noise(.05, 3000, .13, 'highpass', 1500, .36); noise(.05, 2400, .13, 'highpass', 1200, .47); },
  rail() { tone(1900, 90, .32, .2, 'sawtooth'); noise(.45, 7000, .45, 'lowpass', 220); tone(90, 30, .35, .45, 'sine'); },
  eshot() { noise(.08, 2200, .13); tone(rnd(600, 680), 170, .11, .07, 'sawtooth'); }, hit() { tone(rnd(620, 760), 240, .05, .13, 'triangle'); noise(.04, 2600, .1); },
  kill() { noise(.25, 1300, .34); tone(200, 42, .24, .26, 'triangle'); }, hurt() { tone(150, 55, .2, .34, 'sawtooth'); noise(.14, 900, .28); },
  boom() { noise(.9, 1700, 1, 'lowpass', 45); tone(105, 26, .65, .7, 'sine'); noise(.12, 6000, .3, 'highpass', 2000); }, dash() { noise(.22, 900, .24, 'bandpass', 3600); },
  clang() { noise(.05, 4200, .1, 'highpass', 2200); if (random() < .4) tone(rnd(1000, 1500), 520, .06, .035); }, rel() { tone(480, 400, .04, .1); tone(740, 690, .05, .12, 'square', .13); }, empty() { tone(240, 200, .04, .08); },
  pick() { tone(660, 680, .06, .1, 'triangle'); tone(990, 1000, .09, .1, 'triangle', .06); }, warn() { tone(880, 900, .07, .06, 'triangle'); }, swing() { noise(.13, 2600, .22, 'bandpass', 700); },
  door() { noise(.7, 500, .4, 'lowpass', 120); tone(70, 110, .6, .2, 'sawtooth'); }, alarm() { for (let i = 0; i < 3; i++) { tone(420, 640, .32, .13, 'sawtooth', i * .5); } },
};
// çatışma müziği: ısı arttıkça bas ve vuruşlar katmanlanır
const MUS = { next: 0, i: 0, h: 0 };
function music(dt) {
  if (!AC || AC.state !== 'running') return; MUS.h += (heat - MUS.h) * min(1, dt * (heat > MUS.h ? 2 : .35)); if (MUS.next < AC.currentTime) MUS.next = AC.currentTime + .05;
  while (MUS.next < AC.currentTime + .15) {
    const at = MUS.next - AC.currentTime, i = MUS.i++, s = i % 16, bar = floor(i / 16) % 4, root = [41.2, 41.2, 49, 36.7][bar], h = MUS.h;
    if (h > .08) { if ('1001001010010010'[s] === '1') tone(root * (s === 10 ? 2 : 1), root * .99, .17, .2 * h, 'sawtooth', at); if (s % 4 === 0) tone(110, 34, .16, .42 * h, 'sine', at); if (h > .4 && s % 8 === 4) noise(.12, 3800, .15 * h, 'bandpass', 1600, at); if (h > .5 && s % 2) noise(.03, 9000, .05 * h, 'highpass', 8000, at); }
    MUS.next += 60 / 112 / 4;
  }
}
/* ---------- Yöntemsel dokular: dış dosya yok, hepsi açılışta çiziliyor ---------- */
// Döşenebilir (kenarları birleşen) değer gürültüsü: her katman kendi periyodunda sarılır
function tileNoise(S, seed, oct = 5, base = 4, gain = .5, ax = 1) { // ax: yatayda kaç kat sık (dikey çizgiler için)
  const out = new Float32Array(S * S), r = seeded(seed * 7919 + 13); let amp = 1, tot = 0;
  for (let o = 0; o < oct; o++) { const P = base << o, PX = P * ax, g = new Float32Array(P * PX); for (let i = 0; i < g.length; i++) g[i] = r();
    for (let y = 0; y < S; y++) { const fy = y / S * P, y0 = floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty), y1 = (y0 + 1) % P;
      for (let x = 0; x < S; x++) { const fx = x / S * PX, x0 = floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx), x1 = (x0 + 1) % PX;
        const a = g[y0 * PX + x0], b = g[y0 * PX + x1], c = g[y1 * PX + x0], d = g[y1 * PX + x1]; out[y * S + x] += amp * (a + (b - a) * sx + (c - a + (a - b - c + d) * sx) * sy); } }
    tot += amp; amp *= gain; }
  for (let i = 0; i < out.length; i++) out[i] /= tot; return out;
}
const texCanvas = S => { const c = document.createElement('canvas'); c.width = c.height = S; return c; };
function toTex(c, srgb, rep = 1) { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; }
// yükseklikten normal haritası (Sobel)
function normalTex(h, S, k = 2) { const c = texCanvas(S), q = c.getContext('2d'), im = q.createImageData(S, S), d = im.data, H = (x, y) => h[((y + S) % S) * S + (x + S) % S];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const dx = (H(x + 1, y) - H(x - 1, y)) * k * S / 256, dy = (H(x, y + 1) - H(x, y - 1)) * k * S / 256, l = Math.hypot(dx, dy, 1), i = (y * S + x) * 4;
    d[i] = (-dx / l * .5 + .5) * 255; d[i + 1] = (dy / l * .5 + .5) * 255; d[i + 2] = (1 / l * .5 + .5) * 255; d[i + 3] = 255; }
  q.putImageData(im, 0, 0); return toTex(c, false); }
function grayTex(h, S, f) { const c = texCanvas(S), q = c.getContext('2d'), im = q.createImageData(S, S), d = im.data; for (let i = 0; i < S * S; i++) { const v = clamp(f(h[i], i), 0, 1) * 255; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; } q.putImageData(im, 0, 0); return toTex(c, false); }
function colorTex(S, f) { const c = texCanvas(S), q = c.getContext('2d'), im = q.createImageData(S, S), d = im.data, o = [0, 0, 0]; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { f(x, y, o); const i = (y * S + x) * 4; d[i] = clamp(o[0], 0, 255); d[i + 1] = clamp(o[1], 0, 255); d[i + 2] = clamp(o[2], 0, 255); d[i + 3] = 255; } q.putImageData(im, 0, 0); return toTex(c, true); }
const hexRGB = h => { const c = new THREE.Color(h); return [c.r * 255, c.g * 255, c.b * 255]; };
const mix3 = (a, b, t, o) => { o[0] = a[0] + (b[0] - a[0]) * t; o[1] = a[1] + (b[1] - a[1]) * t; o[2] = a[2] + (b[2] - a[2]) * t; return o; };

/* ---------- 3B değer gürültüsü ---------- */
const h3 = (x, y, z) => { const s = sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - floor(s); };
function n3(x, y, z) { const X = floor(x), Y = floor(y), Z = floor(z), u = x - X, v = y - Y, w = z - Z, f = t => t * t * (3 - 2 * t), a = f(u), b = f(v), c = f(w), L = (p, q, t) => p + (q - p) * t;
  return L(L(L(h3(X, Y, Z), h3(X + 1, Y, Z), a), L(h3(X, Y + 1, Z), h3(X + 1, Y + 1, Z), a), b), L(L(h3(X, Y, Z + 1), h3(X + 1, Y, Z + 1), a), L(h3(X, Y + 1, Z + 1), h3(X + 1, Y + 1, Z + 1), a), b), c) * 2 - 1; }
const fbm3 = (x, y, z) => n3(x, y, z) * .55 + n3(x * 2.1, y * 2.1, z * 2.1) * .3 + n3(x * 4.3, y * 4.3, z * 4.3) * .15;


const TEX = {};
// ortak kir haritaları: her yüzey dokusu bunlardan beslenir
function buildTextures() {
  const S = 512, big = tileNoise(S, 1, 6, 3), fine = tileNoise(S, 2, 4, 32, .6), streak = tileNoise(S, 3, 4, 2, .5, 16), H = () => new Float32Array(S * S);
  TEX.noise = grayTex(tileNoise(S, 4, 6, 4, .55), S, v => (v - .5) * 1.7 + .5);
  // sac paneller: ek yerleri, perçinler, çizikler, pas akıntısı (2 metrede bir tekrar eder)
  { const h = H(), wear = H(), r = seeded(8), cuts = [[0, 0, 256, 512], [256, 0, 256, 170], [256, 170, 256, 342]];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x; let e = 99; for (const [a, b, w, k] of cuts) if (x >= a && x < a + w && y >= b && y < b + k) e = min(x - a, a + w - 1 - x, y - b, b + k - 1 - y);
        let riv = 0; const gx = ((x + 14) % 128) - 28, gy = ((y + 14) % 85) - 28; if (e > 8 && e < 24 && gx * gx + gy * gy < 18) riv = .5; h[i] = (e < 4 ? 0 : e < 8 ? (e - 4) / 4 : 1) + riv + fine[i] * .08; wear[i] = clamp((9 - e) / 9, 0, 1); }
    for (let k = 0; k < 90; k++) { let x = r() * S, y = r() * S; const a = r() * 6.3, l = 10 + r() * 60; for (let t = 0; t < l; t++) { const i = (floor(y + S) % S) * S + (floor(x + S) % S); h[i] -= .12; wear[i] += .35; x += cos(a); y += sin(a); } }
    const rust = [92, 50, 30]; TEX.panel = colorTex(S, (x, y, o) => { const i = y * S + x, g = 168 + (big[i] - .5) * 90 - clamp((streak[i] - .56) * 170, 0, 42) - (h[i] < .5 ? 90 : 0) + wear[i] * 34; o[0] = o[1] = o[2] = g; const q = clamp((big[i] * .6 + fine[i] * .55 - .66) * 5, 0, .8); mix3(o, rust, q, o); });
    TEX.panelN = normalTex(h, S, 1.7); TEX.panelR = grayTex(big, S, (v, i) => .34 + v * .55 - wear[i] * .2 + fine[i] * .1); }
  // koyu taş karo: terminal zemini
  { const h = H(), id = H(); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x, row = floor(y / 128), xx = x, e = min(xx % 128, 127 - xx % 128, y % 128, 127 - y % 128); id[i] = h3(floor(xx / 128), row, 3); h[i] = (e < 2 ? 0 : e < 5 ? (e - 2) / 3 : 1) + fine[i] * .13 + id[i] * .12; }
    TEX.tile = colorTex(S, (x, y, o) => { const i = y * S + x, g = 122 + (id[i] - .5) * 34 + (big[i] - .5) * 80 + (fine[i] - .5) * 40 - (h[i] < .5 ? 74 : 0); o[0] = g * .97; o[1] = g; o[2] = g * 1.05; });
    TEX.tileN = normalTex(h, S, 1.5); TEX.tileR = grayTex(big, S, (v, i) => .3 + v * .5 + (h[i] < .5 ? .3 : 0)); }
  // baklava desenli çelik levha: rıhtım ve köprü
  { const h = H(); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x, u = x % 64 - 32, v = y % 64 - 32, k = (floor(x / 64) + floor(y / 64)) % 2, a = k ? u + v : u - v, b = k ? u - v : u + v, e = min(x % 256, 255 - x % 256, y % 512, 511 - y % 512); h[i] = (abs(a) < 6 && abs(b) < 30 ? .7 : 0) + (e < 3 ? -.9 : 0) + fine[i] * .1; }
    TEX.plate = colorTex(S, (x, y, o) => { const i = y * S + x, g = 128 + (big[i] - .5) * 100 + (h[i] > .5 ? 34 : 0) - (h[i] < -.5 ? 80 : 0); o[0] = o[1] = o[2] = g; mix3(o, [96, 54, 34], clamp((big[i] - .54) * 4.5, 0, .75), o); });
    TEX.plateN = normalTex(h, S, 1.6); TEX.plateR = grayTex(big, S, (v, i) => .36 + v * .5 - (h[i] > .5 ? .14 : 0)); }
  // yamalı ve çatlak asfalt: şehir sokakları
  { const h = H(), pt = H(); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x, e = min(x, 511 - x, y, 511 - y), p = x > 90 && x < 300 && y > 140 && y < 250 || x > 360 && x < 470 && y > 300 && y < 480; pt[i] = p ? 1 : 0; h[i] = fine[i] * .8 + big[i] * .3 + (p ? .12 : 0) - (e < 2 ? .5 : 0); }
    const r = seeded(91); for (let k = 0; k < 9; k++) { let x = r() * S, y = r() * S, a = r() * 6.3; for (let t = 0; t < 190; t++) { const i = (floor(y + S) % S) * S + (floor(x + S) % S); h[i] -= .6; h[(i + 1) % (S * S)] -= .3; a += (r() - .5) * .7; x += cos(a); y += sin(a); } }
    TEX.street = colorTex(S, (x, y, o) => { const i = y * S + x, g = 86 + (big[i] - .5) * 62 + (fine[i] - .5) * 66 - pt[i] * 22 - (h[i] < .1 ? 40 : 0); o[0] = g * .96; o[1] = g; o[2] = g * 1.08; }); TEX.streetN = normalTex(h, S, 1.3); TEX.streetR = grayTex(big, S, (v, i) => .42 + v * .5 - pt[i] * .1); }
  // uçurumdaki kuleler: ışıklı pencereler
  { const c = texCanvas(S), q = c.getContext('2d'), r = seeded(44); q.fillStyle = '#000'; q.fillRect(0, 0, S, S); for (let y = 0; y < 32; y++) { const lit = r() < .3 ? .6 : .13; for (let x = 0; x < 32; x++) if (r() < lit) { q.fillStyle = pick(['#ff9a4a', '#ffb870', '#ff5a3a', '#ff5a3a', '#5ad8e8', '#ffd9a8']); q.globalAlpha = .25 + r() * .75; q.fillRect(x * 16 + 3, y * 16 + 4, 10, 7); } } TEX.win = toTex(c, true); }
  // kumaş ve deri için ince doku
  { const S2 = 256, n = tileNoise(S2, 11, 3, 32, .6), h = new Float32Array(S2 * S2); for (let y = 0; y < S2; y++) for (let x = 0; x < S2; x++) h[y * S2 + x] = (sin(x * PI / 2) * sin(y * PI / 2)) * .15 + n[y * S2 + x] * .6;
    TEX.cloth = normalTex(h, S2, 1.2); TEX.cloth.repeat.set(6, 6); const l = tileNoise(S2, 12, 4, 8); TEX.leather = normalTex(l, S2, 2); TEX.leather.repeat.set(3, 3); }
  // duman ve parlama için yumuşak lekeler
  { const c = texCanvas(128), q = c.getContext('2d'), g = q.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, '#ffffffcc'); g.addColorStop(.5, '#ffffff55'); g.addColorStop(1, '#ffffff00'); q.fillStyle = g; q.fillRect(0, 0, 128, 128);
    const n = tileNoise(128, 13, 4, 4); const im = q.getImageData(0, 0, 128, 128); for (let i = 0; i < 128 * 128; i++) im.data[i * 4 + 3] *= .5 + n[i]; q.putImageData(im, 0, 0); TEX.puff = new THREE.CanvasTexture(c); TEX.puff.colorSpace = THREE.SRGBColorSpace; }
  { const c = texCanvas(128), q = c.getContext('2d'); q.translate(64, 64); for (let i = 0; i < 6; i++) { q.rotate(PI / 3); const g = q.createLinearGradient(0, 0, 60, 0); g.addColorStop(0, '#fff6d8'); g.addColorStop(1, '#ffb05000'); q.fillStyle = g; q.beginPath(); q.moveTo(0, -9); q.lineTo(62, 0); q.lineTo(0, 9); q.fill(); }
    const g = q.createRadialGradient(0, 0, 0, 0, 0, 30); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#ffc07000'); q.fillStyle = g; q.fillRect(-64, -64, 128, 128); TEX.flash = new THREE.CanvasTexture(c); TEX.flash.colorSpace = THREE.SRGBColorSpace; }
}
/* ---------- Görüntü: ışık haritası, aynalı ıslak zemin, sis, son işleme ---------- */
// Neon ışıkların hepsi (70'ten fazla) açılışta bir ışık haritasına işlenir: her noktada gelen renk ve baskın yön saklanır.
// Bütün malzemeler bu haritayı okur; böylece ışık sayısı kare hızını etkilemez. Yalnız namlu ve patlama ışıkları canlıdır.
const cv = $('c');
const R = new THREE.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance' });
R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.NoToneMapping; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap; R.shadowMap.autoUpdate = false; R.info.autoReset = false;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, 4, 260); scene.add(cam);
const ABYSS = new THREE.Color(.30, .035, .018), CEIL = new THREE.Color(.012, .008, .011), ABY2 = new THREE.Color(.16, .05, 0), CLEAR = new THREE.Color(.24, .03, .016);
const moon = new THREE.DirectionalLight('#8fb4ff', .95); moon.castShadow = true; moon.shadow.mapSize.set(2048, 2048); Object.assign(moon.shadow.camera, { left: -21, right: 21, top: 21, bottom: -21, near: 1, far: 70 }); moon.shadow.bias = -.0006; moon.shadow.normalBias = .04; moon.shadow.radius = 2.5; scene.add(moon, moon.target);
const MOON = V(-.5, .8, -.12).normalize();
scene.add(new THREE.HemisphereLight('#6f8cb0', '#5a2418', .22));
// canlı ışık havuzu: namlu, isabet ve patlamalar sırayla kullanır
const lamps = [...Array(5)].map(() => { const l = new THREE.PointLight('#fff', 0, 11, 1.7); scene.add(l); return { l, t: 0, T: 1, i: 0 }; });
function blink(x, y, z, col, i, T) { let b = lamps[1]; for (let k = 1; k < 5; k++) if (lamps[k].l.intensity < b.l.intensity) b = lamps[k]; b.l.position.set(x, y, z); b.l.color.set(col); b.i = i; b.t = b.T = T; b.l.intensity = i; }

const LM = { x0: -8, z0: -8, w: 94, h: 82, s: .2, L: [] }; LM.nx = round(LM.w / LM.s); LM.nz = round(LM.h / LM.s); LM.H = new Float32Array(LM.nx * LM.nz);
const lamp = (x, y, z, col, i, r = 9) => { const c = new THREE.Color(col); LM.L.push([x, y, z, c.r * i, c.g * i, c.b * i, r]); };
const hAt = (x, z) => { const i = floor((x - LM.x0) / LM.s), j = floor((z - LM.z0) / LM.s); return i < 0 || j < 0 || i >= LM.nx || j >= LM.nz ? 0 : LM.H[j * LM.nx + i]; };
const U = { uLA: { value: null }, uLB: { value: null }, uOrg: { value: new THREE.Vector4(LM.x0, LM.z0, 1 / LM.w, 1 / LM.h) }, uNoise: { value: null }, uRefl: { value: null }, uRefM: { value: new THREE.Matrix4() }, uReflK: { value: 1 }, uTime: { value: 0 }, uAlarm: { value: 0 }, uAby: { value: ABYSS }, uAb2: { value: ABY2 }, uRain: { value: 0 } };
function bakeLights() {
  for (const t of [U.uLA, U.uLB]) if (t.value) t.value.dispose();
  const { nx, nz, s, x0, z0, H } = LM, n = nx * nz, C = new Float32Array(n * 4), D = new Float32Array(n * 3), half = THREE.DataUtils.toHalfFloat;
  for (const [lx, ly, lz, r, g, b, rad] of LM.L) {
    const lum = r * .3 + g * .5 + b * .2 + (r + g + b) * .1, i0 = max(0, floor((lx - rad - x0) / s)), i1 = min(nx - 1, ceil((lx + rad - x0) / s)), j0 = max(0, floor((lz - rad - z0) / s)), j1 = min(nz - 1, ceil((lz + rad - z0) / s));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * nx + i, px = x0 + (i + .5) * s, pz = z0 + (j + .5) * s, py = min(H[k], ly - .05) + .15, dx = lx - px, dy = ly - py, dz = lz - pz, d2 = dx * dx + dy * dy + dz * dz, d = sqrt(d2); if (d > rad) continue;
      let vis = 1; const dh = hypot(dx, dz), st = max(1, ceil(dh / .35)); // siperler neon ışığını keser
      for (let q = 1; q < st; q++) { const t = q / st, hh = hAt(px + dx * t, pz + dz * t), y = py + dy * t; if (hh > y) { vis -= .3 * min(1, (hh - y) * 4); if (vis <= .08) { vis = .08; break; } } }
      const f = 1 - (d / rad) ** 4, a = f * f / (d2 + 1.2) * vis, w = a * lum; C[k * 4] += r * a; C[k * 4 + 1] += g * a; C[k * 4 + 2] += b * a; C[k * 4 + 3] += w * ly; D[k * 3] += dx / d * w; D[k * 3 + 1] += dy / d * w; D[k * 3 + 2] += dz / d * w;
    }
  }
  const A = new Uint16Array(n * 4), B = new Uint16Array(n * 4), DR = [...Array(12)].map((_, i) => [cos(i * PI / 6), sin(i * PI / 6)]);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, px = x0 + (i + .5) * s, pz = z0 + (j + .5) * s, h = H[k]; let oc = 0; for (const [a, b] of DR) { let m = 0; for (const d of [.25, .6, 1.1, 1.8]) m = max(m, (hAt(px + a * d, pz + b * d) - h) / (d + .25)); oc += min(1, m * .8); }
    const ao = 1 - oc / 12 * .85, w = max(1e-6, C[k * 4] * .3 + C[k * 4 + 1] * .5 + C[k * 4 + 2] * .2 + (C[k * 4] + C[k * 4 + 1] + C[k * 4 + 2]) * .1);
    for (let c = 0; c < 3; c++) { A[k * 4 + c] = half(C[k * 4 + c]); B[k * 4 + c] = half(D[k * 3 + c] / w); } A[k * 4 + 3] = half(C[k * 4 + 3] / w); B[k * 4 + 3] = half(ao);
  }
  const tex = d => { const t = new THREE.DataTexture(d, nx, nz, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
  U.uLA.value = tex(A); U.uLB.value = tex(B); U.uNoise.value = TEX.noise;
}
// bütün malzemelere eklenen ortak gölgelendirici parçaları
const G_VARY = 'varying vec3 vWP;\n', G_PARS = G_VARY + 'uniform sampler2D uLA, uLB, uNoise, uRefl; uniform vec4 uOrg; uniform mat4 uRefM; uniform float uReflK, uTime, uAlarm; uniform vec3 uAby, uAb2; uniform float uRain;\n';
const G_ABYSS = `{ float dp = max(0., -vWP.y - .4), f = 1. - exp(-dp * .062); vec3 fc = uAby * (1. + .55 * sin(vWP.x * .06 + 1.) * cos(vWP.z * .05)) + uAb2 * smoothstep(-6., -34., vWP.y) * (.5 + .5 * sin(vWP.x * .11 + vWP.z * .07)); gl_FragColor.rgb = clamp(mix(gl_FragColor.rgb, fc, f), 0., 60.); }\n`;
const wpV = '#include <project_vertex>\n{ vec4 q = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nq = instanceMatrix * q;\n#endif\nvWP = (modelMatrix * q).xyz; }';
function patchStd(sh) {
  Object.assign(sh.uniforms, U); const fl = this.userData.floor; sh.vertexShader = G_VARY + sh.vertexShader.replace('#include <project_vertex>', wpV);
  let f = G_PARS + (fl ? 'float pud = 0.;\n' : '') + sh.fragmentShader;
  if (fl) f = f.replace('#include <clearcoat_normal_fragment_begin>', `{ float pn = texture2D(uNoise, vWP.xz * .031).r * .62 + texture2D(uNoise, vWP.zx * .117 + .37).r * .38; pud = smoothstep(.47 - .045 * uRain, .60 - .045 * uRain, pn); roughnessFactor = mix(roughnessFactor * .82, .05, pud); normal = normalize(mix(normal, nonPerturbedNormal, pud * .94)); diffuseColor.rgb *= 1. - .5 * pud; if (uRain > 0.) for (int k = 0; k < 2; k++) { vec2 q = vWP.xz * (1.7 + float(k) * .9) + float(k) * 7.3, c = floor(q), o = fract(sin(vec2(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3)))) * 43758.5453); float t = fract(uTime * .85 + o.x * 7.); vec2 d = fract(q) - .3 - o * .4; float l = length(d), w = sin((l - t * .42) * 62.) * smoothstep(.07, 0., abs(l - t * .42)) * (1. - t) * uRain; normal = normalize(normal + (viewMatrix * vec4(d.x / (l + .01), 0., d.y / (l + .01), 0.)).xyz * w * (.12 + .3 * pud)); } }\n#include <clearcoat_normal_fragment_begin>`);
  f = f.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  ` + (fl ? 'reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(.05));' : '') + `
  { vec3 nw = inverseTransformDirection(normal, viewMatrix); vec2 luv = (vWP.xz + nw.xz * .42 - uOrg.xy) * uOrg.zw; vec4 la = texture2D(uLA, luv), lb = texture2D(uLB, luv);
    float hh = la.a, k1 = hh / 3.2, k2 = (vWP.y - hh) / 3.2; vec3 E = la.rgb * min(2.6, (1. + k1 * k1) / (1. + k2 * k2)) * step(-3., vWP.y) * mix(lb.a, 1., clamp(vWP.y * .6, 0., .8)); E += vec3(1.1, .05, .03) * uAlarm * (.35 + .65 * max(0., dot(nw, vec3(-.5, .4, .7))));
    vec3 dw = lb.xyz; dw.y = mix(dw.y, (hh - vWP.y) * .3, clamp(vWP.y * .3, 0., .8)); float foc = clamp(length(lb.xyz), 0., 1.); IncidentLight dl; dl.color = E * foc * 2.6; dl.direction = normalize((viewMatrix * vec4(normalize(dw + vec3(0., 1e-3, 0.)), 0.)).xyz); dl.visible = true;
    RE_Direct(dl, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
    reflectedLight.indirectDiffuse += E * (1.15 - .75 * foc) * BRDF_Lambert(material.diffuseContribution) * 2.2; reflectedLight.indirectSpecular *= mix(.35, 1., lb.a); reflectedLight.indirectDiffuse *= lb.a; }`);
  f = f.replace('#include <opaque_fragment>', (fl ? `{ vec4 rp = uRefM * vec4(vWP, 1.); vec3 nw = inverseTransformDirection(normal, viewMatrix); vec2 ruv = rp.xy / rp.w + nw.xz * .035; float lod = mix(4.2, .7, pud); vec3 rf = textureLod(uRefl, ruv, lod).rgb; if (pud < .5) rf = rf * .5 + .25 * (textureLod(uRefl, ruv + vec2(0., .02), lod).rgb + textureLod(uRefl, ruv - vec2(0., .02), lod).rgb); outgoingLight += min(rf, vec3(7.)) * mix(.085, .5, pud) * uReflK; }\n` : '') + '#include <opaque_fragment>\n' + G_ABYSS);
  if (fl) f = f.replace('vec3 totalSpecular = ', 'reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(mix(.22, .9, pud)));\n\tvec3 totalSpecular = ');
  sh.fragmentShader = f;
}
function patchBasic(sh) { Object.assign(sh.uniforms, U); sh.vertexShader = G_VARY + sh.vertexShader.replace('#include <project_vertex>', wpV); sh.fragmentShader = G_PARS + sh.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n' + (this.blending === THREE.AdditiveBlending ? '' : G_ABYSS)); }
THREE.MeshStandardMaterial.prototype.onBeforeCompile = patchStd; THREE.MeshStandardMaterial.prototype.customProgramCacheKey = function () { return 'lci-s' + (this.userData.floor ? 'f' : ''); };
THREE.MeshBasicMaterial.prototype.onBeforeCompile = patchBasic; THREE.MeshBasicMaterial.prototype.customProgramCacheKey = function () { return 'lci-b' + (this.blending === THREE.AdditiveBlending ? 'a' : ''); };

// metal yansımaları için küçük bir neon oda
function buildEnv() {
  const pm = new THREE.PMREMGenerator(R), s = new THREE.Scene(), add = (c, i, w, h, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color(c).multiplyScalar(i) } }, vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 c;void main(){gl_FragColor=vec4(c,1.);}' })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  s.background = new THREE.Color(.035, .03, .042); add('#ff3018', 5, 9, 1.2, -6, 1.5, 7); add('#20d8ff', 6, 1.2, 6, 8, 3, -5); add('#ffd0a0', 7, 3, 3, 1, 9, 2); add('#ff5a20', 3, 12, 2, 5, -2, 8); add('#a8d0ff', 4, 5, 1, -8, 5, -4); add('#ff2050', 4, .8, 5, -9, 2, 2);
  scene.environment = pm.fromScene(s, .02, .1, 60).texture; scene.environmentIntensity = .6; pm.dispose();
}

/* ---- zemin aynası: sahne y=0 düzlemine göre bir kez de tersten çizilir ---- */
const MIR_ = { rt: null, cam: new THREE.PerspectiveCamera(), hide: [], on: true, n: V(0, 1, 0) };
function renderMirror() {
  const c = MIR_.cam; if (!MIR_.rt) return; const p = cam.position, d = cam.getWorldDirection(V()), up = V(0, 1, 0).applyQuaternion(cam.quaternion);
  c.position.set(p.x, -p.y, p.z); c.up.set(up.x, -up.y, up.z); c.lookAt(p.x + d.x, -(p.y + d.y), p.z + d.z); c.projectionMatrix.copy(cam.projectionMatrix); c.updateMatrixWorld();
  U.uRefM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
  // yakın düzlemi zemine yasla: zeminin altındakiler aynaya girmesin
  const pl = new THREE.Plane().setFromNormalAndCoplanarPoint(MIR_.n, V(0, .015, 0)).applyMatrix4(c.matrixWorldInverse), P4 = c.projectionMatrix, cp = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), q = new THREE.Vector4((Math.sign(cp.x) + P4.elements[8]) / P4.elements[0], (Math.sign(cp.y) + P4.elements[9]) / P4.elements[5], -1, (1 + P4.elements[10]) / P4.elements[14]);
  cp.multiplyScalar(2 / cp.dot(q)); P4.elements[2] = cp.x; P4.elements[6] = cp.y; P4.elements[10] = cp.z + 1; P4.elements[14] = cp.w;
  const vis = MIR_.hide.map(o => o.visible); MIR_.hide.forEach(o => o.visible = false); R.setClearColor(CEIL, 1); R.setRenderTarget(MIR_.rt); R.clear(); R.render(scene, c); R.setRenderTarget(null); MIR_.hide.forEach((o, i) => o.visible = vis[i]);
}

/* ---- son işleme: parlama, kenarlarda netlik kaybı, renk ayarı, mercek kusurları ---- */
const FINAL = { uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, uA: { value: 1 }, uHurt: { value: 0 }, uKick: { value: 0 }, uPx: { value: new THREE.Vector2() } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uT, uA, uHurt, uKick; uniform vec2 uPx;
  float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  vec3 aces(vec3 c){ c = mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777) * c; c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .4329510) + .238081); return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602) * c, 0., 1.); }
  void main(){ vec2 q = vUv - .5; float r2 = dot(q * vec2(min(uA, 1.6) * .7, 1.), q * vec2(min(uA, 1.6) * .7, 1.)), bl = smoothstep(.27, .56, abs(q.y)) * 4.5; vec2 ca = q * r2 * (.006 + uKick * .02); vec3 c;
    c.r = texture2D(tDiffuse, vUv + ca).r; c.g = texture2D(tDiffuse, vUv).g; c.b = texture2D(tDiffuse, vUv - ca).b;
    if (bl > .05) { vec3 s = c; for (int i = 0; i < 10; i++) { float a = float(i) * 2.4, l = sqrt((float(i) + .5) / 10.); s += min(texture2D(tDiffuse, vUv + vec2(cos(a), sin(a)) * l * bl * uPx).rgb, vec3(6.)); } c = s / 11.; }
    c *= 1.22 * (1. - r2 * 1.05); c = aces(c); c = pow(c, vec3(1. / 2.2)); float l = dot(c, vec3(.3, .55, .15));
    c = mix(vec3(l), c, 1.12); c += vec3(-.012, .006, .02) * (1. - smoothstep(0., .35, l)); c = mix(c, c * c * (3. - 2. * c), .32);
    c = mix(c, vec3(.75, .03, .02), clamp(uHurt * smoothstep(.06, .42, r2), 0., .75)); c += (h(vUv * 917. + fract(uT)) - .5) * .028; gl_FragColor = vec4(c, 1.); }` };
let gfx = store.get('lci-gfx', coarse ? 1 : 2), quality = 1, composer = null, bloom = null, fin = null;
function setupPost() {
  if (composer) composer.dispose(); if (MIR_.rt) { MIR_.rt.dispose(); MIR_.rt = null; }
  composer = new EffectComposer(R, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: gfx ? 4 : 0 })); const rp = new RenderPass(scene, cam); rp.clearColor = CLEAR; rp.clearAlpha = 1; composer.addPass(rp);
  bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .5, .62, 1.05); composer.addPass(bloom); fin = new ShaderPass(FINAL); composer.addPass(fin);
  if (gfx) { MIR_.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); U.uRefl.value = MIR_.rt.texture; } else U.uRefl.value = null; U.uReflK.value = gfx ? 1 : 0; resize();
}
function resize() {
  const W = innerWidth, H = innerHeight, d = clamp(min(devicePixelRatio || 1, [1, 1.5, 2][gfx]) * quality, .5, 2); R.setPixelRatio(d); R.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); composer.setPixelRatio(d); composer.setSize(W, H);
  fin.uniforms.uA.value = W / H; fin.uniforms.uPx.value.set(1 / W, 1 / H); if (MIR_.rt) { const k = gfx > 1 ? .5 : .36; MIR_.rt.setSize(max(8, round(W * d * k)), max(8, round(H * d * k))); }
}
function render() { R.info.reset(); R.shadowMap.needsUpdate = true; if (MIR_.rt) renderMirror(); composer.render(); }
/* ---------- Mekân: rıhtım, neon köprü, Terminal 7, güvenlik salonu ve altındaki uçurum ---------- */
// Zemin dikdörtgenleri [x0, z0, x1, z1, tür]. Kamera +x +z yönünden bakar: yüksek duvarlar yalnız arkada (-x, -z) durur, hiçbir şey avcıyı örtmez.
let FLOORS = [];
const FL_TERM = [[2, 46, 26, 66, 'plate'], [10, 28, 15, 46, 'plate'], [0, 2, 50, 28, 'tile'], [50, 10, 54, 18, 'plate'], [54, 0, 78, 26, 'tile']];
const COL = [], BARREL = [], DOORS = [], SPIN = [], FANS = []; let gateBox = null;
const collide = (x0, z0, x1, z1, h, o = {}) => { const c = { x0, z0, x1, z1, h, ...o }; COL.push(c); return c; };
const level = new THREE.Group(); scene.add(level);

/* ---- birleştirici: aynı malzemedeki parçalar bölge bölge tek ağa toplanır ---- */
const BIN = new Map(), LMAT = {}, B1 = new THREE.BoxGeometry(1, 1, 1), _m = new THREE.Matrix4(), _e = new THREE.Euler(), _q = new THREE.Quaternion(), _col = new THREE.Color();
const RB1 = (w, h, d, r = .03) => new RoundedBoxGeometry(w, h, d, 1, r);
function put(mat, geo, col, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, k = 1) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone(); for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal') g.deleteAttribute(n);
  const us = mat === 'tile' || mat === 'street' ? .25 : mat === 'win' ? .07 : .5, rot = rx || ry || rz, uvOf = () => { const p = g.attributes.position, nn = g.attributes.normal; for (let i = 0; i < n; i++) { const a = abs(nn.getX(i)), b = abs(nn.getY(i)), d = abs(nn.getZ(i)); uv[i * 2] = (a > b && a > d ? p.getZ(i) : p.getX(i)) * us + (rot ? x * .37 : 0); uv[i * 2 + 1] = (b >= a && b >= d ? p.getZ(i) : p.getY(i)) * us + (rot ? z * .29 : 0); } }, n = g.attributes.position.count, uv = new Float32Array(n * 2), c = new Float32Array(n * 3); _col.set(col).multiplyScalar(k);
  // dönük parçalarda doku yerel eksene, düz parçalarda dünyaya göre akar
  if (sx !== 1 || sy !== 1 || sz !== 1) g.scale(sx, sy, sz); if (rot) uvOf(); _m.compose(V(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), V(1, 1, 1)); g.applyMatrix4(_m); if (!rot) uvOf();
  for (let i = 0; i < n; i++) { c[i * 3] = _col.r; c[i * 3 + 1] = _col.g; c[i * 3 + 2] = _col.b; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); const key = mat + '|' + floor(x / 27) + '|' + floor(z / 27); if (!BIN.has(key)) BIN.set(key, []); BIN.get(key).push(g);
}
const bx = (mat, col, x0, y0, z0, x1, y1, z1, k) => put(mat, B1, col, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, 0, 0, 0, x1 - x0, y1 - y0, z1 - z0, k);
const cy = (mat, col, x, y, z, r, h, n = 14, r2 = r, k = 1) => put(mat, new THREE.CylinderGeometry(r2, r, h, n), col, x, y + h / 2, z, 0, 0, 0, 1, 1, 1, k);
const pipe = (mat, col, a, b, r, n = 10) => { const d = V(...b).sub(V(...a)), l = d.length(), g = new THREE.CylinderGeometry(r, r, l, n); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())); put(mat, g, col, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); };
const cable = (pts, r = .035, col = '#0c0c0e') => put('rubber', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V(...p))), pts.length * 7, r, 5), col, 0, 0, 0);
const neon = (col, x0, y0, z0, x1, y1, z1, k = 3) => bx('neon', col, x0, y0, z0, x1, y1, z1, k);
function flush() { for (const [key, gs] of BIN) { const mat = key.split('|')[0], m = new THREE.Mesh(mergeGeometries(gs), LMAT[mat]); m.castShadow = mat !== 'neon' && mat !== 'glass'; m.receiveShadow = mat !== 'neon'; level.add(m); if (LMAT[mat].userData.floor) MIR_.hide.push(m); gs.forEach(g => g.dispose()); } BIN.clear(); }

function levelMats() {
  if (LMAT.metal) return;
  const S = o => new THREE.MeshStandardMaterial({ vertexColors: true, ...o }), pn = { map: TEX.panel, normalMap: TEX.panelN, roughnessMap: TEX.panelR };
  Object.assign(LMAT, { metal: S({ ...pn, metalness: .72, roughness: .95 }), paint: S({ ...pn, metalness: .12, roughness: 1 }), rubber: S({ roughness: .62, metalness: .05 }), chrome: S({ roughness: .24, metalness: .95 }), seat: S({ roughness: .5, metalness: .05, normalMap: TEX.leather, normalScale: new THREE.Vector2(.5, .5) }),
    neon: new THREE.MeshBasicMaterial({ vertexColors: true }), glass: new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: .2, roughness: .08, metalness: .3, depthWrite: false, side: THREE.DoubleSide }),
    tile: S({ map: TEX.tile, normalMap: TEX.tileN, roughnessMap: TEX.tileR, roughness: 1, metalness: .05 }), plate: S({ map: TEX.plate, normalMap: TEX.plateN, roughnessMap: TEX.plateR, roughness: 1, metalness: .55 }) });
  Object.assign(LMAT, { street: S({ map: TEX.street, normalMap: TEX.streetN, roughnessMap: TEX.streetR, roughness: 1, metalness: .02 }), win: S({ emissiveMap: TEX.win, emissive: new THREE.Color(1.5, 1.35, 1.3), roughness: .5, metalness: .35 }) });
  LMAT.tile.userData.floor = LMAT.plate.userData.floor = LMAT.street.userData.floor = 1;
}

/* ---- yazı ve tabelalar ---- */
const FONT = '"Saira Condensed", "Arial Narrow", sans-serif';
function textTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; const q = c.getContext('2d'); draw(q, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
// neon tüp yazı: dış ışıma, renkli tüp, beyaza yakın çekirdek. face: 'z' (+z'ye bakar) ya da 'x'
function sign(txt, col, x, y, z, w, h, face = 'z', o = {}) {
  const T = textTex(1024, round(1024 * h / w), (q, W, H) => { q.textAlign = 'center'; q.textBaseline = 'middle'; const L = [].concat(txt), fs = H / L.length * (o.fs || .8); q.lineJoin = 'round';
    L.forEach((s, i) => { let f = fs; q.font = `800 ${f}px ${FONT}`; const mw = q.measureText(s).width; if (mw > W * .92) f *= W * .92 / mw; q.font = `800 ${f}px ${FONT}`; const Y = H * (i + .5) / L.length + f * .05;
      q.shadowColor = col; q.shadowBlur = f * .25; q.strokeStyle = col; q.lineWidth = f * .085; if (o.fill) { q.fillStyle = col; q.fillText(s, W / 2, Y); q.fillText(s, W / 2, Y); } else { q.strokeText(s, W / 2, Y); q.strokeText(s, W / 2, Y); q.shadowBlur = 0; q.strokeStyle = '#fff'; q.globalAlpha = .75; q.lineWidth = f * .028; q.strokeText(s, W / 2, Y); q.globalAlpha = 1; } }); });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: T, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: new THREE.Color(1, 1, 1).multiplyScalar(o.k || 2.6) })); const fx = face === 'x'; m.position.set(x + (fx ? .1 : 0), y, z + (fx ? 0 : .1)); if (fx) m.rotation.y = PI / 2; level.add(m);
  if (o.board !== false) { const d = .06; if (fx) { bx('metal', '#1b1a1e', x - d, y - h * .56, z - w * .53, x + d, y + h * .56, z + w * .53); } else bx('metal', '#1b1a1e', x - w * .53, y - h * .56, z - d, x + w * .53, y + h * .56, z + d); }
  if (o.light !== 0) { const n = max(1, round(w / 3.5)); for (let i = 0; i < n; i++) { const u = (i + .5) / n * w - w / 2; lamp(x + (fx ? .9 : u), max(.7, y + (o.ly || 0)), z + (fx ? u : .9), col, (o.light || 9) / sqrt(n), o.r || 9); } }
  return m;
}
// ekran: parlak zemin üstünde içerik
function screen_(draw, x, y, z, w, h, face, col, k = 1.7, li = 5) { const t = textTex(512, round(512 * h / w), draw), m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(1, 1, 1).multiplyScalar(k) })), fx = face === 'x'; m.position.set(x + (fx ? .02 : 0), y, z + (fx ? 0 : .02)); if (fx) m.rotation.y = PI / 2; level.add(m); if (li) lamp(x + (fx ? .8 : 0), max(.6, y - .2), z + (fx ? 0 : .8), col, li, 7); return m; }
// yere şablon boya: aşınmış harfler
function stencil(txt, x, z, w, h, col = '#c9c6bd', rot = 0, box = false) {
  const t = textTex(1024, round(1024 * h / w), (q, W, H) => { q.fillStyle = q.strokeStyle = '#fff'; q.textAlign = 'center'; q.textBaseline = 'middle'; const L = [].concat(txt), m = box ? .12 * H : 0; if (box) { q.lineWidth = H * .035; q.strokeRect(H * .04, H * .04, W - H * .08, H * .92); }
    L.forEach((s, i) => { let f = (H - m * 2) / L.length * .98; q.font = `800 ${f}px ${FONT}`; const mw = q.measureText(s).width, lim = W - m * 3; if (mw > lim) f *= lim / mw; q.font = `800 ${f}px ${FONT}`; q.fillText(s, W / 2, m + (H - m * 2) * (i + .5) / L.length + f * .06); });
    const im = q.getImageData(0, 0, W, H), n = tileNoise(256, 60 + txt.length, 5, 6, .62); for (let y = 0; y < H; y++) for (let X = 0; X < W; X++) im.data[(y * W + X) * 4 + 3] *= clamp((n[(y & 255) * 256 + (X & 255)] - .36) * 6, 0, .82); q.putImageData(im, 0, 0); });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateX(-PI / 2).rotateY(rot), new THREE.MeshStandardMaterial({ map: t, color: col, transparent: true, depthWrite: false, roughness: .6, polygonOffset: true, polygonOffsetFactor: -2 })); m.position.set(x, .012, z); m.receiveShadow = true; m.renderOrder = 1; level.add(m); MIR_.hide.push(m);
}

/* ---- kitaplık: tekrar eden parçalar ---- */
function bench(x0, z, n, dir = 1, colr = '#a3201a') { // sırt sırta iki sıra koltuk
  const w = .62, L = n * w, dk = '#25252b', seatG = RB1(w - .05, .1, .52), backG = RB1(w - .05, .56, .08); bx('metal', dk, x0, .3, z - .07, x0 + L, .42, z + .07); bx('metal', '#3a3a42', x0 - .02, .9, z - .06, x0 + L + .02, .97, z + .06);
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const k = .75 + h3(x0 + i, z, s) * .5, x = x0 + (i + .5) * w; put('seat', seatG, colr, x, .46, z + s * .42, s * -.06, 0, 0, 1, 1, 1, k); put('seat', backG, colr, x, .74, z + s * .15, s * .16, 0, 0, 1, 1, 1, k * .9); put('seat', B1, '#1a0c0c', x, .78, z + s * .2, s * .16, 0, 0, w * .7, .03, .06); }
  for (let i = 0; i <= n; i += 2) { const x = x0 + min(i, n) * w; bx('metal', dk, x - .03, 0, z - .06, x + .03, .92, z + .06); for (const s of [-1, 1]) { bx('chrome', '#6c6c74', x - .025, .04, z + s * .38 - .26, x + .025, .08, z + s * .38 + .26); bx('chrome', '#77777f', x - .03, .62, z + s * .4 - .24, x + .03, .66, z + s * .4 + .24); bx('metal', dk, x - .02, .05, z + s * .4 - .03, x + .02, .62, z + s * .4 + .03); } }
  collide(x0 - .05, z - .7, x0 + L + .05, z + .7, .95, { low: 1 });
}
function adPanel(x, z, col, txt, face = 'x') { // sıra başındaki ışıklı pano
  const fx = face === 'x', w = 1.15; bx('metal', '#2a2a30', fx ? x - .11 : x - w / 2, 0, fx ? z - w / 2 : z - .11, fx ? x + .11 : x + w / 2, 2.05, fx ? z + w / 2 : z + .11);
  screen_((q, W, H) => { const g = q.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#120404'); g.addColorStop(1, col); q.fillStyle = g; q.fillRect(0, 0, W, H); q.save(); q.translate(W / 2, H / 2); q.rotate(-PI / 2); q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillStyle = '#fff2e0'; q.font = `800 ${W * .62}px ${FONT}`; const mw = q.measureText(txt).width; if (mw > H * .86) q.scale(H * .86 / mw, 1); q.fillText(txt, 0, W * .03); q.restore(); q.strokeStyle = '#ffd0a0'; q.lineWidth = 14; q.strokeRect(18, 18, W - 36, H - 36); }, fx ? x + .11 : x, 1.12, fx ? z : z + .11, w * .84, 1.6, face, col, 1.25, 7);
  collide(fx ? x - .15 : x - w / 2, fx ? z - w / 2 : z - .15, fx ? x + .15 : x + w / 2, fx ? z + w / 2 : z + .15, 2);
}
function crate(x, z, w, h, d, col, ry = 0) { put('paint', RB1(w, h, d, .05), col, x, h / 2, z, 0, ry); for (const y of [.1, h - .1]) put('metal', RB1(w + .05, .1, d + .05, .03), '#33333a', x, y, z, 0, ry); put('metal', B1, '#2a2a30', x, h * .5, z, 0, ry, 0, .14, h * .8, d + .07); put('neon', B1, h > 1.3 ? '#ff5a20' : '#20d8ff', x + sin(ry) * (d / 2 + .04), h * .62, z + cos(ry) * (d / 2 + .04), 0, ry, 0, .3, .05, .02, 2.5); const c = abs(cos(ry)), s = abs(sin(ry)), a = (w * c + d * s) / 2, b = (w * s + d * c) / 2; collide(x - a, z - b, x + a, z + b, h, { low: h < 1.2 }); }
function barrel(x, z) { const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: '#c42a14', map: TEX.panel, roughnessMap: TEX.panelR, roughness: .8, metalness: .35 }), a = new THREE.Mesh(new THREE.CylinderGeometry(.31, .31, .95, 18), m); a.position.y = .48; g.add(a); for (const y of [.06, .33, .63, .92]) { const r = new THREE.Mesh(new THREE.TorusGeometry(.315, .02, 6, 20).rotateX(PI / 2), m); r.position.y = y; g.add(r); } const l = new THREE.Mesh(new THREE.CylinderGeometry(.318, .318, .07, 18, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, .9, .1) })); l.position.y = .48; g.add(l); g.traverse(o => { if (o.isMesh && o !== l) o.castShadow = o.receiveShadow = true; }); g.position.set(x, 0, z); level.add(g); BARREL.push({ x, z, r: .34, h: .95, hp: 30, g, on: true }); }
function vending(x, z, col, txt, face = 'z') { const fx = face === 'x', w = 1.1, d = .8; bx('paint', '#34343c', x, 0, z, x + (fx ? d : w), 2.15, z + (fx ? w : d)); screen_((q, W, H) => { q.fillStyle = '#0a0a0e'; q.fillRect(0, 0, W, H); q.fillStyle = col; q.fillRect(0, 0, W, H * .2); q.fillStyle = '#fff'; q.font = `800 ${H * .15}px ${FONT}`; q.textAlign = 'center'; q.fillText(txt, W / 2, H * .15); for (let r = 0; r < 4; r++) for (let i = 0; i < 5; i++) { q.fillStyle = pick([col, '#ffe9c0', '#ff6a4a', '#7de8ff']); q.fillRect(W * (.08 + i * .18), H * (.26 + r * .18), W * .11, H * .13); } }, fx ? x + d : x + w / 2, 1.25, fx ? z + w / 2 : z + d, .95, 1.5, face, col, 1.6, 6); collide(x, z, x + (fx ? d : w), z + (fx ? w : d), 2.15); }
function luggage(x, z, r) { const c = pick(['#5a3a2a', '#2a4a55', '#6a6a70', '#7a2a22']), h = .35 + r() * .3; put('paint', RB1(.42, h, .26, .05), c, x, h / 2, z, 0, r() * 6, r() < .3 ? 1.5 : 0); }
function railing(x0, z0, x1, z1) { const L = hypot(x1 - x0, z1 - z0), n = max(1, round(L / 1.5)), al = abs(x1 - x0) > abs(z1 - z0); for (let i = 0; i <= n; i++) { const x = lerp(x0, x1, i / n), z = lerp(z0, z1, i / n); bx('metal', '#4a3a34', x - .035, -.1, z - .035, x + .035, 1.05, z + .035); if (i % 3 === 1) neon('#ff4a18', x - .045, .8, z - .045, x + .045, .87, z + .045, 3); } for (const y of [1.05, .62, .3]) pipe('metal', y > 1 ? '#6a4a3c' : '#453833', [x0, y, z0], [x1, y, z1], y > 1 ? .045 : .022, 8); bx('metal', '#3a322e', min(x0, x1) - (al ? 0 : .03), 0, min(z0, z1) - (al ? .03 : 0), max(x0, x1) + (al ? 0 : .03), .14, max(z0, z1) + (al ? .03 : 0)); }

// arka duvar: rastgele paneller, borular, kutular, ışık şeritleri. ax 'z': +z'ye bakan duvar, 'x': +x'e bakan duvar
function wall(ax, a0, a1, at, H, seed, tint, neonCol, gaps = []) {
  const r = seeded(seed), P = (mat, col, u0, y0, d0, u1, y1, d1, k) => ax === 'z' ? bx(mat, col, u0, y0, at + d0, u1, y1, at + d1, k) : bx(mat, col, at + d0, y0, u0, at + d1, y1, u1, k), Q = (u, y, d) => ax === 'z' ? [u, y, at + d] : [at + d, y, u];
  P('metal', tint, a0, -1, -1, a1, H, 0, .5); const inGap = (u0, u1) => gaps.some(([g0, g1]) => u1 > g0 - .1 && u0 < g1 + .1);
  for (let u = a0; u < a1 - .2;) { const w = min(a1 - u, 1.2 + r() * 1.8), d = .06 + r() * .22; if (!inGap(u, u + w)) { P('metal', tint, u + .03, 0, 0, u + w - .03, 1.1 + r() * .5, d + .1, .75 + r() * .4); P('paint', tint, u + .03, 1.75, 0, u + w - .03, 3.1 + r() * .4, d, .7 + r() * .5);
      if (r() < .5) { const uu = u + w * .3, y = 1.9 + r(); P('metal', '#4a4a52', uu, y, d, uu + .5, y + .7, d + .22); P('neon', pick(['#ff3018', '#30ff9a', '#20d8ff']), uu + .06, y + .55, d + .22, uu + .12, y + .61, d + .235, 4); }
      if (r() < .4) { const y = .35; for (let i = 0; i < 5; i++) P('rubber', '#0e0e12', u + w * .2, y + i * .13, d + .1, u + w * .8, y + i * .13 + .06, d + .14); } }
    P('metal', tint, u - .09, 0, 0, u + .09, H, .34, .62); P('paint', tint, u + .05, 3.7, 0, u + w - .05, H - .5, d * 1.4, .4 + r() * .35); u += w; }
  for (const [y, rad, d, c] of [[3.52, .13, .34, '#6a3a26'], [3.85, .07, .3, '#4a4a50'], [H - .4, .2, .4, '#38343a'], [4.4, .1, .42, '#5a4a30']]) { pipe('metal', c, Q(a0, y, d), Q(a1, y, d), rad); for (let u = a0 + r() * 2; u < a1; u += 2.6 + r() * 2) pipe('metal', '#2a2a2e', Q(u, y, d), Q(u + .12, y, d), rad * 1.35); }
  for (let u = a0 + 1; u < a1 - 3; u += 3 + r() * 4) { const l = 2 + r() * 2; cable([Q(u, 4.3, .45), Q(u + l * .5, 3 + r() * .7, .5), Q(u + l, 4.2, .45)], .03); }
  for (let u = a0 + 2.5; u < a1 - 2; u += 5.5) if (!inGap(u, u + 2)) { P('neon', neonCol, u, 3.28, .3, u + 2, 3.34, .36, 3.4); lamp(...Q(u + 1, 2.7, 1), neonCol, 7, 8); }
}
// zemin kenarının altındaki kiriş, boru ve ışıklar
function skirt(ax, a0, a1, at, seed, col = '#4a2e26') {
  const r = seeded(seed), P = (mat, c, u0, y0, d0, u1, y1, d1, k) => ax === 'z' ? bx(mat, c, u0, y0, at + d0, u1, y1, at + d1, k) : bx(mat, c, at + d0, y0, u0, at + d1, y1, u1, k), Q = (u, y, d) => ax === 'z' ? [u, y, at + d] : [at + d, y, u];
  P('metal', col, a0, -1.3, -.5, a1, -.02, 0, .8); P('metal', '#5a4238', a0, -.28, 0, a1, -.02, .12); P('metal', '#2e2422', a0, -3.4, -1.2, a1, -1.3, -.7);
  for (let u = a0; u < a1; u += 2) { P('metal', col, u, -1.25, 0, u + .16, -.3, .1); if (r() < .6) P('neon', pick(['#ff3a14', '#ffb050']), u + .8, -.72, .02, u + 1.15, -.62, .06, 3); pipe('metal', '#3a2a26', Q(u, -1.3, -.6), Q(min(a1, u + 2), -3.3, -.6), .06, 6); pipe('metal', '#3a2a26', Q(min(a1, u + 2), -1.3, -.6), Q(u, -3.3, -.6), .06, 6); if (r() < .35) { const l = 1.5 + r() * 4; cable([Q(u, -1.2, .05), Q(u + .3, -1.2 - l * .6, .15), Q(u + .2, -1.2 - l, .1)], .03); } }
  pipe('metal', '#5a3426', Q(a0, -1.55, -.25), Q(a1, -1.55, -.25), .17); pipe('metal', '#3a3436', Q(a0, -2.0, -.35), Q(a1, -2.0, -.35), .1);
}

let kioskRing = [], beaconM = null;
function buildTerminal() {
  const r = seeded(1234);
  for (const [x0, z0, x1, z1, k] of FLOORS) { const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-PI / 2), sec = x0 === 54; put(k, g, sec ? '#b4bcc6' : k === 'tile' ? '#8b8f9a' : '#7c6a60', (x0 + x1) / 2, 0, (z0 + z1) / 2); bx('metal', '#2a2220', x0, -.6, z0, x1, -.03, z1); }

  /* rıhtım */
  skirt('z', 2, 26, 66, 3); skirt('x', 46, 66, 26, 4); railing(26, 46, 26, 66); railing(2, 66, 26, 66); railing(15, 46, 26, 46); railing(2, 46, 10, 46); wall('x', 46, 66, 2, 5.2, 21, '#6a4a3e', '#ff7a28'); collide(1, 46, 2.4, 66, 5.2);
  { const c = [17, 58], ring = (a, b, col, k) => { const g = new THREE.RingGeometry(a, b, 64).rotateX(-PI / 2); put('neon', g, col, c[0], .02, c[1], 0, 0, 0, 1, 1, 1, k); }; ring(5.05, 5.13, '#ffb040', 1.3); ring(3.6, 3.64, '#ff5a20', .9); for (let i = 0; i < 12; i++) { const a = i * PI / 6; put('neon', B1, '#ffcf80', c[0] + cos(a) * 5.45, .03, c[1] + sin(a) * 5.45, 0, -a, 0, .3, .05, .12, 3); if (i % 3 === 0) lamp(c[0] + cos(a) * 5.4, .5, c[1] + sin(a) * 5.4, '#ff9a40', 2.6, 6); } }
  stencil('İNİŞ 07', 17, 58, 6, 2.2, '#d9a24a', PI / 4); stencil('YÜK', 6, 63.5, 3, 1.4, '#c9c6bd');
  buildShip(19.5, 61.5, -.75);
  crate(5, 50.5, 2.2, 1, 1.2, '#8a3a22'); crate(8.6, 56, 1.3, 1, 2.4, '#3a5a66'); crate(4.2, 55.4, 1.8, 2, 1.8, '#8a6a3a', .1); crate(4.4, 60, 2.2, 2.1, 2.6, '#6a3024'); crate(20.6, 49.2, 2.6, 1, 1.1, '#4a5a5c'); crate(14, 52.4, 2.4, 1, .9, '#7a3a26'); barrel(7.3, 51); barrel(6.6, 57.6); barrel(22.8, 50.2);
  lampPost(9, 48, '#ffb060', 26); lampPost(24.6, 64, '#ffb060', 22); lampPost(24.8, 53, '#ff7a30', 24); lampPost(12.6, 64.4, '#ffb060', 24); lamp(17, 4.5, 57.5, '#a8c4ff', 26, 12); lamp(8, 4.5, 60, '#ffa860', 16, 10);
  for (const [x, z] of [[10.6, 60.6], [21.6, 54.4], [6.2, 53]]) bin(x, z); for (let i = 0; i < 26; i++) luggage(3 + r() * 9, 47 + r() * 18, r); for (const [x, z, w, d] of [[8.8, 62, 3, 1.6], [21.4, 51.6, 2.6, 1.6], [12.6, 49.6, 2.4, 1.2]]) grate(x, z, w, d, '#ff7a28');
  // vinç kolu: yalnız arka duvarın üstünde uzanır
  bx('metal', '#8a5a20', 2, 5.2, 57, 3.4, 9, 58.4); bx('metal', '#a86a20', 2.4, 8, 57.3, 9, 8.6, 58.1); pipe('rubber', '#111', [8.4, 8, 57.7], [8.4, 5.2, 57.7], .03); bx('metal', '#8a5a20', 8.1, 4.8, 57.4, 8.7, 5.2, 58);
  sign('YÜK RIHTIMI', '#ff7a28', 2.42, 4.35, 52, 6, 1, 'x', { light: 12 });

  /* köprü */
  skirt('x', 28, 46, 15, 5, '#5a2a20'); skirt('x', 28, 46, 10.6, 6); railing(15, 28, 15, 46); railing(10, 28, 10, 46); for (let z = 30; z < 46; z += 3) { bx('metal', '#3a2a26', 10.2, .0, z, 14.8, .05, z + .22); neon('#ff4a18', 14.72, .05, z + 1.3, 14.8, .1, z + 1.6, 3); lamp(14.2, .6, z + 1.4, '#ff3a14', 2.2, 5); }
  sign('KAYIP SÖZLEŞME', '#ff3a1c', 15.5, -1.15, 37, 13, 1.9, 'x', { light: 30, ly: 2.2, r: 10, k: 3.2 }); for (const z of [31, 37, 43]) pipe('metal', '#3a2a26', [15, -.3, z], [15.5, -.3, z], .07);
  // buhar boruları köprünün iki yanında
  for (const x of [8.4, 17.4]) { pipe('metal', '#5a3426', [x, -2.4, 28], [x, -2.4, 46], .35, 14); for (let z = 30; z < 46; z += 4) pipe('metal', '#332a2a', [x, -2.4, z], [x, -2.4, z + .3], .43, 14); }

  /* Terminal 7 */
  wall('z', 0, 50, 2, 6.4, 31, '#5c5a66', '#ff3018', [[14.4, 17.6], [36.4, 39.6]]); collide(-1, 0, 50, 2.35, 6.4); wall('x', 2, 28, 0, 6.4, 37, '#5c5058', '#20d8ff'); collide(-1, 1, .4, 28, 6.4);
  skirt('z', 0, 50, 28, 7); railing(15, 28, 50, 28); railing(0, 28, 10, 28); skirt('x', 18, 28, 50, 8);
  for (const x of [16, 38]) { // takviyelerin çıktığı kapılar
    bx('metal', '#7a7a86', x - 1.7, 0, 2, x - 1.3, 3.3, 2.7); bx('metal', '#7a7a86', x + 1.3, 0, 2, x + 1.7, 3.3, 2.7); bx('metal', '#7a7a86', x - 1.7, 2.9, 2, x + 1.7, 3.4, 2.75); neon('#ff3018', x - 1.2, 2.95, 2.74, x + 1.2, 3.03, 2.78, 3.5); bx('neon', '#1a0604', x - 1.3, 0, 2.02, x + 1.3, 2.9, 2.05, 1); lamp(x, 1.8, 3.6, '#ff4a20', 8, 7);
    const d = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.9, .16), new THREE.MeshStandardMaterial({ map: TEX.panel, normalMap: TEX.panelN, color: '#8a4a3a', metalness: .6, roughness: .6 })); d.position.set(x, 1.45, 2.3); d.castShadow = true; level.add(d); DOORS.push({ x, z: 3.2, m: d, y0: 1.45, o: 0, t: 0 }); }
  for (const [x, z, n] of [[4.5, 9.4, 9], [4.5, 14.6, 9], [4.5, 20.4, 9], [17.5, 9.4, 8], [17.5, 20.4, 9], [33, 9.4, 11], [33, 14.6, 10], [32.6, 20.4, 11], [17.2, 25, 6], [36, 25, 8]]) { bench(x, z, n, 1, x === 33 && z < 10 ? '#8c1c1c' : '#a3201a'); }
  for (const [x, z, c, t] of [[10.6, 9.4, '#ff3a18', 'ORYON'], [10.6, 20.4, '#ff3a18', 'KUMARHANE'], [22.9, 9.4, '#ff2a40', 'SİBERTEK'], [23.6, 20.4, '#18c8ff', 'KAPSÜL'], [40.3, 9.4, '#ff3a18', 'ORYON'], [39.7, 14.6, '#18c8ff', 'NEFES'], [39.9, 20.4, '#ff2a40', 'SİBERTEK']]) adPanel(x, z, c, t);
  kiosk(28, 14.6);
  vending(5, 2.4, '#18c8ff', 'SOĞUK'); vending(6.3, 2.4, '#ff3a18', 'ACI'); vending(21, 2.4, '#ff2a70', 'ŞANS'); vending(43, 2.4, '#18c8ff', 'NEFES'); vending(44.3, 2.4, '#ffb030', 'KAHVE'); noodle();
  sign('TERMİNAL 7', '#18d0ff', 27, 5.1, 2.7, 9, 1.5, 'z', { light: 22, ly: -1.4, r: 11 }); sign('SİBERTEK', '#ff2448', 10.5, 4.9, 2.7, 5, 1.1, 'z', { light: 13, ly: -1.2 }); sign(['24 SAAT', 'AÇIK'], '#ffb030', 46.5, 4.9, 2.7, 3, 1.6, 'z', { light: 9, ly: -1.2 }); sign('ORYON HATLARI', '#ff5a20', .7, 4.7, 19, 8, 1.2, 'x', { light: 18, ly: -1.2 });
  sign('KIZIL VİNÇ LOJİSTİK', '#ff3a1c', 31, -1.3, 28.5, 15, 1.7, 'z', { light: 0, k: 3 }); for (const x of [25, 31, 37]) lamp(x, .5, 27.2, '#ff3a1c', 4, 7);
  stencil(['GÜVENLİK', 'KONTROL'], 45.6, 17.3, 6.4, 3.6, '#c9ccd2', PI / 2, true); stencil('7', 13.6, 24.6, 2.6, 3, '#c9ccd2'); stencil('▲', 12.5, 30.5, 1.6, 1.6, '#d9a24a'); stencil('BEKLEME ALANI', 21, 17.5, 7, 1.3, '#c9ccd2'); for (let i = 0; i < 3; i++) stencil('▲', 47.3 + i * 0, 11 + i * 1.7, 1.2, 1.2, '#d9a24a', -PI / 2);
  for (const x of [12.7, 25.2, 31.4, 45]) { cy('metal', '#5a5862', x, 0, 4.6, .42, 6.4, 18); cy('metal', '#34323a', x, 0, 4.6, .52, .5, 18); neon('#18d0ff', x - .05, .8, 4.98, x + .05, 3, 5.05, 3); lamp(x, 1.8, 5.8, '#18d0ff', 6, 7); collide(x - .42, 4.2, x + .42, 5, 6); }
  for (let i = 0; i < 46; i++) { const b = pick([[4, 10], [4, 15.4], [18, 21.2], [33, 10.2], [33, 15.4], [36, 25.8]]); luggage(b[0] + r() * 6, b[1] + r() * .5, r); }
  for (let i = 0; i < 150; i++) { const x = 1 + r() * 48, z = 3 + r() * 24; put('paint', B1, pick(['#8a857a', '#6a2a20', '#4a5a60', '#a89a7a']), x, .012, z, 0, r() * 6, 0, .08 + r() * .2, .012, .06 + r() * .16); }
  crate(14.2, 18.2, 1.2, 1, 1.2, '#3a5a66', .3); crate(27.2, 26, 1.8, 1, 1, '#8a3a22'); crate(44.6, 22.6, 1.2, 1, 2.2, '#3a5a66'); crate(45, 7.2, 2, 1, 1.1, '#8a6a3a'); barrel(15.6, 11.4); barrel(25.4, 18.6); barrel(31, 10.8); barrel(42.4, 17.6); barrel(43.2, 12);
  for (const [x, z, w, d, c] of [[13.6, 9, 1.4, 4, '#18d0ff'], [25.4, 12, 1.2, 3, '#ff5a20'], [13.6, 21.4, 1.4, 3, '#ff5a20'], [41.8, 22, 1.2, 4, '#18d0ff'], [29.6, 20.2, 1.4, 3, '#18d0ff'], [47.6, 8.6, 2, 1.4, '#ff5a20'], [8, 17.4, 4, 1.1, '#ff5a20'], [36, 6.6, 4, 1.1, '#ff5a20'], [21, 5.8, 3.4, 1.1, '#18d0ff']]) grate(x, z, w, d, c);
  for (const [x, z] of [[3.6, 11.4], [16.7, 7.8], [31.8, 21.9], [32, 7.9], [41.4, 15.6], [24.2, 24.6], [16.4, 23], [48.8, 20]]) bin(x, z); for (const [x, z, t, c] of [[16.4, 14.2, 'KAPI 3', '#18c8ff'], [31.6, 13.2, 'KAPI 5', '#ffb030'], [3.4, 23.2, 'KAPI 1', '#18c8ff'], [48.4, 21.4, 'KAPI 7', '#ff3a18']]) guide(x, z, t, c);
  for (const [x, z] of [[14.3, 25.6], [34, 25.6], [44, 18.6]]) cart(x, z, r);
  // tavandan gelen loş lambalar ve kırmızı dolgu
  for (const [x, z] of [[7, 12], [14.5, 14.5], [20, 15], [28, 8], [36, 12], [44, 14], [8, 24], [22, 23.2], [31, 23.5], [43, 25]]) lamp(x, 4.6, z, '#a8c4ff', 13, 10); for (const [x, z] of [[3, 17.5], [26, 21], [48, 25.6], [47, 5], [36, 17.4]]) lamp(x, 1.2, z, '#ff2a14', 5, 8);
  cable([[14.5, .04, 7], [17, .04, 7.8], [20, .04, 6.8], [25, .04, 7.6], [28, .04, 11]], .045); cable([[14.5, .04, 7.3], [18, .04, 7.2], [22, .04, 7.7], [27.5, .04, 11.6]], .035); cable([[31, .04, 16], [36, .04, 17.6], [44, .04, 17.9], [50, .04, 16.8]], .045);

  /* geçit */
  bx('metal', '#7e8894', 49.6, 0, 2, 54, 2.5, 10, .7); bx('metal', '#7e8894', 49.6, 0, 18, 54, 1.25, 26, .7); collide(49.6, 0, 54, 10, 2.5); collide(49.6, 18, 54, 28, 1.25); neon('#ff3018', 49.5, 2.2, 4, 49.6, 2.28, 9.6, 3); neon('#e8f4ff', 54, 1.05, 18.4, 54.06, 1.13, 25.6, 3); neon('#e8f4ff', 54, 2.2, .8, 54.06, 2.3, 9.6, 3);
  for (const z of [9.7, 18.3]) { bx('metal', '#aab2bc', 50.4, 0, z - .35, 53.6, 2.9, z + .35); neon('#18d0ff', 53.6, .3, z - .05, 53.65, 2.6, z + .05, 3); lamp(54.6, 1.6, z, '#18d0ff', 7, 7); lamp(49, 1.4, z, '#ff3018', 6, 7); }
  gate(52, 10, 18);

  /* güvenlik salonu: soğuk beyaz ışık */
  wall('z', 54, 78, 0, 6.4, 41, '#a4aebb', '#cfe6ff', [[59.4, 62.6]]); collide(53, -2, 78, .4, 6.4); skirt('z', 54, 78, 26, 9, '#4a4448'); skirt('x', 0, 26, 78, 10, '#4a4448'); railing(54, 26, 78, 26); railing(78, .4, 78, 26);
  { const x = 61; for (const s of [-1.5, 1.5]) bx('metal', '#c4ccd6', x + s - .2, 0, 0, x + s + .2, 3.3, .7); bx('metal', '#c4ccd6', x - 1.7, 2.9, 0, x + 1.7, 3.4, .75); bx('neon', '#04080c', x - 1.3, 0, .02, x + 1.3, 2.9, .05, 1); const d = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.9, .16), new THREE.MeshStandardMaterial({ map: TEX.panel, normalMap: TEX.panelN, color: '#aab4c0', metalness: .6, roughness: .5 })); d.position.set(x, 1.45, .3); level.add(d); DOORS.push({ x, z: 1.3, m: d, y0: 1.45, o: 0, t: 0 }); }
  desk(61, 7.2, 2.3); desk(71.5, 18.8, 2.3); desk(61.5, 20.4, 1.9);
  for (const [x, z, l] of [[66, 5.4, 5], [58, 13.8, 0], [71.8, 9.6, 4.4]]) if (l) belt(x, z, l); for (const [x, z] of [[57.4, 11.4], [57.4, 16.6]]) scanner(x, z);
  for (const [x, z] of [[58.5, 5], [66, 3], [74, 4], [60, 15], [68, 12.5], [75.4, 13], [64, 22.5], [73, 22.6]]) { lamp(x, 4.8, z, '#dcebff', 27, 11); }
  crate(66.2, 21.8, 2.2, 1, 1.2, '#9aa4ae'); crate(76, 8, 1.3, 1, 2.2, '#9aa4ae'); crate(66.4, 14.6, 1.1, 1, 1.9, '#9aa4ae'); barrel(64.2, 13); barrel(74.8, 16.8); barrel(68.8, 23.4);
  sign('ARANAN: KIZIL VİNÇ', '#ff2a20', 70, 4.9, .7, 9, 1.2, 'z', { light: 13, ly: -1.2 }); stencil('GİRİŞ YASAK', 69, 13, 8, 2, '#7a2018', -PI / 4 * 0, true); for (let i = 0; i < 5; i++) { const x = 64 + i * 1.5; bx('paint', '#3c4650', x + 2, 0, .4, x + 3.3, 2.3, 1.3); for (let k = 0; k < 7; k++) neon(pick(['#20ff9a', '#18d0ff', '#ff5a20']), x + 2.2 + (k % 3) * .3, .4 + k * .26, 1.3, x + 2.3 + (k % 3) * .3, .45 + k * .26, 1.33, 3.5); } collide(66, .3, 73.3, 1.35, 2.3); lamp(69.6, 1.2, 2.2, '#30ffb0', 3, 5);
  station(8.4, 26.4); station(46.4, 26.6); stencil('ASANSÖR', 61, 3.2, 2.6, .8, '#7a2018');
}
function gate(x, z0, z1, col = '#8f98a4') { gateBox = collide(x - .4, z0, x + .4, z1, 2.6, { gate: 1 }); const w = (z1 - z0) / 2, cz = (z0 + z1) / 2, g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ map: TEX.panel, normalMap: TEX.panelN, color: col, metalness: .5, roughness: .6 }); for (const s of [-1, 1]) { const d = new THREE.Mesh(new THREE.BoxGeometry(.4, 2.5, w), m), n = new THREE.Mesh(new THREE.BoxGeometry(.44, .1, w - .6), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, .35, .15) })); n.position.y = .4; d.add(n); d.position.set(x, 1.25, cz + s * w / 2); d.castShadow = true; d.userData.s = s; g.add(d); } level.add(g); Object.assign(gateBox, { g, o: 0, cz, w }); }
const setGate = k => { for (const c of gateBox.g.children) c.position.z = gateBox.cz + c.userData.s * (gateBox.w / 2 + k * (gateBox.w - .1)); };
// geliştirme otomatı: silah ve avcı buradan güçlenir
const STATION = [];
function station(x, z) { bx('paint', '#2c3038', x - .75, 0, z - .45, x + .75, 1.75, z + .4); bx('metal', '#50565f', x - .85, 0, z - .5, x + .85, .16, z + .5); bx('metal', '#50565f', x - .82, 1.7, z - .5, x + .82, 1.86, z + .46); neon('#ffc23a', x - .7, 1.87, z + .3, x + .7, 1.92, z + .4, 3.2); neon('#ffc23a', x - .82, .2, z + .4, x - .77, 1.65, z + .43, 3); neon('#ffc23a', x + .77, .2, z + .4, x + .82, 1.65, z + .43, 3);
  screen_((q, W, H) => { q.fillStyle = '#120c02'; q.fillRect(0, 0, W, H); q.fillStyle = '#ffc23a'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.font = `800 ${H * .34}px ${FONT}`; q.fillText('SİLAHÇI', W / 2, H * .3); q.fillRect(W * .12, H * .55, W * .76, H * .05); for (let i = 0; i < 5; i++) { q.globalAlpha = i < 3 ? 1 : .3; q.fillRect(W * (.14 + i * .15), H * .7, W * .11, H * .16); } }, x, 1.12, z + .4, 1.3, .85, 'z', '#ffc23a', 1.7, 9); lamp(x, .5, z + 1.2, '#ffb030', 6, 6);
  const g = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.56, 48).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 1.3, .3), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); g.position.set(x, .04, z); level.add(g); MIR_.hide.push(g); collide(x - .85, z - .5, x + .85, z + .5, 1.8); STATION.push({ x, z }); }
// takviye kapısı: ax 'z' ise +z'ye, 'x' ise +x'e açılır
function door(x, z, ax, col = '#8a4a3a', nc = '#ff3018') { const X = ax === 'x', P = (mat, c, u0, y0, d0, u1, y1, d1, k) => X ? bx(mat, c, x + d0, y0, z + u0, x + d1, y1, z + u1, k) : bx(mat, c, x + u0, y0, z + d0, x + u1, y1, z + d1, k); P('metal', '#6a6a78', -1.7, 0, 0, -1.3, 3.3, .7); P('metal', '#6a6a78', 1.3, 0, 0, 1.7, 3.3, .7); P('metal', '#6a6a78', -1.7, 2.9, 0, 1.7, 3.4, .75); P('neon', nc, -1.2, 2.95, .74, 1.2, 3.03, .78, 3.5); P('neon', '#0a0408', -1.3, 0, .02, 1.3, 2.9, .05, 1); lamp(x + (X ? 1.6 : 0), 1.8, z + (X ? 0 : 1.6), nc, 8, 7);
  const d = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.9, .16), new THREE.MeshStandardMaterial({ map: TEX.panel, normalMap: TEX.panelN, color: col, metalness: .6, roughness: .6 })); if (X) d.rotation.y = PI / 2; d.position.set(x + (X ? .3 : 0), 1.45, z + (X ? 0 : .3)); d.castShadow = true; level.add(d); DOORS.push({ x: x + (X ? 1.2 : 0), z: z + (X ? 0 : 1.2), a: X ? 0 : PI / 2, m: d, y0: 1.45, o: 0, t: 0 }); }
function bin(x, z) { cy('metal', '#4a4e58', x, 0, z, .26, .85, 14); cy('rubber', '#141418', x, .85, z, .28, .06, 14); put('paint', RB1(.3, .22, .24, .08), '#2a2a2e', x + .42, .11, z + .2, 0, x); put('paint', RB1(.24, .18, .2, .07), '#4a3a30', x - .1, .09, z + .46, 0, z); collide(x - .24, z - .24, x + .24, z + .24, .9); }
function grate(x, z, w, d, col) { bx('metal', '#2a2a30', x - w / 2 - .08, 0, z - d / 2 - .08, x + w / 2 + .08, .022, z + d / 2 + .08); bx('neon', col, x - w / 2, .022, z - d / 2, x + w / 2, .026, z + d / 2, .55); const n = round(max(w, d) / .16); for (let i = 0; i <= n; i++) if (w > d) bx('metal', '#3a3a42', x - w / 2 + i * w / n - .045, .02, z - d / 2, x - w / 2 + i * w / n + .045, .05, z + d / 2); else bx('metal', '#3a3a42', x - w / 2, .02, z - d / 2 + i * d / n - .045, x + w / 2, .05, z - d / 2 + i * d / n + .045); lamp(x, .5, z, col, 2.6, 5); }
function guide(x, z, txt, col) { cy('metal', '#3a3e48', x, 0, z, .2, .12, 14); cy('metal', '#5a606c', x, .1, z, .05, 2.3, 8); bx('metal', '#22252c', x - .75, 1.75, z - .07, x + .75, 2.35, z + .07); screen_((q, W, H) => { q.fillStyle = '#050608'; q.fillRect(0, 0, W, H); q.fillStyle = col; q.font = `800 ${H * .74}px ${FONT}`; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(txt, W / 2, H * .55); }, x, 2.05, z + .07, 1.4, .5, 'z', col, 2, 4); collide(x - .15, z - .15, x + .15, z + .15, 2.3); }
function cart(x, z, r) { bx('chrome', '#7a7a82', x - .8, .22, z - .45, x + .8, .28, z + .45); for (const a of [-.6, .6]) for (const b of [-.35, .35]) put('rubber', new THREE.CylinderGeometry(.11, .11, .08, 12).rotateX(PI / 2), '#111', x + a, .11, z + b); pipe('chrome', '#8a8a92', [x - .8, .28, z - .4], [x - .95, 1.05, z - .4], .03); pipe('chrome', '#8a8a92', [x - .8, .28, z + .4], [x - .95, 1.05, z + .4], .03); pipe('chrome', '#8a8a92', [x - .95, 1.05, z - .4], [x - .95, 1.05, z + .4], .03); for (const [a, h, w, c] of [[-.4, .5, .6, '#7a2a22'], [.3, .36, .62, '#2a4a55'], [-.1, .28, .5, '#8a6a3a']]) put('paint', RB1(w, h, .62, .06), c, x + a, .28 + h / 2 + (a === -.1 ? .45 : 0), z, 0, r() * .3); collide(x - .95, z - .5, x + .85, z + .5, .95, { low: 1 }); }
function lampPost(x, z, col, i) { cy('metal', '#3a3230', x, 0, z, .16, .3, 10); cy('metal', '#4a3e3a', x, .3, z, .06, 4, 8); bx('metal', '#3a3230', x - .5, 4.25, z - .14, x + .5, 4.42, z + .14); neon(col, x - .44, 4.2, z - .1, x + .44, 4.25, z + .1, 5); lamp(x, 4.1, z, col, i, 12); collide(x - .15, z - .15, x + .15, z + .15, 4); }
function kiosk(x, z) { // yuvarlak bilgi kulesi: dönen kalkış panosu
  cy('metal', '#8a8f9a', x, 0, z, 2.1, .35, 40, 1.95); cy('metal', '#5a5f6a', x, .35, z, 1.5, .5, 36, 1.2); cy('chrome', '#8a8f9a', x, .85, z, 1.15, .12, 36); cy('metal', '#30343c', x, .97, z, .8, 1.5, 28); put('neon', new THREE.TorusGeometry(1.62, .035, 6, 48).rotateX(PI / 2), '#18d0ff', x, .5, z, 0, 0, 0, 1, 1, 1, 3.4); put('neon', new THREE.TorusGeometry(.84, .05, 6, 40).rotateX(PI / 2), '#ffc030', x, 1.5, z, 0, 0, 0, 1, 1, 1, 2.6); cy('metal', '#22242a', x, 2.4, z, .5, 2.6, 20); for (let i = 0; i < 6; i++) { const a = i * PI / 3; put('metal', RB1(.5, .5, .4, .06), '#6a707c', x + cos(a) * .95, 1.3, z + sin(a) * .95, 0, -a + PI / 2); }
  const rows = ['ORYON', 'KEPLER 9', 'TİTAN', 'HURDALIK', 'NOVA', 'VEGA', 'CERES', 'EUROPA'], st = ['VAKTİNDE', 'RÖTAR', 'İPTAL', 'KALKTI', 'KAPI 7'], T = textTex(2048, 300, (q, W, H) => { q.fillStyle = '#02090c'; q.fillRect(0, 0, W, H); q.textBaseline = 'middle'; for (let b = 0; b < 4; b++) { const X = b * W / 4; q.fillStyle = '#27e3ff'; q.fillRect(X + 10, 12, W / 4 - 20, 44); q.fillStyle = '#02090c'; q.font = `800 38px ${FONT}`; q.fillText(b % 2 ? 'KALKIŞ' : 'VARIŞ', X + 24, 36); for (let i = 0; i < 4; i++) { const y = 88 + i * 54, s = pick(st); q.font = `600 42px ${FONT}`; q.fillStyle = '#5cecff'; q.fillText(pick(rows), X + 20, y); q.fillStyle = '#c8f8ff'; q.fillText('LC ' + round(rnd(100, 999)), X + 215, y); q.fillStyle = s === 'İPTAL' || s === 'RÖTAR' ? '#ff5a3a' : '#5cecff'; q.fillText(s, X + 335, y); } } });
  T.wrapS = THREE.RepeatWrapping; for (const [y, rad, h, v] of [[3.75, 1.75, .95, .02], [4.75, 1.35, .7, -.03]]) { const t = T.clone(); t.needsUpdate = true; t.repeat.set(rad > 1.5 ? 1 : .75, 1); const m = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, h, 64, 1, true), new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(1.75, 1.75, 1.75) })); m.position.set(x, y, z); level.add(m); SPIN.push([t, v]); for (const s of [-1, 1]) cy('metal', '#3a3e48', x, y + s * h / 2 - .05, z, rad + .05, .1, 48); cy('metal', '#14161a', x, y - h / 2, z, rad - .06, h, 40); }
  for (let i = 0; i < 6; i++) { const a = i * PI / 3 + .4; lamp(x + cos(a) * 2.5, 2.5, z + sin(a) * 2.5, '#20d8ff', 8.5, 9); } collide(x - 1.75, z - 1.75, x + 1.75, z + 1.75, 2.4, { round: 2.05, cx: x, cz: z });
}
function noodle() { // köşedeki şehriyeci: sıcak ışık adası
  bx('paint', '#5a3322', .4, 0, 5.4, 2.3, 1.05, 9.6); bx('chrome', '#8a7a6a', .4, 1.05, 5.3, 2.45, 1.12, 9.7); bx('metal', '#4a2a20', .4, 2.75, 5.2, 2.7, 2.9, 9.8); for (let i = 0; i < 9; i++) bx('seat', i % 2 ? '#a3201a' : '#c9b89a', 2.5, 2.35, 5.2 + i * .51, 2.75, 2.85, 5.2 + i * .51 + .5); for (const z of [6, 7.5, 9]) { put('neon', new THREE.SphereGeometry(.17, 12, 8), '#ff8a30', 2.2, 2.45, z, 0, 0, 0, 1, 1.2, 1, 3); lamp(3, 2, z, '#ff8a30', 8, 7); cy('chrome', '#9a8a7a', 1.3, 1.12, z, .24, .3, 14); } for (const z of [6, 7, 8, 9]) { cy('chrome', '#77777f', 3.05, 0, z, .04, .6, 8); cy('seat', '#a3201a', 3.05, .6, z, .19, .08, 14); }
  sign('ŞEHRİYE', '#ff8a30', 2.8, 3.5, 7.5, 3.8, 1, 'x', { light: 9, ly: -1 }); collide(.4, 5.3, 2.45, 9.7, 1.1); }
function desk(x, z, rad) { for (let i = 0; i < 9; i++) { const a = -2.2 + i * .42, px = x + cos(a) * rad, pz = z + sin(a) * rad; put('paint', RB1(.32, .92, rad * .46, .05), '#cdd5de', px, .46, pz, 0, -a); put('chrome', RB1(.5, .06, rad * .47, .02), '#c8d0da', px, .95, pz, 0, -a); put('neon', B1, '#bfe4ff', px + cos(a) * .17, .2, pz + sin(a) * .17, 0, -a, 0, .02, .05, rad * .4, 2.6); const c = abs(cos(a)), s = abs(sin(a)), w = .2 * c + rad * .24 * s, d = .2 * s + rad * .24 * c; collide(px - w, pz - d, px + w, pz + d, .97, { low: 1 }); if (i % 3 === 1) { put('metal', RB1(.06, .42, .6, .02), '#22262c', px - cos(a) * .05, 1.24, pz - sin(a) * .05, 0, -a); put('neon', B1, '#50d8ff', px - cos(a) * .09, 1.24, pz - sin(a) * .09, 0, -a, 0, .01, .34, .52, 1.7); } } lamp(x + cos(-.5) * (rad + 1), .8, z + sin(-.5) * (rad + 1), '#cfe8ff', 5, 6); }
function belt(x, z, l) { bx('paint', '#b9c2cc', x, 0, z - .55, x + l, .72, z + .55); bx('rubber', '#141416', x - .05, .72, z - .42, x + l + .05, .78, z + .42); for (const s of [-1, 1]) bx('chrome', '#aab2bc', x, .72, z + s * .5 - .06, x + l, .9, z + s * .5 + .06); bx('paint', '#d5dce4', x + l * .4, .72, z - .6, x + l * .4 + 1.3, 1.6, z + .6); neon('#ff7a20', x + l * .4 + .3, 1.35, z + .6, x + l * .4 + 1, 1.45, z + .62, 3); for (let i = 0; i < 4; i++) put('paint', RB1(.5, .3, .36, .04), pick(['#7a2a22', '#2a4a55', '#8a6a3a']), x + .35 + i * l * .27, .94, z, 0, i); collide(x - .05, z - .6, x + l + .05, z + .6, .95, { low: 1 }); }
function scanner(x, z) { for (const s of [-.85, .85]) { bx('paint', '#cdd5de', x - .35, 0, z + s - .14, x + .35, 2.4, z + s + .14); neon('#18d0ff', x + .35, .2, z + s - .04, x + .37, 2.2, z + s + .04, 3.4); collide(x - .35, z + s - .16, x + .35, z + s + .16, 2.4); } bx('paint', '#cdd5de', x - .35, 2.4, z - 1, x + .35, 2.65, z + 1); neon('#ff3018', x + .35, 2.48, z - .5, x + .37, 2.56, z + .5, 3); lamp(x + .8, 1.4, z, '#18d0ff', 6, 6); }
function buildShip(x, z, ry) { // avcının gemisi: inişten kalan küçük kargo teknesi
  const g = (mat, geo, col, px, py, pz, rx = 0, ryy = 0, rz = 0, k = 1) => { const c = cos(ry), s = sin(ry); const q = geo.clone(); q.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ryy, rz))); put(mat, q, col, x + px * c + pz * s, py, z - px * s + pz * c, 0, ry, 0, 1, 1, 1, k); };
  g('paint', RB1(2.2, 1.3, 5, .4), '#8a8478', 0, 1.35, 0); g('paint', RB1(1.7, .9, 2.2, .35), '#7a3a24', 0, 1.35, 2.9); g('chrome', RB1(1.2, .5, 1.1, .2), '#1a2a34', 0, 1.95, 1.9); g('metal', RB1(1.4, .5, 3, .12), '#4a4640', 0, 2.1, -.6); for (const s of [-1, 1]) { g('metal', new THREE.CylinderGeometry(.55, .5, 2.4, 18).rotateX(PI / 2), '#5a5248', s * 1.65, 1.3, -1.5); g('neon', new THREE.CylinderGeometry(.36, .36, .06, 18).rotateX(PI / 2), '#30c8ff', s * 1.65, 1.3, -2.72, 0, 0, 0, 3); g('paint', RB1(1.4, .12, 1.8, .05), '#7a3a24', s * 1.5, 1.5, .9); for (const zz of [-1.4, 1.8]) g('metal', new THREE.CylinderGeometry(.07, .1, .9, 8), '#333', s * .8, .4, zz); g('neon', B1.clone().scale(.05, .08, 1.2), '#ffb040', s * 1.12, 1.6, 0, 0, 0, 0, 2.6); }
  lamp(x - sin(ry) * -3.6 * -1, 1, z - cos(ry) * 3.8, '#30c8ff', 9, 7); collide(x - 2.3, z - 2.3, x + 2.3, z + 2.3, 2.2, { round: 2.5, cx: x, cz: z }); }

/* ---- uçurum: aşağıya inen kuleler, tabelalar, akan araç ışıkları ---- */
let traffic = null; const LANES = [];
function buildAbyss() {
  const tn = LEVEL.tower, r = seeded(77), boxes = [], near = (x0, z0, x1, z1) => FLOORS.some(f => x1 > f[0] - 2.4 && x0 < f[2] + 2.4 && z1 > f[1] - 2.4 && z0 < f[3] + 2.4);
  for (let gx = -50; gx < 125; gx += 9) for (let gz = -50; gz < 118; gz += 9) { const w = 4.5 + r() * 3.5, d = 4.5 + r() * 3.5, x = gx + r() * 2, z = gz + r() * 2, hit = near(x, z, x + w, z + d), back = x < -4 || z < -4; const top = hit ? -7 - r() * 10 : back ? -6 + r() * 15 : -4.5 - r() * 16; boxes.push([x, z, w, d, top]); }
  const tw = new THREE.MeshStandardMaterial({ map: TEX.panel, normalMap: TEX.panelN, vertexColors: true, emissiveMap: TEX.win, emissive: new THREE.Color(1.6, 1.3, 1.1), metalness: .3, roughness: .8 }), geos = [];
  for (const [x, z, w, d, top] of boxes) { const h = 48, g = new THREE.BoxGeometry(w, h, d).toNonIndexed(), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, c = [], k = .3 + r() * .35, ou = r(); for (let i = 0; i < p.count; i++) { const t = abs(n.getY(i)) > .5; uv.setXY(i, t ? 0 : ((abs(n.getX(i)) > .5 ? p.getZ(i) : p.getX(i)) + 20) * .085 + ou, t ? 0 : p.getY(i) * .085 + ou); c.push(k * tn[0], k * tn[1], k * tn[2]); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.translate(x + w / 2, top - h / 2, z + d / 2); geos.push(g);
    for (let i = 0; i < 4; i++) { const s = .5 + r() * 1.5, hh = .4 + r() * 1.4; bx('metal', '#3a2c2a', x + r() * (w - s), top, z + r() * (d - s), x + s + r() * (w - s) * .1 + r(), top + hh, z + s + r()); } if (r() < .5) neon(pick(['#ff3a18', '#ffb050', '#20c8e8']), x, top - .3, z + d, x + w, top - .2, z + d + .06, 2.4); if (r() < .4) neon(pick(['#ff3a18', '#ff5a30', '#20c8e8']), x + w, top - 1.4, z + .3, x + w + .06, top - 1.3, z + d - .3, 2.4); }
  const m = new THREE.Mesh(mergeGeometries(geos), tw); m.receiveShadow = false; level.add(m); MIR_.hide.push(m);
  const names = ['MEGA', 'NEON', 'ORYON', 'OTEL', 'KLİNİK', 'BAR', 'REHİN', 'KAPSÜL', 'ŞANS']; let k = 0; const L0 = LM.L.length;
  for (const [x, z, w, d, top] of boxes) { if (top > -3 || x < -20 || z < -20 || x > 92 || z > 80 || r() < .5) continue; const c = pick(['#ff3018', '#ff5a20', '#18c8ff', '#ffb040', '#ff2a60']), fx = r() < .5, nm = names[k++ % names.length].split(''); sign(nm, c, fx ? x + w + .3 : x + w * .5, top - 3.6, fx ? z + d * .5 : z + d + .3, 1.5, 1.25 * nm.length, fx ? 'x' : 'z', { fill: 1, light: 0, k: 2, fs: .95 }); }
  LM.L.length = L0; for (let i = 0; i < 9; i++) { const a = r() < .5, y = -9 - r() * 12, p = r() * 80, q = -30 + r() * 20; pipe('metal', '#4a2e28', a ? [q, y, p] : [p, y, q], a ? [q + 110, y, p] : [p, y, q + 110], .5 + r() * .5, 12); }
  for (const [ax, at, y, v] of [['x', 36, -8, 9], ['x', 39, -10, -8], ['z', 34, -13, 7], ['x', 74, -7, 10], ['z', 84, -8, -9], ['z', -5, -9, 8]]) LANES.push({ ax, at, y, v, n: 8 });
  const n = LANES.length * 8; traffic = new THREE.InstancedMesh(new THREE.BoxGeometry(1.6, .22, .5), new THREE.MeshBasicMaterial(), n * 2); traffic.frustumCulled = false; traffic.setColorAt(0, new THREE.Color()); level.add(traffic);
}
const _to = new THREE.Object3D();
function updAmbient(t, dt) {
  let i = 0; for (const L of LANES) for (let k = 0; k < L.n; k++) { const u = ((t * L.v + k * 21 + h3(k, L.at, 1) * 12) % 170 + 170) % 170 - 45; for (const s of [1, -1]) { const o = s * Math.sign(L.v) * .9; _to.rotation.set(0, L.ax === 'x' ? 0 : PI / 2, 0); _to.position.set(L.ax === 'x' ? u + o : L.at, L.y, L.ax === 'x' ? L.at : u + o); _to.scale.setScalar(s > 0 ? .8 : .7); _to.updateMatrix(); traffic.setMatrixAt(i, _to.matrix); traffic.setColorAt(i, s > 0 ? _c.setRGB(5, 3.6, 2.2) : _c.setRGB(5, .4, .1)); i++; } }
  traffic.instanceMatrix.needsUpdate = traffic.instanceColor.needsUpdate = true; for (const [tx, v] of SPIN) tx.offset.x = t * v;
  for (const d of DOORS) { d.t -= dt; d.o = clamp(d.o + (d.t > 0 ? dt : -dt) * 2, 0, 1); d.m.position.y = d.y0 + d.o * 2.7; }
  if (gateBox.open && gateBox.o < 1) { gateBox.o = min(1, gateBox.o + dt * .8); setGate(ease(gateBox.o)); }
  if (LEVEL.amb) LEVEL.amb(t, dt);
}

/* ---- ışığı taşıyan yer sisi: ışık haritasının rengini alır, avcının çevresinde dalgalanır ---- */
let mist = null;
function buildMist() { mist = new THREE.Group(); const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...U, uK: { value: 1 } }, vertexShader: 'varying vec3 vP; void main(){ vec4 q = modelMatrix * vec4(position, 1.); vP = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }',
  fragmentShader: 'varying vec3 vP; uniform sampler2D uLA, uNoise; uniform vec4 uOrg; uniform float uTime; void main(){ vec2 p = vP.xz; float n = texture2D(uNoise, p * .034 + vec2(uTime * .008, vP.y * .3)).r * .6 + texture2D(uNoise, p * .081 - vec2(uTime * .013, uTime * .006 + vP.y)).r * .4; vec4 l = texture2D(uLA, (p - uOrg.xy) * uOrg.zw); float k = smoothstep(.42, .86, n); vec2 e = (p - uOrg.xy) * uOrg.zw; k *= step(0., e.x) * step(e.x, 1.) * step(0., e.y) * step(e.y, 1.); gl_FragColor = vec4(min(l.rgb, vec3(3.5)) * k * .058 + vec3(.02,.009,.009) * k, 1.); }' });
  const g = new THREE.PlaneGeometry(LM.w - 8, LM.h - 8).rotateX(-PI / 2).translate(LM.x0 + LM.w / 2, 0, LM.z0 + LM.h / 2); for (const y of [.35, .95, 1.7, 2.6]) { const q = new THREE.Mesh(g, m); q.position.y = y; q.renderOrder = 5; mist.add(q); } scene.add(mist); MIR_.hide.push(mist); }

/* ---- yürünebilirlik, yükseklik haritası ve yol bulma ---- */
const onFloor = (x, z) => FLOORS.some(f => x >= f[0] && x <= f[2] && z >= f[1] && z <= f[3]);
const hitCol = (c, x, z, r) => { if (c.open) return false; if (c.round) return hypot(x - c.cx, z - c.cz) < c.round + r; const dx = x - clamp(x, c.x0, c.x1), dz = z - clamp(z, c.z0, c.z1); return dx * dx + dz * dz < r * r; };
const CG = new Map(); function gridCols() { CG.clear(); for (const c of COL) for (let i = floor((c.x0 - 1.4) / 4); i <= floor((c.x1 + 1.4) / 4); i++) for (let j = floor((c.z0 - 1.4) / 4); j <= floor((c.z1 + 1.4) / 4); j++) { const k = i * 1000 + j; if (!CG.has(k)) CG.set(k, []); CG.get(k).push(c); } }
const colsAt = (x, z) => CG.get(floor(x / 4) * 1000 + floor(z / 4)) || [];
function free(x, z, r) { if (!(onFloor(x - r, z) && onFloor(x + r, z) && onFloor(x, z - r) && onFloor(x, z + r))) return false; for (const c of colsAt(x, z)) if (hitCol(c, x, z, r)) return false; for (const b of BARREL) if (b.on && hypot(x - b.x, z - b.z) < b.r + r) return false; return true; }
function rasterH() { LM.H.fill(0); for (const c of COL) { if (c.gate) continue; const i0 = max(0, round((c.x0 - LM.x0) / LM.s)), i1 = min(LM.nx, round((c.x1 - LM.x0) / LM.s)), j0 = max(0, round((c.z0 - LM.z0) / LM.s)), j1 = min(LM.nz, round((c.z1 - LM.z0) / LM.s)); for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { if (c.round && hypot(LM.x0 + (i + .5) * LM.s - c.cx, LM.z0 + (j + .5) * LM.s - c.cz) > c.round) continue; const k = j * LM.nx + i; LM.H[k] = max(LM.H[k], c.h); } } }
const solidH = (x, z) => { const h = hAt(x, z); return !gateBox.open && x > gateBox.x0 && x < gateBox.x1 && z > gateBox.z0 && z < gateBox.z1 ? 2.6 : h; };
const NAV = { x0: 0, z0: 0, s: .5, nx: 158, nz: 134, ok: null, tight: null };
function buildNav() { const { nx, nz, s } = NAV; NAV.ok = new Uint8Array(nx * nz); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) NAV.ok[j * nx + i] = free((i + .5) * s, (j + .5) * s, .36) ? 1 : 0; }
const navI = (x, z) => { const i = clamp(floor(x / NAV.s), 0, NAV.nx - 1), j = clamp(floor(z / NAV.s), 0, NAV.nz - 1); if (NAV.ok[j * NAV.nx + i]) return j * NAV.nx + i; for (let r = 1; r < 5; r++) for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const I = i + a, J = j + b; if (I >= 0 && J >= 0 && I < NAV.nx && J < NAV.nz && NAV.ok[J * NAV.nx + I]) return J * NAV.nx + I; } return j * NAV.nx + i; };
const _bq = new Int32Array(158 * 134);
function field(x, z) { const { nx, ok } = NAV, F = new Float32Array(ok.length).fill(1e9), s = navI(x, z); let h = 0, t = 0; F[s] = 0; _bq[t++] = s; while (h < t) { const c = _bq[h++], d = F[c] + 1; for (const n of [c + 1, c - 1, c + nx, c - nx]) if (n >= 0 && n < ok.length && ok[n] && F[n] > d) { F[n] = d; _bq[t++] = n; } } return F; }
// alan üzerinde aşağı doğru yön: sekiz komşunun en düşüğü
function downhill(F, x, z) { const { nx, s, ok } = NAV, c = navI(x, z); let b = F[c], bi = c; for (const [a, d] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const n = c + a + d * nx; if (n < 0 || n >= ok.length || !ok[n] || (a && d && !(ok[c + a] && ok[c + d * nx]))) continue; const v = F[n] + (a && d ? .4 : 0); if (v < b) { b = v; bi = n; } } if (bi === c) return null; const tx = (bi % nx + .5) * s - x, tz = (floor(bi / nx) + .5) * s - z, l = hypot(tx, tz) || 1; return [tx / l, tz / l]; }
function clear3(x0, y0, z0, x1, y1, z1) { const d = hypot(x1 - x0, z1 - z0), n = ceil(d / .2); for (let i = 1; i < n; i++) { const t = i / n; if (solidH(lerp(x0, x1, t), lerp(z0, z1, t)) > lerp(y0, y1, t)) return false; } return true; }
let SPOTS = []; function buildSpots() { SPOTS = []; for (const c of COL) if (c.low) for (let u = 0; u < 1; u += .01) { const P = 2 * (c.x1 - c.x0 + c.z1 - c.z0), st = 1.1 / P; let d = u * P, x, z; const w = c.x1 - c.x0, h = c.z1 - c.z0, o = .52; if (d < w) { x = c.x0 + d; z = c.z0 - o; } else if ((d -= w) < h) { x = c.x1 + o; z = c.z0 + d; } else if ((d -= h) < w) { x = c.x1 - d; z = c.z1 + o; } else { d -= w; x = c.x0 - o; z = c.z1 - d; } u += st; if (free(x, z, .4)) SPOTS.push({ x, z, by: null }); } }
/* ---------- Aşağı Çarşı: yağmurlu neon sokaklar ---------- */
// Kamera kuralı: h boyundaki bir kütle arkasındaki (-x, -z) h * .58 metreyi örter. Sokak aralarındaki binalar bu yüzden batı ve kuzey kenarından içeri doğru basamak basamak yükselir.
const FL_CITY = [[2, 48, 22, 64, 'tile'], [8, 20, 16, 48, 'street'], [2, 6, 56, 9.4, 'tile'], [2, 9.4, 56, 17, 'street'], [2, 17, 56, 20, 'tile'], [30, 20, 38, 44, 'street'], [24, 44, 46, 62, 'tile'], [56, 9, 60, 17, 'plate'], [60, 2, 78, 30, 'tile']];
const VENTS = [], CIV = { im: null, um: null, a: [] }; let rainM = null, fish = [], taxi = null;
const PINK = '#ff2a9a', CYAN = '#20d0ff', AMB = '#ffb040', RED = '#ff3a28', VIO = '#8a4aff', LIME = '#7dff5a';

// pencereli kütle: gövde, saçak, çatı donanımı
function tower(x0, z0, x1, z1, y0, y1, tint, r, k = 1) {
  bx('win', tint, x0, y0, z0, x1, y1, z1, k); bx('metal', '#23242e', x0 - .08, y1, z0 - .08, x1 + .08, y1 + .16, z1 + .08); bx('paint', '#343644', x0 + .15, y1 + .1, z0 + .15, x1 - .15, y1 + .2, z1 - .15, .7);
  for (let y = y0 + 3; y < y1 - 1; y += 3) { bx('metal', '#2a2c38', x1, y, z0, x1 + .12, y + .18, z1); bx('metal', '#2a2c38', x0, y, z1, x1, y + .18, z1 + .12); }
  const w = x1 - x0, d = z1 - z0; for (let i = 0; i < w * d / 14; i++) { const x = x0 + .7 + r() * max(.1, w - 2), z = z0 + .7 + r() * max(.1, d - 2), q = r(); if (q < .4) { bx('metal', '#4a4e5a', x, y1 + .2, z, x + 1, y1 + .85, z + .8); cy('rubber', '#101014', x + .5, y1 + .85, z + .4, .28, .05, 14); } else if (q < .6) cy('metal', '#5a4a40', x, y1 + .2, z, .32, .9, 12); else if (q < .8) pipe('metal', '#3c3e4a', [x, y1 + .35, z], [min(x1 - .2, x + 2.5), y1 + .35, z], .09, 8); else { bx('metal', '#33353f', x, y1 + .2, z, x + .5, y1 + .5, z + 1.4); } }
  for (let y = y0 + 1.6; y < y1 - 1.4; y += 1.9) { if (r() < .55) { const z = z0 + .5 + r() * max(.1, d - 1.6); bx('metal', '#50545f', x1, y, z, x1 + .42, y + .55, z + .8); } if (r() < .55) { const x = x0 + .5 + r() * max(.1, w - 1.6); bx('metal', '#50545f', x, y, z1, x + .8, y + .55, z1 + .42); } }
}
// sokak arası bina: batı ve kuzey kenarından içeri basamaklanır
function block(x0, z0, x1, z1, steps, tint, r) { for (const [u, y0, y1, k] of steps) if (x1 - x0 - u > 1 && z1 - z0 - u > 1) { tower(x0 + u, z0 + u, x1, z1, y0, y1, tint, r, k || 1); collide(x0 + u, z0 + u, x1, z1, y1); const c = [PINK, CYAN, VIO, AMB][floor(r() * 4)]; neon(c, x0 + u - .1, y1 + .02, z0 + u, x0 + u - .06, y1 + .08, z1, 1.6); neon(c, x0 + u, y1 + .02, z0 + u - .1, x1, y1 + .08, z0 + u - .06, 1.6); for (let z = z0 + u + 2; z < z1; z += 5) lamp(x0 + u + .8, y1 + 1.4, z, c, 5, 6); for (let x = x0 + u + 3; x < x1; x += 5) lamp(x, y1 + 1.4, z0 + u + .8, c, 5, 6); } }
// dükkân önü: ışıklı vitrin, kepenk, tente ve tabela
function shop(ax, u, w, at, col, name, r, o = {}) {
  const X = ax === 'x', P = (m, c, u0, y0, d0, u1, y1, d1, k) => X ? bx(m, c, at + d0, y0, u + u0, at + d1, y1, u + u1, k) : bx(m, c, u + u0, y0, at + d0, u + u1, y1, at + d1, k), Q = (a, d) => X ? [at + d, u + a] : [u + a, at + d];
  P('paint', '#3a3c48', 0, 0, 0, w, 3.6, .25); P('metal', '#565a68', -.12, 0, 0, .12, 3.7, .5); P('metal', '#565a68', w - .12, 0, 0, w + .12, 3.7, .5); const [sx, sz] = Q(w * .5, .26);
  if (o.shut) { for (let i = 0; i < 9; i++) P('metal', '#6a6660', .4, .1 + i * .28, .25, w - .4, .34 + i * .28, .32 + (i % 2) * .03, .8); }
  else screen_((q, W, H) => { const g = q.createLinearGradient(0, 0, 0, H); g.addColorStop(0, col); g.addColorStop(1, '#0a0508'); q.fillStyle = '#0c0709'; q.fillRect(0, 0, W, H); q.globalAlpha = .55; q.fillStyle = g; q.fillRect(0, 0, W, H); q.globalAlpha = 1; for (let s = 0; s < 3; s++) { q.fillStyle = '#080406'; q.fillRect(0, H * (.32 + s * .24), W, H * .02); for (let i = 0; i < 16; i++) if (r() < .8) { q.fillStyle = pick(['#ffe0b0', col, '#ff8a5a', '#a8e8ff', '#1a0c10']); const h = H * (.05 + r() * .13); q.fillRect(W * (i / 16 + .01), H * (.32 + s * .24) - h, W * .04, h); } } for (let i = 0; i < 2; i++) { const X = W * (.2 + r() * .6); q.fillStyle = '#050304'; q.beginPath(); q.arc(X, H * .42, H * .07, 0, 7); q.fill(); q.fillRect(X - H * .1, H * .49, H * .2, H * .6); } }, sx, 1.45, sz, w - 1, 2.3, ax, col, 1.5, 0);
  P('seat', col, .1, 2.85, .3, w - .1, 2.95, 1.25, .5); for (let i = 0; i < round(w / .5); i += 2) P('seat', '#d8d0c4', .1 + i * .5, 2.86, .3, min(w - .1, .6 + i * .5), 2.96, 1.26, .8); P('neon', col, .1, 2.78, 1.2, w - .1, 2.84, 1.26, 2.6);
  for (let i = 0; i < max(1, round(w / 3)); i++) { const [a, b] = Q((i + .5) / max(1, round(w / 3)) * w, 1.7); lamp(a, 1.9, b, col, 8, 8); } const [nx, nz] = Q(w * .5, .4); if (name) sign(name, col, nx, 4.15, nz, min(w * .95, name.length * .62 + .8), .95, ax, { light: 0, k: 2.5 });
}
// dikey tabela: duvardan sokağa çıkar, iki yüzü de okunur
function blade(x, y, z, txt, col, h, ax) { const L = txt.split(''), w = h / L.length * .95, X = ax === 'x'; sign(L, col, X ? x + w / 2 + .3 : x, y, X ? z : z + w / 2 + .3, w, h, X ? 'z' : 'x', { fill: 1, light: 10, k: 2.1, fs: .92, ly: -h * .3 }); }
// pazar tezgâhı: alçak siper
function stall(x0, z0, x1, z1, col, r, roof) {
  bx('paint', '#4a3a30', x0, 0, z0, x1, .82, z1); bx('metal', '#7a6a58', x0 - .05, .82, z0 - .05, x1 + .05, .9, z1 + .05); neon(col, x1, .7, z0 + .1, x1 + .03, .75, z1 - .1, 2.6); neon(col, x0 + .1, .7, z1, x1 - .1, .75, z1 + .03, 2.6);
  const w = x1 - x0, d = z1 - z0; for (let i = 0; i < w * d * 5; i++) { const x = x0 + .15 + r() * (w - .3), z = z0 + .15 + r() * (d - .3), q = r(); if (q < .5) put('paint', RB1(.22, .14 + r() * .1, .22, .04), pick(['#c8402a', '#d89a30', '#4a9a5a', '#c8c0b0', '#3a7a9a', '#a83a7a']), x, 1, z, 0, r() * 3); else put('paint', new THREE.SphereGeometry(.08 + r() * .05, 8, 6), pick(['#e05a2a', '#d8c040', '#7ab04a', '#b83a5a']), x, .98, z); }
  if (roof) { for (const [a, b] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) cy('metal', '#3a3c46', a, 0, b, .04, 2.5, 6); const n = max(2, round((w > d ? w : d) / .5)); for (let i = 0; i < n; i++) if (w > d) put('seat', B1, i % 2 ? col : '#d0c8bc', x0 + (i + .5) * w / n, 2.5, (z0 + z1) / 2, .12, 0, 0, w / n, .05, d + .7, i % 2 ? .6 : .7); else put('seat', B1, i % 2 ? col : '#d0c8bc', (x0 + x1) / 2, 2.5, z0 + (i + .5) * d / n, 0, 0, -.12, w + .7, .05, d / n, i % 2 ? .6 : .7); }
  lamp((x0 + x1) / 2 + .4, 1.9, (z0 + z1) / 2 + .4, col, 6, 7); put('neon', new THREE.SphereGeometry(.09, 10, 8), '#ffd8a0', (x0 + x1) / 2, roof ? 2.1 : 1.35, (z0 + z1) / 2, 0, 0, 0, 1, 1, 1, 3); collide(x0 - .05, z0 - .05, x1 + .05, z1 + .05, .95, { low: 1 });
}
// park etmiş hava aracı: alçak siper
function hover(x, z, ry, col, r, y = 0, solid = true) {
  const s = sin(ry), c = cos(ry), g = (m, geo, cl, px, py, pz, k = 1) => put(m, geo, cl, x + px * c + pz * s, y + py, z - px * s + pz * c, 0, ry, 0, 1, 1, 1, k);
  g('paint', RB1(4.3, .5, 1.85, .2), col, 0, .5, 0); g('paint', RB1(2.3, .42, 1.6, .18), col, -.25, .88, 0, .8); g('chrome', RB1(1.9, .34, 1.66, .14), '#0c1620', -.2, .93, 0); g('metal', RB1(4.1, .16, 1.5, .06), '#22242c', 0, .22, 0);
  for (const a of [-1, 1]) { g('metal', RB1(.9, .34, .3, .1), '#3a3d48', 1.35, .4, a * .95); g('metal', RB1(1, .4, .34, .1), '#3a3d48', -1.45, .42, a * .95); g('neon', B1.clone().scale(.05, .07, .5), '#ffe8c0', 2.15, .55, a * .55, 3); g('neon', B1.clone().scale(.05, .07, .6), RED, -2.15, .62, a * .5, 3); g('neon', B1.clone().scale(2.6, .03, .05), CYAN, 0, .16, a * .72, 2.6); }
  lamp(x + 2.9 * c, .5, z - 2.9 * s, '#ffe0b0', 4, 6); lamp(x - 2.7 * c, .5, z + 2.7 * s, RED, 3, 5); if (solid) { const a = (4.3 * abs(c) + 1.9 * abs(s)) / 2, b = (4.3 * abs(s) + 1.9 * abs(c)) / 2; collide(x - a, z - b, x + a, z + b, 1.08, { low: 1 }); }
}
function planter(x0, z0, x1, z1, r, col = VIO) { bx('paint', '#3c3e4a', x0, 0, z0, x1, .7, z1); bx('metal', '#5a5e6c', x0 - .05, .7, z0 - .05, x1 + .05, .78, z1 + .05); neon(col, x0, .1, z1, x1, .15, z1 + .03, 2.6); neon(col, x1, .1, z0, x1 + .03, .15, z1, 2.6); const n = (x1 - x0) * (z1 - z0) * 22; for (let i = 0; i < n; i++) { const a = x0 + .1 + r() * (x1 - x0 - .2), b = z0 + .1 + r() * (z1 - z0 - .2); put('seat', new THREE.ConeGeometry(.035 + r() * .05, .3 + r() * .5, 4), pick(['#1f5a3a', '#1a4a44', '#3a6a30', '#2a5a2a', '#6a2a5a']), a, .95, b, (r() - .5) * .9, r() * 6, (r() - .5) * .9); } lamp((x0 + x1) / 2, 1.5, z1 + .7, col, 5, 6); collide(x0 - .05, z0 - .05, x1 + .05, z1 + .05, 1, { low: 1 }); }
function lantern(p, q, n, col) { const pts = []; for (let i = 0; i <= n; i++) { const t = i / n; pts.push([lerp(p[0], q[0], t), lerp(p[1], q[1], t) - sin(t * PI) * .7, lerp(p[2], q[2], t)]); } cable(pts, .015, '#111'); for (let i = 1; i < n; i++) { const v = pts[i]; put('neon', new THREE.SphereGeometry(.15, 10, 8), i % 2 ? col : AMB, v[0], v[1] - .2, v[2], 0, 0, 0, 1, 1.25, 1, 1.7); if (i % 2) lamp(v[0], v[1] - .3, v[2], col, 4, 6); } }

function buildCity() {
  const r = seeded(4242), T1 = '#3a3f55', T2 = '#4a3a50', T3 = '#2f4654';
  for (const [x0, z0, x1, z1, k] of FLOORS) { const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-PI / 2), club = x0 === 60; put(k, g, club ? '#6a5a80' : k === 'tile' ? '#80879a' : k === 'street' ? '#b4bccc' : '#70687a', (x0 + x1) / 2, 0, (z0 + z1) / 2); bx('metal', '#22222c', x0, -.6, z0, x1, -.03, z1); }
  // kaldırım bordürleri
  for (const z of [9.4, 17]) { bx('metal', '#8a90a0', 2, 0, z - .1, 56, .05, z + .1); } for (let x = 4; x < 55; x += 4) bx('neon', '#c8b070', x, .008, 13.1, x + 1.8, .014, 13.25, .5);
  for (const x of [8.9, 30.2, 40.4]) for (let i = 0; i < 7; i++) bx('neon', '#a8b0c0', x + i * .95, .008, 9.9, x + i * .95 + .5, .013, 16.6, .32);

  /* arka cepheler: batı ve kuzey sınırı, boy serbest */
  const N = (x0, x1, H, t) => { tower(x0, -4, x1, 5.6, 3.7, H, t, r); }, tint = [T1, T2, T3];
  for (const [i, x0, x1, H] of [[0, 1, 9, 13], [1, 9, 18, 9.5], [2, 18, 28, 15], [0, 28, 39, 10], [1, 39, 48, 14], [2, 48, 56, 9]]) N(x0, x1 - .15, H, tint[i]); bx('metal', '#22232c', 1, 0, 4.8, 56, 3.8, 5.6); collide(1, 4, 56, 5.9, 9);
  const names = [[2.4, 5, PINK, 'KUMARHANE'], [8, 4.6, CYAN, 'NEON BAR'], [13.2, 5, AMB, 'ŞEHRİYE'], [18.6, 3.6, RED, null], [26.4, 5.2, VIO, 'SİBERTEK'], [32.2, 4.4, LIME, 'ECZANE'], [37.2, 4.6, PINK, 'KARAOKE'], [46.6, 4.4, CYAN, 'OTEL'], [51.4, 4.2, AMB, 'REHİNCİ']]; for (const [x, w, c, n] of names) shop('z', x, w, 5.6, c, n, r, { shut: !n });
  door(24.2, 5.6, 'z', '#5a4a6a', PINK); door(44, 5.6, 'z', '#5a4a6a', PINK);
  sign('AŞAĞI ÇARŞI', PINK, 23, 7.1, 5.8, 12, 2, 'z', { light: 34, r: 13, ly: -3, k: 3 }); sign('SİBERTEK', CYAN, 34.5, 6.4, 5.8, 7, 1.3, 'z', { light: 16, ly: -2.5 }); sign(['24', 'SAAT'], AMB, 6, 6.6, 5.8, 3.4, 2.4, 'z', { light: 12, ly: -2.5 }); sign('NOVA', VIO, 47.4, 7.2, 5.8, 6, 1.9, 'z', { light: 18, ly: -3 });
  blade(12.9, 7, 5.6, 'BAR', CYAN, 3.4, 'z'); blade(37, 7, 5.6, 'OTEL', RED, 4.4, 'z'); blade(51, 6.6, 5.6, 'ŞANS', AMB, 3.8, 'z');
  // batı: çarşı sokağının ve meydanın arkası
  tower(0, 6, 1.7, 20, 0, 11, T2, r); collide(0, 5, 2.2, 20, 9); for (const [z, w, c, n] of [[7, 4.4, RED, 'DÖVME'], [14.6, 4.6, CYAN, 'NEFES']]) shop('x', z, w, 1.7, c, n, r);
  tower(-2, 20, 7.6, 34, 3.7, 12, T3, r); tower(-2, 34, 7.6, 48, 3.7, 8.6, T1, r); bx('metal', '#22232c', 2, 0, 20, 7.6, 3.8, 48); collide(1, 19.9, 7.9, 48, 8);
  for (const [z, w, c, n] of [[21, 4.4, AMB, 'BALIKÇI'], [26, 4.6, PINK, 'MASAJ'], [31.2, 4, CYAN, 'TAMİR'], [35.8, 3.4, RED, null], [39.8, 4, LIME, 'BAHARAT']]) shop('x', z, w, 7.6, c, n, r, { shut: !n }); blade(7.6, 6.8, 30.6, 'ÇARŞI', PINK, 5, 'x'); blade(7.6, 5.8, 39.2, 'HAMAM', CYAN, 4.4, 'x'); sign('GECE PAZARI', AMB, 7.8, 6.1, 24.5, 6.6, 1.2, 'x', { light: 16, ly: -2 });
  tower(-3, 48, 1.7, 65, 3.7, 10, T2, r); bx('metal', '#22232c', 0, 0, 48, 1.7, 3.8, 65); collide(0, 47.9, 2.2, 64, 8); shop('x', 49, 5, 1.7, VIO, 'HIZLI KREDİ', r); door(1.7, 60, 'x', '#4a5a6a', CYAN); sign('TERMİNAL 7', CYAN, 2, 4.4, 60, 5.4, 1, 'x', { light: 12, ly: -1.6 });
  // meydanın kuzey duvarı (çarşı girişinin solu)
  shop('z', 2.4, 5, 47.9, AMB, 'ÇAYEVİ', r);

  /* sokak arası binalar */
  const S = [[1.5, 0, 2.7, .9], [3, 2.7, 5.4], [5, 5.4, 9]]; block(16, 20, 30, 44, S, T1, r); block(16, 44, 24, 48, [[1.6, 0, 2.6]], T2, r); block(38, 20, 56, 44, [...S, [8, 9, 13]], T3, r); bx('metal', '#22222c', 16, -.6, 20, 30, -.03, 48); bx('metal', '#22222c', 38, -.6, 20, 56, -.03, 44); bx('paint', '#3a3c48', 16, 0, 20, 30, .06, 48); bx('paint', '#3a3c48', 38, 0, 20, 56, .06, 44);
  // binaların kameraya bakan yüzleri: dükkânlar ve tabelalar
  for (const [z, w, c, n] of [[24, 4.6, PINK, 'PLAKÇI'], [29.4, 4.4, AMB, 'DÜRÜM'], [34.6, 4, CYAN, null], [39.2, 4, VIO, 'FAL']]) shop('x', z, w, 30, c, n, r, { shut: !n }); collide(29.9, 21.5, 30.5, 44, 3); blade(30, 6.6, 28.6, 'NOODLE', AMB, 5, 'x'); blade(30, 6.4, 38.6, 'BAR', PINK, 3, 'x');
  for (const [x, w, c, n] of [[24.6, 4.8, RED, 'KASAP']]) shop('z', x, w, 44, c, n, r); for (const [x, w, c, n] of [[39.8, 5.6, CYAN, 'GARAJ']]) shop('z', x, w, 44, c, n, r); sign('ARKA AVLU', RED, 42, 6.6, 44.2, 6, 1.2, 'z', { light: 14, ly: -2.6 }); sign('ORYON', PINK, 56.3, 7, 34, 9, 2.4, 'x', { light: 0, k: 2.6 }); collide(23.9, 43.5, 30, 44.5, 3); collide(38, 43.5, 46, 44.5, 3);
  sign('KAPSÜL', CYAN, 20, 1.8, 48.1, 3.6, .9, 'z', { light: 10, ly: 0 }); neon(PINK, 17.6, 2.5, 48, 24, 2.56, 48.06, 3); lamp(20, 2, 49.4, PINK, 9, 8);
  // avlunun batı duvarı: alçak
  bx('paint', '#4a4450', 22.6, 0, 48, 23.9, 1.5, 62); bx('metal', '#5a5666', 22.5, 1.5, 48, 24, 1.62, 62); collide(22.4, 48, 24.1, 62, 1.6); neon(RED, 23.9, 1.2, 48.4, 23.95, 1.27, 61.6, 2.8); for (const z of [50, 54, 58]) lamp(24.9, 1.2, z, RED, 5, 6);

  /* kenarlar: korkuluk ve alttaki kirişler */
  skirt('z', 2, 22, 64, 71, '#33303e'); skirt('x', 48, 64, 22, 72, '#33303e'); railing(2, 64, 22, 64); railing(22, 48.2, 22, 64); skirt('z', 24, 46, 62, 73, '#33303e'); skirt('x', 44, 62, 46, 74, '#33303e'); railing(24, 62, 46, 62); railing(46, 44.4, 46, 62); skirt('z', 60, 78, 30, 75, '#33303e'); skirt('x', 2, 30, 78, 76, '#33303e'); railing(60, 30, 78, 30); railing(78, 2, 78, 30); skirt('z', 56, 60, 17, 77, '#33303e');

  /* iniş meydanı */
  stencil('AŞAĞI ÇARŞI', 11, 57, 9, 1.8, '#c9ccd8'); stencil('▲', 12, 50.4, 1.8, 1.8, '#d9b24a'); stencil('TAKSİ', 18.4, 62.4, 3.4, 1.2, '#d9b24a'); hover(18.2, 60.2, .12, '#c89a20', r); hover(17.6, 52.6, 1.3, '#4a5a7a', r); planter(7, 53.4, 10.4, 54.8, r); planter(13, 53.4, 15.4, 54.8, r); station(5.2, 52.6); lampPost(12.2, 61.6, CYAN, 22); lampPost(20.8, 56.6, PINK, 20); vending(6.6, 48.1, PINK, 'ŞANS'); bin(8.6, 58.4); crate(9.4, 61.4, 2, 1, 1.1, '#5a4a6a');
  /* gece pazarı */
  const mk = (x0, z0, x1, z1, c, rf) => stall(x0, z0, x1, z1, c, r, rf); mk(8.7, 44.6, 10, 47, AMB, 1); mk(8.7, 32.6, 10, 35.4, PINK, 1); mk(8.7, 21.6, 10, 24.6, CYAN, 1); mk(12, 39.4, 14.2, 40.7, RED); mk(10.6, 36.4, 12.4, 37.6, AMB); mk(12.4, 28.6, 14.4, 29.8, PINK); mk(10.8, 25.6, 12.6, 26.7, LIME);
  for (const [a, b, c] of [[42.4, 45, PINK], [35.8, 38.6, CYAN], [30.6, 33.4, AMB], [24.6, 27.4, VIO]]) mk(15.2, a, 16.3, b, c); for (const z of [23, 34.4, 40.6]) bin(15.5, z); for (const [z, c] of [[45.6, PINK], [38, AMB], [30, CYAN], [23.4, PINK]]) lantern([7.9, 4.6, z], [18.8, 4.4, z + 1.4], 9, c); barrel(14.8, 35); barrel(10.4, 30.6); crate(13.8, 45.8, 1.2, 1, 1.2, '#6a4a3a', .3); crate(11, 42.2, 1.6, 1, 1, '#4a5a6a');
  /* bulvar */
  hover(20, 11.6, .06, '#8a2a3a', r); hover(27.6, 15.4, PI + .05, '#3a5a7a', r); hover(38.6, 11.4, .1, '#5a5a62', r); hover(46.8, 15.2, PI - .08, '#b8862a', r); hover(8, 11.4, .02, '#2a4a4a', r); planter(12.2, 17.6, 15.4, 18.8, r, CYAN); planter(22, 18, 26.4, 19.2, r, PINK); planter(41.4, 18, 46.6, 19.2, r, CYAN); planter(33, 12.4, 35, 13.8, r, AMB); planter(50.6, 11.4, 52, 13.6, r); station(5, 18.6);
  for (const [x, c] of [[4, PINK], [16.6, CYAN], [29.4, PINK], [41.2, CYAN], [53.4, PINK]]) lampPost(x, 9, c, 24); for (const [x, c] of [[19, CYAN], [40, PINK], [54, CYAN]]) lampPost(x, 17.4, c, 18); barrel(24, 12.6); barrel(42.8, 13.4); barrel(17.4, 15.8); barrel(49, 9.4); mk(19.2, 7, 21.6, 8.2, RED); mk(39.4, 7.2, 42, 8.4, AMB); crate(30.6, 8, 1.5, 1, 1.1, '#5a4a6a'); crate(36.2, 17.6, 2.2, 1, 1, '#4a5a6a'); bin(26, 7); bin(37.6, 7); adPanel(48.4, 18.6, PINK, 'SİBERTEK'); adPanel(10.6, 7.2, CYAN, 'NEFES');
  stencil('DUR', 53, 13, 3, 1.6, '#c9ccd8', PI / 2); stencil('◄', 33.8, 18.6, 1.5, 1.5, '#d9b24a', PI / 2);
  /* yan sokak */
  mk(35.8, 24, 37.6, 25.4, AMB); mk(31, 30, 33, 31.2, PINK); crate(35.6, 32.4, 2, 1, 1.2, '#5a3a3a'); crate(32.4, 38.6, 1.4, 1, 1.4, '#3a5a66', .2); hover(36.2, 37.6, 1.5, '#4a3a5a', r); barrel(31.4, 34.6); barrel(37.2, 28.6); bin(37.4, 41.6); lantern([30.4, 4.6, 27], [40.8, 4.4, 28], 9, PINK); lantern([30.4, 4.6, 36.4], [40.8, 4.4, 37.4], 9, AMB); for (const z of [23, 33, 41]) lamp(34, 3.6, z, '#a8b8ff', 10, 9);
  /* arka avlu */
  station(35.2, 45.6); crate(28.4, 50.4, 2.6, 1, 1.2, '#7a3a2a'); crate(33.6, 53, 1.2, 1, 2.6, '#4a5a66'); crate(38.8, 49.4, 2.4, 1, 1.2, '#7a6a3a'); crate(43.6, 52.6, 1.8, 1, 1.8, '#5a3a4a'); crate(40, 56.8, 2.6, 1, 1.2, '#3a5a66'); crate(29.6, 57.4, 1.2, 1, 2.4, '#7a3a2a'); crate(25.6, 47, 1.8, 2, 1.8, '#5a4a40'); crate(35.4, 59.2, 2.4, 1, 1.1, '#6a5a3a'); hover(42.8, 60, .1, '#7a2a2a', r); barrel(31.4, 55); barrel(37, 52.4); barrel(42, 55); barrel(27, 53.6); lampPost(25.4, 60.4, RED, 22); lampPost(45, 47.2, AMB, 22); lampPost(36.4, 56, AMB, 20); stencil('İZİNSİZ GİREN VURULUR', 34, 49.6, 9, 1.3, '#a83a2a'); for (const [x, z, c] of [[28, 47.8, RED], [41, 48, CYAN], [32, 60, AMB]]) lamp(x, 3.4, z, c, 11, 9);
  /* geçit */
  bx('metal', '#4a4c5c', 56, 0, 4, 60, 2.6, 9, .8); bx('metal', '#4a4c5c', 56, 0, 17, 60, 1.2, 18.4, .8); collide(55.6, 4, 60, 9, 2.6); collide(56, 17, 60, 18.4, 1.2); for (const z of [8.8, 17.2]) { bx('metal', '#7a7e90', 57, 0, z - .3, 59, 2.9, z + .3); neon(PINK, 59, .3, z - .05, 59.05, 2.6, z + .05, 3); lamp(60.4, 1.6, z, PINK, 8, 7); lamp(55, 1.6, z, RED, 7, 7); } gate(58, 9, 17, '#6a6a80');

  /* Kulüp Nova terası */
  tower(60, -5, 78, 1.6, 3.7, 12, T2, r); bx('metal', '#22232c', 60, 0, .6, 78, 3.8, 1.6); collide(59, 0, 78, 2, 8); shop('z', 60.6, 4.4, 1.6, VIO, null, r); door(67, 1.6, 'z', '#5a3a6a', PINK); shop('z', 70, 6.6, 1.6, PINK, null, r); sign('KULÜP NOVA', PINK, 69, 6, 1.9, 13, 2.1, 'z', { light: 36, r: 13, ly: -2.4, k: 3.2 }); sign('ARANAN: BARON', RED, 73.4, 4.1, 1.9, 6, .8, 'z', { light: 0 });
  bx('paint', '#3a3448', 60, 0, 17.6, 60.9, 1.15, 30); neon(VIO, 60.9, 1, 18, 60.95, 1.06, 29.6, 3); collide(59.4, 17.6, 61, 30, 1.15); for (const z of [20, 25]) lamp(61.8, 1.2, z, VIO, 6, 7);
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { const x = 66 + i * 1.5, z = 11.4 + j * 1.5, c = [PINK, CYAN, VIO][(i + j * 2) % 3]; bx('neon', c, x + .06, .006, z + .06, x + 1.44, .014, z + 1.44, .16 + h3(i, j, 2) * .2); } for (const [x, z, c] of [[68, 13.4, PINK], [73, 13.4, CYAN], [68, 18.4, CYAN], [73, 18.4, PINK]]) lamp(x, 1, z, c, 7, 8);
  mk(62.4, 4.4, 65, 5.6, VIO); mk(71, 5, 74.4, 6.2, PINK); planter(63, 21.6, 66, 22.8, r, PINK); planter(72.4, 22.6, 75.6, 23.8, r, CYAN); crate(63.6, 12.4, 1.2, 1, 2.2, '#4a3a5a'); crate(76, 13.6, 1.2, 1, 2.4, '#4a3a5a'); crate(69.6, 25.8, 2.4, 1, 1.2, '#4a3a5a'); for (const [x, z] of [[62.6, 27.6], [76.4, 27.6]]) lampPost(x, z, PINK, 24); for (const [x, z, c] of [[64, 8, '#b8a8ff'], [74.6, 9, '#b8a8ff'], [70, 21, '#b8a8ff'], [63, 17, PINK]]) lamp(x, 4.4, z, c, 17, 11); barrel(66.2, 9); barrel(75.6, 19.4); barrel(63.4, 25.4); for (const x of [61.4, 77]) { bx('rubber', '#0e0e14', x - .5, 0, 3, x + .5, 2.2, 3.9); neon(VIO, x - .4, .3, 3.9, x + .4, .36, 3.93, 3); collide(x < 70 ? 59.9 : x - .5, 1.9, x < 70 ? x + .5 : 78.1, 3.9, 2.2); }

  /* ortalık: çöp, bavul, ızgara, buhar */
  for (let i = 0; i < 210; i++) { const f = FLOORS[floor(r() * FLOORS.length)]; put('paint', B1, pick(['#8a857a', '#6a2a30', '#4a5a60', '#a89a7a', '#3a6a7a']), f[0] + .5 + r() * (f[2] - f[0] - 1), .012, f[1] + .5 + r() * (f[3] - f[1] - 1), 0, r() * 6, 0, .08 + r() * .2, .012, .06 + r() * .16); }
  for (const [x, z, w, d, c] of [[12, 32, 1.4, 2.6, RED], [31.6, 14.8, 1.4, 2.4, CYAN], [14.6, 11, 1.4, 2.4, PINK], [45, 10.4, 2.4, 1.2, AMB], [34, 28, 1.2, 2.6, CYAN], [11.4, 50.6, 2.6, 1.2, CYAN], [31, 48.6, 2.6, 1.2, RED], [70, 9, 3, 1.2, VIO]]) { grate(x, z, w, d, c); VENTS.push([x, z]); }
  for (const p of [[[17, .04, 9.8], [21, .04, 9.2], [26, .04, 10.2], [31, .04, 9.6]], [[33, .04, 21], [34.6, .04, 26], [33.4, .04, 31], [35, .04, 36]], [[26, .04, 49], [31, .04, 51.4], [36, .04, 50.6], [41, .04, 53]]]) cable(p, .045);
  for (const [x, z] of [[8, 14.6], [22, 14], [33, 10], [44, 11.6], [53, 15.6]]) lamp(x, 5, z, '#8aa0ff', 15, 12); for (const z of [22, 29, 36, 43]) lamp(12.6, 4.2, z, '#ffb080', 8, 9); for (const [x, z] of [[7, 57], [14, 58], [17, 49.6]]) lamp(x, 4.6, z, '#8aa0ff', 13, 11);
  buildFish(); buildCiv(); buildTaxi();
}

/* ---- bulvarın üstünde yüzen hologram balıklar ---- */
function buildFish() {
  const mk = (col, s, cx, cz, rx, rz, y, v, ph) => { const body = new THREE.SphereGeometry(1, 28, 14).scale(1.7, .55, .42), tail = new THREE.PlaneGeometry(1.3, 1.1, 8, 1).translate(-2.1, 0, 0), fin = new THREE.PlaneGeometry(1.1, .6, 4, 1).rotateX(PI / 2.6), g = mergeGeometries([body, tail, fin.clone().translate(.3, -.15, .6), fin.clone().rotateX(PI - 2 * PI / 2.6).translate(.3, -.15, -.6)]);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, c: { value: new THREE.Color(col) }, ph: { value: ph } }, vertexShader: 'varying vec3 p, n, w; uniform float uTime, ph; void main(){ p = position; vec3 q = position; float k = smoothstep(1.2, -2.6, q.x); q.z += sin(q.x * 1.6 + uTime * 4. + ph) * .38 * k; n = normalize((modelMatrix * vec4(normal, 0.)).xyz); vec4 a = modelMatrix * vec4(q, 1.); w = a.xyz; gl_Position = projectionMatrix * viewMatrix * a; }',
      fragmentShader: 'varying vec3 p, n, w; uniform vec3 c; uniform float uTime, ph; void main(){ vec3 v = normalize(cameraPosition - w); float f = pow(1. - abs(dot(v, normalize(n))), 1.6), s = .55 + .45 * sin(w.y * 42. - uTime * 6.), sc = smoothstep(.2, .9, sin(p.x * 11.) * sin(p.y * 13. + floor(p.x * 3.5) * 1.6)); float fl = .85 + .15 * sin(uTime * 23. + ph) * step(.92, fract(uTime * .31 + ph)); gl_FragColor = vec4(c * (f * 1.5 + .1 + sc * .3) * s * fl, 1.); }' })); m.scale.setScalar(s); m.frustumCulled = false; level.add(m); fish.push({ m, cx, cz, rx, rz, y, v, ph }); };
  mk('#ff4a9a', 1.35, 26, 9, 9, 1.6, 5.4, .16, 0); mk('#30c8ff', 1.1, 28, 9.4, 10, 1.8, 6.4, .16, 3.3); mk('#ff9a30', .9, 70, 8, 5, 2, 6, .25, 1);
}
/* ---- şemsiyeli şehir halkı: çatışma çıkınca kaçar, siner ---- */
function buildCiv() {
  const C = (g, c) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); const n = g.attributes.position.count, a = new Float32Array(n * 3), k = new THREE.Color(c); for (let i = 0; i < n; i++) a.set([k.r, k.g, k.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const body = mergeGeometries([C(new THREE.CylinderGeometry(.17, .27, .95, 10).translate(0, .95, 0), '#fff'), C(new THREE.SphereGeometry(.2, 10, 8).scale(1.15, .6, .8).translate(0, 1.4, 0), '#fff'), C(new THREE.SphereGeometry(.125, 10, 8).translate(0, 1.62, .02), '#c89878'), C(new THREE.SphereGeometry(.135, 10, 8).scale(1, .8, 1).translate(0, 1.67, -.03), '#2a2024'), C(new THREE.BoxGeometry(.11, .5, .13).translate(-.09, .25, 0), '#30303a'), C(new THREE.BoxGeometry(.11, .5, .13).translate(.09, .25, 0), '#30303a')]);
  const L = [[4, 7.6, 18, 7.6], [28, 8.8, 54, 8.8], [3.5, 18, 11, 18.6], [28, 18.6, 40, 18.4], [11, 22, 11.4, 25], [14.8, 21, 14.6, 45], [11, 28, 11.2, 35], [34, 22, 34.2, 42], [4, 56, 14, 56.2], [6, 50, 15, 50.4], [62, 9.6, 65, 20]], r = seeded(55), cols = ['#5a6a8a', '#7a4a5a', '#3a5a5a', '#8a7a5a', '#4a4058', '#6a3a30', '#2e3a4a'];
  L.forEach((l, i) => { for (let k = 0; k < (i < 2 || i === 5 ? 4 : 2); k++) CIV.a.push({ l, u: r(), d: r() < .5 ? 1 : -1, v: .7 + r() * .6, o: (r() - .5) * .9, col: cols[floor(r() * cols.length)], um: r() < .55 ? [PINK, CYAN, AMB, VIO][floor(r() * 4)] : null, low: 0, fear: 0, a: 0, ph: r() * 6 }); });
  CIV.im = new THREE.InstancedMesh(body, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7 }), CIV.a.length); CIV.im.castShadow = true; const cone = new THREE.ConeGeometry(.62, .26, 10, 1, true).translate(0, 2.12, 0), rim = new THREE.TorusGeometry(.61, .018, 5, 20).rotateX(PI / 2).translate(0, 2, 0);
  CIV.um = [new THREE.InstancedMesh(cone, new THREE.MeshStandardMaterial({ transparent: true, opacity: .55, side: THREE.DoubleSide, roughness: .15, metalness: .2 }), CIV.a.length), new THREE.InstancedMesh(rim, new THREE.MeshBasicMaterial(), CIV.a.length)]; for (const m of [CIV.im, ...CIV.um]) { m.frustumCulled = false; level.add(m); } CIV.a.forEach((c, i) => { CIV.im.setColorAt(i, new THREE.Color(c.col)); for (const [k, m] of CIV.um.entries()) m.setColorAt(i, new THREE.Color(c.um || '#000').multiplyScalar(k ? 2.4 : 1)); });
}
function buildTaxi() { const at = new Map(BIN); BIN.clear(); const L0 = LM.L.length; hover(0, 0, 0, '#e0a820', null, 0, false); LM.L.length = L0; taxi = new THREE.Group(); for (const [k, gs] of BIN) { const m = new THREE.Mesh(mergeGeometries(gs), LMAT[k.split('|')[0]]); m.castShadow = !k.startsWith('neon'); taxi.add(m); } BIN.clear(); for (const [k, v] of at) BIN.set(k, v); taxi.visible = false; taxi.userData.t = 0; level.add(taxi); }

/* ---- yağmur: kamerayı izleyen sonsuz bir kutu ---- */
function buildRain() { const n = 1500, p = new Float32Array(n * 6), e = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const a = random(), b = random(), c = random(); p.set([a, b, c, a, b, c], i * 6); e[i * 2 + 1] = 1; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('e', new THREE.BufferAttribute(e, 1));
  rainM = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...U, o: { value: V() } }, vertexShader: 'attribute float e; varying float a; varying vec3 w; uniform vec3 o; uniform float uTime; void main(){ vec3 s = vec3(30., 15., 30.), p = position * s; p.y -= uTime * (15. + position.x * 6.); p.x -= uTime * 1.6; p = mod(p - o, s) + o; p.y += e * .55; p.x += e * .06; w = p; a = e; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }', fragmentShader: 'varying float a; varying vec3 w; uniform sampler2D uLA; uniform vec4 uOrg; void main(){ vec3 l = texture2D(uLA, (w.xz - uOrg.xy) * uOrg.zw).rgb; gl_FragColor = vec4((vec3(.09,.11,.16) + min(l, vec3(3.)) * .1) * (.3 + .7 * a), 1.); }' })); rainM.frustumCulled = false; rainM.renderOrder = 6; scene.add(rainM); MIR_.hide.push(rainM); }

function cityAmb(t, dt) {
  for (const f of fish) { const a = t * f.v + f.ph; f.m.position.set(f.cx + cos(a) * f.rx, f.y + sin(t * .7 + f.ph) * .3, f.cz + sin(a) * f.rz); f.m.rotation.y = atan2(-cos(a) * f.rz, -sin(a) * f.rx); }
  for (const [x, z] of VENTS) if (dt && random() < dt * 5 && hypot(x - CAM.x, z - CAM.z) < 20) part(x + rnd(-.4, .4), .2, z + rnd(-.4, .4), rnd(-.2, .2), rnd(.7, 1.4), rnd(-.2, .2), rnd(1.2, 2.2), colr('#5a5470', .55), rnd(.5, 1), -.1, 2);
  let i = 0; for (const c of CIV.a) { const [x0, z0, x1, z1] = c.l, L = hypot(x1 - x0, z1 - z0), nx = (x1 - x0) / L, nz = (z1 - z0) / L, x = lerp(x0, x1, c.u) - nz * c.o, z = lerp(z0, z1, c.u) + nx * c.o, near = P && state === 'play' && heat > .15 && hypot(x - P.x, z - P.z) < 15; if (near && c.fear <= 0) c.d = (P.x - x) * nx + (P.z - z) * nz > 0 ? -1 : 1; c.fear = near ? 5 : max(0, c.fear - dt);
    const run = c.fear > 0; let v = run ? 4.4 : c.v; c.u += c.d * v * dt / L; if (c.u > 1 || c.u < 0) { c.u = clamp(c.u, 0, 1); if (run) v = 0; else c.d *= -1; } c.low += ((run && !v ? 1 : 0) - c.low) * min(1, dt * 6); c.a += adiff(atan2(nx * c.d, nz * c.d), c.a) * min(1, dt * 8); c.ph += v * dt * 5;
    _to.position.set(x, abs(sin(c.ph)) * .05 * (v ? 1 : 0), z); _to.rotation.set(run && v ? .22 : .04, c.a, sin(c.ph) * .05); _to.scale.set(1, 1 - c.low * .38, 1); _to.updateMatrix(); CIV.im.setMatrixAt(i, _to.matrix); if (!c.um || run) _to.scale.setScalar(0); _to.updateMatrix(); for (const m of CIV.um) m.setMatrixAt(i, _to.matrix); i++; } for (const m of [CIV.im, ...CIV.um]) m.instanceMatrix.needsUpdate = true;
  if (taxi) { taxi.visible = done; if (done) { taxi.userData.t = min(1, taxi.userData.t + dt * .3); const k = 1 - ease(taxi.userData.t); taxi.position.set(69 + k * 16, .15 + k * 9 + sin(t * 1.7) * .05, 28.4 + k * 3); taxi.rotation.set(0, 0, k * .2); } else taxi.userData.t = 0; }
}

/* ---------- Bölgeler ---------- */
// f: [tür, x, z] ya da kapıdan gelenler için [tür, kapı]. seg: hangi kayıt noktasından sonra. key: temizlenince geçit açılır
const LEVELS = {
  terminal: { n: 'Terminal 7', sub: 'Köprüyü geç, tek tabancanla terminale gir', floors: FL_TERM, build: buildTerminal, tower: [1, .82, .76], aby: [.30, .035, .018], aby2: [.16, .05, 0], clear: [.24, .03, .016], ceil: [.012, .008, .011], rain: 0,
    cps: [[17.5, 57, -PI * .7], [12.5, 26.6, -PI / 2], [47.6, 14, 0]], cpAt: [null, [0, 2, 26, 29], [46.5, 9, 50, 19]], gateCp: 2,
    groups: [{ seg: 0, f: [['runner', 17, 51.6], ['gunner', 12.6, 47.6], ['runner', 7, 48.4]] }, { seg: 1, f: [['gunner', 9, 22.2], ['gunner', 15.6, 23.6], ['runner', 12.4, 17.4]] }, { seg: 1, key: 1, f: [['gunner', 24.5, 11.6], ['gunner', 24.4, 22.6], ['bomber', 31.4, 17.6], ['runner', 21.4, 14.4]] },
      { seg: 1, key: 1, at: [25.5, 2, 50, 28], doors: [0, 1], say: ['Takviye geliyor', 'Kapılara dikkat'], f: [['runner', 0], ['gunner', 1], ['runner', 1], ['gunner', 0], ['runner', 1]] }, { seg: 1, key: 1, f: [['gunner', 43.6, 10], ['gunner', 45.8, 24.4], ['bomber', 46.2, 14.4], ['runner', 41, 12.2]] }, { seg: 2, boss: 1, at: [48, 0, 78, 28], f: [['boss', 71, 12], ['gunner', 64.6, 5.4], ['gunner', 64.6, 18.6]] }],
    items: [['rifle', 12.5, 22.8, 1], ['ammo', 5, 46.9, 0], ['ammo', 29.6, 25.6, 1], ['ammo', 48.6, 23, 1], ['ammo', 57, 21.6, 2, 1], ['ammo', 75.6, 4.4, 2, 1]],
    boss: { n: 'Kapı Bekçisi', sub: 'Çarşıya inen asansörü tutuyor', half: 'Kapı Bekçisi öfkelendi', door: 2, cr: 300, end: ['Kapı Bekçisi indi', 'Asansörle Aşağı Çarşı\'ya in'] }, exit: [61, 1.9, 'carsi'],
    goal(s) { if (done) return ['Asansöre bin', 61, 1.6]; if (gateBox.open || gateBox.lock) return ['Güvenlik salonuna gir', P.x < 54 ? 55 : 68, 14]; if (P.z > 29) return ['Köprüyü geç', 12.5, 27]; const e = keyFoe(); return P.x < 26 && !e ? ['Terminali temizle', 30, 18.4] : ['Terminali temizle', ...(e ? [e.x, e.z] : [32, 18.4])]; } },
  carsi: { n: 'Aşağı Çarşı', sub: 'Aranan: Cam Göz ve Baron', floors: FL_CITY, build: buildCity, amb: cityAmb, tower: [.6, .72, 1.15], aby: [.05, .045, .19], aby2: [.24, .02, .13], clear: [.05, .035, .16], ceil: [.008, .009, .02], rain: 1,
    cps: [[4.6, 60, 0], [12, 19, -PI / 2], [34, 42.6, PI / 2], [54.6, 13, 0]], cpAt: [null, [8, 6, 16, 20.5], [30, 40.5, 38, 48], [52.5, 9, 60, 17]], gateCp: 3,
    groups: [{ seg: 0, f: [['runner', 13.4, 49.6], ['gunner', 14.4, 42], ['runner', 11, 44]] }, { seg: 0, f: [['gunner', 11.6, 32.4], ['runner', 13.4, 31.4], ['bomber', 12.6, 23.6], ['gunner', 13.4, 27.4]] },
      { seg: 1, f: [['gunner', 23.6, 10.2], ['gunner', 22.4, 16.6], ['runner', 27.6, 12.6]] }, { seg: 1, at: [26, 6, 56, 20], doors: [0, 1], say: ['Pusu', 'Kapılardan çıkıyorlar'], f: [['runner', 0], ['gunner', 1], ['runner', 0], ['gunner', 1], ['runner', 1]] }, { seg: 1, f: [['gunner', 49.4, 10.4], ['gunner', 45, 17.4], ['bomber', 53, 14.6]] }, { seg: 1, f: [['runner', 33.6, 27], ['runner', 34.6, 35], ['gunner', 34, 39.4]] },
      { seg: 2, key: 1, f: [['gunner', 38.6, 54.4, 'camgoz'], ['gunner', 28.4, 58.8], ['runner', 32.4, 57], ['bomber', 43.6, 49.6], ['runner', 41, 52]] }, { seg: 3, boss: 1, at: [56, 0, 78, 30], f: [['baron', 71.6, 15], ['gunner', 66, 6.6], ['gunner', 65, 24]] }],
    items: [['shotgun', 12.6, 35, 0], ['ammo', 20.6, 49.4, 0], ['ammo', 9, 27.6, 0], ['ammo', 3.4, 13, 1], ['ammo', 54.8, 7.2, 1], ['ammo', 31.2, 42.6, 1], ['ammo', 44.8, 46, 2], ['ammo', 61.8, 6.6, 3, 1], ['ammo', 76.8, 25.4, 3, 1], ['ammo', 61.8, 15.6, 3, 1]],
    elites: { camgoz: { n: 'Cam Göz', sub: 'Çetenin nişancısı, 400 kredi', hp: 620, cr: 400, scale: 1.28, drop: 'rail' } }, boss: { n: 'Baron', sub: 'Aşağı Çarşı\'nın sahibi, 1000 kredi', half: 'Baron adamlarını çağırdı', door: 3, cr: 1000, end: ['Baron indi', 'Çarşıda gez ya da terastaki taksiye bin'] }, exit: [69, 27.2, null],
    goal(s) { if (done) return ['Taksiye bin', 69, 28]; if (gateBox.open || gateBox.lock) return ['Baron\'u bul', P.x < 60 ? 61.5 : 70, 13]; const e = foes.find(o => o.elite); if (P.x < 17 && P.z > 20) return ['Gece pazarından geç', 12, 18]; return ['Cam Göz\'ü bul', ...(e ? [e.x, e.z] : [34, P.z < 21 ? 22 : 46])]; } },
};
const keyFoe = () => foes.find(e => e.g.key) || null;
let levelId = null;
function clearLevel() {
  const keep = new Set([...Object.values(LMAT), ...Object.values(TEX)]), gone = new Set(); level.traverse(o => { gone.add(o); if (!o.isMesh) return; if (o.geometry !== B1) o.geometry.dispose(); for (const m of [].concat(o.material)) if (!keep.has(m)) { if (m.map && !keep.has(m.map)) m.map.dispose(); m.dispose(); } if (o.isInstancedMesh) o.dispose(); }); level.clear(); MIR_.hide = MIR_.hide.filter(o => !gone.has(o));
  for (const a of [COL, BARREL, DOORS, SPIN, LANES, STATION, VENTS, fish, CIV.a, LM.L]) a.length = 0; taxi = null; traffic = null; gateBox = null;
}
function loadLevel(id) {
  if (levelId === id) return; if (levelId) clearLevel(); levelId = id; LEVEL = LEVELS[id]; FLOORS = LEVEL.floors; levelMats(); for (const [c, k] of [[ABYSS, 'aby'], [ABY2, 'aby2'], [CLEAR, 'clear'], [CEIL, 'ceil']]) c.setRGB(...LEVEL[k]); U.uRain.value = LEVEL.rain;
  LEVEL.build(); buildAbyss(); flush(); gridCols(); rasterH(); buildNav(); buildSpots(); bakeLights(); if (!mist) buildMist(); if (!rainM) buildRain(); rainM.visible = !!LEVEL.rain; if (RAIN) RAIN.gain.value = LEVEL.rain ? .05 : 0; dN = 0; if (dIM) dIM.count = 0;
}
/* ---------- Karakterler: tek parça deri, iskelet ve takılan ekipman ---------- */
// Gövde bir uzaklık alanı (SDF) olarak tarif edilir: kapsül, elipsoid, kutu ve halkalar yumuşakça kaynaşır. Açılışta bu alandan
// "surface nets" ile pürüzsüz bir yüzey çıkarılır; her köşe kendisine en yakın parçaların kemiklerine bağlanır (deri ağırlığı).
// Şapka, kask, çanta, silah gibi sert parçalar doğrudan kemiğe takılır. Her tip bir kez kurulur, sonra yalnız iskelet kopyalanır.

const ARM_A = .7; // A duruşunda kolun dikeyle yaptığı açı
const BR = (() => { const s = sin(ARM_A), c = cos(ARM_A), B = { root: [null, 0, 0, 0], hips: ['root', 0, .95, 0], spine: ['hips', 0, 1.08, -.005], chest: ['spine', 0, 1.25, -.01], neck: ['chest', 0, 1.47, -.015], head: ['neck', 0, 1.575, -.005] };
  for (const [S, x] of [['L', 1], ['R', -1]]) { const sh = [x * .185, 1.425, -.02], el = [sh[0] + x * s * .305, sh[1] - c * .305, -.02], wr = [el[0] + x * s * .272, el[1] - c * .272, -.01];
    B['cla' + S] = ['chest', x * .04, 1.41, -.015]; B['arm' + S] = ['cla' + S, ...sh]; B['fore' + S] = ['arm' + S, ...el]; B['hand' + S] = ['fore' + S, ...wr];
    B['thigh' + S] = ['hips', x * .095, .93, 0]; B['shin' + S] = ['thigh' + S, x * .102, .5, .012]; B['foot' + S] = ['shin' + S, x * .108, .085, -.02]; }
  return B; })();
const BN = Object.keys(BR), BI = Object.fromEntries(BN.map((n, i) => [n, i])), RP = n => [BR[n][1], BR[n][2], BR[n][3]];
// el dinlenme tabanı: parmak yönü a, avuç yönü n, başparmak t (iki elde de öne bakar)
const HAND0 = s => { const x = s === 'L' ? 1 : -1, a = V(x * sin(ARM_A), -cos(ARM_A), 0), n = V(-x * cos(ARM_A), -sin(ARM_A), 0), t = V(0, 0, 1); return { a, n, t, hs: -x }; };

/* ---- uzaklık alanı parçaları ---- */
const C3 = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const bw = b => typeof b === 'function' ? b : Array.isArray(b) ? (p => { const t = clamp((p[1] - b[2]) / (b[3] - b[2]), 0, 1); return [[b[0], 1 - t], [b[1], t]]; }) : (() => [[b, 1]]);
const pcap = (a, b, r0, r1, bone, col, k = .02, x = {}) => ({ t: 0, a, b, r0, r1, bone: bw(bone), col: col && C3(col), k, sz: 1, ...x });
const pell = (c, rad, bone, col, k = .02, x = {}) => ({ t: 1, c, rad, bone: bw(bone), col: col && C3(col), k, ...x });
const pbox = (c, h, rr, bone, col, k = .01, x = {}) => ({ t: 2, c, h, rr, bone: bw(bone), col: col && C3(col), k, ...x });
const ptor = (c, R, r, bone, col, k = .01, x = {}) => ({ t: 3, c, R, r, bone: bw(bone), col: col && C3(col), k, sz: 1, ...x });
function prep(p) { // sınır küresi ve dönük taban
  if (p.t === 0) { p.c = p.a.map((v, i) => (v + p.b[i]) / 2); p.R = Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1], p.b[2] - p.a[2]) / 2 + max(p.r0, p.r1) * max(1, p.sz); p.ba = p.b.map((v, i) => v - p.a[i]); p.bb = p.ba[0] ** 2 + p.ba[1] ** 2 + p.ba[2] ** 2 || 1e-9; }
  else if (p.t === 1) p.R = max(...p.rad); else if (p.t === 2) p.R = Math.hypot(...p.h) + p.rr; else p.R = p.R0 = (p.R + p.r) * max(1, p.sz);
  if (p.bas) p.bas = p.bas.map(v => { const q = V(...v).normalize(); return [q.x, q.y, q.z]; }); return p; }
function pdist(p, x, y, z) {
  if (p.t === 0) { const s = p.sz, ax = p.a[0], ay = p.a[1], az = p.a[2], bx = p.ba[0], by = p.ba[1], bz = p.ba[2], px = x - ax, py = y - ay, pz = z - az; const t = clamp((px * bx + py * by + pz * bz) / p.bb, 0, 1), qx = px - bx * t, qy = py - by * t, qz = (pz - bz * t) / s;
    return (Math.sqrt(qx * qx + qy * qy + qz * qz) - (p.r0 + (p.r1 - p.r0) * t)) * (s < 1 ? s : 1); }
  let qx = x - p.c[0], qy = y - p.c[1], qz = z - p.c[2]; if (p.bas) { const [e, f, g] = p.bas, X = qx * e[0] + qy * e[1] + qz * e[2], Y = qx * f[0] + qy * f[1] + qz * f[2], Z = qx * g[0] + qy * g[1] + qz * g[2]; qx = X; qy = Y; qz = Z; }
  if (p.t === 1) { const [a, b, c] = p.rad, k0 = Math.sqrt((qx / a) ** 2 + (qy / b) ** 2 + (qz / c) ** 2), k1 = Math.sqrt((qx / a / a) ** 2 + (qy / b / b) ** 2 + (qz / c / c) ** 2); return k1 > 1e-9 ? k0 * (k0 - 1) / k1 : -min(a, b, c); }
  if (p.t === 2) { const dx = abs(qx) - p.h[0], dy = abs(qy) - p.h[1], dz = abs(qz) - p.h[2]; return Math.hypot(max(dx, 0), max(dy, 0), max(dz, 0)) + min(max(dx, dy, dz), 0) - p.rr; }
  const l = Math.hypot(qx, qz / p.sz) - p.R; return Math.hypot(l, qy) - p.r; }
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * .25; };
// parçalar kaba bir ızgaraya dağıtılır: her örnek yalnız kendi hücresine yakın parçaları dener
function sdfField(adds, subs, mn, mx, M = .2) { const cs = .08, gx = ceil((mx[0] - mn[0]) / cs) + 1, gy = ceil((mx[1] - mn[1]) / cs) + 1, gz = ceil((mx[2] - mn[2]) / cs) + 1, hd = cs * .87, LA = [], LS = [];
  for (let k = 0; k < gz; k++) for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++) { const x = mn[0] + (i + .5) * cs, y = mn[1] + (j + .5) * cs, z = mn[2] + (k + .5) * cs, near = p => Math.hypot(x - p.c[0], y - p.c[1], z - p.c[2]) - p.R - hd <= M;
    LA.push(adds.filter(near)); LS.push(subs.filter(p => Math.hypot(x - p.c[0], y - p.c[1], z - p.c[2]) - p.R - hd <= p.k + .01)); }
  return (x, y, z) => { const ci = clamp(floor((x - mn[0]) / cs), 0, gx - 1) + gx * (clamp(floor((y - mn[1]) / cs), 0, gy - 1) + gy * clamp(floor((z - mn[2]) / cs), 0, gz - 1)), A = LA[ci], S = LS[ci]; let d = 1e9, bd = 1e9, best = null;
    for (let i = 0; i < A.length; i++) { const p = A[i], di = pdist(p, x, y, z); if (di < bd) { bd = di; best = p; } d = smin(d, di, p.k); }
    if (best && best.fold && abs(d) < .03) d += best.fold * n3(x * 30, y * 75, z * 30);
    for (let i = 0; i < S.length; i++) d = -smin(-d, pdist(S[i], x, y, z), S[i].k);
    return d; }; }
// surface nets: işaret değiştiren her hücreye bir köşe, işaret değiştiren her kenara bir dörtgen
const SN_E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
function sdfMesh(prims, h, wbone = true, tint) {
  const adds = prims.filter(p => !p.sub).map(prep), subs = prims.filter(p => p.sub).map(prep), mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  for (const p of adds) for (let i = 0; i < 3; i++) { mn[i] = min(mn[i], p.c[i] - p.R - h * 2); mx[i] = max(mx[i], p.c[i] + p.R + h * 2); }
  const f = sdfField(adds, subs, mn, mx, h * 3 * 2.2 + .08);
  const nx = ceil((mx[0] - mn[0]) / h) + 1, ny = ceil((mx[1] - mn[1]) / h) + 1, nz = ceil((mx[2] - mn[2]) / h) + 1, F = new Float32Array(nx * ny * nz), m = 3;
  // önce kaba ızgara: yüzeyden uzak bölgelerde ince örnekleme yapılmaz
  const cx = ceil((nx - 1) / m) + 1, cy = ceil((ny - 1) / m) + 1, cz = ceil((nz - 1) / m) + 1, Cg = new Float32Array(cx * cy * cz);
  for (let k = 0; k < cz; k++) for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) Cg[i + cx * (j + cy * k)] = f(mn[0] + min(i * m, nx - 1) * h, mn[1] + min(j * m, ny - 1) * h, mn[2] + min(k * m, nz - 1) * h);
  const far = m * h * 2.2;
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const dc = Cg[Math.round(x / m) + cx * (Math.round(y / m) + cy * Math.round(z / m))]; F[x + nx * (y + ny * z)] = abs(dc) > far ? dc : f(mn[0] + x * h, mn[1] + y * h, mn[2] + z * h); }
  const cid = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1), pos = [], v = new Float32Array(8), co = [0, 0, 0];
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) { let mask = 0;
    for (let c = 0; c < 8; c++) { const val = F[x + (c & 1) + nx * (y + (c >> 1 & 1) + ny * (z + (c >> 2)))]; v[c] = val; if (val < 0) mask |= 1 << c; }
    if (mask === 0 || mask === 255) continue; let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of SN_E) { if ((v[a] < 0) === (v[b] < 0)) continue; const t = v[a] / (v[a] - v[b]); sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t; sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++; }
    cid[x + (nx - 1) * (y + (ny - 1) * z)] = pos.length / 3; pos.push(mn[0] + (x + sx / n) * h, mn[1] + (y + sy / n) * h, mn[2] + (z + sz / n) * h); }
  const idx = [], C = (x, y, z) => cid[x + (nx - 1) * (y + (ny - 1) * z)], P3 = i => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
  const quad = (a, b, c, d, ax, s) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; const A = P3(a), B = P3(b), Cc = P3(c), D = P3(d), u = [Cc[0] - A[0], Cc[1] - A[1], Cc[2] - A[2]], w = [D[0] - B[0], D[1] - B[1], D[2] - B[2]], nn = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    if ((nn[ax] > 0) === (s > 0)) idx.push(a, b, c, a, c, d); else idx.push(a, c, b, a, d, c); };
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) { const i = x + nx * (y + ny * z), v0 = F[i];
    if (x < nx - 1 && (v0 < 0) !== (F[i + 1] < 0)) quad(C(x, y - 1, z - 1), C(x, y, z - 1), C(x, y, z), C(x, y - 1, z), 0, F[i + 1] - v0);
    if (y < ny - 1 && (v0 < 0) !== (F[i + nx] < 0)) quad(C(x - 1, y, z - 1), C(x - 1, y, z), C(x, y, z), C(x, y, z - 1), 1, F[i + nx] - v0);
    if (z < nz - 1 && (v0 < 0) !== (F[i + nx * ny] < 0)) quad(C(x - 1, y - 1, z), C(x, y - 1, z), C(x, y, z), C(x - 1, y, z), 2, F[i + nx * ny] - v0); }
  // köşe başına: eğimden normal, en yakın parçalardan renk ve kemik ağırlığı
  const nv = pos.length / 3, nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), si = new Uint16Array(nv * 4), sw = new Float32Array(nv * 4), e = h * .5, acc = new Float32Array(BN.length), ds = new Float32Array(adds.length);
  for (let i = 0; i < nv; i++) { const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]; let gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e), gl = Math.hypot(gx, gy, gz) || 1; nor[i * 3] = gx / gl; nor[i * 3 + 1] = gy / gl; nor[i * 3 + 2] = gz / gl;
    let bd = 1e9; for (let j = 0; j < adds.length; j++) { const p = adds[j]; ds[j] = Math.hypot(x - p.c[0], y - p.c[1], z - p.c[2]) - p.R > .12 ? 1e9 : pdist(p, x, y, z); bd = min(bd, ds[j]); }
    let cr = 0, cg = 0, cb = 0, cw = 0; acc.fill(0); const pp = [x, y, z];
    for (let j = 0; j < adds.length; j++) { const dd = ds[j] - bd; if (dd > .08) continue; const p = adds[j]; if (p.col) { const w = Math.exp(-dd / .004); cr += p.col[0] * w; cg += p.col[1] * w; cb += p.col[2] * w; cw += w; }
      if (wbone) { const w = Math.exp(-dd / (p.wk || .016)); for (const [b, q] of p.bone(pp)) acc[BI[b]] += w * q; } }
    const sh = (1 - clamp(bd * 7, 0, .32)) * (1 + n3(x * 40, y * 40, z * 40) * .04), oc = [cr / cw, cg / cw, cb / cw]; if (tint) { let bp = null, bb = 1e9; for (let j = 0; j < adds.length; j++) if (ds[j] < bb) { bb = ds[j]; bp = adds[j]; } if (bp) tint(x, y, z, oc, bp); } col[i * 3] = oc[0] * sh; col[i * 3 + 1] = oc[1] * sh; col[i * 3 + 2] = oc[2] * sh;
    uv[i * 2] = (x + z) * 3; uv[i * 2 + 1] = y * 3;
    if (wbone) { const top = [...acc.keys()].sort((a, b) => acc[b] - acc[a]).slice(0, 4), tot = top.reduce((s, k) => s + acc[k], 0) || 1; top.forEach((k, j) => { si[i * 4 + j] = k; sw[i * 4 + j] = acc[k] / tot; }); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (wbone) { g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); }
  g.setIndex(idx); return g; }

/* ---- insan gövdesi: oranlar yetişkin bir erkek, o ile kalınlık ve renkler değişir ---- */
const MIR = f => [1, -1].flatMap(x => f(x, x > 0 ? 'L' : 'R'));
const neckW = p => { const y = p[1]; return y < 1.46 ? [['chest', 1]] : y < 1.53 ? [['chest', (1.53 - y) / .07], ['neck', (y - 1.46) / .07]] : [['neck', max(0, (1.6 - y) / .07)], ['head', min(1, (y - 1.53) / .07)]]; };
function humanBody(o) {
  const b = o.bulk || 1, bt = o.tbulk || b, c = o.col, s = sin(ARM_A), co = cos(ARM_A), L = [];
  L.push(pell([0, .95, -.005], [.16 * b, .11, .112 * b], 'hips', c.pants, .05, { fold: .002 }));
  L.push(...MIR(x => [pell([x * .072, .9, -.055], [.082 * b, .085, .072 * b], 'hips', c.pants, .04)]).flat());
  L.push(pell([0, 1.08, 0], [.145 * bt, .12, .1 * bt], ['hips', 'spine', 1.0, 1.12], c.shirt, .06, { fold: .003 }));
  L.push(pell([0, 1.28, -.005], [.166 * bt, .15, .115 * bt], ['spine', 'chest', 1.16, 1.27], c.shirt, .06, { fold: .003 }));
  L.push(pell([0, 1.33, -.035], [.18 * bt, .12, .1 * bt], 'chest', c.shirt, .05));
  L.push(...MIR(x => pell([x * .07, 1.31, .05], [.08 * bt, .065, .055 * bt], 'chest', c.shirt, .04)));
  L.push(...MIR((x, S) => pcap([x * .03, 1.47, -.03], [x * .16, 1.425, -.025], .05 * bt, .045 * bt, 'cla' + S, c.shirt, .04)));
  L.push(...MIR((x, S) => pell([x * .19, 1.415, -.02], [.07 * b, .074, .072 * b], 'arm' + S, c.shirt, .04, { wk: .012 })));
  L.push(pcap([0, 1.42, -.02], [0, 1.6, -.005], .056, .05, neckW, c.neck || c.skin, .03));
  for (const S of ['L', 'R']) { const x = S === 'L' ? 1 : -1, sh = RP('arm' + S), el = RP('fore' + S), wr = RP('hand' + S), H = HAND0(S), A = [H.a.x, H.a.y, H.a.z], N = [H.n.x, H.n.y, H.n.z], T = [0, 0, 1];
    const at = (u, nn, tt) => wr.map((v, i) => v + A[i] * u + N[i] * nn + T[i] * tt), bas = [T, A, N];
    L.push(pcap(sh, el, .056 * b, .045 * b, 'arm' + S, c.sleeve || c.shirt, .03, { fold: .003 }));
    L.push(pcap(el, wr, .047 * b, .034 * b, 'fore' + S, c.sleeve || c.shirt, .03, { fold: .002 }));
    L.push(pell(el.map((v, i) => v - N[i] * .012), [.05 * b, .045, .05 * b], ['arm' + S, 'fore' + S, el[1] + .03, el[1] - .03], c.sleeve || c.shirt, .03));
    // el: avuç, yumruk sırtı, kıvrık parmaklar, başparmak
    L.push(pcap(at(-.03, 0, 0), at(.02, 0, 0), .03, .028, 'hand' + S, c.glove, .02));
    L.push(pell(at(.05, 0, 0), [.043, .05, .021], 'hand' + S, c.glove, .02, { bas }));
    L.push(pcap(at(.095, -.004, -.034), at(.095, -.004, .034), .019, .019, 'hand' + S, c.glove, .015));
    L.push(pcap(at(.105, .022, -.032), at(.1, .026, .032), .018, .018, 'hand' + S, c.glove, .015));
    L.push(pcap(at(.03, .004, .03), at(.07, .026, .042), .014, .012, 'hand' + S, c.glove, .012));
    // bacak
    const hip = RP('thigh' + S), kn = RP('shin' + S), an = RP('foot' + S);
    L.push(pcap(hip, kn, .09 * b, .058 * b, 'thigh' + S, c.pants, .04, { fold: .004 }));
    L.push(pell([x * .1, .74, .03], [.068 * b, .13, .065 * b], 'thigh' + S, c.pants, .03));
    L.push(pell([x * .102, .5, .02], [.056 * b, .06, .056 * b], ['shin' + S, 'thigh' + S, .46, .54], c.pants, .03, { fold: .004 }));
    L.push(pcap(kn, an, .055 * b, .04 * b, 'shin' + S, c.pants, .03, { fold: .004 }));
    L.push(pell([x * .103, .36, -.035], [.056 * b, .1, .056 * b], 'shin' + S, c.pants, .03));
    L.push(pcap([x * .108, .07, -.02], [x * .106, .27, -.02], .058, .054, 'shin' + S, c.boot, .015));
    L.push(pbox([x * .108, .05, .04], [.042, .035, .1], .032, 'foot' + S, c.boot, .03));
    L.push(pell([x * .108, .048, .13], [.047, .042, .05], 'foot' + S, c.boot, .03));
    L.push(pbox([x * .108, .012, .045], [.052, .012, .135], .008, 'foot' + S, '#1d1713', .006)); }
  L.push(ptor([0, 1.0, 0], .152 * b, .022, 'hips', c.belt || '#3a2a1e', .006, { sz: .73 }));
  return L; }
// baş: kafatası, çene, elmacık, kaş kemeri, burun, dudak, kulak; göz çukurları oyulur
function humanHead(c) { const s = c.skin, j = c.jaw || s, L = [
  pell([0, 1.685, -.012], [.079, .1, .098], 'head', s, .02), pell([0, 1.62, .028], [.066, .084, .075], 'head', s, .03),
  pcap([-.048, 1.582, .028], [.048, 1.582, .028], .03, .03, 'head', j, .03), pell([0, 1.548, .066], [.03, .024, .026], 'head', j, .02),
  ...MIR(x => pell([x * .046, 1.637, .066], [.028, .019, .02], 'head', s, .02)), pcap([-.044, 1.677, .08], [.044, 1.677, .08], .013, .013, 'head', s, .015), ...(c.brow ? MIR(x => pcap([x * .014, 1.676, .092], [x * .05, 1.68, .085], .006, .005, 'head', c.brow, .004)) : []),
  pcap([0, 1.668, .091], [0, 1.624, .11], .009, .013, 'head', s, .01), pell([0, 1.62, .106], [.016, .012, .013], 'head', s, .01), ...MIR(x => pell([x * .012, 1.615, .1], [.008, .007, .008], 'head', s, .006)),
  pell([0, 1.584, .085], [.023, .009, .011], 'head', c.lip || s, .008), pell([0, 1.572, .083], [.02, .007, .01], 'head', c.lip || s, .008),
  ...MIR(x => pell([x * .078, 1.64, -.006], [.012, .028, .019], 'head', s, .01)), pcap([0, 1.5, -.01], [0, 1.6, -.01], .052, .05, 'head', c.neck || s, .03),
  ...MIR(x => pell([x * .033, 1.655, .094], [.018, .012, .014], 'head', null, .01, { sub: 1 }))];
  if (c.lids !== false) L.push(...MIR(x => pcap([x * .021, 1.6625, .0915], [x * .046, 1.662, .0885], .0062, .0055, 'head', s, .003)));
  if (c.hair) L.push(pell([0, 1.692, -.026], [.083, .097, .1], 'head', c.hair, .015, { fold: .0025 })); return L; }

/* ---- sert parçalar: kemiğe göre yerleşir, kemik ve malzeme başına tek ağda birleşir ---- */
let KM = null;
function kmats() { if (KM) return KM; const s = o => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  KM = { cloth: s({ roughness: .88, normalMap: TEX.cloth, normalScale: new THREE.Vector2(.5, .5), side: THREE.DoubleSide }), leather: s({ roughness: .55, normalMap: TEX.leather, normalScale: new THREE.Vector2(.4, .4) }), metal: s({ roughness: .38, metalness: .75 }), paint: s({ roughness: .5, metalness: .35 }), gloss: s({ roughness: .18, metalness: .05 }), poly: s({ roughness: .6, metalness: .05 }), glow: new THREE.MeshBasicMaterial({ vertexColors: true }) }; return KM; }
function kit() { const K = {}; const add = (bone, geo, col, pos, rot = [0, 0, 0], mat = 'cloth', sc) => { let g = geo.index ? geo.toNonIndexed() : geo.clone(); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.applyMatrix4(new THREE.Matrix4().compose(V(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], rot[3] || 'XYZ')), sc ? V(...sc) : V(1, 1, 1))); const bp = RP(bone); g.translate(-bp[0], -bp[1], -bp[2]);
    const c = Array.isArray(col) ? { r: col[0], g: col[1], b: col[2] } : new THREE.Color(col), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); (K[bone + '|' + mat] ||= []).push(g); };
  add.bake = () => Object.entries(K).map(([k, gs]) => { const [bone, mat] = k.split('|'); return { bone, mat, geo: mergeGeometries(gs) }; }); return add; }
const LATHE = (pts, n = 24, a0 = 0, al = PI * 2) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n, a0, al);
const CYL = (r0, r1, l, n = 14, open = false) => new THREE.CylinderGeometry(r1, r0, l, n, 1, open);
const RB = (w, h, d, r = .02) => new RoundedBoxGeometry(w, h, d, 2, min(r, w / 2.2, h / 2.2, d / 2.2));
const SPH = (r, w = 14, h = 10, ...a) => new THREE.SphereGeometry(r, w, h, ...a);
const TOR = (R, r, n = 20, m = 8, arc = PI * 2) => new THREE.TorusGeometry(R, r, m, n, arc);
function eyes(add, c = '#3a2a1e') { for (const x of [-1, 1]) { add('head', SPH(.0115, 12, 8), '#cfc6ba', [x * .033, 1.655, .081], [0, 0, 0], 'gloss'); add('head', SPH(.0068, 10, 6), c, [x * .033, 1.6555, .0905], [0, 0, 0], 'gloss', [1, 1, .4]); add('head', SPH(.003, 8, 6), '#0a0806', [x * .033, 1.6555, .0932], [0, 0, 0], 'gloss', [1, 1, .4]); } }
function gasMaskKit(add, s = 1) { const y = 1.615, z = .1; add('head', CYL(.05, .042, .07, 14), '#2a2a2a', [0, y - .03, z + .015], [PI / 2 - .35, 0, 0], 'leather', [1.25, 1, 1]);
  for (const k of [-1, 1]) { add('head', CYL(.032, .032, .055, 14), '#4a4a44', [k * .062, y - .05, z - .005], [PI / 2 - .3, 0, k * .75], 'metal'); add('head', CYL(.024, .024, .012, 16), '#101010', [k * .036, 1.656, z + .002], [PI / 2, 0, 0], 'gloss'); add('head', TOR(.025, .005, 16, 6), '#333', [k * .036, 1.656, z + .002], [0, 0, 0], 'metal'); }
  add('head', TOR(.085, .008, 24, 6), '#222', [0, 1.65, -.01], [PI / 2 - .2, 0, 0], 'leather', [1, 1.15, 1]); }
function helmetKit(add, col, metal = 'paint') { add('head', SPH(.118, 22, 12, 0, PI * 2, 0, PI * .55), col, [0, 1.672, -.01], [-.08, 0, 0], metal, [1, 1.02, 1.1]); add('head', TOR(.112, .01, 28, 6), col, [0, 1.665, -.01], [PI / 2 - .08, 0, 0], metal, [1, 1.1, 1]);
  for (const x of [-1, 1]) add('head', RB(.02, .05, .05, .008), '#2a2a26', [x * .113, 1.65, .0], [0, 0, 0], 'metal'); add('head', RB(.05, .035, .02, .006), '#222', [0, 1.75, .09], [-.5, 0, 0], 'metal'); }

/* ---- karakter tipleri ---- */
const skirtW = p => { const w = clamp((.97 - p[1]) / .2, 0, 1), sL = clamp((p[0] + .05) / .1, 0, 1); return [['hips', 1 - w], ['thighL', w * sL], ['thighR', w * (1 - sL)]]; };
const sleeve = (S, r0, r1, col, f = .004) => { const sh = RP('arm' + S), el = RP('fore' + S), wr = RP('hand' + S); return [pcap(sh, el, r0, r0 * .86, 'arm' + S, col, .03, { fold: f }), pcap(el, wr, r0 * .87, r1, 'fore' + S, col, .03, { fold: f })]; };
const foreMid = (S, t = .5) => { const el = RP('fore' + S), wr = RP('hand' + S); return el.map((v, i) => v + (wr[i] - v) * t); };
const palm = S => { const H = HAND0(S), w = RP('hand' + S); return [w[0] + H.a.x * .06, w[1] + H.a.y * .06, w[2]]; };
const CTYPES = {
  hunter() { const coat = '#6b5741', vest = '#3f3e33', c = { skin: '#b07656', shirt: '#4a4238', pants: '#4d4c3b', boot: '#4a3426', glove: '#2b231d', belt: '#3d2a1c', hair: '#2c211a', jaw: '#8a604c', brow: '#2e2119', lip: '#9a5e50' };
    const body = [...humanBody({ col: c }),
      pell([0, 1.27, -.015], [.183, .166, .13], ['spine', 'chest', 1.16, 1.27], coat, .05, { fold: .004 }), pell([0, 1.34, -.04], [.194, .12, .108], 'chest', coat, .05), pell([0, 1.08, -.006], [.158, .13, .113], ['hips', 'spine', 1.0, 1.12], coat, .05, { fold: .004 }),
      ...MIR((x, S) => [pell([x * .196, 1.418, -.02], [.079, .08, .081], 'arm' + S, coat, .04, { wk: .012 }), ...sleeve(S, .064, .049, coat)]).flat(),
      ptor([0, 1.458, -.02], .079, .026, 'chest', coat, .02, { sz: .92 }),
      pcap([0, 1.0, -.012], [0, .6, -.025], .17, .225, skirtW, coat, .035, { sz: .78, fold: .006 }), pbox([0, .74, .25], [.022, .22, .12], .004, 'hips', null, .008, { sub: 1 }), pbox([0, .66, -.24], [.014, .12, .1], .004, 'hips', null, .008, { sub: 1 }),
      pbox([0, 1.235, .03], [.108, .125, .105], .035, ['spine', 'chest', 1.14, 1.27], vest, .02, { fold: .002 }), ...[-1, 0, 1].map(x => pbox([x * .07, 1.165, .165], [.029, .045, .026], .008, 'chest', '#4a4a3a', .006))];
    return { body, head: humanHead(c), h: .016, hh: .0055, kit(add) {
      add('head', LATHE([[0, 0], [.205, 0], [.216, .012], [.2, .017], [.1, .022], [.096, .086], [.09, .118], [.06, .131], [.02, .129], [0, .126]], 28), '#7d6a4f', [0, 1.742, -.012], [-.07, 0, 0]);
      add('head', CYL(.097, .0965, .026, 26, true), '#3b2a1e', [0, 1.755, -.01], [-.07, 0, 0], 'leather'); eyes(add);
      add('chest', TOR(.07, .03, 22, 10), '#7a2e24', [0, 1.475, -.012], [PI / 2 - .15, 0, 0], 'cloth', [1, 1.05, 1]); add('chest', RB(.09, .13, .03, .012), '#6e2a21', [.025, 1.405, .115], [.25, 0, .35]);
      add('chest', RB(.27, .3, .12, .04), '#5b4a36', [0, 1.21, -.19]); add('chest', RB(.275, .08, .13, .03), '#4e3f2e', [0, 1.33, -.19]); add('chest', CYL(.066, .066, .36, 16), '#7b6a4c', [0, 1.42, -.195], [0, 0, PI / 2]);
      for (const x of [-1, 1]) add('chest', TOR(.068, .006, 16, 6), '#3b2a1e', [x * .1, 1.42, -.195], [0, PI / 2, 0], 'leather');
      add('chest', RB(.05, .1, .035, .01), '#222', [.12, 1.35, .168], [0, 0, 0], 'poly'); add('chest', CYL(.004, .004, .14, 6), '#111', [.135, 1.45, .168], [0, 0, 0], 'metal'); add('chest', RB(.03, .16, .022, .01), '#3b2a1e', [-.1, 1.28, .172], [0, 0, .3], 'leather');
      add('thighR', RB(.06, .17, .1, .02), '#3b2a1e', [-.168, .8, .0], [0, 0, .05], 'leather'); add('thighR', TOR(.098, .008, 22, 6), '#3b2a1e', [-.1, .73, .0], [PI / 2, 0, 0], 'leather', [1, 1, .85]); add('thighR', RB(.035, .09, .04, .01), '#1d1d1f', [-.17, .9, .0], [0, 0, 0], 'poly');
      add('hips', RB(.05, .04, .012, .006), '#b99a52', [0, 1.0, .113], [0, 0, 0], 'metal'); },
      extra(r) { gunRig(r, ['pistol', 'rifle', 'shotgun', 'rail']); r.wield('rifle'); } }; },
  // uzaylılar: aynı iskelet, sade hatlar, iri renk alanları ve parlayan gözler
  runner() { const s = '#2bb89a', bl = '#d9e86a', cl = '#f0e6cc';
    const body = [...alienBody({ skin: s, belly: bl, claw: cl, b: .9, t: .92, tail: 1, cl: .09 })];
    const head = [pell([0, 1.672, -.015], [.068, .072, .088], 'head', s, .03, { pat: 1 }), pcap([0, 1.655, .03], [0, 1.628, .168], .056, .03, 'head', s, .04, { pat: 1 }),
      pcap([0, 1.598, .0], [0, 1.585, .148], .04, .021, 'head', bl, .03), pcap([0, 1.5, -.02], [0, 1.62, -.02], .046, .046, 'head', s, .03),
      pbox([0, 1.611, .16], [.06, .006, .06], .002, 'head', null, .006, { sub: 1 })];
    return { body, head, h: .028, hh: .011, rough: .42, tint: stripes('#5a2a8a'), kit(add) {
      for (const [x, y, z, r] of [[.042, 1.69, .075, .013], [.05, 1.663, .05, .009]]) for (const k of [-1, 1]) add('head', SPH(r, 10, 8), glow('#ffe23a'), [k * x, y, z], [0, 0, 0], 'glow');
      for (let i = 0; i < 4; i++) add('head', CYL(.022 - i * .003, 0, .13 - i * .015, 8), '#7a3ab0', [0, 1.745 - i * .02, -.02 - i * .045], [-.9 - i * .15, 0, 0], 'gloss');
      for (let i = 0; i < 5; i++) add('chest', CYL(.026, 0, .11, 8), '#7a3ab0', [0, 1.42 - i * .07, -.13 + i * .004], [-1.2, 0, 0], 'gloss');
      for (const [S, x] of [['L', 1], ['R', -1]]) { const w = RP('hand' + S), a = ARM_A, d = [x * sin(a), -cos(a)]; add('fore' + S, RB(.012, .36, .045, .004), cl, [w[0] + d[0] * .1 + x * cos(a) * .035, w[1] + d[1] * .1 + sin(a) * .035, w[2] + .012], [0, 0, x * a], 'gloss'); add('fore' + S, CYL(.022, 0, .07, 6), cl, [w[0] + d[0] * .3 + x * cos(a) * .035, w[1] + d[1] * .3 + sin(a) * .035, w[2] + .012], [0, 0, x * a + PI], 'gloss', [.5, 1, 2]); } } }; },
  gunner() { const s = '#6b4cf0', bl = '#b9a6ff', ar = '#ff9b2f';
    const body = [...alienBody({ skin: s, belly: bl, claw: '#2a1a5a', b: .92, t: 1, cl: .05 })];
    const head = [pell([0, 1.735, -.035], [.1, .105, .118], 'head', s, .04, { pat: 1 }), pell([0, 1.635, .03], [.058, .068, .06], 'head', s, .04), pell([0, 1.57, .06], [.028, .03, .03], 'head', bl, .03),
      pcap([0, 1.5, -.02], [0, 1.62, -.01], .038, .036, 'head', s, .03)];
    return { body, head, h: .028, hh: .011, rough: .4, tint: dots('#ff4fa0', 17, .4), kit(add) {
      for (const [S, x] of [['L', 1], ['R', -1]]) { add('arm' + S, SPH(.085, 14, 8, 0, PI * 2, 0, PI * .55), ar, [x * .2, 1.44, -.02], [0, 0, x * -.5], 'paint', [1, .7, 1.05]); add('shin' + S, RB(.09, .16, .04, .02), ar, [x * .102, .34, .05], [0, 0, 0], 'paint'); }
      add('chest', RB(.26, .2, .05, .03), ar, [0, 1.3, .1], [.08, 0, 0], 'paint'); add('chest', RB(.2, .26, .05, .03), '#3a2a7a', [0, 1.26, -.13], [0, 0, 0], 'paint');
      for (const k of [-1, 1]) { add('head', CYL(.004, .006, .16, 6), '#3a2a7a', [k * .05, 1.87, -.06], [-.3, 0, k * -.35], 'gloss'); add('head', SPH(.013, 8, 6), glow('#3af0ff'), [k * .078, 1.945, -.085], [0, 0, 0], 'glow'); } },
      extra(r) { gunRig(r, ['rifle']); r.wield('rifle'); const g = mergeGeometries([-1, 1].map(k => SPH(1, 14, 10).scale(.036, .016, .014).rotateZ(k * -.42).translate(k * .036, 1.66 - BR.head[2], .082 - BR.head[3])));
        r.visor = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#0a0c14', roughness: .1, metalness: .3, emissive: '#2ae8ff', emissiveIntensity: 1.4 })); r.vIdle = '#2ae8ff'; r.B.head.add(r.visor); } }; },
  bomber(big) { const bn = big === 2, s = bn ? '#5a2f9a' : big ? '#b81f3a' : '#3a7be0', bl = bn ? '#ffd27a' : big ? '#ff9a6a' : '#9fd0ff', sh = bn ? '#e0a020' : big ? '#2a1a4a' : '#d62f6a', sp = bn ? '#fff0b0' : big ? '#ffc23a' : '#ffd23a', hn = '#f0e0c0', gl = bn ? '#ff3ad0' : big ? '#ff7a1a' : '#7dff5a';
    const body = [...alienBody({ skin: s, belly: bl, claw: hn, b: 1.22, t: 1.32, cl: .07 }), pell([0, 1.36, -.1], [.25, .22, .16], 'chest', sh, .07, { pat: 2 }), pell([0, 1.1, -.08], [.2, .14, .12], ['hips', 'spine', 1.0, 1.14], sh, .06, { pat: 2 }),
      ...MIR((x, S) => [pell([x * .23, 1.45, -.03], [.11, .08, .1], 'arm' + S, sh, .04, { pat: 2, wk: .012 }), pell(foreMid(S, .45).map((v, i) => v + (i === 2 ? -.02 : 0)), [.06, .09, .06], 'fore' + S, sh, .03, { pat: 2 }), pell([x * .104, .34, .05], [.06, .12, .05], 'shin' + S, sh, .03, { pat: 2 })]).flat()];
    const head = [pell([0, 1.6, .035], [.085, .07, .088], 'head', s, .03), pcap([-.065, 1.635, .085], [.065, 1.635, .085], .026, .026, 'head', sh, .02), pcap([0, 1.5, -.02], [0, 1.6, .0], .06, .055, 'head', s, .04)];
    return { body, head, h: .03, hh: .012, rough: .45, tint: dots(sp, 13, .3, 2), kit(add) {
      for (const [x, y] of [[0, 1.655], [-.04, 1.645], [.04, 1.645]]) add('head', SPH(.012, 10, 8), glow(gl), [x, y, .11], [0, 0, 0], 'glow');
      for (const k of [-1, 1]) add('head', CYL(.016, .003, .09, 8), hn, [k * .04, 1.555, .135], [1.25, k * .5, 0], 'gloss');
      for (let i = 0; i < 4; i++) for (const k of [-1, 1]) add('chest', CYL(.03, 0, .12, 8), hn, [k * (.12 + i * .02), 1.55 - i * .1, -.2 - i * .02], [-.8, 0, k * -.5], 'gloss');
      for (let i = 0; i < 4; i++) { const a = -.7 + i * .47; add('hips', SPH(.04, 10, 8), glow(gl), [sin(a) * .2, 1.0, cos(a) * .15], [0, 0, 0], 'glow'); }
      if (big) { for (const k of [-1, 1]) { add('head', CYL(.05, .008, .32, 10), hn, [k * .12, 1.75, -.02], [-.5, 0, k * -.85], 'gloss'); add('head', CYL(.03, .004, .18, 8), hn, [k * .07, 1.7, .08], [-.3, 0, k * -.4], 'gloss'); }
        add('chest', SPH(.07, 14, 10), glow(bn ? '#ff3ad0' : '#ff6a1a'), [0, 1.3, .17], [0, 0, 0], 'glow', [1, 1, .6]); } },
      extra(r) { const p = palm('R'), c = gl; r.nade = new THREE.Mesh(SPH(.07, 14, 10), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.3, roughness: .3 })); r.nade.position.set(p[0] - BR.handR[1], p[1] - BR.handR[2] - .01, p[2] - BR.handR[3] + .02); r.B.handR.add(r.nade);
        r.fl = flashSprite(c, .8); r.fl.position.copy(r.nade.position); r.B.handR.add(r.fl); r.muz = r.fl; if (big) { r.crane = r.B.chest; r.g.scale.setScalar(1.6); r.scale = 1.6; } } }; },
};
CTYPES.boss = () => CTYPES.bomber(1); CTYPES.baron = () => CTYPES.bomber(2);
// renk desenleri: yalnız pat işaretli parçalarda ve gövdede
const stripes = c => { const C = C3(c); return (x, y, z, o, p) => { if (!p.pat) return; const v = sin((y + abs(x) * .7 - z * .3) * 32 + n3(x * 7, y * 7, z * 7) * 2.5); if (z < .02 && v > .25) { const t = min(1, (v - .25) * 4); for (let i = 0; i < 3; i++) o[i] += (C[i] - o[i]) * t; } }; };
const dots = (c, f, th, only) => { const C = C3(c); return (x, y, z, o, p) => { if (!p.pat || (only && p.pat !== only)) return; const v = n3(x * f, y * f, z * f) + n3(x * f * 2.3 + 7, y * f * 2.3, z * f * 2.3) * .35; if (v > th) { const t = min(1, (v - th) * 8); for (let i = 0; i < 3; i++) o[i] += (C[i] - o[i]) * t; } }; };
const glow = c => { const C = new THREE.Color(c); return [C.r * 3, C.g * 3, C.b * 3]; };
/* ---- uzaylı gövdesi: insan iskeleti, üç pençeli el, iki parmaklı ayak, isteğe bağlı kuyruk ---- */
function alienBody(o) {
  const b = o.b, t = o.t, s = o.skin, bl = o.belly, cw = o.claw, L = [], A = { pat: 1 };
  L.push(pell([0, .95, -.01], [.14 * b, .1, .1 * b], 'hips', s, .05, A), pell([0, 1.12, -.02], [.125 * t, .13, .09 * t], ['hips', 'spine', 1.0, 1.14], s, .06, A), pell([0, 1.1, .025], [.105 * t, .12, .075 * t], ['hips', 'spine', 1.0, 1.14], bl, .05));
  L.push(pell([0, 1.3, -.015], [.17 * t, .14, .11 * t], ['spine', 'chest', 1.18, 1.3], s, .06, A), pell([0, 1.29, .04], [.12 * t, .12, .07 * t], ['spine', 'chest', 1.18, 1.3], bl, .05));
  L.push(...MIR((x, S) => [pell([x * .18, 1.42, -.02], [.072 * t, .068, .068 * t], 'arm' + S, s, .04, { pat: 1, wk: .012 }), pcap([x * .03, 1.45, -.02], [x * .16, 1.43, -.02], .05 * t, .045 * t, 'cla' + S, s, .04, A)]).flat());
  L.push(pcap([0, 1.42, -.02], [0, 1.6, 0], .046, .04, neckW, s, .03));
  if (o.tail) L.push(pcap([0, .94, -.08], [0, .74, -.36], .07 * b, .035, 'hips', s, .05, A), pcap([0, .74, -.36], [0, .6, -.62], .035, .008, 'hips', s, .03, A));
  for (const S of ['L', 'R']) { const x = S === 'L' ? 1 : -1, sh = RP('arm' + S), el = RP('fore' + S), wr = RP('hand' + S), H = HAND0(S), Ad = [H.a.x, H.a.y, H.a.z], N = [H.n.x, H.n.y, H.n.z], T = [0, 0, 1];
    const at = (u, nn, tt) => wr.map((v, i) => v + Ad[i] * u + N[i] * nn + T[i] * tt), bas = [T, Ad, N];
    L.push(pcap(sh, el, .052 * b, .04 * b, 'arm' + S, s, .03, A), pcap(el, wr, .044 * b, .03 * b, 'fore' + S, s, .03, A), pell(el, [.045 * b, .045, .045 * b], ['arm' + S, 'fore' + S, el[1] + .03, el[1] - .03], s, .03));
    L.push(pell(at(.035, 0, 0), [.036, .042, .019], 'hand' + S, s, .02, { bas }));
    for (const k of [-1, 0, 1]) L.push(pcap(at(.06, 0, k * .02), at(.06 + o.cl, -.012, k * .03), .012, .004, 'hand' + S, cw, .01));
    L.push(pcap(at(.02, .004, .03), at(.055, .024, .05), .011, .004, 'hand' + S, cw, .01));
    const hip = RP('thigh' + S), kn = RP('shin' + S), an = RP('foot' + S);
    L.push(pcap(hip, kn, .085 * b, .052 * b, 'thigh' + S, s, .04, A), pell(kn.map((v, i) => v + (i === 2 ? .015 : 0)), [.05 * b, .05, .05 * b], ['shin' + S, 'thigh' + S, .46, .54], s, .03));
    L.push(pcap(kn, an, .05 * b, .032 * b, 'shin' + S, s, .03, A), pell([x * .103, .36, -.04], [.05 * b, .1, .05 * b], 'shin' + S, s, .03, A));
    for (const k of [-1, 1]) L.push(pcap([x * .108 + k * .028, .04, -.01], [x * .108 + k * .04, .025, .15], .032 * b, .018, 'foot' + S, s, .02), pcap([x * .108 + k * .04, .025, .15], [x * .108 + k * .042, .005, .2], .014, .004, 'foot' + S, cw, .006));
    L.push(pcap([x * .108, .06, -.03], [x * .108, .02, -.1], .022, .006, 'foot' + S, cw, .01)); }
  return L; }
function flashSprite(col, s) { const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.flash, color: col, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); f.scale.setScalar(s); return f; }

/* ---- silahlar: eski parçalı modeller birleştirilip kopyalanır ---- */
const GOFF = { pistol: [.1, -.035, .4], rifle: [0, -.005, .29], shotgun: [0, -.005, .32], rail: [0, -.02, .34] }, GUNT = {};
function gunTpl(id) { const tmp = { mk(geo, col, x = 0, y = 0, z = 0, p, o = {}) { const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: col, roughness: o.rough ?? .6, metalness: o.metal ?? 0 })); m.position.set(x, y, z); p.add(m); return m; } };
  const G = gunModel(tmp, id), g = G.g; if (G.mag) { G.mag.name = 'mag'; G.mag.userData.keep = 1; } if (tmp.pump) { tmp.pump.name = 'pump'; tmp.pump.userData.keep = 1; } G.muz.name = 'muz';
  const ms = g.children.filter(c => c.isMesh && !c.userData.keep);
  for (const [mat, pick] of [['metal', m => m.material.metalness >= .3], ['poly', m => m.material.metalness < .3]]) { const sel = ms.filter(pick); if (!sel.length) continue;
    const geos = sel.map(m => { m.updateMatrix(); const q = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k); if (!q.attributes.uv) q.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(q.attributes.position.count * 2), 2));
      q.applyMatrix4(m.matrix); const c = m.material.color, n = q.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } q.setAttribute('color', new THREE.BufferAttribute(a, 3)); return q; });
    const mesh = new THREE.Mesh(mergeGeometries(geos), KM[mat]); mesh.castShadow = true; for (const m of sel) g.remove(m); g.add(mesh); }
  for (const c of g.children) if (c.isMesh) c.castShadow = true; g.visible = true; return { g, hands: G.hands }; }
function gunRig(r, ids) { const hold = new THREE.Group(); r.body.add(hold); r.hold = r.gunH = hold; r.guns = {}; r.fl = flashSprite('#ffd9a0', .6);
  for (const id of ids) { const t = GUNT[id] ||= gunTpl(id), g = t.g.clone(); g.position.set(...GOFF[id]); g.visible = false; hold.add(g); const mag = g.getObjectByName('mag');
    r.guns[id] = { g, mag, pump: g.getObjectByName('pump'), muz: g.getObjectByName('muz'), hands: t.hands, mag0: mag ? mag.position.clone() : null, magR: mag ? mag.rotation.clone() : null, pump0: g.getObjectByName('pump')?.position.z }; }
  r.wield = id => { r.w = id; for (const k in r.guns) r.guns[k].g.visible = k === id; const G = r.guns[id]; r.muz = G.muz; G.g.add(r.fl); r.fl.position.copy(G.muz.position); r.fl.position.z += .08; }; }

/* ---- şablon ve kopya ---- */
const TPL = {}, CHILD = { hips: 'spine', spine: 'chest', chest: 'neck', neck: 'head', armL: 'foreL', foreL: 'handL', armR: 'foreR', foreR: 'handR', thighL: 'shinL', shinL: 'footL', thighR: 'shinR', shinR: 'footR', claL: 'armL', claR: 'armR' };
function buildTpl(type) { const D = CTYPES[type](), add = kit(); D.kit(add);
  const ck = 'tpl:' + type + ':' + hashS(CTYPES[type] + (type === 'baron' || type === 'boss' ? CTYPES.bomber : '') + humanBody + humanHead + alienBody + sdfMesh + sdfField + stripes + dots + JSON.stringify(BR)), hp = RP('head');
  const head = cachedGeo(ck + ':h', () => { const g = sdfMesh(D.head, D.hh, false, D.tint); g.translate(-hp[0], -hp[1], -hp[2]); g.deleteAttribute('uv'); return g; }), bodyG = cachedGeo(ck + ':b', () => sdfMesh(D.body, D.h, true, D.tint));
  return { body: bodyG, head, kit: add.bake(), extra: D.extra,
    bodyMat: new THREE.MeshStandardMaterial(D.rough ? { vertexColors: true, roughness: D.rough, normalMap: TEX.leather, normalScale: new THREE.Vector2(.25, .25) } : { vertexColors: true, roughness: .86, normalMap: TEX.cloth, normalScale: new THREE.Vector2(.35, .35) }), headMat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: D.rough || .62 }) }; }
function makeRig(type) { kmats(); const T = TPL[type] ||= buildTpl(type), g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const B = {}; for (const n of BN) { const [p, x, y, z] = BR[n], b = new THREE.Bone(); b.name = n; if (p) { b.position.set(x - BR[p][1], y - BR[p][2], z - BR[p][3]); B[p].add(b); } else b.position.set(x, y, z); B[n] = b; }
  for (const n in CHILD) B[n].userData.rd = B[CHILD[n]].position.clone().normalize(); for (const n of BN) B[n].userData.rest = B[n].position.clone();
  const bm = T.bodyMat.clone(), sk = new THREE.SkinnedMesh(T.body, bm); sk.add(B.root); body.add(sk); g.updateMatrixWorld(true); sk.bind(new THREE.Skeleton(BN.map(n => B[n]))); sk.castShadow = sk.receiveShadow = true; sk.frustumCulled = false;
  const hm = T.headMat.clone(), head = new THREE.Mesh(T.head, hm); head.castShadow = true; B.head.add(head);
  for (const k of T.kit) { const m = new THREE.Mesh(k.geo, KM[k.mat]); m.castShadow = m.receiveShadow = true; B[k.bone].add(m); }
  const r = { g, body, B, sk, ms: [bm, hm], type, an: {}, scale: 1, hands() {} }; if (T.extra) T.extra(r); return r; }
const makeHunter = () => makeRig('hunter'), makeFoe = k => makeRig(k);

// silahlar: gövde, namlu, dipçik, şarjör, nişangâh; metal ve polimer ayrı
function gunModel(r, id) {
  const g = new THREE.Group(), mk = (geo, col, x, y, z, o = {}) => r.mk(geo, col, x, y, z, g, o), C = (a, b, l, n = 12) => { const c = new THREE.CylinderGeometry(a, b, l, n); c.rotateX(PI / 2); return c; };
  const blk = '#1d1d1f', gm = { metal: .8, rough: .35 }, poly = '#2b2b2a', fde = '#7a6a4f', wood = '#7b4a2c'; let muzZ, hands, mag;
  if (id === 'pistol') { mk(RB(.032, .07, .19, .008), poly, 0, 0, .09); mk(RB(.035, .035, .2, .006), blk, 0, .045, .1, gm); mk(C(.01, .01, .04, 8), blk, 0, .045, .215, gm); const gr = mk(RB(.032, .11, .055, .01), poly, 0, -.065, .01); gr.rotation.x = -.25;
    mk(RB(.012, .012, .02, .003), '#c9c9c9', 0, .066, .03, gm); mag = mk(RB(.026, .05, .04, .005), blk, 0, -.125, .0, gm); muzZ = .24; hands = { r: [0, -.06, .02], l: [-.02, -.08, .07] }; }
  else if (id === 'rifle') { mk(RB(.052, .085, .34, .01), blk, 0, 0, .1, gm); mk(RB(.056, .03, .32, .006), blk, 0, .055, .12, gm); mk(RB(.06, .06, .26, .012), fde, 0, .005, .4); for (let i = 0; i < 6; i++) mk(RB(.062, .012, .025, .003), blk, 0, .04, .3 + i * .04, gm);
    mk(C(.014, .014, .24), blk, 0, .015, .62, gm); mk(C(.022, .02, .07, 8), blk, 0, .015, .76, gm); const st = mk(RB(.045, .09, .24, .015), fde, 0, -.02, -.17); st.rotation.x = .06; mk(RB(.05, .11, .03, .01), blk, 0, -.025, -.29);
    const gr = mk(RB(.04, .1, .05, .012), poly, 0, -.085, .0); gr.rotation.x = -.3; mag = mk(RB(.035, .16, .07, .01), fde, 0, -.115, .16); mag.rotation.x = .2;
    mk(RB(.04, .05, .1, .01), blk, 0, .1, .1, gm); mk(RB(.034, .034, .005, .002), '#3a6a7a', 0, .1, .05, { metal: .9, rough: .1 }); muzZ = .8; hands = { r: [0, -.07, .02], l: [-.01, -.05, .3] }; }
  else if (id === 'shotgun') { mk(RB(.055, .08, .3, .012), blk, 0, 0, .06, gm); mk(C(.022, .022, .6), blk, 0, .025, .5, gm); mk(C(.019, .019, .48), blk, 0, -.02, .44, gm); const pump = mk(RB(.065, .055, .18, .02), wood, 0, -.02, .33, { rough: .6 }); r.pump = pump;
    const st = mk(RB(.055, .1, .32, .02), wood, 0, -.04, -.2, { rough: .55 }); st.rotation.x = .12; mk(RB(.058, .12, .03, .01), blk, 0, -.06, -.36); const gr = mk(RB(.04, .09, .05, .012), wood, 0, -.07, .0); gr.rotation.x = -.35;
    for (let i = 0; i < 5; i++) mk(C(.009, .009, .035, 6), '#a3281e', .035, .0, -.08 + i * .035).rotation.set(0, PI / 2, 0); mag = null; muzZ = .82; hands = { r: [0, -.07, 0], l: [-.01, -.05, .33] }; }
  else { mk(RB(.052, .085, .4, .012), blk, 0, 0, .1, gm); mk(C(.013, .017, .72), blk, 0, .02, .66, gm); mk(C(.026, .026, .09), blk, 0, .02, 1.04, gm); for (let i = 0; i < 4; i++) mk(RB(.03, .004, .05, .001), '#111', 0, .045, 1.0 + i * .02 - .03, gm);
    mk(C(.032, .036, .32, 16), blk, 0, .12, .1, gm); mk(C(.042, .042, .05, 16), blk, 0, .12, .28, gm); mk(C(.04, .04, .04, 16), blk, 0, .12, -.07, gm); mk(C(.03, .03, .003, 16), '#2d5f74', 0, .12, .305, { metal: .9, rough: .05 }); mk(RB(.02, .05, .03, .005), blk, 0, .07, .04, gm); mk(RB(.02, .05, .03, .005), blk, 0, .07, .16, gm);
    const st = mk(RB(.05, .12, .32, .02), '#4b4f45', 0, -.035, -.22); st.rotation.x = .06; mk(RB(.054, .04, .18, .01), '#4b4f45', 0, .05, -.2); const gr = mk(RB(.04, .1, .05, .012), poly, 0, -.085, .0); gr.rotation.x = -.3;
    for (const s of [-1, 1]) { const bp = mk(RB(.012, .012, .2, .004), blk, s * .025, -.065, .56, gm); bp.rotation.x = -1.25; } mag = mk(RB(.04, .08, .1, .01), blk, 0, -.085, .14, gm); muzZ = 1.1; hands = { r: [0, -.07, 0], l: [-.01, -.05, .34] }; }
  const muz = new THREE.Object3D(); muz.position.set(0, .015, muzZ); g.add(muz); g.visible = false;
  return { g, muz, hands, mag, magY: mag ? mag.position.y : 0 };
}
/* ---------- Animasyon: yordamsal yürüyüş, nişan, doldurma, saldırı, isabet tepkisi ve ölüm ---------- */
// Bacaklar ayak hedeflerine iki kemikli IK ile uzanır: ayak yere basarken kaymaz, eğilince dizler kendiliğinden bükülür.
// Silahlı kollar silahın kabzasına ve el kundağına IK ile uzanır; serbest kollar göğse göre yön alır.
const _a1 = V(0, 0, 0), _a2 = V(0, 0, 0), _a3 = V(0, 0, 0), _a4 = V(0, 0, 0), _a5 = V(0, 0, 0), _a6 = V(0, 0, 0), _b1 = V(0, 0, 0), _b2 = V(0, 0, 0), _b3 = V(0, 0, 0), _t1 = V(0, 0, 0), _t2 = V(0, 0, 0), _t3 = V(0, 0, 0), _t4 = V(0, 0, 0);
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _qc = new THREE.Quaternion(), _qd = new THREE.Quaternion(), _qe = new THREE.Quaternion(), _m4 = new THREE.Matrix4(), _eu = new THREE.Euler();
const ease = t => t * t * (3 - 2 * t), eOut = t => 1 - (1 - t) ** 3;
const HB = { L: HAND0('L'), R: HAND0('R') }; for (const S of ['L', 'R']) HB[S].inv = new THREE.Matrix4().makeBasis(HB[S].a, HB[S].n, HB[S].t).transpose();
function pointBone(b, dW) { b.parent.getWorldQuaternion(_qa).invert(); _a1.copy(dW).applyQuaternion(_qa).normalize(); b.quaternion.setFromUnitVectors(b.userData.rd, _a1); }
function setWQ(b, qW) { b.parent.getWorldQuaternion(_qa).invert(); b.quaternion.copy(_qa).multiply(qW); }
function ik2(r, up, lo, end, T, pole) {
  const s = r.scale, la = lo.position.length() * s, lb = end.position.length() * s, S = up.getWorldPosition(_a2), d = _a3.copy(T).sub(S), L = d.length() || 1e-6; d.divideScalar(L);
  const Lc = clamp(L, abs(la - lb) + .01 * s, (la + lb) * .999), ca = (la * la + Lc * Lc - lb * lb) / (2 * la * Lc), sa = Math.sqrt(max(0, 1 - ca * ca));
  const w = _a4.copy(pole).addScaledVector(d, -pole.dot(d)); if (w.lengthSq() < 1e-8) w.set(0, 1, 0); w.normalize();
  const E = _a5.copy(S).addScaledVector(d, la * ca).addScaledVector(w, la * sa); pointBone(up, _a6.copy(E).sub(S)); pointBone(lo, _a6.copy(S).addScaledVector(d, Lc).sub(E)); }
function handTo(r, S, aW, nW) { const H = HB[S], a = _b1.copy(aW).normalize(), n = _b2.copy(nW).addScaledVector(a, -nW.dot(a)).normalize(), t = _b3.crossVectors(a, n).multiplyScalar(H.hs);
  _m4.makeBasis(a, n, t).multiply(H.inv); _qb.setFromRotationMatrix(_m4); setWQ(r.B['hand' + S], _qb); }
// göğse göre kol yönü (U: üst kol, F: ön kol), yumuşak geçişle
function freeArm(r, S, U, F, k) { const A = r.an, key = 'u' + S, kf = 'f' + S; A[key] = A[key] ? A[key].lerp(U, k).normalize() : U.clone().normalize(); A[kf] = A[kf] ? A[kf].lerp(F, k).normalize() : F.clone().normalize();
  r.B.chest.getWorldQuaternion(_qc); pointBone(r.B['arm' + S], _t1.copy(A[key]).applyQuaternion(_qc)); pointBone(r.B['fore' + S], _t1.copy(A[kf]).applyQuaternion(_qc)); r.B['hand' + S].quaternion.identity(); }
const AD = (x, y, z) => _t2.set(x, y, z), AF = (x, y, z) => _t3.set(x, y, z);
const swingDir = (x, th, side = .12) => V(x * side, -cos(th), sin(th));

function animRig(r, o, dt) {
  const A = r.an, B = r.B, s = r.scale;
  if (A.t === undefined) Object.assign(A, { t: 0, ph: random() * 6, lx: 0, lz: 0, low: 0, run: 0, ready: 0, hipY: .93, idleT: rnd(4, 9), idle: '', idleK: 0, hit: 0, hx: 0, hz: 0, st: '', stT: 0, pst: '', act: '', actT: 0, var: 0, pf: 0, offN: [0, 0], rec: 0, sw: 0, twist: 0, look: 0 });
  A.t += dt; if (o.st !== A.st) { A.pst = A.st; A.st = o.st; A.stT = 0; } A.stT += dt;
  const ca = cos(o.a), sa = sin(o.a), wz = o.vx * ca + o.vy * sa, wx = o.vx * sa - o.vy * ca, kk = min(1, dt * 8); A.lx += (wx / s - A.lx) * kk; A.lz += (wz / s - A.lz) * kk;
  const sp = Math.hypot(A.lx, A.lz); A.low += ((o.low ? 1 : 0) - A.low) * min(1, dt * 9); A.run += ((sp > 4.4 ? 1 : 0) - A.run) * min(1, dt * 5);
  if ((o.flash || 0) > A.pf + .01) { A.hit = o.heavy ? .45 : 1; const h = o.hitA ?? o.a + PI; A.hz = cos(h - o.a); A.hx = sin(o.a - h); } A.pf = o.flash || 0; A.hit = max(0, A.hit - dt * 3.2);
  A.air = lerp(A.air || 0, o.air ? 1 : 0, min(1, dt * (o.air ? 12 : 8)));
  const amp = clamp(sp / 1.1, 0, 1); if (o.mode === 'gun') gunPlan(r, o, dt); else freePlan(r, o, dt, sp, amp);
  // ---- bacaklar ----
  const f = sp < .15 ? 0 : clamp(.8 + sp * .24, 1, 2.9) * (o.heavy ? .82 : 1); A.ph += dt * f * PI * 2;
  const st = lerp(.6, .38, A.run), Lst = min(1.6, sp / max(f, .5)) * st, dx = sp > .01 ? A.lx / sp : 0, dz = sp > .01 ? A.lz / sp : 1;
  const bob = cos(2 * A.ph) * lerp(.018, -.03, A.run) * amp, idle = 1 - amp, isw = sin(A.t * .9 + 1) * .012 * idle + (A.idle === 'shift' ? sin(A.idleK * PI) * .035 : 0);
  A.hipY = lerp(A.hipY, lerp(lerp(.935, .925, A.run), .6, A.low) + bob - (o.drop || 0) - (o.heavy ? .015 : 0), min(1, dt * 12));
  const pyaw = sin(A.ph) * .14 * amp * (1 - A.low), proll = sin(A.ph) * .045 * amp;
  B.hips.position.set(isw - A.hit * A.hx * .03, A.hipY, A.hit * A.hz * .03); B.hips.rotation.set(A.run * .1 * dz + A.low * .22 + (o.leanH || 0), pyaw, proll - isw * 1.2);
  r.g.updateMatrixWorld(true); r.body.getWorldQuaternion(_qd);
  for (let i = 0; i < 2; i++) { const S = i ? 'R' : 'L', x = i ? -1 : 1, u = ((A.ph / (PI * 2) + i * .5) % 1 + 1) % 1; let off, lift = 0, pt = 0;
    if (u < st) { const k = u / st; off = (.5 - k) * Lst; pt = (k < .15 ? -.25 * (1 - k / .15) : k > .75 ? .55 * (k - .75) / .25 : 0) * amp; }
    else { const k = (u - st) / (1 - st); off = (ease(k) - .5) * Lst; lift = sin(k * PI) * (.06 + A.run * .08) * amp; pt = (k < .4 ? .6 * (1 - k / .4) : -.3 * sin((k - .4) / .6 * PI)) * amp; }
    A.offN[i] = Lst > .01 ? off / (Lst * .5) : 0;
    const bx = x * lerp(.11, .15, A.low) + (A.idle === 'shift' && i === 1 ? -.03 * sin(A.idleK * PI) : 0), bz = A.low * (i ? -.08 : .16) + (o.stance ? o.stance * (i ? -.08 : .1) : 0);
    _t4.set(bx + dx * off, .085 + lift + max(0, pt) * .05, bz + dz * off); if (A.air > .01) { _t4.set(lerp(_t4.x, bx * .9, A.air), lerp(_t4.y, i ? .3 : .44, A.air), lerp(_t4.z, i ? -.12 : .17, A.air)); pt *= 1 - A.air * .6; } r.body.localToWorld(_t4);
    const pole = _t1.set(x * .15, A.low * .3, 1).applyQuaternion(_qd); ik2(r, B['thigh' + S], B['shin' + S], B['foot' + S], _t4, pole);
    _eu.set(pt, x * .08, 0, 'YXZ'); _qe.setFromEuler(_eu); _qb.copy(_qd).multiply(_qe); setWQ(B['foot' + S], _qb); }
  // ---- gövde ve baş ----
  A.twist = lerp(A.twist, o.twist || 0, min(1, dt * (o.twistK || 10))); const lean = A.run * .16 * dz + (o.lean || 0) - A.low * .18, br = sin(A.t * 1.7) * .012 * (1 + A.run);
  B.spine.rotation.set(lean * .5 + br + A.hit * A.hz * .3, -pyaw * .6 + A.twist * .45, -proll * .7 - A.hit * A.hx * .25 - A.lx * .015);
  B.chest.rotation.set(lean * .5 + br * .7 + A.hit * A.hz * .2, -pyaw * .5 + A.twist * .55, -proll * .3);
  if (A.idle === 'look') A.look = sin(A.idleK * PI * 2) * .7; else A.look *= 1 - min(1, dt * 4);
  _eu.set(-(o.pitch || 0) * .8 + A.hit * A.hz * .45 + (A.idle === 'check' ? .45 * sin(A.idleK * PI) : 0), (o.lookY || 0) + A.look, (o.roll || 0) - A.hit * A.hx * .3, 'YXZ'); _qe.setFromEuler(_eu); _qb.copy(_qd).multiply(_qe);
  B.chest.getWorldQuaternion(_qc); _qc.slerp(_qb, .5); setWQ(B.neck, _qc); setWQ(B.head, _qb);
  // ---- boşta kalınca küçük hareketler ----
  if (A.idle) { A.idleK += dt / (A.idle === 'look' ? 3 : 1.8); if (A.idleK >= 1) A.idle = ''; }
  else if (sp < .2 && !o.busy) { A.idleT -= dt; if (A.idleT <= 0) { A.idle = ['look', 'shift', o.mode === 'gun' ? 'check' : 'look'][floor(random() * 3)]; A.idleK = 0; A.idleT = rnd(5, 10); } } else A.idleT = max(A.idleT, 2);
  if (o.mode === 'gun') gunArms(r, o, dt); else { const P = A.plan; freeArm(r, 'L', P.U.L, P.F.L, P.kr); freeArm(r, 'R', P.U.R, P.F.R, P.kr); if (r.fl) { r.fl.material.opacity = o.muz ? 1 : 0; r.fl.material.rotation = random() * 6; } }
}

// ---- silahlı üst gövde ----
const GRIP = { a: V(0, -.3, 1), n: V(1, 0, 0) }, SUP = { a: V(-.35, .1, 1), n: V(-.35, 1, 0) }, SUPP = { a: V(0, -.3, 1), n: V(-1, .25, 0) }, UPN = { a: V(0, 0, 1), n: V(0, 1, 0) };
const RELK = { // sol el yolu: g=silaha göre, b=gövdeye göre, s=destek noktası, m=şarjör yerinde
  mag: [[0, 's'], [.15, 'm'], [.3, 'drop'], [.47, 'b', [.1, .98, .16]], [.66, 'm', [0, -.1, 0]], [.76, 'm'], [.86, 'ch'], [.92, 'ch2'], [1, 's']],
  shotgun: [[0, 's'], [.12, 'b', [.12, .99, .14]], [.25, 'g', [0, -.06, .1]], [.37, 'b', [.12, .99, .14]], [.5, 'g', [0, -.06, .1]], [.62, 'b', [.12, .99, .14]], [.75, 'g', [0, -.06, .1]], [.86, 's'], [1, 's']] };
const CHG = { rifle: [[0, .075, -.02], [0, .075, -.09]], pistol: [[0, .05, .12], [0, .05, .03]], rail: [[.045, .06, -.02], [.045, .06, -.1]] };
function gunPlan(r, o, dt) {
  const A = r.an, pist = o.gun === 'pistol'; A.ready = lerp(A.ready, o.ready, min(1, dt * (o.ready > A.ready ? 14 : 5))); const rd = A.ready; A.sw = lerp(A.sw || 0, o.sprint ? 1 : 0, min(1, dt * 8));
  const rl = o.rl >= 0 ? o.rl : -1, rp = rl >= 0 ? sin(min(1, rl * 1.4) * PI * .5) * (rl > .9 ? (1 - rl) * 10 : 1) : 0, swp = o.sw > 0 ? sin(o.sw * PI) : 0, mt = o.mt >= 0 ? sin(o.mt * PI) : 0, ch = A.idle === 'check' ? sin(A.idleK * PI) : 0;
  A.rec = max(0, A.rec - dt * 9); if (o.kick > (A.kick0 || 0) + .001) A.rec = min(1.2, A.rec + o.kick * .9); A.kick0 = o.kick;
  // nişan duruşu: uzun silahta gövde yan döner, tabancada karşıya bakar
  o.twist = (pist ? -.08 : -.58) * rd + (-.2) * (1 - rd) * (1 - A.sw) + mt * .7 - rp * .1; o.twistK = 12; o.lean = (o.lean || 0) + mt * .15 + rp * .06; o.busy = rd > .3 || rl >= 0;
  A.g = { rd, rl, rp, swp, mt, ch, pist }; }
function gunArms(r, o, dt) {
  const A = r.an, B = r.B, G = r.guns[o.gun], gw = o.gun, s = r.scale; if (!G) return; const { rd, rl, rp, swp, mt, ch, pist } = A.g;
  B.chest.updateWorldMatrix(true, false); _t4.set(-.12 - BR.chest[1], 1.39 - BR.chest[2], .05 - BR.chest[3]); B.chest.localToWorld(_t4); r.body.worldToLocal(_t4); r.hold.position.copy(_t4);
  const lowP = .55, aimP = -(o.pitch || 0);
  const px = lerp(lowP, aimP, rd) * (1 - A.sw) + .85 * A.sw + rp * .32 + swp * 1.1 - A.rec * .14 + ch * -.1 - mt * .3, py = lerp(.35, 0, rd) * (1 - A.sw) + .75 * A.sw + mt * -1.0 + ch * .3, pz = lerp(-.2, 0, rd) * (1 - A.sw) + .5 * A.sw + rp * .55 + ch * .8;
  _eu.set(px, py, pz, 'YXZ'); r.hold.quaternion.setFromEuler(_eu);
  r.hold.position.x += A.sw * .1 + rp * .04 - (pist ? 0 : .0) + mt * .05; r.hold.position.y += -.05 * (1 - rd) - A.sw * .1 - rp * .06 - swp * .15 + ch * .04; r.hold.position.z += -A.rec * .05 - rp * .07 + mt * .12 - (1 - rd) * .03;
  if (G.pump) G.pump.position.z = G.pump0 - (gw === 'shotgun' && rl > .86 ? sin((rl - .86) / .14 * PI) * .1 : 0) - (o.pump || 0);
  r.hold.updateMatrixWorld(true); G.g.getWorldQuaternion(_qe);
  // sağ el kabzada
  const gp = _t4.set(...G.hands.r); G.g.localToWorld(gp); const aR = _b1.copy(GRIP.a).applyQuaternion(_qe), nR = _t1.copy(GRIP.n).applyQuaternion(_qe);
  const wR = _a6.copy(gp).addScaledVector(aR.clone().normalize(), -.06 * s).addScaledVector(nR.clone().normalize(), -.035 * s);
  ik2(r, B.armR, B.foreR, B.handR, wR, _t2.set(-.6, -1, -.25).applyQuaternion(_qd)); handTo(r, 'R', aR.clone(), nR.clone());
  // sol el: destek, ya da doldurma yolu
  let L = null, ori = pist ? SUPP : SUP; const sup = () => pist ? V(G.hands.r[0] + .035, G.hands.r[1] - .012, G.hands.r[2]) : V(...G.hands.l);
  if (rl >= 0) { const keys = gw === 'shotgun' ? RELK.shotgun : RELK.mag; let j = 0; while (j < keys.length - 2 && rl > keys[j + 1][0]) j++; const k0 = keys[j], k1 = keys[j + 1], t = ease(clamp((rl - k0[0]) / (k1[0] - k0[0]), 0, 1));
    const P0 = relPt(G, gw, k0, sup), P1 = relPt(G, gw, k1, sup); L = P0.lerp(P1, t); ori = rl > .08 && rl < .9 ? UPN : ori;
    if (G.mag) { const has = (rl > .14 && rl < .3) || (rl > .44 && rl < .77), gone = rl >= .3 && rl <= .44; if (rl >= .3 && !A.dropped) { A.dropped = 1; dropClone(G.mag, -1.2); } if (rl < .2) A.dropped = 0;
      G.mag.visible = !gone; if (has) { const lp = L.clone(); G.mag.position.copy(lp).add(V(0, .045, -.01)); } else { G.mag.position.copy(G.mag0); } } }
  else { if (G.mag) { G.mag.visible = true; G.mag.position.copy(G.mag0); } A.dropped = 0; }
  if (L) { G.g.localToWorld(L); } else { L = sup(); G.g.localToWorld(L); }
  const aL = _b2.copy(ori.a).applyQuaternion(_qe), nL = _t3.copy(ori.n).applyQuaternion(_qe); const wL = L.addScaledVector(aL.clone().normalize(), -.06 * s).addScaledVector(nL.clone().normalize(), -.035 * s);
  ik2(r, B.armL, B.foreL, B.handL, wL, _t2.set(.55, -1, -.1).applyQuaternion(_qd)); handTo(r, 'L', aL.clone(), nL.clone());
  if (r.fl) { r.fl.material.opacity = o.muz ? 1 : 0; r.fl.material.rotation = random() * 6; } }
function relPt(G, gw, k, sup) { const t = k[1]; if (t === 's') return sup(); if (t === 'g') return V(...k[2]);
  if (t === 'b') { _t1.set(...k[2]); G.g.parent.parent.localToWorld(_t1); G.g.worldToLocal(_t1); return _t1.clone(); }
  if (t === 'm' || t === 'drop') { const m0 = G.mag0 ? G.mag0.clone() : V(0, -.1, .1); m0.y -= .05; if (t === 'drop') m0.add(V(-.06, -.22, -.04)); if (k[2]) m0.add(V(...k[2])); return m0; }
  const c = CHG[gw] || CHG.rifle; return V(...(t === 'ch' ? c[0] : c[1])); }

// ---- serbest kollar: yağmacı, bombacı, boss ----
function freePlan(r, o, dt, sp, amp) {
  const A = r.an, k = o.kind, st = o.st, t = A.stT; let kr = min(1, dt * 10), U = { L: null, R: null }, F = { L: null, R: null }, tw = 0, lean = 0, drop = 0;
  const wsw = (x, i) => { const q = -A.offN[i ? 0 : 1] * .45 * amp - .05; return [swingDir(x, q), swingDir(x, q + .25 + A.run * 1.2, .06)]; };
  for (const [S, x, i] of [['L', 1, 0], ['R', -1, 1]]) { const [u, f] = A.run > .5 ? [swingDir(x, -A.offN[1 - i] * .9 * amp + .15), swingDir(x, -A.offN[1 - i] * .9 * amp + 1.6, .05)] : wsw(x, i); U[S] = u; F[S] = f; }
  if (k === 'runner') {
    if (o.awake && st !== 'wind' && st !== 'lunge' && sp < 2) { U.R = V(-.25, -.75, .6); F.R = V(-.1, .2, 1); U.L = V(.3, -.8, .45); F.L = V(.15, -.05, 1); drop = .05; }
    if (st === 'wind') { if (A.stT < dt * 1.5) A.var = random() < .5 ? 1 : 0; const kk = ease(min(1, t / .3)); kr = min(1, dt * 16);
      if (A.var) { U.R = V(-.35, .78, -.3); F.R = V(-.1, .45, -.9); tw = -.45 * kk; lean = -.15 * kk; } else { U.R = V(-.95, .15, -.25); F.R = V(-.45, .15, -.88); tw = -.75 * kk; }
      U.L = V(.35, -.35, .85); F.L = V(.2, -.05, 1); drop = .06; }
    if (st === 'lunge' || (A.pst === 'lunge' && t < .25)) { const kk = eOut(min(1, (st === 'lunge' ? t : .16 + t) / .2)); kr = 1;
      if (A.var) { U.R = V(-.35, .78, -.3).lerp(V(.15, -.5, .85), kk); F.R = V(-.1, .45, -.9).lerp(V(.25, -.6, .75), kk); tw = lerp(-.45, .5, kk); lean = lerp(-.15, .45, kk); }
      else { U.R = V(-.95, .15, -.25).lerp(V(.6, -.05, .8), kk); F.R = V(-.45, .15, -.88).lerp(V(.85, .0, .45), kk); tw = lerp(-.75, .65, kk); lean = .2 * kk; }
      U.L = V(.4, -.5, -.3); F.L = V(.3, -.6, -.2); drop = .12; } }
  else { // bombacı ve boss
    if (o.awake && sp < 1.5 && !st.includes('wind') && st !== 'charge') { U.R = V(-.15, -.9, .35); F.R = V(-.05, -.1, 1); }
    const thr = st === 'wind' || st === 'bwind';
    if (thr) { const kk = ease(min(1, t / .35)); kr = min(1, dt * 9); U.R = V(-.6, .45, -.55); F.R = V(-.1, 1, -.25); U.L = V(.25, .1 + (o.pitch || 0), 1); F.L = V(.1, .15 + (o.pitch || 0), 1); tw = -.55 * kk; lean = -.2 * kk; }
    if (!thr && (A.pst === 'wind' || A.pst === 'bwind') && t < .5) { if (t < dt * 1.5) { A.thrT = A.t; } const kk = eOut(min(1, t / .22)); kr = 1; U.R = V(-.6, .45, -.55).lerp(V(.25, -.45, .85), kk); F.R = V(-.1, 1, -.25).lerp(V(.35, -.55, .75), kk); tw = lerp(-.55, .55, kk); lean = lerp(-.2, .35, kk); }
    if (r.nade) r.nade.visible = !(A.thrT && A.t - A.thrT < 1.1);
    if (st === 'charge') { U.L = V(.3, -.55, -.75); F.L = V(.2, -.4, -.9); U.R = V(-.3, -.55, -.75); F.R = V(-.2, -.4, -.9); lean = .45; }
    if (st === 'cwind') { const kk = ease(min(1, t / .5)); U.L = V(.75, .55, .15); F.L = V(.4, .9, .2); U.R = V(-.75, .55, .15); F.R = V(-.4, .9, .2); drop = .22 * kk; lean = .15; }
    if (st === 'fwind' || st === 'burst') { const p = o.pitch || 0; U.R = V(-.08, sin(p), cos(p)); F.R = V(-.02, sin(p) + .02, cos(p)); U.L = V(.3, -.5, .8); F.L = V(.1, .1, 1); tw = -.3; }
  }
  o.twist = tw; o.twistK = kr > .5 ? 30 : 12; o.lean = lean; o.drop = drop; o.busy = o.awake; A.plan = { U, F, kr }; }

// ---- düşen silah, şarjör ve bombalar ----
function dropClone(obj, vy = 0, v = 1.5) { obj.updateWorldMatrix(true, false); const c = obj.clone(); obj.matrixWorld.decompose(c.position, c.quaternion, c.scale); c.visible = true; c.traverse(m => { m.visible = true; }); fx.add(c);
  const a = random() * 6.28; drops.push({ o: c, vx: cos(a) * v * random(), vy, vz: sin(a) * v * random(), w: V(rnd(-6, 6), rnd(-6, 6), rnd(-6, 6)), t: 0 }); }
function updDrops(dt) { for (const d of drops) { d.t += dt; if (d.rest) continue; d.vy -= 9.8 * dt; d.o.position.x += d.vx * dt; d.o.position.y += d.vy * dt; d.o.position.z += d.vz * dt; d.o.rotation.x += d.w.x * dt; d.o.rotation.y += d.w.y * dt; d.o.rotation.z += d.w.z * dt;
    if (d.o.position.y < .04) { d.o.position.y = .04; d.vy *= -.25; d.vx *= .5; d.vz *= .5; d.w.multiplyScalar(.4); if (abs(d.vy) < .4) { d.rest = 1; d.o.rotation.x = Math.round(d.o.rotation.x / (PI / 2)) * PI / 2; d.o.rotation.z = Math.round(d.o.rotation.z / (PI / 2)) * PI / 2; } } }
  for (let i = drops.length - 1; i >= 0; i--) if (drops[i].t > 14 || drops.length > 30 && i === 0) { fx.remove(drops[i].o); drops.splice(i, 1); } }

// ---- ölüm: dizler çözülür, gövde vuruş yönüne devrilir, yerde hafifçe seker ----
function killRig(r, hitA, faceA) { const A = r.an; const rel = adiff(hitA, faceA), v = abs(rel) > 2.2 ? 0 : abs(rel) < .9 ? 1 : 2;
  A.dead = { t: 0, v, side: rel > 0 ? -1 : 1, h0: A.hipY || .93, tw: rnd(-.4, .4) };
  if (r.hold) { const G = r.guns[r.w]; if (G) dropClone(G.g, 1.5, 1.2); r.hold.visible = false; } if (r.nade && r.nade.visible) { dropClone(r.nade, 1, 1.5); r.nade.visible = false; } if (r.fl) r.fl.material.opacity = 0; if (r.visor) r.visor.material.emissive.set('#000'); }
function deathAnim(r, dt) { const A = r.an, D = A.dead, B = r.B; D.t += dt; const t = D.t, k1 = ease(clamp(t / .28, 0, 1)), k2 = clamp((t - .16) / .55, 0, 1), e2 = k2 * k2, land = t > .71 ? Math.exp(-(t - .71) * 7) * sin((t - .71) * 22) * .07 : 0;
  const fall = e2 * 1.5 + land; r.body.rotation.set(D.v === 0 ? -fall : D.v === 1 ? fall * 1.01 : 0, D.tw * e2, D.v === 2 ? D.side * fall : 0); r.body.position.y = e2 * .11;
  B.hips.position.set(0, lerp(lerp(D.h0, .56, k1), .9, k2), 0); B.hips.rotation.set(0, 0, 0); r.g.updateMatrixWorld(true); r.body.getWorldQuaternion(_qd);
  for (let i = 0; i < 2; i++) { const S = i ? 'R' : 'L', x = i ? -1 : 1; _t4.set(x * (.12 + k2 * .05 * (i ? 1.5 : 1)), .085, (D.v === 1 ? -.12 : .12) * k2 + (i ? .05 : -.04)); r.body.localToWorld(_t4); ik2(r, B['thigh' + S], B['shin' + S], B['foot' + S], _t4, _t1.set(x * .2, 0, 1).applyQuaternion(_qd)); }
  B.spine.rotation.set(.35 * k1 * (1 - k2) + (D.v === 0 ? -.15 : .1) * k2, 0, 0); B.chest.rotation.set(.2 * k1 * (1 - k2), 0, 0); B.neck.rotation.set(.35 * k1 * (1 - k2) + (D.v === 0 ? -.3 : .25) * k2, D.tw * k2, 0); B.head.rotation.set(0, D.tw * .5 * k2, 0);
  for (const [S, x] of [['L', 1], ['R', -1]]) freeArm(r, S, V(x * .15, -1, .05).lerp(V(x * .75, -.35, D.v === 1 ? -.35 : .35), k2), V(x * .1, -1, .2).lerp(V(x * .6, -.2, D.v === 1 ? -.5 : .5), k2), min(1, dt * 8)); }
function resetRig(r) { const A = r.an; A.dead = null; A.t = undefined; r.body.rotation.set(0, 0, 0); r.body.position.set(0, 0, 0); if (r.hold) r.hold.visible = true; if (r.nade) r.nade.visible = true; for (const k of ['uL', 'uR', 'fL', 'fR']) delete A[k]; }
/* ---------- Efekt havuzları ---------- */
const PMAX = 700, _o = new THREE.Object3D(), _c = new THREE.Color(), fx = new THREE.Group(); scene.add(fx);
const pool = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); m.count = 0; scene.add(m); return m; };
const add1 = o => new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, ...o });
const pIM = pool(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: .6, metalness: .3 }), PMAX), kIM = pool(new THREE.BoxGeometry(1, 1, 1), add1(), PMAX), bIM = pool(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, -.5), add1(), 260), gIM = pool(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, -.5), add1({ opacity: .28 }), 260);
let sIM = null, fIM = null, dIM = null, dN = 0, decals = []; const beams = [], rings = [];
let parts = [], shots = [], nades = [], bodies = [], drops = [], foes = [], orbs = [], P, hunter, state = 'menu', tm = 0, stop = 0, shakeV = 0, hurtV = 0, kickV = 0, msgT = 0, tipT = 0, flow = null, flowT = 0, stat, cp = 0, groups = [], done = false; const tips = {}, kickD = V();
function buildPools() {
  sIM = pool(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: TEX.puff, transparent: true, depthWrite: false, opacity: .4 }), PMAX); fIM = pool(new THREE.PlaneGeometry(1, 1), add1({ map: TEX.puff }), PMAX);
  const t = textTex(256, 256, (q, W) => { const r = seeded(9); q.translate(W / 2, W / 2); for (let i = 0; i < 70; i++) { const a = r() * 6.3, d = r() * r() * W * .42, s = 6 + r() * 26 * (1 - d / W); q.globalAlpha = .25 + r() * .4; q.fillStyle = '#fff'; q.beginPath(); q.ellipse(cos(a) * d, sin(a) * d, s, s * (.5 + r() * .5), a, 0, 7); q.fill(); } });
  dIM = pool(new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2), new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: .25, polygonOffset: true, polygonOffsetFactor: -3 }), 160); dIM.receiveShadow = true; dIM.renderOrder = 2; MIR_.hide.push(dIM);
}
function decal(x, z, s, col) { if (!onFloor(x, z)) return; const i = dN++ % 160; _o.position.set(x, .016 + (i % 20) * .0004, z); _o.rotation.set(0, random() * 6, 0); _o.scale.set(s, 1, s); _o.updateMatrix(); dIM.setMatrixAt(i, _o.matrix); dIM.setColorAt(i, _c.set(col)); dIM.count = min(160, dN); dIM.instanceMatrix.needsUpdate = dIM.instanceColor.needsUpdate = true; }
// kind 0: kırıntı ve kovan, 1: kıvılcım, 2: duman, 3: alev
const part = (x, y, z, vx, vy, vz, l, col, s, gr, kind) => { if (parts.length < PMAX * 2) parts.push({ x, y, z, vx, vy, vz, l, m: l, c: col, s, gr, kind }); };
const CC = {}; const colr = (c, k = 1) => CC[c + k] ||= new THREE.Color(c).multiplyScalar(k);
function sparks(x, y, z, n, col, v = 6, dx = 0, dz = 0) { const c = colr(col, 4); for (let i = 0; i < n; i++) { const a = random() * 6.28, q = random() * v; part(x, y, z, cos(a) * q + dx * v * random(), rnd(.2, .8) * v, sin(a) * q + dz * v * random(), rnd(.12, .5), c, rnd(.02, .045), 14, 1); } }
function chips(x, y, z, n, col, v = 4, s = .06) { const c = colr(col); for (let i = 0; i < n; i++) { const a = random() * 6.28, q = random() * v; part(x, y, z, cos(a) * q, rnd(.4, 1) * v, sin(a) * q, rnd(.4, 1.1), c, s * rnd(.5, 1.4), 12, 0); } }
function smoke(x, y, z, n, s = .5, col = '#4a3f40', up = 1) { const c = colr(col); for (let i = 0; i < n; i++) part(x + rnd(-.2, .2) * s * 2, y, z + rnd(-.2, .2) * s * 2, rnd(-.7, .7), rnd(.3, 1.3) * up, rnd(-.7, .7), rnd(.6, 1.5), c, s * rnd(.8, 1.7), -.2, 2); }
function fire(x, y, z, n, s, col = '#ff7a20', v = 5) { const c = colr(col, 2.2); for (let i = 0; i < n; i++) { const a = random() * 6.28, q = random() * v; part(x, y, z, cos(a) * q, random() * v * .7, sin(a) * q, rnd(.14, .42), c, s * rnd(.6, 1.4), -2, 3); } }
function ringFx(x, z, r, col, T = .35, w = .16) { const m = new THREE.Mesh(new THREE.RingGeometry(1 - w, 1, 48).rotateX(-PI / 2), add1({ color: colr(col, 3) })); m.position.set(x, .06, z); fx.add(m); rings.push({ m, r, t: 0, T }); }
function beam(a, b, col, w = .05, T = .16) { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, .5), add1({ color: colr(col, 5) })); m.position.copy(a); m.lookAt(b); m.scale.set(w, w, a.distanceTo(b)); fx.add(m); beams.push({ m, t: T, T, w }); }
const say = (t, s = '', d = 2.4) => { $('msg').innerHTML = ''; const a = document.createElement('b'), b = document.createElement('span'); a.textContent = t; b.textContent = s; $('msg').append(a, b); $('msg').className = 'on'; msgT = d; };
const tip = (k, t) => { if (tips[k]) return; tips[k] = 1; $('tip').textContent = t; $('tip').className = 'on'; tipT = 5; };
let shakeK = store.get('lci-shake', calm ? 0 : 100); const shake = v => shakeV = min(1, shakeV + v * shakeK / 100);

/* ---------- Kurulum ---------- */
// yerleşik düşmanlar uyur, sen yaklaşınca ya da ateş edince uyanır; gruplar bölge tanımından (04b_city.js) gelir
function spawn(k, x, z, g, awake, el) { const D = CFG.foe[k], E = el && LEVEL.elites[el], e = { k, x, z, a: g.boss ? PI : rnd(0, 6.28), hp: E ? E.hp : D.hp, full: E ? E.hp : D.hp, r: D.r * (E ? 1.2 : 1), h: D.h * (E ? E.scale : 1), st: 'idle', t: rnd(0, .5), low: false, awake: !!awake, flash: 0, hitA: 0, muz: 0, m: makeFoe(k), vx: 0, vz: 0, g, cd: rnd(.4, 1.4), n: 0, big: k === 'boss' || k === 'baron', elite: E || null };
  if (!free(x, z, .36)) { const i = navI(x, z); e.x = (i % NAV.nx + .5) * NAV.s; e.z = (floor(i / NAV.nx) + .5) * NAV.s; } if (E) { e.m.g.scale.setScalar(E.scale); e.m.scale = E.scale; } scene.add(e.m.g); foes.push(e); return e; }
function newGame(from = 0) {
  for (const e of foes) scene.remove(e.m.g); for (const b of bodies) scene.remove(b.g); for (const o of [...orbs, ...nades]) fx.remove(o.g); fx.clear(); foes = []; bodies = []; shots = []; nades = []; drops = []; orbs = []; parts = []; beams.length = rings.length = 0;
  if (!hunter) { hunter = makeHunter(); scene.add(hunter.g); } resetRig(hunter); cp = from; const [x, z, a] = LEVEL.cps[from]; queue = [];
  P = { x, z, a, vx: 0, vz: 0, hp: maxHp(), r: CFG.r, low: false, dash: 0, dcd: 0, cd: 0, w: SV.w, am: {}, rs: {}, rel: 0, relT: 1, sw: 0, kick: 0, muz: 0, flash: 0, hitA: 0, inv: 1, ch: 100, aim: 0, bloom: 0, tx: x + cos(a) * 6, tz: z + sin(a) * 6, ty: 1.2 }; hunter.wield(P.w); restock();
  if (!from || !stat) stat = { t: 0, kills: 0, shots: 0, hits: 0, deaths: 0 }; groups = LEVEL.groups.map(g => ({ ...g, on: false, off: g.seg < from })); done = false; gateBox.lock = false; gateBox.open = from >= LEVEL.gateCp; gateBox.o = gateBox.open ? 1 : 0; setGate(gateBox.o); buildNav();
  U.uAlarm.value = 0; for (const b of BARREL) { b.on = true; b.hp = 30; b.g.visible = true; } for (const d of DOORS) d.t = 0;
  for (const g of groups) if (!g.off && !g.at) { g.on = true; for (const [k, a2, b2, el] of g.f) spawn(k, a2, b2, g, false, el); } placeItems(from); camSnap = true; flow = null;
}

/* ---------- Hasar ve ölüm ---------- */
const BLOOD = { runner: '#4adf9a', gunner: '#b05aff', bomber: '#5aa8ff', boss: '#ff6a3a', baron: '#ff4ad0' };
function wake(e, chain = true) { if (e.awake) return; e.awake = true; e.st = 'idle'; e.t = rnd(.1, .5); if (chain) for (const o of foes) if (o !== e && hypot(o.x - e.x, o.z - e.z) < 8) wake(o, false); }
function hurtFoe(e, d, a, kb = 1, y = 1.2) {
  if (e.dead) return; wake(e); e.hp -= d; e.flash = .16; e.hitA = a; stat.hits++; if (!e.big) { const kq = e.elite ? .25 : 1; kb *= kq; e.vx += cos(a) * kb * 3; e.vz += sin(a) * kb * 3; if (kb > .8 && e.st !== 'lunge') { e.st = 'stun'; e.t = .28; } }
  sparks(e.x - cos(a) * .2, y, e.z - sin(a) * .2, 3, BLOOD[e.k], 5, cos(a), sin(a)); chips(e.x, y, e.z, 2, BLOOD[e.k], 3, .035); if (random() < .3) decal(e.x + cos(a) * rnd(.4, 1.2), e.z + sin(a) * rnd(.4, 1.2), rnd(.3, .8), colr(BLOOD[e.k], .35).getStyle()); SFX.hit(); P.ch = min(100, P.ch + d * .11); hitMark = .12;
  if (e.hp <= 0) kill(e, a, kb); else if (e.big && e.hp < e.full * .5 && !e.half) { const B = LEVEL.boss; e.half = 1; DOORS[B.door].t = 3; for (let i = 0; i < 3; i++) queue.push({ t: .5 + i * .5, k: e.k === 'baron' && i === 2 ? 'gunner' : 'runner', d: B.door, g: e.g }); say(B.half, 'Kapıya dikkat'); SFX.alarm(); }
}
let queue = [], hitMark = 0;
function kill(e, a, kb) {
  e.dead = true; stat.kills++; killRig(e.m, a, e.a); const b = e.m; b.sl = { vx: cos(a) * (2 + kb * 4) * (e.big ? .2 : 1), vz: sin(a) * (2 + kb * 4) * (e.big ? .2 : 1), vy: kb > 1.2 ? rnd(3, 5) : 0, y: 0 }; bodies.push(b); decal(e.x + cos(a) * .7, e.z + sin(a) * .7, e.big ? 4 : rnd(1.5, 2.2), colr(BLOOD[e.k], .3).getStyle()); chips(e.x, 1, e.z, 9, BLOOD[e.k], 5, .06); SFX.kill(); stop = max(stop, e.big ? .25 : .03); hitMark = .25; shake(.12); earn(e.big ? LEVEL.boss.cr : e.elite ? e.elite.cr : { runner: 15, gunner: 25, bomber: 40 }[e.k], e.x, e.z);
  if (e.big) { shake(1); explode(e.x, e.z, 3, 0, true); done = true; U.uAlarm.value = 0; for (const o of foes) if (!o.dead) hurtFoe(o, 999, random() * 6, 1); queue = []; const L = LEVEL; setTimeout(() => { if (LEVEL === L && done) say(...L.boss.end, 6); }, 1200); if (L.exit[2]) { DOORS[L.boss.door].t = 1e9; SV.open = [...new Set([...SV.open, L.exit[2]])]; Object.assign(SV, { lv: L.exit[2], cp: 0 }); } save(); }
  else if (e.elite) { shake(.6); say(`${e.elite.n} indi`, `${e.elite.cr} kredi, ödül silahını al`, 3); item(e.elite.drop, e.x, e.z); }
  else { if (random() < (P.hp < maxHp() * .5 ? .55 : .25)) orb(e.x, e.z); if (random() < (lowAmmo() ? 1 : .55)) item('mag', e.x + rnd(-.7, .7), e.z + rnd(-.7, .7)); }
}
function orb(x, z) { const g = new THREE.Group(), m = new THREE.Mesh(new THREE.OctahedronGeometry(.16), new THREE.MeshBasicMaterial({ color: colr('#30ff90', 2.6) })); g.add(m); const l = new THREE.Mesh(new THREE.RingGeometry(.3, .35, 24).rotateX(-PI / 2), add1({ color: colr('#30ff90', 2) })); l.position.y = -.5; g.add(l); g.position.set(x, .55, z); fx.add(g); orbs.push({ x, z, g, m, t: 25 }); }
function hurtP(d, sx, sz) { if (state !== 'play' || P.inv > 0) return; P.hp -= d; P.flash = .2; P.hitA = atan2(P.z - sz, P.x - sx); hurtV = min(1, hurtV + .25 + d * .02); shake(.18 + d * .01); SFX.hurt(); if (P.hp <= 0) { P.hp = 0; state = 'dead'; stat.deaths++; stop = .12; setTimeout(() => endScreen(), 1700); } }
function explode(x, z, r, dmg, own) {
  fire(x, .8, z, 34, 1.7 * r / 3, '#ff5a14', 8); fire(x, 1, z, 11, 1.3 * r / 3, '#ffa040', 5); fire(x, .9, z, 4, 1 * r / 3, '#fff0c0', 2); sparks(x, .7, z, 34, '#ffb040', 13); smoke(x, 1, z, 14, 1.2, '#3a3032', 2); chips(x, .5, z, 16, '#2a2422', 9, .08); decal(x, z, r * 1.3, '#0b0908'); ringFx(x, z, r * 1.25, '#ff8a30', .3, .05); blink(x, 1.5, z, '#ff8a30', 105, .4); shake(clamp(1.2 - hypot(x - P.x, z - P.z) * .05, .2, .9)); SFX.boom(); stop = max(stop, .035);
  if (dmg) { for (const e of foes) if (!e.dead) { const d = hypot(e.x - x, e.z - z); if (d < r + e.r) hurtFoe(e, dmg * (own ? 1 + .25 * SV.up.nade : .5) * (1 - .55 * d / (r + e.r)), atan2(e.z - z, e.x - x), 1.5, 1); } const d = hypot(P.x - x, P.z - z); if (d < r) hurtP((own ? .28 : 1) * dmg * (1 - .5 * d / r), x, z); }
  for (const b of BARREL) if (b.on && hypot(b.x - x, b.z - z) < r) { b.hp = 0; queue.push({ t: rnd(.08, .22), barrel: b }); }
}
function popBarrel(b) { if (!b.on) return; b.on = false; b.g.visible = false; explode(b.x, b.z, 3.8, 100, true); }

/* ---------- Atış ---------- */
function shoot(x, y, z, a, vy, v, dmg, own, col, kb = .3, w = .05, len = 1) { shots.push({ x, y, z, vx: cos(a) * v, vy: vy * v, vz: sin(a) * v, l: own ? 1.1 : 3, dmg, own, c: col, kb, w, len, t: 0 }); }
const OWN = new THREE.Color(), EN = new THREE.Color(3.2, .32, .16), ENB = new THREE.Color(3, .8, .1); const GC2 = Object.fromEntries(Object.entries(GUN).map(([k, g]) => [k, new THREE.Color(...g.col)]));
function impact(x, y, z, vx, vz, own) { const l = hypot(vx, vz) || 1; sparks(x, y, z, own ? 6 : 4, own ? '#ffc060' : '#ff5030', 6, -vx / l, -vz / l); if (random() < .5) chips(x, y, z, 2, '#5a4a48', 3, .04); if (random() < .35) smoke(x, y, z, 1, .3); if (random() < .3) blink(x, y + .2, z, own ? '#ffb060' : '#ff4020', 9, .1); if (random() < .4) SFX.clang(); }
function updShots(dt) {
  for (const s of shots) { s.l -= dt; s.t += dt; const n = ceil(hypot(s.vx, s.vz) * dt / .16);
    for (let i = 0; i < n && s.l > 0; i++) { const q = dt / n; s.x += s.vx * q; s.y += s.vy * q; s.z += s.vz * q;
      if (s.y < .03) { if (onFloor(s.x, s.z)) { impact(s.x, .05, s.z, s.vx, s.vz, s.own); if (random() < .4) decal(s.x, s.z, .25, '#0d0b0b'); s.l = 0; break; } if (s.y < -25) { s.l = 0; break; } }
      if (s.y < 6.4 && solidH(s.x, s.z) > s.y && s.y > 0) { impact(s.x - s.vx * .006, s.y, s.z - s.vz * .006, s.vx, s.vz, s.own); s.l = 0; break; }
      for (const b of BARREL) if (b.on && s.y < b.h && hypot(b.x - s.x, b.z - s.z) < b.r) { impact(s.x, s.y, s.z, s.vx, s.vz, s.own); if (s.own) { b.hp -= s.dmg; if (b.hp <= 0) popBarrel(b); } s.l = 0; break; } if (s.l <= 0) break;
      if (s.own) { for (const e of foes) if (!e.dead && hypot(e.x - s.x, e.z - s.z) < e.r + .12 && s.y < e.h * (e.low ? .62 : 1) + .08) { hurtFoe(e, s.dmg, atan2(s.vz, s.vx), s.kb, s.y); s.l = 0; break; } }
      else if (state === 'play' && hypot(P.x - s.x, P.z - s.z) < P.r + .08 && s.y < (P.low ? (P.over ? 1.12 : .92) : 1.72)) { if (P.inv > 0) { if (!s.nm) s.nm = 1; } else { hurtP(s.dmg, s.x - s.vx, s.z - s.vz); s.l = 0; } } } }
  shots = shots.filter(s => s.l > 0);
}
const _mz = V();
function fireGun() {
  const G = GUN[P.w]; if (P.am[P.w] <= 0) { if (P.rs[P.w] > 0) { SFX.empty(); reload(); P.cd = .25; } else melee(); return; } P.am[P.w]--; P.cd = 1 / G.rate; P.muz = .05; P.kick = 1; stat.shots += 1; SFX[P.w](); shake(G.loud * .55); kickD.set(-cos(P.a), 0, -sin(P.a)).multiplyScalar(G.kick * .34); kickV = max(kickV, G.kick * .5);
  hunter.muz.getWorldPosition(_mz); const yy = P.low ? (P.over ? 1.12 : .74) : 1.34; const mx = P.x + cos(P.a) * .55, mz = P.z + sin(P.a) * .55; let my = yy; if (!P.low || P.over) my = max(my, 1.1);
  const D = max(1.5, hypot(P.tx - mx, P.tz - mz)), slope = clamp((P.ty - my) / D, -.35, .3); blink(_mz.x, _mz.y + .15, _mz.z, P.w === 'rail' ? '#50c8ff' : '#ff9a40', P.w === 'rifle' ? 26 : P.w === 'pistol' ? 30 : 70, .07); wakeNear(P.w === 'rail' ? 17 : 14);
  const n = _mz; fire(n.x, n.y, n.z, P.w === 'rifle' || P.w === 'pistol' ? 2 : 7, P.w === 'rifle' || P.w === 'pistol' ? .16 : .3, P.w === 'rail' ? '#40a0ff' : '#ff9a40', 2.5); if (P.w !== 'rail') part(P.x + cos(P.a) * .3, my, P.z + sin(P.a) * .3, cos(P.a + 1.8) * rnd(1.5, 3), rnd(2, 3.4), sin(P.a + 1.8) * rnd(1.5, 3), 1.3, colr('#d8a040'), .022, 12, 0); if (random() < .4) smoke(n.x, n.y, n.z, 1, .22, '#6a5a58');
  if (P.w === 'rail') { const a = P.a + rnd(-1, 1) * G.spread, hit = new Set(); let x = mx, z = mz, y = my, i = 0; for (; i < 260; i++) { x += cos(a) * .15; z += sin(a) * .15; y += slope * .15; if (y < .05 && onFloor(x, z)) break; if (y > 0 && solidH(x, z) > y) break; for (const e of foes) if (!e.dead && !hit.has(e) && hypot(e.x - x, e.z - z) < e.r + .18 && y < e.h * (e.low ? .62 : 1) + .1) { hit.add(e); hurtFoe(e, gDmg(P.w), a, 1.6, y); } for (const b of BARREL) if (b.on && y < b.h && hypot(b.x - x, b.z - z) < b.r + .05) popBarrel(b); }
    beam(_mz.clone(), V(x, y, z), '#30a8ff', .07, .3); beam(_mz.clone(), V(x, y, z), '#e0f6ff', .025, .2); sparks(x, y, z, 18, '#60c8ff', 9, -cos(a), -sin(a)); blink(x, y + .3, z, '#40b0ff', 50, .25); for (let k = 0; k < i; k += 7) part(mx + cos(a) * k * .15, my + slope * k * .15, mz + sin(a) * k * .15, rnd(-.4, .4), rnd(0, .6), rnd(-.4, .4), rnd(.2, .55), colr('#40a8ff', 3), .025, 0, 1); }
  else for (let i = 0; i < G.pel; i++) shoot(mx, my, mz, P.a + rnd(-1, 1) * (G.spread * (1 - P.aim * .55) + P.bloom * .05), slope + rnd(-1, 1) * G.spread * .25, G.v * rnd(.92, 1.05), gDmg(P.w), true, GC2[P.w], P.w === 'shotgun' ? .5 : .18, P.w === 'shotgun' ? .03 : .034, P.w === 'shotgun' ? .7 : 1.1);
  P.bloom = min(1, P.bloom + .1);
}
function wakeNear(r) { for (const e of foes) if (!e.awake && hypot(e.x - P.x, e.z - P.z) < r) wake(e, false); }
function reload() { if (P.rel > 0 || P.am[P.w] >= gMag(P.w) || P.rs[P.w] <= 0) return; P.rel = P.relT = GUN[P.w].reload * (1 - .1 * SV.up[P.w]); SFX.rel(); }
// mermi hepten bitince dipçik: çaresiz kalma, ama yaklaşman gerekir
function melee() { P.cd = .55; P.mt = .2; SFX.swing(); for (const e of foes) if (!e.dead && hypot(e.x - P.x, e.z - P.z) < 1.7 + e.r && abs(adiff(atan2(e.z - P.z, e.x - P.x), P.a)) < 1.1) hurtFoe(e, 30, P.a, 1.2); tip('dip', 'Mermin bitti: dipçikle vuruyorsun. Düşen mermileri topla'); }
function wield(w) { if (P.w === w || state !== 'play' || !SV.guns.includes(w)) return; SV.w = w; P.w = w; P.rel = 0; P.sw = .28; P.cd = max(P.cd, .22); hunter.wield(w); SFX.rel(); }
function throwNade() { if (P.ch < 100) { SFX.empty(); return; } P.ch = 0; P.mt = .2; const d = clamp(hypot(P.tx - P.x, P.tz - P.z), 2, 13), x = P.x + cos(P.a) * d, z = P.z + sin(P.a) * d; lob(P.x, 1.4, P.z, x, z, CFG.nade.fuse, CFG.nade.r * (1 + .1 * SV.up.nade), CFG.nade.dmg, true); SFX.swing(); }
function lob(x0, y0, z0, x, z, T, r, dmg, own) { const g = new THREE.Group(), b = new THREE.Mesh(new THREE.SphereGeometry(.12, 12, 8), new THREE.MeshBasicMaterial({ color: colr(own ? '#30c8ff' : '#7dff5a', 3) })), c = own ? '#30c8ff' : '#ff3018', m = add1({ color: colr(c, 1.6) }), ring = new THREE.Mesh(new THREE.RingGeometry(r - .07, r, 56).rotateX(-PI / 2), m), fl = new THREE.Mesh(new THREE.CircleGeometry(r, 48).rotateX(-PI / 2), add1({ color: colr(c, .35) })); ring.position.set(x, .05, z); fl.position.set(x, .045, z); g.add(b, ring, fl); fx.add(g); nades.push({ g, b, fl, x0, y0, z0, x, z, t: 0, T, r, dmg, own }); }

/* ---------- Avcı ---------- */
function coverAhead() { for (const d of [.55, .85, 1.15]) { const h = hAt(P.x + cos(P.a) * d, P.z + sin(P.a) * d); if (h > .5 && h < 1.2) return true; } return false; }
function move(o, dx, dz, r) { const n = ceil(max(abs(dx), abs(dz)) / .15) || 1; for (let i = 0; i < n; i++) { const a = free(o.x + dx / n, o.z, r), b = free(o.x, o.z + dz / n, r); if (free(o.x + dx / n, o.z + dz / n, r)) { o.x += dx / n; o.z += dz / n; } else if (a) o.x += dx / n; else if (b) o.z += dz / n; } }
function updPlayer(dt) {
  const I = input(dt); for (const k of ['dcd', 'cd', 'inv', 'sw', 'mt', 'flash', 'muz']) P[k] = max(0, (P[k] || 0) - dt); P.kick = max(0, P.kick - dt * 9); P.bloom = max(0, P.bloom - dt * 2.2); P.low = I.low && P.dash <= 0; P.aim += ((I.aim ? 1 : 0) - P.aim) * min(1, dt * 10); P.over = P.low && (I.fire || I.aim) && coverAhead();
  if (I.dash && P.dcd <= 0) { const l = hypot(I.mx, I.mz), a = l > .2 ? atan2(I.mz, I.mx) : P.a; P.da = a; P.dash = CFG.dashT; P.dcd = dashCd(); P.inv = max(P.inv, .3); SFX.dash(); smoke(P.x, .2, P.z, 5, .5, '#5a5052'); }
  if (P.dash > 0) { P.dash -= dt; P.vx = cos(P.da) * CFG.dashV; P.vz = sin(P.da) * CFG.dashV; if (random() < .7) part(P.x, rnd(.3, 1.3), P.z, 0, 0, 0, .22, colr('#2098ff', 1.4), .5, 0, 3); }
  else { const sp = (P.low ? CFG.low : CFG.speed * (1 + .04 * SV.up.dash)) * lerp(1, CFG.aimSlow, P.aim) * (I.fire && P.w === 'rifle' ? .86 : 1), k = min(1, dt * 13); P.vx += (I.mx * sp - P.vx) * k; P.vz += (I.mz * sp - P.vz) * k; }
  move(P, P.vx * dt, P.vz * dt, P.r); const da = adiff(I.a, P.a); P.a += da * min(1, dt * 24); P.tx = I.tx; P.tz = I.tz; P.ty = I.ty;
  if (P.rel > 0 && (P.rel -= dt) <= 0) { const n = min(gMag(P.w) - P.am[P.w], P.rs[P.w]); P.am[P.w] += n; P.rs[P.w] -= n; SFX.rel(); } if (I.fire && P.cd <= 0 && P.rel <= 0 && P.dash <= 0 && P.sw <= 0 && (GUN[P.w].auto || I.tap)) fireGun(); if (P.am[P.w] <= 0 && P.rel <= 0 && P.cd <= 0) { if (P.rs[P.w] > 0) reload(); else { const o = SV.guns.filter(w => P.am[w] + P.rs[w] > 0).pop(); if (o && P.w !== o) wield(o); } }
  for (const o of orbs) { o.t -= dt; o.m.rotation.y += dt * 3; const d = hypot(o.x - P.x, o.z - P.z); if (d < 2.4 && P.hp < maxHp()) { o.x += (P.x - o.x) * dt * 7; o.z += (P.z - o.z) * dt * 7; o.g.position.x = o.x; o.g.position.z = o.z; if (d < .5) { P.hp = min(maxHp(), P.hp + 22); o.t = 0; SFX.pick(); ringFx(P.x, P.z, 1.1, '#30ff90', .3); } } if (o.t <= 0) fx.remove(o.g); } orbs = orbs.filter(o => o.t > 0); updItems(dt);
}

/* ---------- Düşman davranışı ---------- */
const seeP = (e, h = 1.3) => clear3(e.x, h, e.z, P.x, P.low ? .75 : 1.3, P.z);
function pickSpot(e) { let b = null, bs = 1e9; for (const s of SPOTS) { if (s.by && s.by !== e && !s.by.dead) continue; const d = hypot(s.x - P.x, s.z - P.z), de = hypot(s.x - e.x, s.z - e.z); if (d < 5.5 || d > 14 || de > 13) continue; const k = 1.1 / d, h = hAt(lerp(s.x, P.x, k), lerp(s.z, P.z, k)); if (h < .7) continue; const sc = de + abs(d - 9) * .7 + random() * 3 + (h > 1.3 ? 6 : 0); if (sc < bs) { bs = sc; b = s; } } if (e.sp) e.sp.by = null; e.sp = b; if (b) { b.by = e; e.F = field(b.x, b.z); } }
function step(e, F, v, dt) { const d = F && downhill(F, e.x, e.z); if (!d) return false; e.wx = d[0] * v; e.wz = d[1] * v; return true; }
function turn(e, a, dt, k = 8) { e.a += adiff(a, e.a) * min(1, dt * k); }
function updFoe(e, dt) {
  e.flash = max(0, e.flash - dt); e.muz = max(0, e.muz - dt); const D = CFG.foe[e.k], dx = P.x - e.x, dz = P.z - e.z, d = hypot(dx, dz), ap = atan2(dz, dx); e.wx = e.wz = 0; e.t -= dt;
  if (!e.awake) { if (state === 'play' && d < (e.big ? 14 : P.low ? 8 : 12.5) && seeP(e)) wake(e); else { if (d < 34) e.a += sin(tm * .4 + e.x) * dt * .2; return; } }
  if (state !== 'play') { e.st = 'idle'; e.low = false; e.x += e.vx * dt * 0; return; }
  if (e.st === 'stun') { if (e.t <= 0) { e.st = 'idle'; e.t = .1; } }
  else if (e.k === 'runner') {
    if (e.st === 'wind') { turn(e, ap, dt, 6); if (e.t <= 0) { e.st = 'lunge'; e.t = .2; e.la = e.a; e.hitP = 0; SFX.swing(); } }
    else if (e.st === 'lunge') { e.wx = cos(e.la) * 11; e.wz = sin(e.la) * 11; if (!e.hitP && d < 1.15) { e.hitP = 1; hurtP(D.dmg, e.x, e.z); } if (e.t <= 0) { e.st = 'rest'; e.t = .55; } }
    else if (e.st === 'rest') { if (e.t <= 0) e.st = 'idle'; } else { if (d < 2 && clear3(e.x, 1, e.z, P.x, 1, P.z)) { e.st = 'wind'; e.t = .34; } else { step(e, flow, D.v, dt); turn(e, atan2(e.wz, e.wx), dt, 10); } }
  } else if (e.k === 'gunner') {
    if (e.st === 'idle') { pickSpot(e); e.st = e.sp ? 'run' : 'aim'; e.t = e.sp ? 4 : .65; e.low = false; }
    else if (e.st === 'run') { e.low = false; if (hypot(e.sp.x - e.x, e.sp.z - e.z) < .5 || e.t <= 0) { e.st = 'duck'; e.t = rnd(.5, 1.3); } else { step(e, e.F, D.v, dt); turn(e, d < 11 ? ap : atan2(e.wz, e.wx), dt); } }
    else if (e.st === 'duck') { e.low = true; turn(e, ap, dt); if (e.t <= 0) { e.st = 'aim'; e.t = .62; e.low = false; } }
    else if (e.st === 'aim') { turn(e, ap, dt, 7); if (e.t <= 0) { if (seeP(e, 1.4) || random() < .4) { e.st = 'burst'; e.n = e.elite ? 9 : 4; e.t = 0; } else { e.st = 'idle'; } } }
    else if (e.st === 'burst') { turn(e, ap, dt, 2.2); if (e.t <= 0) { const y = 1.36, t = d / 21; shoot(e.x + cos(e.a) * .7, y, e.z + sin(e.a) * .7, e.a + rnd(-.05, .05), ((P.low ? .62 : 1.1) - y) / max(3, d), 21, D.dmg, false, EN, 0, .06, .8); e.m.muz.getWorldPosition(_mz); e.muz = .05; blink(_mz.x, _mz.y + .1, _mz.z, '#ff4a28', 14, .07); SFX.eshot(); e.t = .11; if (--e.n <= 0) { e.k2 = (e.k2 || 0) + 1; e.st = e.k2 % 3 === 0 || d < 4.5 || d > 16 || !e.sp ? 'idle' : 'duck'; e.t = rnd(.8, 1.7); } } }
  } else if (e.k === 'bomber') {
    turn(e, ap, dt, 5); e.cd -= dt; if (e.st === 'wind') { if (e.t <= 0) { e.st = 'rest'; e.t = .5; const t = clamp(d / 11, .7, 1.25); lob(e.x, 1.7, e.z, P.x + P.vx * t * .5, P.z + P.vz * t * .5, t, 2.5, D.dmg, false); e.cd = rnd(1.9, 3); } } else if (e.cd <= 0 && d < 15) { e.st = 'wind'; e.t = .55; SFX.warn(); } else if (d > 7) { if (e.t <= 0) step(e, flow, D.v, dt); } else if (d < 4) { e.wx = -cos(ap) * D.v; e.wz = -sin(ap) * D.v; }
  } else { // bölge patronları: Kapı Bekçisi ve Baron
    const rage = e.half ? .7 : 1; if (e.st === 'fwind') { turn(e, ap, dt, 6); if (e.t <= 0) { e.st = 'burst'; e.n = e.half ? 26 : 18; e.t = 0; } } else if (e.st === 'burst') { turn(e, ap, dt, 1.7); if (e.t <= 0) { const q = sin(e.n * .7) * .42; for (const o of e.half ? [q, -q] : [q]) shoot(e.x + cos(e.a) * 1.1, 1.7, e.z + sin(e.a) * 1.1, e.a + o, (1 - 1.7) / max(4, d), 15, D.dmg, false, ENB, 0, .075, .6); e.muz = .05; blink(e.x + cos(e.a) * 1.4, 1.9, e.z + sin(e.a) * 1.4, '#ff7a28', 22, .07); SFX.eshot(); e.t = .085; if (--e.n <= 0) { e.st = 'idle'; e.t = .9 * rage; } } }
    else if (e.st === 'bwind') { turn(e, ap, dt, 5); if (e.t <= 0) { for (let i = 0; i < (e.half ? 5 : 3); i++) lob(e.x, 2.4, e.z, P.x + (i ? rnd(-4, 4) : 0), P.z + (i ? rnd(-4, 4) : 0), .95 + i * .16, 2.5, 30, false); e.st = 'idle'; e.t = 1 * rage; } }
    else if (e.st === 'cwind') { turn(e, ap, dt, 7); if (e.t <= 0) { e.st = 'charge'; e.t = .95; e.la = e.a; e.hitP = 0; } } else if (e.st === 'charge') { e.wx = cos(e.la) * 12; e.wz = sin(e.la) * 12; smoke(e.x, .3, e.z, 1, .7); shake(.05); if (!e.hitP && d < 1.7) { e.hitP = 1; hurtP(26, e.x, e.z); P.vx += cos(e.la) * 14; P.vz += sin(e.la) * 14; } const q = free(e.x + cos(e.la) * .5, e.z + sin(e.la) * .5, e.r); if (e.t <= 0 || !q) { if (!q) { shake(.5); SFX.boom(); ringFx(e.x, e.z, 3, '#ff7a30'); } e.st = 'idle'; e.t = q ? .5 : 1.5; } }
    else { turn(e, ap, dt, 5); if (d > 6 && e.t < .3) step(e, flow, D.v, dt); if (e.t <= 0) { if (e.k === 'baron' && (e.sky = (e.sky || 0) + 1) % 4 === 0) { e.t = 1.2; SFX.alarm(); for (let i = 0; i < (e.half ? 9 : 6); i++) queue.push({ t: i * .28, sky: 1, i }); } else { const r = random(); e.st = r < .42 ? 'fwind' : r < .72 ? 'bwind' : 'cwind'; e.t = e.st === 'cwind' ? .75 : .6; SFX.warn(); if (e.st === 'cwind') ringFx(e.x, e.z, 2.4, '#ff3018', .7); } } }
  }
  for (const o of foes) if (o !== e && !o.dead) { const a = e.x - o.x, b = e.z - o.z, q = hypot(a, b), m = e.r + o.r + .15; if (q < m && q > .001) { e.wx += a / q * 2.5; e.wz += b / q * 2.5; } } if (d < e.r + P.r && d > .01) { e.wx -= dx / d * 3; e.wz -= dz / d * 3; }
  const k = Math.exp(-dt * 9); e.vx *= k; e.vz *= k; move(e, (e.wx + e.vx) * dt, (e.wz + e.vz) * dt, e.r);
}

/* ---------- Güncelleme ---------- */
function update(dt) {
  tm += dt; if (msgT > 0 && (msgT -= dt) <= 0) $('msg').className = ''; if (tipT > 0 && (tipT -= dt) <= 0) $('tip').className = ''; shakeV = max(0, shakeV - dt * 2.4); hurtV = max(0, hurtV - dt * 1.6); kickV = max(0, kickV - dt * 5); hitMark -= dt; kickD.multiplyScalar(Math.exp(-dt * 14));
  for (const b of lamps) if (b.t > 0) { b.t = max(0, b.t - dt); b.l.intensity = b.i * (b.t / b.T) ** 1.6; } if (stop > 0) { stop -= dt; return; }
  if (state === 'play') { stat.t += dt; updPlayer(dt); flowT -= dt; if (flowT <= 0) { flow = field(P.x, P.z); flowT = .16; } script(dt); }
  for (const e of foes) if (!e.dead) updFoe(e, dt); foes = foes.filter(e => !e.dead); updShots(dt);
  for (const q of queue) if ((q.t -= dt) <= 0) { q.d2 = 1; if (q.barrel) popBarrel(q.barrel); else if (q.sky) { const t = 1.05, a = q.i * 2.4, w = q.i % 3 ? 2.2 : 0; lob(P.x, 15, P.z, clamp(P.x + P.vx * t * .7 + cos(a) * w, 61, 77), clamp(P.z + P.vz * t * .7 + sin(a) * w, 3, 29), t, 2.3, 22, false); } else { const D = DOORS[q.d]; D.t = max(D.t, 1.2); const e = spawn(q.k, D.x + rnd(-.6, .6), D.z, q.g, true); e.a = D.a ?? PI / 2; e.st = 'stun'; e.t = .15; e.vx = cos(e.a) * 14; e.vz = sin(e.a) * 14; } } queue = queue.filter(q => !q.d2);
  for (const b of nades) { b.t += dt; const k = min(1, b.t / b.T); b.b.position.set(lerp(b.x0, b.x, k), b.y0 * (1 - k) + sin(k * PI) * 2.6 + .1, lerp(b.z0, b.z, k)); b.fl.scale.setScalar(max(.01, k)); if (k >= 1) { fx.remove(b.g); explode(b.x, b.z, b.r, b.dmg, b.own); } } nades = nades.filter(b => b.t < b.T);
  for (const p of parts) { p.l -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vy -= p.gr * dt; if (p.kind > 1) { const k = Math.exp(-dt * (p.kind === 3 ? 6 : 1.5)); p.vx *= k; p.vz *= k; } if (p.y < .02 && p.kind < 2 && onFloor(p.x, p.z)) { p.y = .02; p.vy *= -.35; p.vx *= .6; p.vz *= .6; } } parts = parts.filter(p => p.l > 0);
  for (const b of beams) { b.t -= dt; const k = max(0, b.t / b.T); b.m.scale.x = b.m.scale.y = b.w * k; if (b.t <= 0) fx.remove(b.m); } for (let i = beams.length - 1; i >= 0; i--) if (beams[i].t <= 0) beams.splice(i, 1);
  for (const r of rings) { r.t += dt; const k = min(1, r.t / r.T); r.m.scale.setScalar(max(.01, r.r * eOut(k))); r.m.material.opacity = 1 - k; if (k >= 1) { fx.remove(r.m); r.m.geometry.dispose(); } } for (let i = rings.length - 1; i >= 0; i--) if (rings[i].t >= rings[i].T) rings.splice(i, 1);
  const act = foes.filter(e => e.awake && hypot(e.x - P.x, e.z - P.z) < 26); heat = state !== 'play' ? 0 : act.some(e => e.big) ? 1 : min(1, act.length * .28); music(dt);
}
const inR = (r, p = P) => r && p.x > r[0] && p.x < r[2] && p.z > r[1] && p.z < r[3];
function script() {
  LEVEL.cpAt.forEach((r, i) => { if (i > cp && inR(r) && (i < LEVEL.gateCp || gateBox.open)) { cp = i; if (!done) { SV.cp = i; SV.lv = levelId; } keepAmmo(); save(); say(LEVEL.n, 'Kayıt noktası', 1.6); } });
  for (const g of groups) if (!g.on && !g.off && inR(g.at)) { g.on = true; if (g.doors) { say(...g.say); SFX.door(); g.f.forEach(([k, d], j) => queue.push({ t: .7 + j * .75, k, d, g })); for (const d of g.doors) DOORS[d].t = 4.5; } else for (const [k, x, z, el] of g.f) spawn(k, x, z, g, false, el); }
  if (!gateBox.open && !gateBox.lock && groups.every(g => !g.key || g.on || g.off) && !queue.length && !keyFoe()) { gateBox.open = true; buildNav(); SFX.door(); setTimeout(() => state === 'play' && say('Geçit açıldı', LEVEL.goal()[0]), 2600); }
  const b = foes.find(e => e.big && e.awake), el = foes.find(e => e.elite && e.awake); if (b) { if (!b.seen) { b.seen = 1; say(LEVEL.boss.n, LEVEL.boss.sub); SFX.alarm(); } U.uAlarm.value = (.5 + .5 * sin(tm * 5)) * .22; } if (el && !el.seen) { el.seen = 1; say(el.elite.n, el.elite.sub); SFX.alarm(); }
  // patron uyanınca geçit arkandan kapanır, düşünce açılır
  const bs = foes.find(e => e.big); if (bs && gateBox.open && !gateBox.lock && P.x > gateBox.x1 + 1.2) { for (const e of foes) if (e.g.boss) wake(e, false); gateBox.lock = true; gateBox.open = false; gateBox.o = 0; setGate(0); buildNav(); SFX.door(); } if (gateBox.lock && done) { gateBox.lock = false; gateBox.open = true; buildNav(); SFX.door(); }
  if (done && P.exT !== 1 && hypot(P.x - LEVEL.exit[0], P.z - LEVEL.exit[1]) < 1.7) { P.exT = 1; if (LEVEL.exit[2]) go(LEVEL.exit[2], 0); else if (taxi.userData.t >= 1) endContract(); else P.exT = 0; } if (P.exT === 1 && hypot(P.x - LEVEL.exit[0], P.z - LEVEL.exit[1]) > 3) P.exT = 0;
  if (stat.t > 1) tip('a', mode === 'tc' ? 'Sağ çubuğu çek: nişan al ve ateş et' : mode === 'gp' ? 'Sağ çubuk nişan, RT ateş, B atıl' : 'WASD yürü, fareyle nişan al, sol tık ateş'); if (stat.t > 9) tip('b', mode === 'tc' ? 'Eğil düğmesiyle alçak siperin arkasında çömel; ateş edince üstünden vurursun' : mode === 'gp' ? 'LB ile çömel; alçak siperin üstünden ateş edebilirsin' : 'Shift ile çömel: alçak siperin arkasında mermi değmez, ateş edince üstünden vurursun'); if (stat.t > 24) tip('c', 'Kırmızı varilleri vur: patlama gruptaki herkesi savurur');
  if (nearStation()) tip('d', 'Kredinle silahlarını ve avcıyı burada güçlendirebilirsin');
}
/* ---------- Gelişim: kredi, silahlar, mermi, geliştirme ve kayıt ---------- */
const FRESH = () => ({ v: 1, lv: 'terminal', cp: 0, open: ['terminal', 'carsi'], cr: 0, w: 'pistol', guns: ['pistol'], up: { pistol: 0, rifle: 0, shotgun: 0, rail: 0, hp: 0, bag: 0, dash: 0, nade: 0 }, am: { pistol: 12 }, rs: { pistol: 24 }, fin: false });
let SV = store.get('lci-save', null); const hasSave = () => !!store.get('lci-save', null); if (!SV || SV.v !== 1 || !LEVELS[SV.lv]) SV = FRESH();
const save = () => store.set('lci-save', SV);
const UPS = {
  pistol: { n: 'Tabanca', d: 'Hasar +%20, şarjör +%15, hızlı doldurma', c: [90, 200, 380] }, rifle: { n: 'Tüfek', d: 'Hasar +%20, şarjör +%15, hızlı doldurma', c: [140, 300, 540] }, shotgun: { n: 'Pompalı', d: 'Hasar +%20, şarjör +%15, hızlı doldurma', c: [140, 300, 540] }, rail: { n: 'Raylı', d: 'Hasar +%20, şarjör +%15, hızlı doldurma', c: [180, 360, 620] },
  hp: { n: 'Zırh', d: '+20 can', c: [100, 220, 400] }, bag: { n: 'Mühimmat çantası', d: 'Yedek mermi +%25', c: [80, 180, 320] }, dash: { n: 'Refleks', d: 'Daha sık atılma, daha hızlı koşu', c: [100, 220, 400] }, nade: { n: 'Bomba', d: 'Hasar +%25, alan +%10', c: [100, 220, 400] },
};
const gDmg = w => GUN[w].dmg * (1 + .2 * SV.up[w]), gMag = w => round(GUN[w].mag * (1 + .15 * SV.up[w])), gRes = w => round(GUN[w].res * (1 + .25 * SV.up.bag)), maxHp = () => CFG.hp + 20 * SV.up.hp, dashCd = () => CFG.dashCd * (1 - .13 * SV.up.dash);
const fillOf = w => (P.am[w] + P.rs[w]) / (gMag(w) + gRes(w)), lowAmmo = () => SV.guns.every(w => fillOf(w) < .3);
function keepAmmo() { SV.am = { ...P.am }; SV.rs = { ...P.rs }; }
// kayıt noktasından dönüş: o anki mermi, ama her silahta en az bir yedek şarjör
function restock() { for (const w of SV.guns) { P.am[w] = max(SV.am[w] ?? gMag(w), min(gMag(w), GUN[w].mag)); P.rs[w] = max(SV.rs[w] ?? 0, GUN[w].mag * (w === 'pistol' ? 2 : 1)); } }
function addAmmo(w, n) { const k = min(n, gRes(w) - P.rs[w]); P.rs[w] += max(0, k); return max(0, k); }
let crShow = 0, crPop = 0; function earn(n) { SV.cr += n; crPop = 1.4; $('cp').textContent = '+' + n; SFX.cash(); }
function giveGun(w) { if (!SV.guns.includes(w)) { SV.guns = Object.keys(GUN).filter(g => g === w || SV.guns.includes(g)); P.am[w] = gMag(w); P.rs[w] = GUN[w].mag; say(GUN[w].n, 'Yeni silah', 2.6); SFX.gun(); const k = SV.guns.indexOf(w); wield(w); tip('gun', mode === 'tc' ? 'Silah düğmesiyle silahların arasında geç' : mode === 'gp' ? 'Y ile silahların arasında geç' : `Silahlar 1, 2, 3, 4 tuşlarında; fare tekerleğiyle de geçersin`); } else addAmmo(w, GUN[w].mag); keepAmmo(); save(); }

/* ---- yerdeki eşyalar ---- */
let items = [];
function item(t, x, z, o = {}) {
  if (!free(x, z, .3)) { const i = navI(x, z); x = (i % NAV.nx + .5) * NAV.s; z = (floor(i / NAV.nx) + .5) * NAV.s; }
  const g = new THREE.Group(), gun = !!GUN[t], col = gun ? '#ffb040' : t === 'ammo' ? '#ffd070' : '#ffc860', m = new THREE.Group(); g.add(m);
  if (gun) { const q = (GUNT[t] ||= gunTpl(t)).g.clone(); q.visible = true; q.scale.setScalar(1.9); q.position.z = -.35; m.add(q); m.position.y = 1; const b = new THREE.Mesh(new THREE.CylinderGeometry(.34, .34, 5, 20, 1, true).translate(0, 2.5, 0), add1({ color: colr(col, .5), opacity: .32, side: THREE.DoubleSide })); g.add(b); }
  else if (t === 'ammo') { const M = new THREE.MeshStandardMaterial({ color: '#5a6a3a', roughness: .6, metalness: .3 }), L = new THREE.MeshBasicMaterial({ color: colr(col, 2.4) }); const a = new THREE.Mesh(RB1(.8, .42, .5, .05), M), b = new THREE.Mesh(new THREE.BoxGeometry(.82, .06, .52), L), c = new THREE.Mesh(new THREE.BoxGeometry(.3, .05, .1), L); a.position.y = .24; b.position.y = .33; c.position.y = .47; a.castShadow = true; m.add(a, b, c); m.rotation.y = x; }
  else { const a = new THREE.Mesh(new THREE.BoxGeometry(.16, .3, .22), new THREE.MeshBasicMaterial({ color: colr(col, 1.7) })); a.position.y = .5; m.add(a); }
  const r = gun ? .75 : t === 'ammo' ? .7 : .28, l = new THREE.Mesh(new THREE.RingGeometry(r, r + .06, 32).rotateX(-PI / 2), add1({ color: colr(col, 1.8) })); l.position.y = .05; g.add(l); g.position.set(x, 0, z); fx.add(g); items.push({ t, x, z, g, m, gun, life: t === 'mag' ? 30 : 1e9, off: 0, ...o });
}
function placeItems(from) { items = []; const [cx, cz] = LEVEL.cps[from]; let k = 0; for (const [t, x, z, seg, re] of LEVEL.items) { if (GUN[t]) { if (SV.guns.includes(t)) continue; if (seg < from) { item(t, cx + 1.4, cz - 1.6 + k++ * 1.4); continue; } } else if (seg < from) continue; item(t, x, z, { re }); }
  if (from >= LEVEL.gateCp) for (const e of Object.values(LEVEL.elites || {})) if (!SV.guns.includes(e.drop)) item(e.drop, cx + 1.4, cz - 1.6 + k++ * 1.4); }
function updItems(dt) {
  crPop = max(0, crPop - dt);
  for (const o of items) { o.life -= dt; if (o.off > 0) { o.off -= dt; o.g.visible = o.off <= 0; continue; } if (o.t !== 'ammo') o.m.rotation.y += dt * 1.8; if (o.t === 'mag' && o.life < 5) o.m.visible = floor(o.life * 6) % 2 === 0; const d = hypot(o.x - P.x, o.z - P.z);
    if (o.t === 'mag') { const w = SV.guns.slice().sort((a, b) => fillOf(a) - fillOf(b))[0]; if (d < 2.4 && P.rs[w] < gRes(w)) { o.x += (P.x - o.x) * dt * 7; o.z += (P.z - o.z) * dt * 7; o.g.position.x = o.x; o.g.position.z = o.z; if (d < .5) { const n = addAmmo(w, ceil(GUN[w].mag * (w === 'pistol' ? 1 : .6))); note(`+${n} ${GUN[w].n}`); SFX.pick(); o.life = 0; } } }
    else if (d < 1.15) { if (o.gun) { giveGun(o.t); o.life = 0; } else { let n = 0; for (const w of SV.guns) n += addAmmo(w, ceil(gRes(w) * .35)); if (n) { note('Mermi alındı'); SFX.gun(); ringFx(o.x, o.z, 1.2, '#ffd070', .3); if (o.re) { o.off = 14; o.g.visible = false; } else o.life = 0; } } } if (o.life <= 0) fx.remove(o.g); } items = items.filter(o => o.life > 0);
}
let noteT = 0; const note = t => { $('nt').textContent = t; noteT = 1.6; };

/* ---- silahçı ---- */
const nearStation = () => STATION.some(s => hypot(s.x - P.x, s.z - P.z) < 2) && !foes.some(e => e.awake && hypot(e.x - P.x, e.z - P.z) < 16);
function use() { if (state === 'play' && nearStation()) { openShop(); return true; } return false; }
function openShop() { state = 'shop'; MS.d = MS.r = false; TCH.mv = TCH.lk = null; P.vx = P.vz = 0; drawShop(); show('shop'); $('shx').focus({ preventScroll: true }); }
function closeShop() { state = 'play'; keepAmmo(); save(); show(''); }
function drawShop() {
  $('shc').textContent = SV.cr + ' kredi'; const L = $('shl'), had = document.activeElement && document.activeElement.dataset.k; L.textContent = '';
  const row = (k, n, d, lv, cost) => { const e = document.createElement('div'), t = document.createElement('div'), b = document.createElement('b'), s = document.createElement('span'), p = document.createElement('i'), q = document.createElement('button'); e.className = 'up'; b.textContent = n; s.textContent = d; t.append(b, s); if (lv !== null) { p.setAttribute('role', 'img'); p.setAttribute('aria-label', `Seviye ${lv} / 3`); for (let i = 0; i < 3; i++) { const u = document.createElement('u'); if (i < lv) u.className = 'on'; p.append(u); } } q.type = 'button'; q.dataset.k = k; q.textContent = cost === null ? 'Tam' : cost; if (cost !== null) q.setAttribute('aria-label', `${n}: ${cost} kredi`); q.disabled = cost === null || cost > SV.cr; q.addEventListener('click', () => buy(k)); e.append(t, p, q); L.append(e); };
  const full = SV.guns.every(w => P.rs[w] >= gRes(w) && P.am[w] >= gMag(w)) && P.hp >= maxHp(); row('ammo', 'Mermi ve sağlık', 'Bütün silahları ve canı doldurur', null, full ? null : 50);
  for (const k of [...SV.guns, 'hp', 'bag', 'dash', 'nade']) row(k, UPS[k].n, UPS[k].d, SV.up[k], UPS[k].c[SV.up[k]] ?? null); if (had) { const f = [...L.querySelectorAll('button')].find(q => q.dataset.k === had && !q.disabled); (f || $('shx')).focus({ preventScroll: true }); }
}
function buy(k) { const c = k === 'ammo' ? 50 : UPS[k].c[SV.up[k]]; if (c === undefined || c > SV.cr) { SFX.no(); return; } SV.cr -= c; if (k === 'ammo') { for (const w of SV.guns) { P.am[w] = gMag(w); P.rs[w] = gRes(w); } P.hp = maxHp(); } else { SV.up[k]++; if (k === 'hp') P.hp += 20; if (GUN[k]) P.am[k] = gMag(k); } SFX.gun(); keepAmmo(); save(); drawShop(); }
function endContract() { SV.fin = true; SV.cp = 0; keepAmmo(); save(); state = 'pause'; $('pt').textContent = 'Sözleşme tamam'; $('pb').textContent = `Baron ve Cam Göz teslim edildi. Alt edilen: ${stat.kills}   Kredi: ${SV.cr}   Süre: ${floor(stat.t / 60)}:${String(floor(stat.t % 60)).padStart(2, '0')}`; $('res').textContent = 'Çarşıda gez'; show('pause'); }
/* ---------- Kamera ---------- */
const CAM = { yaw: PI / 4, pitch: 51 * PI / 180, dist: 23.5, x: 0, z: 0 }; let camSnap = true; const cR = V(cos(CAM.yaw), 0, -sin(CAM.yaw)), cU = V(-sin(CAM.yaw), 0, -cos(CAM.yaw)); // ekranda sağ ve yukarı yönleri
function updCam(dt) {
  const ph = P, k = camSnap ? 1 : min(1, dt * 5.5), lx = P.tx - P.x, lz = P.tz - P.z, L = hypot(lx, lz) || 1, a = min(L * .26, 2.6) * (state === 'play' ? 1 : 0); const mo = state === 'menu' && innerWidth > 700 ? -3.6 : 0; CAM.x += (ph.x + cR.x * mo + lx / L * a - CAM.x) * k; CAM.z += (ph.z + cR.z * mo + lz / L * a - CAM.z) * k; camSnap = false;
  const asp = innerWidth / innerHeight, dist = CAM.dist * (asp < 1.2 ? 1.2 / asp * .86 + .14 : 1) * (asp > 1.2 && innerHeight < 480 ? .86 : 1) * (state === 'menu' ? .8 : 1) - P.aim * .8, s = shakeV * shakeV * .5, sx = rnd(-s, s), sy = rnd(-s, s), cp_ = cos(CAM.pitch), tx = CAM.x + kickD.x + cR.x * sx, tz = CAM.z + kickD.z + cR.z * sx;
  cam.position.set(tx + sin(CAM.yaw) * cp_ * dist, .9 + sin(CAM.pitch) * dist + sy, tz + cos(CAM.yaw) * cp_ * dist); cam.lookAt(tx, .9 + sy, tz); cam.updateMatrixWorld();
  moon.target.position.set(CAM.x, 0, CAM.z); moon.position.set(CAM.x + MOON.x * 40, MOON.y * 40, CAM.z + MOON.z * 40);
}

/* ---------- Giriş: klavye ve fare, dokunmatik, oyun kolu ---------- */
const K = {}, MS = { x: 0, y: 0, d: false, r: false, tap: false }, TCH = { mv: null, lk: null }, pads = []; let mode = coarse ? 'tc' : 'kb', lowT = false, want = {};
const _ray = new THREE.Raycaster(), _n2 = new THREE.Vector2(), _hit = V(), _pl = new THREE.Plane(V(0, 1, 0), -1.05);
const press = k => { if (state !== 'play') return; if (k === 'dash') want.dash = 1; else if (k === 'low') lowT = !lowT; else if (k === 'rel') reload(); else if (k === 'nade') throwNade(); else if (k === 'wep') { const g = SV.guns; wield(g[(g.indexOf(P.w) + 1) % g.length]); } else if (k === 'use') use(); };
addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey) return; K[e.code] = 1; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code) && state === 'play') e.preventDefault(); if (e.repeat) return; if (state === 'shop' && (e.code === 'Escape' || e.code === 'KeyE')) { closeShop(); return; }  if (state === 'play' && mode !== 'kb') setMode('kb');
  if (e.code === 'Space') press('dash'); if (e.code === 'KeyC') press('low'); if (e.code === 'KeyR') press('rel'); if (e.code === 'KeyG' || e.code === 'KeyQ') press('nade'); if (e.code === 'KeyE') press('use'); const i = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code); if (i >= 0 && P) wield(Object.keys(GUN)[i]); if (e.code === 'Escape' || e.code === 'KeyP') state === 'play' ? pause() : state === 'pause' && resume(); if (e.code === 'KeyM') toggleMute(); if (e.code === 'KeyF') toggleFull(); });
addEventListener('keyup', e => { K[e.code] = 0; }); addEventListener('blur', () => { for (const k in K) K[k] = 0; MS.d = MS.r = false; if (state === 'play') pause(); });
cv.addEventListener('contextmenu', e => e.preventDefault()); addEventListener('wheel', e => { if (state !== 'play' || abs(e.deltaY) < 8 || tm - (MS.w || 0) < .25) return; MS.w = tm; const g = SV.guns, n = g.length; wield(g[(g.indexOf(P.w) + (e.deltaY > 0 ? 1 : n - 1)) % n]); }, { passive: true });
const isT = e => e.pointerType === 'touch';
cv.addEventListener('pointerdown', e => { audio(); if (isT(e)) { setMode('tc'); const s = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY }; if (e.clientX < innerWidth * .45) { if (!TCH.mv) TCH.mv = s; } else if (!TCH.lk) TCH.lk = s; return; } setMode('kb'); MS.x = e.clientX; MS.y = e.clientY; if (e.button === 2) MS.r = true; else { MS.d = true; MS.tap = true; } });
addEventListener('pointermove', e => { if (isT(e)) { for (const k of ['mv', 'lk']) { const s = TCH[k]; if (s && s.id === e.pointerId) { s.x = e.clientX; s.y = e.clientY; const d = hypot(s.x - s.x0, s.y - s.y0); if (d > 56) { s.x0 = s.x - (s.x - s.x0) / d * 56; s.y0 = s.y - (s.y - s.y0) / d * 56; } } } } else { if ((abs(e.movementX) + abs(e.movementY)) > 2 && mode !== 'kb') setMode('kb'); MS.x = e.clientX; MS.y = e.clientY; if (!(e.buttons & 1)) MS.d = false; if (!(e.buttons & 2)) MS.r = false; } });
for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, e => { if (isT(e)) { if (TCH.mv && TCH.mv.id === e.pointerId) TCH.mv = null; if (TCH.lk && TCH.lk.id === e.pointerId) TCH.lk = null; } else if (e.button === 2) MS.r = false; else MS.d = false; });
for (const [id, k] of [['bDash', 'dash'], ['bLow', 'low'], ['bNade', 'nade'], ['bRel', 'rel'], ['bWep', 'wep'], ['bUse', 'use']]) $(id).addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); press(k); });
function setMode(m) { if (mode === m) return; mode = m; layout(); }
function layout() { $('touch').hidden = mode !== 'tc' || state !== 'play'; document.body.dataset.m = mode; document.body.dataset.s = state; }
const stick = s => { if (!s) return [0, 0]; const x = (s.x - s.x0) / 56, y = (s.y - s.y0) / 56, l = hypot(x, y); return l < .14 ? [0, 0] : [x, y]; };
const toW = (x, y) => { const l = hypot(x, y); if (l > 1) { x /= l; y /= l; } return [cR.x * x - cU.x * y, cR.z * x - cU.z * y]; };
// çubukla nişanda küçük bir yardım: dar bir koni içindeki en yakın düşmana kilitlenir
function assist(a, cone) { let b = null, bs = 1e9; for (const e of foes) { const d = hypot(e.x - P.x, e.z - P.z); if (d > 17) continue; const q = abs(adiff(atan2(e.z - P.z, e.x - P.x), a)); if (q < cone + .5 / max(1, d) && q * 9 + d * .25 < bs && clear3(P.x, 1.3, P.z, e.x, 1.25, e.z)) { bs = q * 9 + d * .25; b = e; } } return b; }
function input() {
  let mx = 0, my = 0, a = P.a, fire = false, aimB = false, low = lowT, tx = P.tx, tz = P.tz, ty = 1.15, dash = want.dash; want = {};
  let gp = null; try { for (const q of navigator.getGamepads()) if (q && q.connected) { gp = q; break; } } catch (e) {}
  if (gp) { const b = i => gp.buttons[i] && gp.buttons[i].value > .4, e = i => { const v = b(i), r = v && !pads[i]; pads[i] = v; return r; }; if (mode !== 'gp' && (gp.buttons.some(x => x.pressed) || hypot(gp.axes[0], gp.axes[1]) > .5)) setMode('gp'); if (e(1) || e(0)) dash = 1; if (e(4) || e(10)) lowT = !lowT; if (e(2) && !use()) reload(); if (e(3)) press('wep'); if (e(5)) throwNade(); if (e(9)) pause(); }
  if (mode === 'kb') { mx = (K.KeyD || K.ArrowRight ? 1 : 0) - (K.KeyA || K.ArrowLeft ? 1 : 0); my = (K.KeyS || K.ArrowDown ? 1 : 0) - (K.KeyW || K.ArrowUp ? 1 : 0); low = lowT || !!(K.ShiftLeft || K.ShiftRight); fire = MS.d; aimB = MS.r;
    _ray.setFromCamera(_n2.set(MS.x / innerWidth * 2 - 1, 1 - MS.y / innerHeight * 2), cam); let best = null, bs = .75; for (const e of foes) { const d = _ray.ray.distanceToPoint(_hit.set(e.x, e.low ? .5 : e.h * .55, e.z)); if (d < (e.big ? 1.4 : bs)) { bs = d; best = e; } }
    if (best) { const t = min(.4, hypot(best.x - P.x, best.z - P.z) / GUN[P.w].v || 0); tx = best.x + (best.wx || 0) * t; tz = best.z + (best.wz || 0) * t; ty = best.low ? .55 : best.h * .6; P.hov = best; } else { P.hov = null; if (_ray.ray.intersectPlane(_pl, _hit)) { tx = _hit.x; tz = _hit.z; } } if (hypot(tx - P.x, tz - P.z) > .3) a = atan2(tz - P.z, tx - P.x); }
  else { let ax = 0, ay = 0; if (mode === 'tc') { [mx, my] = stick(TCH.mv); [ax, ay] = stick(TCH.lk); fire = hypot(ax, ay) > .5; } else if (gp) { const dz = v => abs(v) < .16 ? 0 : v; mx = dz(gp.axes[0]); my = dz(gp.axes[1]); ax = dz(gp.axes[2]); ay = dz(gp.axes[3]); fire = gp.buttons[7].value > .3; aimB = gp.buttons[6].value > .3; }
    const [wx, wz] = toW(ax, ay), l = hypot(ax, ay); if (l > .25) a = atan2(wz, wx); else if (fire) { /* yön korunur */ } else if (hypot(mx, my) > .2) { const [ux, uz] = toW(mx, my); a = atan2(uz, ux); } const e = (l > .25 || fire) && assist(a, .26); P.hov = e || null; if (e) { tx = e.x; tz = e.z; ty = e.low ? .55 : e.h * .6; a = atan2(tz - P.z, tx - P.x); } else { const r = 5 + l * 4; tx = P.x + cos(a) * r; tz = P.z + sin(a) * r; } }
  const [ux, uz] = toW(mx, my), tap = MS.tap || (mode !== 'kb' && fire && P.cd <= 0); MS.tap = false; return { mx: ux, mz: uz, a, fire: fire || (mode === 'kb' && tap), tap, aim: aimB, low, dash, tx, tz, ty };
}

/* ---------- Görüntü eşitleme ---------- */
const ringP = new THREE.Mesh(new THREE.RingGeometry(.6, .635, 48).rotateX(-PI / 2), add1({ color: new THREE.Color(.5, 2, 2.6) })), ringT = new THREE.Mesh(new THREE.RingGeometry(.64, .7, 48).rotateX(-PI / 2), add1({ color: new THREE.Color(3, .3, .2) })), arrow = new THREE.Mesh(new THREE.CircleGeometry(.12, 3).rotateX(-PI / 2), ringP.material), laser = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, .5), add1({ color: new THREE.Color(2.4, .25, .16), opacity: .5 }));
const barB = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ depthTest: false, transparent: true, opacity: .9 }), 48); barB.frustumCulled = false; barB.renderOrder = 20; barB.setColorAt(0, new THREE.Color());
scene.add(ringP, ringT, arrow, laser, barB); MIR_.hide.push(ringP, ringT, arrow, barB);
function sync(dt) {
  U.uTime.value = tm; updAmbient(tm, dt); const h = hunter; h.g.position.set(P.x, 0, P.z); h.g.rotation.y = PI / 2 - P.a;
  if (state === 'dead') { if (!h.an.dead) killRig(h, P.hitA, P.a); deathAnim(h, dt); } else { const D = max(1.5, hypot(P.tx - P.x, P.tz - P.z)); animRig(h, { a: P.a, vx: state === 'play' ? P.vx : 0, vy: state === 'play' ? P.vz : 0, low: P.low && !P.over, pitch: clamp((P.ty - 1.35) / D, -.3, .2), mode: 'gun', gun: P.w, ready: state === 'menu' ? 0 : 1, sprint: false, air: 0, drop: P.over ? .2 : P.dash > 0 ? .34 : 0, lean: P.dash > 0 ? .55 : 0, kick: P.kick * GUN[P.w].kick, rl: P.rel > 0 ? 1 - P.rel / P.relT : -1, sw: P.sw > 0 ? 1 - P.sw / .28 : 0, mt: P.mt > 0 ? 1 - P.mt / .2 : -1, flash: P.flash, hitA: P.hitA, muz: P.muz > 0, st: 'go' }, dt); h.fl.scale.setScalar(P.w === 'rifle' ? 1 : P.w === 'pistol' ? .9 : 1.9); }
  for (const m of h.ms) m.emissive.setRGB(P.flash * 2, P.flash * .2, 0);
  ringP.position.set(P.x, .05, P.z); arrow.position.set(P.x + cos(P.a) * .8, .05, P.z + sin(P.a) * .8); arrow.rotation.y = -P.a; ringP.visible = arrow.visible = state === 'play'; const T = P.hov && !P.hov.dead ? P.hov : null; ringT.visible = !!T && state === 'play'; if (T) { ringT.position.set(T.x, .05, T.z); ringT.scale.setScalar(T.big ? 2 : 1); }
  // silahın ince lazeri: siperde biter
  laser.visible = state === 'play' && P.rel <= 0 && P.dash <= 0; if (laser.visible) { h.muz.getWorldPosition(_mz); const D = hypot(P.tx - _mz.x, P.tz - _mz.z), sl = (P.ty - _mz.y) / max(1.5, D); let L = 0; for (; L < 16; L += .2) { const x = _mz.x + cos(P.a) * L, z = _mz.z + sin(P.a) * L, y = _mz.y + sl * L; if (solidH(x, z) > y || (y < .03 && onFloor(x, z)) || (T && hypot(x - T.x, z - T.z) < T.r)) break; } laser.position.copy(_mz); laser.lookAt(_mz.x + cos(P.a), _mz.y + sl, _mz.z + sin(P.a)); laser.scale.set(.012, .012, L); }
  let bn = 0; for (const e of foes) { const m = e.m, g = m.g; g.position.set(e.x, 0, e.z); g.rotation.y = PI / 2 - e.a; const vx = dt > 0 ? (e.x - (e.lx ?? e.x)) / dt : 0, vy = dt > 0 ? (e.z - (e.lz ?? e.z)) / dt : 0; e.lx = e.x; e.lz = e.z; g.visible = hypot(e.x - CAM.x, e.z - CAM.z) < 21; if (!g.visible) continue;
    const pt = atan2((P.low ? .6 : 1.2) - (e.low ? .9 : 1.42 * m.scale), hypot(P.x - e.x, P.z - e.z)), o = { a: e.a, vx: clamp(vx, -12, 12), vy: clamp(vy, -12, 12), low: e.low, st: e.st, awake: e.awake, flash: e.flash, hitA: e.hitA, muz: e.muz > 0, heavy: e.k === 'bomber' || e.big, kind: e.k };
    if (e.k === 'gunner') { const ai = e.st === 'aim' || e.st === 'burst'; Object.assign(o, { mode: 'gun', gun: 'rifle', ready: e.awake ? 1 : 0, pitch: e.awake ? pt : -.1, kick: e.muz > 0 ? .5 + random() * .2 : 0, rl: -1, sw: 0, mt: -1 }); m.visor.material.emissive.set(ai ? '#ff2030' : m.vIdle); m.visor.material.emissiveIntensity = ai ? 5 : 2; } else Object.assign(o, { mode: 'free', pitch: e.awake ? pt : -.05 }); animRig(m, o, dt);
    if (e.k === 'gunner') { if (e.st === 'aim') { if (!e.las) { e.las = new THREE.Mesh(laser.geometry, add1({ color: new THREE.Color(4, .3, .2) })); fx.add(e.las); } e.las.visible = true; m.muz.getWorldPosition(_mz); e.las.position.copy(_mz); const ty = P.low ? .6 : 1.1, D = _mz.distanceTo(_hit.set(P.x, ty, P.z)); let q = 0; for (; q < 1; q += .02) if (solidH(lerp(_mz.x, P.x, q), lerp(_mz.z, P.z, q)) > lerp(_mz.y, ty, q)) break; e.las.lookAt(P.x, ty, P.z); e.las.scale.set(.016, .016, D * min(1, q)); e.las.material.opacity = .25 + .75 * (1 - e.t / .62); } else if (e.las) e.las.visible = false; }
    const fl = e.flash > 0 ? e.flash * 6 : 0; for (const mm of m.ms) mm.emissive.setRGB(fl, fl * .75, fl * .6);
    if (e.awake && e.hp < e.full && !e.big && !e.elite && bn < 46) { const k = e.hp / e.full; for (const [w, c, off] of [[.92, '#120606', 0], [.86 * k, '#ff4a2a', -.43 * (1 - k)]]) { _o.quaternion.copy(cam.quaternion); _o.position.set(e.x, e.h + .5, e.z).addScaledVector(cR, off); _o.scale.set(w, c === '#120606' ? .11 : .06, 1); _o.updateMatrix(); barB.setMatrixAt(bn, _o.matrix); barB.setColorAt(bn++, c === '#120606' ? colr(c) : colr(c, 1.6)); } } }
  barB.count = bn; barB.instanceMatrix.needsUpdate = barB.instanceColor.needsUpdate = true;
  for (let i = bodies.length - 1; i >= 0; i--) { const r = bodies[i], s = r.sl; if (r.an.dead.t < 5 || dt === 0) deathAnim(r, dt); else r.an.dead.t += dt; for (const mm of r.ms) mm.emissive.setRGB(0, 0, 0); if (s) { const nx = r.g.position.x + s.vx * dt, nz = r.g.position.z + s.vz * dt; if (hAt(nx, nz) < .5 && onFloor(nx, nz)) { r.g.position.x = nx; r.g.position.z = nz; } else s.vx = s.vz = 0; const k = Math.exp(-dt * 4.5); s.vx *= k; s.vz *= k; s.vy -= 14 * dt; s.y = max(0, s.y + s.vy * dt); r.g.position.y = s.y; } if (r.an.dead.t > 16) r.g.position.y -= (r.an.dead.t - 16) * .2; if (r.an.dead.t > 19) { scene.remove(r.g); bodies.splice(i, 1); } }
  updDrops(dt);
  { const n = [0, 0, 0, 0], IM = [pIM, kIM, sIM, fIM]; for (const p of parts) { if (n[p.kind] >= PMAX) continue; const im = IM[p.kind], i = n[p.kind]++, k = p.l / p.m; _o.position.set(p.x, p.y, p.z); if (p.kind > 1) { _o.quaternion.copy(cam.quaternion); _o.rotateZ(p.x * 9); _o.scale.setScalar(p.s * (p.kind === 2 ? 2 - k : 1.5 - k * .6)); } else if (p.kind === 1) { _o.lookAt(p.x + p.vx, p.y + p.vy, p.z + p.vz); _o.scale.set(p.s, p.s, p.s * (1.5 + hypot(p.vx, p.vy, p.vz) * .9)); } else { _o.rotation.set(p.x * 3, p.y * 3, p.l * 4); _o.scale.setScalar(p.s * min(1, k * 3)); } _o.updateMatrix(); im.setMatrixAt(i, _o.matrix); _c.copy(p.c); if (p.kind === 2) _c.multiplyScalar(.5 + .5 * k); else if (p.kind) _c.multiplyScalar(k); im.setColorAt(i, _c); } IM.forEach((im, j) => { im.count = n[j]; im.instanceMatrix.needsUpdate = im.instanceColor.needsUpdate = true; }); if (sIM) sIM.material.opacity = .3; }
  { let i = 0; for (const s of shots) { if (i >= 260) break; const v = hypot(s.vx, s.vy, s.vz), L = min(s.len * (s.own ? 1.5 : 1), v * s.t + .2); _o.position.set(s.x, s.y, s.z); _o.lookAt(s.x + s.vx, s.y + s.vy, s.z + s.vz); _o.scale.set(s.w, s.w, L); _o.updateMatrix(); bIM.setMatrixAt(i, _o.matrix); bIM.setColorAt(i, _c.copy(s.c).multiplyScalar(s.own ? 2 : 1.5)); _o.scale.set(s.w * 2.5, s.w * 2.5, L * 1.12); _o.updateMatrix(); gIM.setMatrixAt(i, _o.matrix); gIM.setColorAt(i++, s.c); } bIM.count = gIM.count = i; for (const m of [bIM, gIM]) m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; }
  lamps[0].l.position.set(P.x - .8, 2.7, P.z + 1.2); lamps[0].l.color.set('#ffd8b0'); lamps[0].l.intensity = 8; updCam(dt); fin.uniforms.uT.value = tm % 10; fin.uniforms.uHurt.value = hurtV + (P.hp < 30 && state === 'play' ? .22 + .1 * sin(tm * 6) : 0); fin.uniforms.uKick.value = kickV + shakeV * .4;
}

/* ---------- Arayüz ---------- */
let hudK = '';
function hud() {
  $('cross').style.transform = `translate(${MS.x}px,${MS.y}px)`; $('cross').className = (P.hov ? 'on' : '') + (hitMark > 0 ? ' hit' : ''); $('cross').style.setProperty('--g', 9 + P.bloom * 14 - P.aim * 4 + 'px');
  $('hp').style.transform = `scaleX(${P.hp / maxHp()})`; $('ch').style.transform = `scaleX(${P.ch / 100})`; $('ds').style.transform = `scaleX(${1 - min(1, P.dcd / dashCd())})`; $('rl').style.transform = `scaleX(${P.rel > 0 ? 1 - P.rel / P.relT : 0})`;
  const b = foes.find(e => e.big && e.awake) || foes.find(e => e.elite && e.awake); $('boss').hidden = !b; if (b) { $('bn').textContent = b.elite ? b.elite.n : LEVEL.boss.n; $('bh').style.transform = `scaleX(${max(0, b.hp) / b.full})`; }
  crShow += (SV.cr - crShow) * .2; if (abs(crShow - SV.cr) < 1) crShow = SV.cr; $('cr').textContent = round(crShow); $('cp').className = crPop > 0 ? 'on' : ''; noteT = max(0, noteT - 1 / 60); $('nt').className = noteT > 0 ? 'on' : '';
  const us = nearStation(); $('use').hidden = !us; $('bUse').hidden = !us; goalHud();
  const k = [P.w, P.am[P.w], P.rs[P.w], SV.guns.length, P.rel > 0, P.ch >= 100, P.low].join(); if (k !== hudK) { hudK = k; $('gn').textContent = P.rel > 0 ? 'Dolduruluyor' : GUN[P.w].n; $('am').textContent = P.am[P.w]; $('mg').textContent = '/ ' + P.rs[P.w]; $('r').className = P.am[P.w] + P.rs[P.w] < gMag(P.w) * .7 ? 'lo' : ''; $('ws').textContent = ''; Object.keys(GUN).forEach((w, i) => { const e = document.createElement('i'); e.textContent = i + 1; e.className = w === P.w ? 'on' : SV.guns.includes(w) ? 'ok' : ''; $('ws').append(e); }); $('nd').className = P.ch >= 100 ? 'on' : ''; $('bNade').className = P.ch >= 100 ? 'on' : ''; $('bLow').className = P.low ? 'on' : ''; $('st').textContent = P.low ? 'Çömelik' : ''; }
  if (mode === 'tc') for (const [id, s] of [['jl', TCH.mv], ['jr', TCH.lk]]) { const el = $(id); el.className = s ? 'joy on' : 'joy'; if (s) { el.style.transform = `translate(${s.x0}px,${s.y0}px)`; el.firstElementChild.style.transform = `translate(${s.x - s.x0}px,${s.y - s.y0}px)`; } else el.style.transform = ''; }
}
// hedef yazısı ve ekran kenarındaki ok
let goalT = 0, goalV = ['', 0, 0];
function goalHud() { if (--goalT <= 0) { goalT = 12; goalV = LEVEL.goal(); } const [t, x, z] = goalV; if ($('obj').textContent !== t) $('obj').textContent = t; _hit.set(x, 1, z).project(cam); let sx = _hit.x, sy = _hit.y; const far = hypot(x - P.x, z - P.z), m = max(abs(sx) / .9, abs(sy) / .72); const off = m > 1; if (off) { sx /= m; sy /= m; } const a = $('arr'); a.hidden = far < 5 || state !== 'play'; const px = (sx * .5 + .5) * innerWidth, py = (.5 - sy * .5) * innerHeight; a.style.transform = `translate(${px}px,${py}px) rotate(${off ? atan2(-sy * innerHeight, sx * innerWidth) : PI / 2}rad)`; a.style.opacity = heat > .2 ? .35 : .95; }
function show(id) { for (const s of ['start', 'pause', 'shop']) $(s).hidden = s !== id; $('hud').hidden = !!id; layout(); if (id === 'pause') $('res').focus({ preventScroll: true }); }
let busy = false;
async function go(lv = SV.lv, from = 0) {
  if (busy) return; audio(); lowT = false; if (lv !== 'terminal' && !SV.guns.includes('rifle')) { SV.guns = ['pistol', 'rifle']; SV.am = { pistol: 12, rifle: 32 }; SV.rs = { pistol: 36, rifle: 64 }; SV.cr += 400; }
  if (lv !== levelId) { busy = true; if (P) keepAmmo(); $('ln').textContent = LEVELS[lv].n; $('load').hidden = false; await breathe(); await breathe(); loadLevel(lv); for (const k of new Set(LEVEL.groups.flatMap(g => g.f.map(f => f[0])))) if (!TPL[k]) { TPL[k] = buildTpl(k); await breathe(); } }
  SV.lv = lv; SV.cp = from; newGame(from); save(); state = 'play'; last = performance.now(); if (busy) { updCam(0); sync(0); render(); busy = false; $('load').hidden = true; } show(''); if (!from) say(LEVEL.n, LEVEL.sub, 4);
}
function pause() { if (state !== 'play') return; state = 'pause'; MS.d = MS.r = false; TCH.mv = TCH.lk = null; $('pt').textContent = 'Duraklatıldı'; $('pb').textContent = ''; $('res').textContent = 'Devam et'; show('pause'); }
function endScreen() { if (state !== 'dead') return; $('pt').textContent = 'Avcı düştü'; $('pb').textContent = `Alt edilen: ${stat.kills}   Süre: ${floor(stat.t / 60)}:${String(floor(stat.t % 60)).padStart(2, '0')}`; $('res').textContent = 'Kayıt noktasından devam et'; show('pause'); }
function resume() { audio(); if (state === 'dead') return go(levelId, cp); if ($('pt').textContent === 'Sözleşme tamam') P.exT = 1; state = 'play'; show(''); }
const btn = (id, f) => $(id).addEventListener('click', e => { e.currentTarget.blur(); f(); });
btn('play', () => go(SV.lv, SV.cp)); btn('res', resume); btn('again', () => go(levelId, 0)); btn('shx', closeShop); btn('menu', () => { menu(); state = 'menu'; show('start'); });
let sure = false; btn('new', () => { if (!sure) { sure = true; $('new').textContent = 'Emin misin? Silahlar ve kredi silinir'; return; } sure = false; SV = FRESH(); store.set('lci-save', null); go('terminal', 0); });
function menu() { const s = hasSave(); sure = false; $('new').textContent = 'Sıfırdan başla'; $('new').hidden = !s; $('play').textContent = s ? `Devam et: ${LEVELS[SV.lv].n}` : 'Başla'; $('reg').textContent = ''; for (const id of SV.open) { const b = document.createElement('button'); b.type = 'button'; b.textContent = LEVELS[id].n; b.addEventListener('click', () => go(id, 0)); $('reg').append(b); } $('regs').hidden = false; } btn('pau', pause); btn('snd', () => toggleMute()); btn('full', () => toggleFull());
function toggleMute() { mute = !mute; store.set('lci-mute', mute); if (master) master.gain.value = mute ? 0 : .55; sndL(); } const sndL = () => $('snd').textContent = mute ? 'Ses kapalı' : 'Ses açık'; sndL();
const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement; async function toggleFull() { const d = document.documentElement; try { if (fsEl()) await (document.exitFullscreen || document.webkitExitFullscreen).call(document); else await (d.requestFullscreen || d.webkitRequestFullscreen).call(d); } catch (e) { $('fsn').hidden = false; if (state === 'play') pause(); } }
{ const L = ['Düşük', 'Orta', 'Yüksek'], f = () => $('gx').textContent = 'Grafik: ' + L[gfx]; f(); btn('gx', () => { gfx = (gfx + 1) % 3; store.set('lci-gfx', gfx); quality = 1; setupPost(); f(); sync(0); render(); }); const s = $('shk'); s.checked = shakeK > 0; s.addEventListener('change', () => { shakeK = s.checked ? 100 : 0; store.set('lci-shake', shakeK); }); }
let last = 0, manual = false, slow = 0, gpP = false, gpV = 0;
function frame(t) {
  requestAnimationFrame(frame); if (manual || busy) return; const raw = (t - last) / 1000 || 0, dt = min(.034, raw); last = t;
  if (state === 'play' && raw > 0 && raw < .4) { slow = raw > .0235 ? slow + raw : max(0, slow - raw * .6); if (slow > 1.6) { slow = 0; if (quality > .62) { quality *= .84; resize(); } } }
  if (state !== 'play') { let b = false; try { for (const q of navigator.getGamepads()) if (q && (q.buttons[0].pressed || q.buttons[9].pressed)) b = true; } catch (e) {} if (b && !gpP) { mode = 'gp'; pads[0] = pads[9] = true; if (!$('start').hidden) { if (!$('play').disabled) go(SV.lv, SV.cp); } else if (!$('pause').hidden) resume(); else if (state === 'shop') { const a = document.activeElement; if (a && a.dataset.k) a.click(); else closeShop(); } }
    if (state === 'shop') try { const q = [...navigator.getGamepads()].find(Boolean), v = q ? (q.buttons[13].pressed || q.axes[1] > .5) - (q.buttons[12].pressed || q.axes[1] < -.5) : 0, L = [...$('shop').querySelectorAll('button:not(:disabled)')]; if (v && !gpV) L[(L.indexOf(document.activeElement) + v + L.length) % L.length].focus(); gpV = v; } catch (e) {} if (state === 'shop' && b && navigator.getGamepads().some?.(q => q && q.buttons[1].pressed)) closeShop(); gpP = b; }
  const still = state === 'pause' || state === 'shop'; if (!still) update(dt); else if (AC) heat = 0; if (!still || t % 6 < 1) { sync(still ? 0 : dt); render(); } if (!$('hud').hidden) hud();
}
const breathe = () => new Promise(r => { let d = 0; const f = () => { if (!d) { d = 1; r(); } }; requestAnimationFrame(() => setTimeout(f, 0)); setTimeout(f, 60); });
// avcının sırtına, eğik kameradan seçilsin diye küçük bir ışık birimi; uzaktan kamera için ağ biraz seyreltilir
{ const h0 = CTYPES.hunter; CTYPES.hunter = () => { const d = h0(), k0 = d.kit; d.h = .021; d.hh = .008; d.kit = add => { k0(add); add('chest', RB(.16, .05, .02, .01), glow('#28c8ff'), [0, 1.26, -.255], [0, 0, 0], 'glow'); add('chest', RB(.03, .16, .02, .008), glow('#28c8ff'), [.1, 1.14, -.255], [0, 0, 0], 'glow'); for (const x of [-1, 1]) add('arm' + (x > 0 ? 'L' : 'R'), SPH(.09, 14, 8, 0, PI * 2, 0, PI * .5), '#4a4e52', [x * .205, 1.43, -.02], [0, 0, x * -.5], 'metal', [1, .7, 1.05]); }; return d; }; }
async function boot() {
  const pl = $('play'), prog = f => { pl.textContent = 'Yükleniyor %' + round(f * 100); }; prog(.03); await breathe(); try { await Promise.race([Promise.all([document.fonts.load('800 40px "Saira Condensed"', 'İŞĞ'), document.fonts.load('600 40px "Saira Condensed"', 'İŞĞ')]), new Promise(r => setTimeout(r, 2500))]); } catch (e) {}
  await gcOpen(); prog(.08); await breathe(); buildTextures(); kmats(); prog(.2); await breathe(); buildEnv(); buildPools(); prog(.3); await breathe(); loadLevel(SV.lv); prog(.55); await breathe();
  const ts = ['hunter', 'runner', 'gunner', 'bomber', LEVELS[SV.lv].groups.at(-1).f[0][0]]; for (let i = 0; i < ts.length; i++) { TPL[ts[i]] ||= buildTpl(ts[i]); prog(.55 + .35 * (i + 1) / ts.length); await breathe(); }
  setupPost(); newGame(SV.cp); P.tx = P.x - 4; P.tz = P.z - 6; addEventListener('resize', resize); updCam(0); prog(.94); await breathe(); for (let i = 0; i < 3; i++) fire(P.x, -40, P.z, 1, .1); sparks(P.x, -40, P.z, 1, '#fff'); smoke(P.x, -40, P.z, 1); chips(P.x, -40, P.z, 1, '#fff'); // efekt gölgelendiricileri yüklemede derlensin
  sync(0); render(); prog(1); pl.disabled = false; menu(); layout(); requestAnimationFrame(frame);
}
const LCI = { step1(n, dt) { manual = true; for (let i = 0; i < n; i++) update(dt); }, step(n, dt = 1 / 60, draw = true) { manual = true; for (let i = 0; i < n; i++) { if (state !== 'pause' && state !== 'shop') update(dt); sync(dt); } if (draw) { render(); if (!$('hud').hidden) hud(); } }, get s() { return { P, foes, shots, groups, gateBox, state, K, MS, TCH, cam, CAM, stat, SPOTS, queue, parts, U, LM, BARREL, DOORS, cp, done, gfx, NAV, SV, GUN, items, lv: levelId, busy, goal: LEVEL.goal(), heat, CIV }; }, go, clear3, loadLevel, use, buy, closeShop, menu, item, press, setMode, R, scene, free, field, hurtFoe, hurtP, explode, wield, fireGun, CFG, set manual(v) { manual = v; }, setGfx(v) { gfx = v; setupPost(); }, MIR_, tone };
boot().then(() => { window.LCI = LCI; });
