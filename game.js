// Lost Contract: omuz kameralı 3D deneme. three.js ve onun örnek eklentileri dışında kütüphane yok; dokular kodla üretilir.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const $ = id => document.getElementById(id);
const { PI, sin, cos, hypot, atan2, min, max, abs, floor, ceil, random, round, sqrt } = Math;
const rnd = (a, b) => a + random() * (b - a), clamp = (v, a, b) => max(a, min(b, v));
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), lerp = (a, b, t) => a + (b - a) * t, adiff = (a, b) => atan2(sin(a - b), cos(a - b));
/* ---- üretilen geometri önbelleği (IndexedDB): ikinci açılışta kanyon ve karakterler yeniden hesaplanmaz ---- */
const GC = { db: null, m: new Map(), used: new Set() };
const hashS = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };
const idbq = q => new Promise((ok, no) => { q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
async function gcOpen() { try { const db = await Promise.race([new Promise((ok, no) => { const r = indexedDB.open('lost-contract', 1); r.onupgradeneeded = () => r.result.createObjectStore('geo'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }), new Promise((ok, no) => setTimeout(() => no('zaman aşımı'), 2500))]);
  const st = db.transaction('geo').objectStore('geo'), [ks, vs] = await Promise.all([idbq(st.getAllKeys()), idbq(st.getAll())]); ks.forEach((k, i) => GC.m.set(k, vs[i])); GC.db = db; } catch (e) { GC.db = null; } }
function gcTidy() { if (!GC.db) return; try { const st = GC.db.transaction('geo', 'readwrite').objectStore('geo'); for (const k of GC.m.keys()) if (!GC.used.has(k)) st.delete(k); } catch (e) {} }
function cachedGeo(key, make) { GC.used.add(key); const o = GC.m.get(key); if (o) try { const g = new THREE.BufferGeometry(); for (const k in o.a) { const [arr, n, nm] = o.a[k]; g.setAttribute(k, new THREE.BufferAttribute(arr, n, nm)); } if (o.i) g.setIndex(new THREE.BufferAttribute(o.i, 1)); return g; } catch (e) {}
  const g = make(); if (GC.db) try { const a = {}; for (const k in g.attributes) { const b = g.attributes[k]; a[k] = [b.array, b.itemSize, b.normalized]; } GC.db.transaction('geo', 'readwrite').objectStore('geo').put({ a, i: g.index ? g.index.array : null }, key); } catch (e) {} return g; }
function seeded(s) { return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

/* ---------- Silahlar ---------- */
// auto: basılı tutunca seri atış; pel: tek atıştaki saçma; fall: bu mesafeden sonra hasar azalır; kick: geri tepme
const GUN = {
  pistol: { n: 'Tabanca', key: 1, auto: false, rate: 5, dmg: 16, pel: 1, mag: 12, reserve: Infinity, reload: .9, spread: .008, range: 70, fall: 30, head: 2.2, kick: .3, fov: 50, loud: 8 },
  rifle: { n: 'Tüfek', key: 2, auto: true, rate: 9, dmg: 13, pel: 1, mag: 30, reserve: 150, reload: 1.5, spread: .012, range: 90, fall: 45, head: 2, kick: .22, fov: 46, loud: 14 },
  shotgun: { n: 'Pompalı', key: 3, auto: false, rate: 1.3, dmg: 12, pel: 9, mag: 6, reserve: 30, reload: 1.9, spread: .065, range: 30, fall: 9, head: 1.4, kick: .9, fov: 56, loud: 18 },
  rail: { n: 'Nişancı', key: 4, auto: false, rate: 1.05, dmg: 75, pel: 1, mag: 5, reserve: 25, reload: 2.1, spread: .004, range: 160, fall: 200, head: 2.5, kick: 1, fov: 22, loud: 20 },
};
/* ---------- Ayarlar: denge değerlerinin hepsi burada ---------- */
const CFG = {
  player: { hp: 100, speed: 6.4, run: 8.6, low: 2.8, r: .3, dashV: 17, dashT: .2, dashCd: .6, h: 1.5, hLow: .85, jumpV: 7, grav: 23 },

  melee: { dmg: 45, reach: 1.5, cd: .42 },
  coverHp: { L: 95, H: 260 },
  enemy: {
    runner: { hp: 42, v: 5.2, r: .3, dmg: 13, h: 1.75 },
    gunner: { hp: 55, v: 3.4, r: .3, dmg: 8, h: 1.75 },
    bomber: { hp: 95, v: 2.2, r: .36, dmg: 34, h: 1.8 },
  },
  boss: { hp: 1400, v: 2.8, r: .7, dmg: 9, h: 2.9 },
  sight: 17, hear: 15, leash: 30,
  cam: { side: .85, up: .45, back: 3.3, aimBack: 2.0, aimSide: .8, fov: 68, aimFov: 48, sens: .0022 },
};
const tune = { sens: 100, aggro: 100, cover: 100, shake: calm ? 0 : 100, invert: 0 };
try { Object.assign(tune, JSON.parse(localStorage.getItem('lc3-tune') || '{}')); } catch (e) {}

const ROOMS = [
  [['Eski hangar', `
wwwwwwwwwwwwwwww
www..........www
ww..HHH..HHH..ww
w...........g..w
w..r............
w.....L...L.....
w..g..L...L..r..
w..............w
w..HH..b...HH..w
w..HH......HH..w
w....r....g....w
w..............w
w..LL.....LL...w
w...h..........w
ww....c.......ww
wwwww...wwwwwwww`], ['Kule geçidi', `
wwwwwwwwwwwwwwww
www....g.....www
ww..HH....HH..ww
w...HH....HH...w
........r......w
....L......g...w
....L..b.......w
w.......LL..r..w
w..g...........w
w.....HH....b..w
w..r..HH........
w.........LL..c.
w.....g....a....
w..LL....h.....w
ww........r...ww
wwwwwwwwwwwwwwww`], ['Çete kampı', `
wwwwwwwwwwwwwwww
www..........www
ww............ww
w...L......L...w
w...L......L...w
w......ww......w
w..HH......HH..w
w.......B......w
w..HH......HH..w
w......ww......w
...L........L..w
...L........L..w
...............w
ww............ww
www..........www
wwwwwwwwwwwwwwww`]],
  [['Cüruf tepeleri', `
wwwww...wwwwwwww
ww............ww
w..L...b....L..w
w..L...........w
w.....LL...g...w
w..r...........w
w.........ww...w
w..HH.....ww...w
w..HH..b....r..w
w..............w
w.....g.........
w..LL...........
w......r..a.....
w..........L...w
ww.....L......ww
wwwwwwwwwwwwwwww`], ['Vinç sahası', `
wwwwwwwwwwwwwwww
ww...H......wwww
w....H...g...www
w.............c.
w..LL...........
w.........HH....
w..g......HH...w
w.....ww.......w
w..r..ww...r...w
w..........b...w
......LL.......w
......LL..g....w
....r..........w
w.....HH....LL.w
ww....HH......ww
wwwwwwwwwwwwwwww`], ['Pres hattı', `
wwwwwwwwwwwwwwww
www.........wwww
ww...g.......www
........L.....ww
........L......w
.....r.........w
w..HH......HH..w
w..HH......HH..w
w...........r..w
ww.....LL......w
w..............w
w..r......g....w
w...LL.........w
w.........h....w
www...........ww
wwwwww...wwwwwww`]],
  [['İniş alanı', `
wwwww....wwwwwww
ww...........www
w.............ww
w....L.........w
w..............w
ww.....HH.......
w......HH.......
w...............
w.....L.........
w...............
w..........L...w
w..h...........w
w...S.c........w
ww............ww
www.........wwww
wwwwww..wwwwwwww`], ['Konteyner sırası', `
wwwwwwwwwwwwwwww
www....HH....www
ww.....HH.....ww
w..............w
w...LL.....r...w
w..............w
...........HH..w
.....r.....HH..w
...............w
w..HH...........
w..HH.....L.....
w.........L.....
w.....e........w
ww............ww
www...LL....wwww
wwwwwwwwwwwwwwww`], ['Hurda deposu', `
wwwwww...wwwwwww
www...........ww
ww..L......L...w
w...L..g.......w
w..........HH..w
w..HH......HH..w
w..HH..........w
w.......LL.....w
w..r...........w
..........r....w
.c.............w
......HHH......w
w.....H.e......w
ww....H........w
www..........www
wwwwwwwwwwwwwwww`]]];
// Yol: iniş, iki delil, kilitli geçit, giderek kalabalıklaşan bölgeler, boss arenası
const ROUTE = [[0, 2], [1, 2], [2, 2], [2, 1], [1, 1], [0, 1], [0, 0], [1, 0], [2, 0]];
// Kapılar: [eksen, duvar sırası (0: 16, 1: 33), bölge sırası, ilk açık hücre]. Kilitli olanlar ayrıca işaretli.
const DOORS = [['x', 0, 2, 6], ['x', 1, 2, 9], ['y', 1, 2, 6, 'clue'], ['x', 1, 1, 3], ['x', 0, 1, 10], ['y', 0, 0, 5], ['x', 0, 0, 4], ['x', 1, 0, 10, 'boss']];
const N = 50, RS = 17, F = 2, NF = N * F, FRS = RS * F, HT = { L: .75, H: 1.65, W: 2.3, R: .55, G: 1.3 };
const MAP = [...Array(N)].map(() => Array(N).fill('W'));
for (let ry = 0; ry < 3; ry++) for (let rx = 0; rx < 3; rx++) ROOMS[ry][rx][1].trim().split('\n').forEach((row, y) => [...row].forEach((ch, x) => MAP[ry * RS + y][rx * RS + x] = ch === 'w' ? 'W' : ch));
const doorCells = DOORS.map(([ax, w, row, o, lock]) => { const W2 = w ? 33 : 16, out = []; for (let k = 0; k < 3; k++) { const i = row * RS + o + k, [x, y] = ax === 'x' ? [W2, i] : [i, W2]; MAP[y][x] = lock ? 'G' : '.'; out.push([x, y]); } return { ax, lock, cells: out, x: (out[1][0] + .5) * F, y: (out[1][1] + .5) * F }; });
for (let i = 0; i < N; i++) MAP[0][i] = MAP[N - 1][i] = MAP[i][0] = MAP[i][N - 1] = 'W';
// yol üstünde bulunan silahlar: pompalı konteyner sırasında, nişancı tüfeği vinç sahasında
for (const [rx, ry, ch, lx, ly] of [[1, 2, 'p', 7, 8], [1, 1, 'n', 8, 9]]) { let done = false; for (let r = 0; r < 6 && !done; r++) for (let j = -r; j <= r && !done; j++) for (let i = -r; i <= r && !done; i++) { const x = rx * RS + lx + i, y = ry * RS + ly + j; if (MAP[y][x] === '.' && '.'.includes(MAP[y][x + 1]) && MAP[y + 1][x] === '.') { MAP[y][x] = ch; done = true; } } }
// Dünya ölçeği: harita karakteri F x F metrelik bir bloğa dönüşür (çizimler kaba ızgarada, simülasyon 1 m'lik hücrelerde)
const room = (x, y) => [min(2, floor(x / FRS)), min(2, floor(y / FRS))], roomId = (x, y) => { const [a, b] = room(x, y); return b * 3 + a; };
const roomName = id => ROOMS[floor(id / 3)][id % 3][0];
const routeIdx = id => ROUTE.findIndex(([a, b]) => b * 3 + a === id);
// 3D yükseklikler: alçak siper eğilen avcıyı saklar, konteyner tamamen örter, kaya duvarları kanyon olur
function hgt(x, y, far) { const f = (a, b) => { const r = seeded(((a * 73856093) ^ (b * 19349663)) & 0x7fffffff || 1); r(); return r(); }, s = 4, X = x / s, Y = y / s, i = floor(X), j = floor(Y), u = X - i, v = Y - j, sm = t => t * t * (3 - 2 * t);
  const n = lerp(lerp(f(i, j), f(i + 1, j), sm(u)), lerp(f(i, j + 1), f(i + 1, j + 1), sm(u)), sm(v)); return far ? 8 + round(n * 5) * 2 : 4 + round(n * 4) * .9; }
let cells = [], blocks = [], spots = [], start, checks = [], items = [], clues = [], outside = [];
const cellAt = (x, y) => x >= 0 && y >= 0 && x < NF && y < NF ? cells[floor(y) * NF + floor(x)] : null;
// bir bloğun hücreleri canı ve görüntüyü paylaşır
const CellP = { get hp() { return this.b.hp; }, set hp(v) { this.b.hp = v; }, get full() { return this.b.full; }, get mesh() { return this.b.mesh; }, set hit(v) { this.b.hit = v; } };
const solid = (x, y) => { const c = cellAt(x, y); return c && c.hp > 0 ? c : null; };
function resetMap() {
  cells = Array(NF * NF).fill(null); blocks = []; spots = []; checks = []; items = []; clues = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const k = MAP[y][x], o = { x: (x + .5) * F, y: (y + .5) * F };
    if ('LHWG'.includes(k)) { const hp = k === 'W' || k === 'G' ? 1e9 : CFG.coverHp[k];
      const h = k === 'L' ? .8 : k === 'H' ? 2.2 : k === 'G' ? 2.4 : x % RS > 2 && x % RS < 13 && y % RS > 2 && y % RS < 13 && x < N - 1 && y < N - 1 && x > 0 && y > 0 ? 1.9 + ((x + y) % 2) * .4 : hgt(x, y);
      const b = { x, y, cx: o.x, cy: o.y, k, hp, full: hp, v: (x * 7 + y * 13) % 4, hit: 0, h }; blocks.push(b);
      for (let j = 0; j < F; j++) for (let i = 0; i < F; i++) { const c = Object.create(CellP); Object.assign(c, { x: x * F + i, y: y * F + j, k, v: b.v, h, b }); cells[(y * F + j) * NF + x * F + i] = c; }
      continue; }
    if ('rgbB'.includes(k)) spots.push({ ...o, k: { r: 'runner', g: 'gunner', b: 'bomber', B: 'boss' }[k] });
    else if (k === 'S') start = o; else if (k === 'c') checks.push({ ...o, on: false, id: roomId(o.x, o.y) }); else if ('hapn'.includes(k)) items.push({ ...o, k, t: 0 }); else if (k === 'e') clues.push({ ...o, got: false, n: clues.length });
  }
}
{ const r = seeded(5); for (let y = -14; y < N + 14; y++) for (let x = -14; x < N + 14; x++) { if (x >= 0 && y >= 0 && x < N && y < N) continue;
  const d = max(-x, -y, x - N + 1, y - N + 1); if (r() < (d < 5 ? .95 : .5)) outside.push({ x, y, h: hgt(x, y, 1) + d * .25 + r() * 1.2 }); } }
const CLUE_TXT = ['Yırtık sözleşme: hedef Kızıl Vinç, hurdalığın kuzeyindeki kampta.', 'Çetenin geçit kodu bulundu. Kilitli geçit açıldı.'];

let AC, master, nbuf, mute = false;
function audio() {
  if (AC) { if (AC.state !== 'running') AC.resume().catch(() => {}); return; }
  try { AC = new (window.AudioContext || window.webkitAudioContext)(); master = AC.createGain(); const comp = AC.createDynamicsCompressor(); master.gain.value = mute ? 0 : .5; master.connect(comp).connect(AC.destination);
    nbuf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate); const d = nbuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = random() * 2 - 1; } catch (e) { AC = null; }
}
function noise(t, f, v, type = 'lowpass', f2 = f * .3) { if (!AC) return; const n = AC.currentTime, s = AC.createBufferSource(), fl = AC.createBiquadFilter(), a = AC.createGain(); s.buffer = nbuf; fl.type = type; fl.frequency.setValueAtTime(f, n); fl.frequency.exponentialRampToValueAtTime(max(30, f2), n + t); a.gain.setValueAtTime(v, n); a.gain.exponentialRampToValueAtTime(.001, n + t); s.connect(fl).connect(a).connect(master); s.start(n, random() * .5, t); }
function tone(f, f2, t, v, type = 'square') { if (!AC) return; const n = AC.currentTime, o = AC.createOscillator(), a = AC.createGain(); o.type = type; o.frequency.setValueAtTime(f, n); o.frequency.exponentialRampToValueAtTime(f2, n + t); a.gain.setValueAtTime(v, n); a.gain.exponentialRampToValueAtTime(.001, n + t); o.connect(a).connect(master); o.start(n); o.stop(n + t); }
const SFX = {
  shot: (W = {}) => { if (W.pel > 1) { noise(.28, 2600, .6, 'lowpass', 200); tone(140, 40, .2, .3, 'triangle'); setTimeout(() => { noise(.05, 3000, .12, 'highpass', 1500); setTimeout(() => noise(.05, 2400, .12, 'highpass', 1200), 110); }, 380); } else if (W.dmg > 40) { noise(.4, 5200, .55, 'lowpass', 300); tone(420, 60, .3, .22, 'sawtooth'); } else if (W.auto) { noise(.1, 4200, .32); tone(rnd(300, 340), 70, .08, .16); } else { noise(.08, 5200, .3); tone(rnd(520, 560), 120, .06, .14); } }, eshot: () => { noise(.09, 2000, .14); tone(560, 180, .1, .08, 'sawtooth'); },
  hit: () => tone(rnd(700, 820), 300, .05, .13, 'triangle'), kill: () => { noise(.22, 1400, .3); tone(220, 50, .2, .2, 'triangle'); },
  hurt: () => { tone(160, 60, .2, .32, 'sawtooth'); noise(.14, 900, .26); }, boom: () => { noise(.65, 1500, .85, 'lowpass', 50); tone(120, 30, .5, .5, 'sine'); },
  dash: () => noise(.2, 1000, .22, 'bandpass', 3400), swing: () => noise(.12, 2600, .24, 'bandpass', 700), clang: () => { noise(.07, 3400, .14, 'highpass', 1800); tone(1100, 520, .06, .05); },
  crash: () => { noise(.35, 2400, .42); tone(180, 60, .2, .2); }, rel: () => { tone(500, 420, .04, .1); setTimeout(() => tone(760, 700, .05, .12), 130); }, pick: () => { tone(660, 680, .06, .1, 'triangle'); setTimeout(() => tone(990, 1000, .09, .1, 'triangle'), 60); },
  warn: () => tone(880, 900, .07, .06, 'triangle'), wave: () => { tone(220, 222, .3, .16, 'sawtooth'); setTimeout(() => tone(330, 332, .4, .16, 'sawtooth'), 170); }, empty: () => tone(240, 200, .04, .08),
};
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

const TEX = {};
function buildTextures() {
  const S = 512;
  // kum: rüzgâr dalgaları, çakıl, koyu lekeler
  { const n = tileNoise(S, 1, 6, 4), m = tileNoise(S, 2, 4, 2), g = tileNoise(S, 3, 2, 64, .6), h = new Float32Array(S * S), A = hexRGB('#c4835a'), B = hexRGB('#dba57a'), C = hexRGB('#8a5a44'), t = [0, 0, 0];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x, rip = sin((x + n[i] * 60) / S * PI * 2 * 18) * .5 + .5, peb = g[i] > .76 ? (g[i] - .76) * 2 : 0; h[i] = rip * .25 + n[i] * .6 + peb; }
    TEX.sand = colorTex(S, (x, y, o) => { const i = y * S + x; mix3(A, B, clamp(n[i] * 1.6 - .3 + h[i] * .3, 0, 1), o); if (m[i] > .6) mix3(o, C, (m[i] - .6) * .7, o); if (g[i] > .78) mix3(o, C, (g[i] - .78) * 2.5, o); const k = .9 + random() * .12; o[0] *= k; o[1] *= k; o[2] *= k; });
    TEX.sandN = normalTex(h, S, 1.6); TEX.sandR = grayTex(n, S, v => .88 + v * .1); }
  // kaya: düzensiz kalınlıkta kumtaşı katmanları, dikey akıntı izleri (çöl verniği), ince kırık çizgileri
  { const n = tileNoise(S, 4, 6, 4, .55), d = tileNoise(S, 5, 5, 4, .55), st = tileNoise(S, 14, 4, 2, .5, 8), c = tileNoise(S, 15, 4, 8, .5), h = new Float32Array(S * S), lay = new Float32Array(S * S), r = seeded(77);
    const pal = ['#a9643f', '#c4805a', '#b8714c', '#d49a70', '#9a5638', '#c98b62', '#b06a46', '#dcae86'].map(hexRGB), Ln = 23, shade = Array.from({ length: Ln }, () => floor(r() * pal.length)), D = hexRGB('#4e2a1f'), t = [0, 0, 0];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x, L = (y / S + (n[i] - .5) * .09) * Ln, f = L - floor(L), cr = 1 - abs(c[i] * 2 - 1);
      lay[i] = L; h[i] = d[i] * .55 + (f < .12 ? -.25 + f * 2 : 0) + (cr > .94 ? -(cr - .94) * 8 : 0) + n[i] * .2; }
    TEX.rock = colorTex(S, (x, y, o) => { const i = y * S + x, L = lay[i], k0 = ((floor(L) % Ln) + Ln) % Ln, f = L - floor(L), A = pal[shade[k0]], B = pal[shade[(k0 + 1) % Ln]];
      mix3(A, B, f > .85 ? (f - .85) / .15 : 0, o); const v = .82 + d[i] * .3; o[0] *= v; o[1] *= v; o[2] *= v; const sk = clamp((st[i] - .62) * 2.2, 0, .3); mix3(o, D, sk, o); if (h[i] < .12) mix3(o, D, clamp((.12 - h[i]) * 2, 0, .5), o); const k = .93 + random() * .09; o[0] *= k; o[1] *= k; o[2] *= k; });
    TEX.rockN = normalTex(h, S, 2.4); TEX.rockR = grayTex(d, S, v => .8 + v * .18); }
  // boyalı oluklu metal: konteyner (renk ayrı, burada boya/pas/çizik maskesi)
  { const n = tileNoise(S, 6, 5, 4), r = tileNoise(S, 7, 5, 8, .6), h = new Float32Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x, u = (x / S * 12) % 1, rib = u < .18 ? u / .18 : u < .5 ? 1 : u < .68 ? 1 - (u - .5) / .18 : 0; h[i] = rib + (r[i] > .64 ? (r[i] - .64) * .8 : 0); }
    TEX.corrN = normalTex(h, S, 5);
    TEX.paint = col => { const P = hexRGB(col), R = hexRGB('#6b3420'), R2 = hexRGB('#a5532c'), W = hexRGB('#d8cfc2'), t = [0, 0, 0]; return colorTex(S, (x, y, o) => { const i = y * S + x, rust = clamp((r[i] - .6) * 5 + (y / S > .9 ? (y / S - .9) * 6 : 0), 0, 1); o[0] = P[0]; o[1] = P[1]; o[2] = P[2]; const k = .85 + n[i] * .25; o[0] *= k; o[1] *= k; o[2] *= k; if (n[i] > .78) mix3(o, W, .25, o); if (rust > 0) mix3(o, mix3(R, R2, n[i], t), rust, o); }); };
    TEX.paintR = grayTex(r, S, v => v > .6 ? .85 : .45 + v * .2); }
  // ahşap tahta: sandıklar
  { const n = tileNoise(S, 8, 5, 4), h = new Float32Array(S * S), A = hexRGB('#8a5b36'), B = hexRGB('#b98a58'), G = hexRGB('#4a2e1c');
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x, pl = (y / S * 5) % 1, gap = pl < .03 ? -1 : 0; h[i] = sin(x / S * 80 + n[i] * 12) * .1 + gap; }
    TEX.wood = colorTex(S, (x, y, o) => { const i = y * S + x, pl = floor(y / S * 5), gr = sin(x / S * 80 + n[i] * 12 + pl * 3) * .5 + .5; mix3(A, B, gr * .6 + ((pl * 37) % 7) / 14, o); if (h[i] < -.5) mix3(o, G, .9, o); });
    TEX.woodN = normalTex(h, S, 2); }
  // beton: lekeler, gözenek
  { const n = tileNoise(S, 9, 6, 4), p = tileNoise(S, 10, 2, 128, .5), A = hexRGB('#9c958c'), B = hexRGB('#c2bbb0'), D = hexRGB('#6d675f'), h = new Float32Array(S * S);
    for (let i = 0; i < S * S; i++) h[i] = n[i] * .3 - (p[i] > .75 ? .4 : 0);
    TEX.conc = colorTex(S, (x, y, o) => { const i = y * S + x; mix3(A, B, n[i], o); if (p[i] > .75) mix3(o, D, .6, o); if (n[i] < .3) mix3(o, D, (.3 - n[i]) * 2, o); });
    TEX.concN = normalTex(h, S, 1.4); }
  // kumaş ve deri için ince doku
  { const S2 = 256, n = tileNoise(S2, 11, 3, 32, .6), h = new Float32Array(S2 * S2); for (let y = 0; y < S2; y++) for (let x = 0; x < S2; x++) h[y * S2 + x] = (sin(x * PI / 2) * sin(y * PI / 2)) * .15 + n[y * S2 + x] * .6;
    TEX.cloth = normalTex(h, S2, 1.2); TEX.cloth.repeat.set(6, 6); const l = tileNoise(S2, 12, 4, 8); TEX.leather = normalTex(l, S2, 2); TEX.leather.repeat.set(3, 3); }
  // duman ve parlama için yumuşak lekeler
  { const c = texCanvas(128), q = c.getContext('2d'), g = q.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, '#ffffffcc'); g.addColorStop(.5, '#ffffff55'); g.addColorStop(1, '#ffffff00'); q.fillStyle = g; q.fillRect(0, 0, 128, 128);
    const n = tileNoise(128, 13, 4, 4); const im = q.getImageData(0, 0, 128, 128); for (let i = 0; i < 128 * 128; i++) im.data[i * 4 + 3] *= .5 + n[i]; q.putImageData(im, 0, 0); TEX.puff = new THREE.CanvasTexture(c); TEX.puff.colorSpace = THREE.SRGBColorSpace; }
  { const c = texCanvas(128), q = c.getContext('2d'); q.translate(64, 64); for (let i = 0; i < 6; i++) { q.rotate(PI / 3); const g = q.createLinearGradient(0, 0, 60, 0); g.addColorStop(0, '#fff6d8'); g.addColorStop(1, '#ffb05000'); q.fillStyle = g; q.beginPath(); q.moveTo(0, -9); q.lineTo(62, 0); q.lineTo(0, 9); q.fill(); }
    const g = q.createRadialGradient(0, 0, 0, 0, 0, 30); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#ffc07000'); q.fillStyle = g; q.fillRect(-64, -64, 128, 128); TEX.flash = new THREE.CanvasTexture(c); TEX.flash.colorSpace = THREE.SRGBColorSpace; }
}
/* ---------- Sahne: fiziksel ışık, gökyüzünden ortam ışığı, görüntü işleme ---------- */
const cv = $('c');
const R = new THREE.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance' });
R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = .92;
R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(), HAZE = new THREE.Color('#d4a184'); scene.fog = new THREE.FogExp2(HAZE, .0075); scene.background = HAZE;
const cam = new THREE.PerspectiveCamera(CFG.cam.fov, 1, .05, 2000); scene.add(cam);
const SUN = new THREE.Vector3(-.62, .44, .42).normalize();
const sun = new THREE.DirectionalLight('#ffe0b8', 3.4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 160 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .035; sun.shadow.radius = 3;
scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight('#c9d3e0', '#7d4a33', .35); scene.add(hemi);
const flash = new THREE.PointLight('#ffb070', 0, 10, 1.6); scene.add(flash); // namlu ve patlama ışığı
// grafik kalitesi: 0 düşük (görüntü işleme yok), 1 orta (parlama), 2 yüksek (ortam gölgelemesi de)
let quality = 1, gfx = tune.gfx ?? (matchMedia('(pointer:coarse)').matches ? 1 : 2), composer = null, gtao = null, bloom = null;
function setupPost() {
  if (composer) { composer.dispose(); composer = null; } gtao = bloom = null; if (gfx <= 0) return;
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); composer = new EffectComposer(R, rt); composer.addPass(new RenderPass(scene, cam));
  if (gfx >= 2) { gtao = new GTAOPass(scene, cam, 4, 4); gtao.output = GTAOPass.OUTPUT.Default; gtao.blendIntensity = .85; gtao.updateGtaoMaterial({ radius: .55, distanceExponent: 1.4, thickness: 1.2, scale: 1, samples: 12, distanceFallOff: .8 }); // yarı saydam parçacık, kıvılcım ve sprite'lar AO derinliğine girmesin (yoksa etraflarında koyu kare oluşur)
    gtao._overrideVisibility = function () { const c = this._visibilityCache; this.scene.traverse(o => { const m = o.material; if (o.visible && (o.isPoints || o.isLine || o.isSprite || (m && !Array.isArray(m) && m.transparent && !m.depthWrite))) { o.visible = false; c.push(o); } }); };
    composer.addPass(gtao); }
  bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .32, .55, .95); composer.addPass(bloom); composer.addPass(new OutputPass()); resize(); }
function resize() { const W = innerWidth, H = innerHeight, d = clamp(min(devicePixelRatio || 1, gfx >= 2 ? 2 : 1.5) * quality, .5, 2); R.setPixelRatio(d); R.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix();
  if (composer) { composer.setPixelRatio(d); composer.setSize(W, H); } }
const render = () => composer ? composer.render() : R.render(scene, cam);

// gökyüzü: tozlu çöl atmosferi, güneş halesi; aynı gökyüzü ortam ışığı ve yansımalar için de kullanılır
const skyMat = new THREE.ShaderMaterial({ uniforms: { sunDir: { value: SUN } }, side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.); gl_Position = p.xyww; }',
  fragmentShader: `varying vec3 vD; uniform vec3 sunDir;
  void main(){ vec3 d = normalize(vD); float h = d.y; vec3 zen = vec3(.22,.33,.50), hor = vec3(.95,.66,.47), grd = vec3(.50,.32,.22);
    vec3 c = mix(hor, zen, pow(clamp(h,0.,1.), .5)); if (h < 0.) c = mix(hor, grd, clamp(-h*5.,0.,1.));
    float s = max(dot(d, sunDir), 0.); c += vec3(1.,.72,.45) * pow(s, 6.) * .45 + vec3(1.,.86,.68) * pow(s, 80.) * 1.2 + vec3(1.,.96,.88) * smoothstep(.9993,.9996,s) * 30.;
    c = mix(c, hor * 1.04, exp(-abs(h) * 10.) * .55); gl_FragColor = vec4(c, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }` });
const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), skyMat); sky.frustumCulled = false; scene.add(sky);
// gökteki halkalı dev gezegen ve ay: buranın Dünya olmadığını hatırlatır
{ const c = texCanvas(512), q = c.getContext('2d'), n = tileNoise(256, 21, 4, 4); for (let y = 0; y < 512; y++) { const v = n[(y >> 1) * 256 + 40]; q.fillStyle = `hsl(${24 + v * 16},${30 + v * 25}%,${58 + sin(y * .09 + v * 8) * 8 + v * 10}%)`; q.fillRect(0, y, 512, 1); }
  const pl = new THREE.Group(), m = new THREE.Mesh(new THREE.SphereGeometry(120, 64, 32), new THREE.MeshStandardMaterial({ map: toTex(c, true), roughness: 1, fog: false })); m.rotation.z = .3; pl.add(m);
  const rg = new THREE.Mesh(new THREE.RingGeometry(160, 240, 128), new THREE.MeshBasicMaterial({ color: '#f1dcc4', transparent: true, opacity: .42, side: THREE.DoubleSide, fog: false, depthWrite: false })); rg.rotation.set(1.3, .15, .3); pl.add(rg);
  pl.position.set(-420, 260, -560); pl.traverse(o => o.renderOrder = -1); scene.add(pl);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(14, 32, 16), new THREE.MeshStandardMaterial({ color: '#efe6da', roughness: 1, fog: false })); moon.position.set(380, 210, -480); scene.add(moon); }
let envTex = null;
function buildEnv() { const pm = new THREE.PMREMGenerator(R), s2 = new THREE.Scene(), sk = sky.clone(); s2.add(sk); const g = new THREE.Mesh(new THREE.CircleGeometry(800, 32).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: '#7a4c36' })); g.position.y = -2; s2.add(g);
  envTex = pm.fromScene(s2, 0, .1, 2000).texture; scene.environment = envTex; scene.environmentIntensity = .75; pm.dispose(); }

const box = new THREE.BoxGeometry(1, 1, 1); box.translate(0, .5, 0);
const glowTex = (() => { const c = texCanvas(64), q = c.getContext('2d'), g = q.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#ffffff'); g.addColorStop(.35, '#ffffff88'); g.addColorStop(1, '#ffffff00'); q.fillStyle = g; q.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const glowSprite = (col, s, o = 1) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: col, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); m.scale.set(s, s, 1); return m; };
const mats = {}; const M = (c, o = {}) => { const k = c + JSON.stringify(o); return mats[k] || (mats[k] = new THREE.MeshStandardMaterial({ color: c, roughness: .75, metalness: 0, ...o })); };
const CPAL = [['#2f6f73', '#1f4f52'], ['#b7a58a', '#8d7b63'], ['#a23a2c', '#7a2a20'], ['#38607d', '#25465e']];
const land = new THREE.Group(), world = new THREE.Group(); scene.add(land, world);

/* ---------- Gürültü: kaya şekli için 3B değer gürültüsü ---------- */
const h3 = (x, y, z) => { const s = sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - floor(s); };
function n3(x, y, z) { const X = floor(x), Y = floor(y), Z = floor(z), u = x - X, v = y - Y, w = z - Z, f = t => t * t * (3 - 2 * t), a = f(u), b = f(v), c = f(w), L = (p, q, t) => p + (q - p) * t;
  return L(L(L(h3(X, Y, Z), h3(X + 1, Y, Z), a), L(h3(X, Y + 1, Z), h3(X + 1, Y + 1, Z), a), b), L(L(h3(X, Y, Z + 1), h3(X + 1, Y, Z + 1), a), L(h3(X, Y + 1, Z + 1), h3(X + 1, Y + 1, Z + 1), a), b), c) * 2 - 1; }
const fbm3 = (x, y, z) => n3(x, y, z) * .55 + n3(x * 2.1, y * 2.1, z * 2.1) * .3 + n3(x * 4.3, y * 4.3, z * 4.3) * .15;

/* ---------- Değişmeyen arazi: bir kez kurulur ---------- */
// dokusu yüz başına ayrı olan geometride aynı konumdaki köşelerin normalini ortala: kaya yumuşak gölgelenir
function smoothNormals(g) { const p = g.attributes.position.array, n = new Float32Array(p.length), acc = new Map(), key = i => (Math.round(p[i] * 50) * 73856093 ^ Math.round(p[i + 1] * 50) * 19349663 ^ Math.round(p[i + 2] * 50) * 83492791), a = V(0, 0, 0), b = V(0, 0, 0), c = V(0, 0, 0);
  const ix = g.index ? g.index.array : null, nt = ix ? ix.length / 3 : p.length / 9, vi = (t, j) => (ix ? ix[t * 3 + j] : t * 3 + j) * 3; // aynı konumdaki köşeler (farklı doku koordinatlı olsa da) tek normal paylaşır
  for (let t = 0; t < nt; t++) { const i0 = vi(t, 0), i1 = vi(t, 1), i2 = vi(t, 2); a.set(p[i0], p[i0 + 1], p[i0 + 2]); b.set(p[i1], p[i1 + 1], p[i1 + 2]); c.set(p[i2], p[i2 + 1], p[i2 + 2]); c.sub(b); b.sub(a); b.cross(c);
    for (const i of [i0, i1, i2]) { const k = key(i); let v = acc.get(k); if (!v) acc.set(k, v = [0, 0, 0]); v[0] += b.x; v[1] += b.y; v[2] += b.z; } }
  for (let i = 0; i < p.length; i += 3) { const v = acc.get(key(i)), l = v ? Math.hypot(...v) || 1 : 1; if (v) { n[i] = v[0] / l; n[i + 1] = v[1] / l; n[i + 2] = v[2] / l; } else n[i + 1] = 1; }
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); }
let landBuilt = false, rockM, sandM;
function buildLand() {
  if (landBuilt) return; landBuilt = true; buildTextures(); buildEnv();
  TEX.rock.repeat.set(1, 1); rockM = new THREE.MeshStandardMaterial({ map: TEX.rock, normalMap: TEX.rockN, normalScale: new THREE.Vector2(1.4, 1.4), roughnessMap: TEX.rockR, roughness: 1, vertexColors: true });
  // zemin: kum dokusu, büyük ölçekli renk oynaması tekrar desenini kırar; harita dışı yükselip tepelere dönüşür
  { const S = 420, n = 210, g = new THREE.PlaneGeometry(S, S, n, n); g.rotateX(-PI / 2); g.translate(NF / 2, 0, NF / 2); const p = g.attributes.position, col = [], c = new THREE.Color();
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), d = max(-x, -z, x - NF, z - NF, 0), m = fbm3(x * .02, 0, z * .02), m2 = fbm3(x * .11, 3, z * .11);
      p.setY(i, d > 6 ? (d - 6) * .16 * (1.3 + m) + max(0, m2) * 2 : 0); c.setRGB(1, 1, 1).multiplyScalar(.86 + m * .22 + m2 * .06); c.g *= .98 + m * .03; col.push(c.r, c.g, c.b); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    TEX.sand.repeat.set(S / 5, S / 5); TEX.sandN.repeat.set(S / 5, S / 5); TEX.sandR.repeat.set(S / 5, S / 5);
    sandM = new THREE.MeshStandardMaterial({ map: TEX.sand, normalMap: TEX.sandN, roughnessMap: TEX.sandR, roughness: 1, vertexColors: true, normalScale: new THREE.Vector2(.8, .8) });
    const m = new THREE.Mesh(g, sandM); m.receiveShadow = true; land.add(m); }
  // kanyon duvarları: ızgara bloklarından pürüzlü kaya kütlesi; komşu yüzler birbirine aynı noktadan bağlanır, çatlak kalmaz
  { const O = 14, W2 = N + O * 2, HM = new Float32Array(W2 * W2); for (const b of blocks) if (b.k === 'W') HM[(b.y + O) * W2 + b.x + O] = b.h; for (const o of outside) HM[(o.y + O) * W2 + o.x + O] = o.h;
    const Hc = (x, y) => x < -O || y < -O || x >= N + O || y >= N + O ? 0 : HM[(y + O) * W2 + x + O];
    const solidAt = (px, py, pz) => Hc(floor(px / F), floor(pz / F)) > py + .01;
    const g = cachedGeo('cliff:' + hashS(HM.join(',') + buildLand), () => {
    const pos = [], uv = [], col = [];
    const VC = new Map(), VI = new Map(), idx = [], vert = (x, y, z, u, v) => { const key = Math.round(x * 64) * 73856093 ^ Math.round(y * 64) * 19349663 ^ Math.round(z * 64) * 83492791, k2 = key ^ Math.round(u * 64) * 2654435761 ^ Math.round(v * 64) * 40503, hi = VI.get(k2);
      if (hi && hi[0] === x && hi[1] === y && hi[2] === z && hi[3] === u && hi[4] === v) return hi[5]; const id = pos.length / 3; if (!hi) VI.set(k2, [x, y, z, u, v, id]); // aynı köşe bir kez hesaplanır ve paylaşılır
      const hit = VC.get(key); if (hit && hit[0] === x && hit[1] === y && hit[2] === z) { pos.push(hit[3], hit[4], hit[5]); uv.push(u, v); col.push(hit[6], hit[6] * .985, hit[6] * .97); return id; }
      // yüzey içe doğru itilir: büyük kütleler + ince pürüz + yatay katman çıkıntıları
      let ix = 0, iz = 0; for (const [a, b] of [[-.7, -.7], [.7, -.7], [-.7, .7], [.7, .7]]) if (solidAt(x + a, y - .02, z + b)) { ix += a; iz += b; }
      const l = Math.hypot(ix, iz), top = y > .05 && !solidAt(x, y + .3, z); if (l > 0) { ix /= l; iz /= l; }
      const nA = fbm3(x * .11, y * .07, z * .11), nB = fbm3(x * .45 + 5, y * .5, z * .45), nC = fbm3(x * .3 + 11, y * .3, z * .3 + 2), lay = y / 1.25 + nA * 1.5, ledge = lay - floor(lay) < .28 ? .18 : 0;
      const base = y < .02 ? .45 : 1, inw = l > 0 ? (.42 + nA * 1.1 + nB * .3 - ledge) * base : 0, lat = .18 * base;
      const X = x + ix * inw + nC * lat, Z = z + iz * inw + nB * lat, Y = y + (y < .02 ? 0 : nB * (top ? .5 : .12)) - (top ? .2 : 0);
      pos.push(X, Y, Z); uv.push(u, v); const ao = clamp(.55 + Y * .07, .55, 1) * (top ? 1.06 : 1) * (1 - ledge * .4); col.push(ao, ao * .985, ao * .97); VC.set(key, [x, y, z, X, Y, Z, ao]); return id; };
    const quad = (a, b, c, d) => { const A = vert(...a), B = vert(...b), C = vert(...c), D = vert(...d); idx.push(A, B, C, A, C, D); };
    const T = .22; // doku ölçeği (metre başına)
    for (let y = -O; y < N + O; y++) for (let x = -O; x < N + O; x++) { const h = Hc(x, y); if (!h) continue; const x0 = x * F, z0 = y * F, sg = 3, st = F / sg;
      for (let j = 0; j < sg; j++) for (let i = 0; i < sg; i++) { const ax = x0 + i * st, az = z0 + j * st; quad([ax, h, az, ax * T, az * T], [ax, h, az + st, ax * T, (az + st) * T], [ax + st, h, az + st, (ax + st) * T, (az + st) * T], [ax + st, h, az, (ax + st) * T, az * T]); }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const hn = Hc(x + dx, y + dy); if (hn >= h) continue;
        // harita içinden hiç görünmeyen dış yüzler atlanır; harita dışındaki duvarlarda dikey bölme seyrek
        if ((dx < 0 && x <= 0) || (dx > 0 && x >= N - 1) || (dy < 0 && y <= 0) || (dy > 0 && y >= N - 1)) continue; const out = x < 0 || y < 0 || x >= N || y >= N, vs = max(1, ceil((h - hn) / (out ? 1.5 : .75))), vh = (h - hn) / vs;
        // yüzün iki ucu, dışa bakan yönde saat yönünün tersine
        let p0, p1; if (dx === 1) { p0 = [x0 + F, z0 + F]; p1 = [x0 + F, z0]; } else if (dx === -1) { p0 = [x0, z0]; p1 = [x0, z0 + F]; } else if (dy === 1) { p0 = [x0, z0 + F]; p1 = [x0 + F, z0 + F]; } else { p0 = [x0 + F, z0]; p1 = [x0, z0]; }
        for (let j = 0; j < vs; j++) for (let i = 0; i < sg; i++) { const t0 = i / sg, t1 = (i + 1) / sg, ya = hn + j * vh, yb = hn + (j + 1) * vh, ax = lerp(p0[0], p1[0], t0), az = lerp(p0[1], p1[1], t0), bx = lerp(p0[0], p1[0], t1), bz = lerp(p0[1], p1[1], t1), ua = (ax + az) * T, ub = (bx + bz) * T;
          quad([ax, ya, az, ua, ya * T], [bx, ya, bz, ub, ya * T], [bx, yb, bz, ub, yb * T], [ax, yb, az, ua, yb * T]); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); smoothNormals(g); return g; });
    const m = new THREE.Mesh(g, rockM); m.castShadow = m.receiveShadow = true; land.add(m); }
  // duvar diplerinde kaya parçaları
  { const geos = [0, 1, 2].map(k => { const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(p, i), s = 1 + fbm3(v.x * 1.3 + k * 5, v.y * 1.3, v.z * 1.3) * .35; p.setXYZ(i, v.x * s, v.y * s * .7, v.z * s); } g.computeVertexNormals(); return g; });
    const r = seeded(31), list = []; for (const b of blocks) if (b.k === 'W' && r() < .22) { const ds = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, c]) => !'WG'.includes((MAP[b.y + c] || [])[b.x + a] || 'W')); if (!ds.length) continue; const [a, c] = ds[floor(r() * ds.length)]; list.push([b.cx + a * F * .42 + (r() - .5) * F * .6, b.cy + c * F * .42 + (r() - .5) * F * .6, .35 + r() * .55, floor(r() * 3)]); }
    for (let k = 0; k < 3; k++) { const L = list.filter(o => o[3] === k), im = new THREE.InstancedMesh(geos[k], new THREE.MeshStandardMaterial({ map: TEX.rock, normalMap: TEX.rockN, roughness: .95 }), L.length), o = new THREE.Object3D();
      L.forEach(([x, z, s], i) => { o.position.set(x, s * .25, z); o.scale.setScalar(s); o.rotation.set(r(), r() * 6, r()); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); im.castShadow = im.receiveShadow = true; land.add(im); } }
  buildHangar(); buildDressing();
}

// eski hangar: çelik kolonlar, kafes kirişler, delik deşik oluklu çatı; çatı boşluklarından ışık hüzmeleri iner
function buildHangar() {
  const g = new THREE.Group(), steel = M('#4d4a47', { metalness: .7, roughness: .55 }), rust = M('#6b3a26', { metalness: .4, roughness: .8 });
  const x0 = 2.4, x1 = 30.6, z0 = 2.6, z1 = 30, H = 8.6, cols = [2.4, 9.4, 16.4, 23.4, 30.4];
  const ibeam = (len) => { const s = new THREE.Group(); const w = new THREE.Mesh(new THREE.BoxGeometry(.06, len, .26), steel); const f1 = new THREE.Mesh(new THREE.BoxGeometry(.26, len, .04), steel); f1.position.z = .13; const f2 = f1.clone(); f2.position.z = -.13; s.add(w, f1, f2); s.traverse(o => { if (o.isMesh) o.castShadow = true; }); return s; };
  for (const x of cols) for (const z of [z0, z1]) { const c = ibeam(H); c.position.set(x, H / 2, z); g.add(c); }
  for (const x of cols) { const t = ibeam(z1 - z0); t.rotation.x = PI / 2; t.position.set(x, H, (z0 + z1) / 2); g.add(t); const rise = new THREE.Mesh(new THREE.BoxGeometry(.12, .12, (z1 - z0) / 2 + .4), steel); for (const s of [-1, 1]) { const d = rise.clone(); d.position.set(x, H + .7, (z0 + z1) / 2 + s * (z1 - z0) / 4); d.rotation.x = s * .1; d.castShadow = true; g.add(d); } }
  for (const z of [z0, (z0 + z1) / 2, z1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, .18, .18), steel); b.position.set((x0 + x1) / 2, H + .05, z); b.castShadow = true; g.add(b); }
  // çatı panelleri, bazıları eksik ya da paslı
  const pm = new THREE.MeshStandardMaterial({ map: TEX.paint('#8a8580'), normalMap: TEX.corrN, roughness: .7, metalness: .5, side: THREE.DoubleSide }), r = seeded(77), holes = [];
  for (let i = 0; i < 8; i++) for (let s = -1; s <= 1; s += 2) { const zc = (z0 + z1) / 2 + s * (z1 - z0) / 4; if ((i === 2 && s < 0) || (i === 5 && s > 0) || (i === 6 && s < 0)) { holes.push([x0 + (i + .5) * (x1 - x0) / 8, zc]); continue; }
    const p = new THREE.Mesh(new THREE.PlaneGeometry((x1 - x0) / 8 + .05, (z1 - z0) / 2 + .1), r() < .3 ? rust : pm); p.rotation.set(-PI / 2 + s * .1, 0, 0); p.position.set(x0 + (i + .5) * (x1 - x0) / 8, H + .75, zc); p.castShadow = p.receiveShadow = true; g.add(p); }
  // ışık hüzmeleri: güneş yönünde eğik, toz içinde görünür
  const shaftTex = (() => { const c = texCanvas(64), q = c.getContext('2d'), gr = q.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, '#ffffffff'); gr.addColorStop(1, '#ffffff00'); q.fillStyle = gr; q.fillRect(0, 0, 64, 64); const h = q.createLinearGradient(0, 0, 64, 0); h.addColorStop(0, '#000'); h.addColorStop(.25, '#fff'); h.addColorStop(.75, '#fff'); h.addColorStop(1, '#000'); q.globalCompositeOperation = 'multiply'; q.fillStyle = h; q.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); return t; })();
  for (const [x, z] of holes) { const L = H / SUN.y, sm = new THREE.Mesh(new THREE.PlaneGeometry(3.4, L), new THREE.MeshBasicMaterial({ map: shaftTex, color: '#ffd9a8', transparent: true, opacity: .16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    for (let k = 0; k < 2; k++) { const m = sm.clone(); m.position.set(x - SUN.x * L / 2, H - L * SUN.y / 2, z - SUN.z * L / 2); m.lookAt(m.position.clone().add(new THREE.Vector3(SUN.z, 0, -SUN.x).applyAxisAngle(new THREE.Vector3(0, 1, 0), k * PI / 2))); m.up.copy(SUN); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), SUN); m.rotateY(k * PI / 2); g.add(m); } }
  // asılı lambalar
  for (const x of [9.4, 23.4]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(.08, .35, .25, 16, 1, true), M('#3a3634', { metalness: .6, roughness: .4, side: THREE.DoubleSide })); l.position.set(x, H - .9, (z0 + z1) / 2); const b = new THREE.Mesh(new THREE.SphereGeometry(.09, 8, 6), new THREE.MeshBasicMaterial({ color: '#fff2d6' })); b.position.copy(l.position); b.position.y -= .06; const w = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, .9), steel); w.position.set(x, H - .45, (z0 + z1) / 2); g.add(l, b, w); }
  land.add(g);
}
// dağınık hurda: lastikler, borular, levhalar duvar diplerinde (çarpışmaz, yalnızca görüntü)
function buildDressing() {
  const r = seeded(91), tire = new THREE.TorusGeometry(.38, .16, 10, 20), pipe = new THREE.CylinderGeometry(.18, .18, 2.4, 14, 1, true), plate = new THREE.BoxGeometry(1.4, .04, .9), drum = new THREE.CylinderGeometry(.29, .29, .88, 18);
  const tm = M('#1d1b1a', { roughness: .95 }), pmat = new THREE.MeshStandardMaterial({ map: TEX.paint('#6a5a4e'), roughness: .8, metalness: .5, side: THREE.DoubleSide }), dm = [new THREE.MeshStandardMaterial({ map: TEX.paint('#8c2f25'), roughness: .6, metalness: .5 }), new THREE.MeshStandardMaterial({ map: TEX.paint('#2c4d6b'), roughness: .6, metalness: .5 })];
  const spots2 = []; for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) if (MAP[y][x] === '.' && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => MAP[y + b][x + a] === 'W') && r() < .16) spots2.push([x, y]);
  for (const [x, y] of spots2) { const k = floor(r() * 4), w = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([a, b]) => MAP[y + b][x + a] === 'W'), px = (x + .5) * F + w[0] * .7, pz = (y + .5) * F + w[1] * .7; let m;
    if (k === 0) { m = new THREE.Mesh(tire, tm); m.rotation.set(PI / 2 + r() * .3, 0, r()); m.position.set(px, .16, pz); }
    else if (k === 1) { m = new THREE.Mesh(pipe, pmat); m.rotation.set(PI / 2, 0, r() * 3); m.position.set(px, .18, pz); }
    else if (k === 2) { m = new THREE.Mesh(plate, pmat); m.rotation.set(r() * .5 - .25 + (r() < .5 ? 1.2 : 0), r() * 3, 0); m.position.set(px, .4, pz); }
    else { m = new THREE.Mesh(drum, dm[floor(r() * 2)]); m.position.set(px, .44, pz); if (r() < .4) { m.rotation.z = PI / 2; m.position.y = .29; } }
    m.castShadow = m.receiveShadow = true; land.add(m); }
}

/* ---------- Siper modelleri: her türden bir örnek, bloklarda kopyası ---------- */
let PROTO = null;
function buildProtos() {
  if (PROTO) return; PROTO = {}; const sh = g => { g.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } }); return g; };
  const steel = M('#3d3b39', { metalness: .75, roughness: .5 });
  // konteyner bölümü: oluklu yan yüzler, köşe direkleri, üst ve alt kirişler
  PROTO.H = CPAL.map(([a]) => { const g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ map: TEX.paint(a), normalMap: TEX.corrN, normalScale: new THREE.Vector2(1.6, 1.6), roughnessMap: TEX.paintR, metalness: .55, roughness: 1 });
    const b = new THREE.Mesh(box, mat); b.scale.set(1.94, 2.2, 1.94); g.add(b); const fr = M(a, { metalness: .6, roughness: .55 }).clone(); fr.color.multiplyScalar(.7);
    for (const [x, z] of [[-.94, -.94], [.94, -.94], [-.94, .94], [.94, .94]]) { const p = new THREE.Mesh(box, fr); p.scale.set(.14, 2.22, .14); p.position.set(x, 0, z); g.add(p); }
    for (const y of [0, 2.12]) for (const [w, d] of [[2, .12], [.12, 2]]) { const r2 = new THREE.Mesh(box, fr); r2.scale.set(w, .1, d); r2.position.y = y; g.add(r2); const r3 = r2.clone(); if (w > 1) r3.position.z = .94, r2.position.z = -.94; else r3.position.x = .94, r2.position.x = -.94; g.add(r3); }
    for (const x of [-.3, .3]) { const bar = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, 2.05, 8), steel); bar.position.set(x, 1.1, .99); g.add(bar); }
    return sh(g); });
  // ahşap sandıklar
  { const wm = new THREE.MeshStandardMaterial({ map: TEX.wood, normalMap: TEX.woodN, roughness: .85 }), edge = M('#5a3a24', { roughness: .9 }), g = new THREE.Group();
    for (const [x, z, s, r] of [[-.48, -.48, .9, .05], [.5, -.45, .88, -.08], [-.46, .5, .86, .12], [.48, .48, .78, .3]]) { const c = new THREE.Group(), b = new THREE.Mesh(box, wm); b.scale.set(s, s * .88, s); c.add(b);
      for (const [a, d] of [[1, .07], [.07, 1]]) for (const y of [.02, s * .88 - .07]) { const e = new THREE.Mesh(box, edge); e.scale.set(a > .5 ? s + .02 : .07, .07, a > .5 ? .07 : s + .02); e.position.set(0, y, 0); if (a > .5) e.position.z = s / 2; else e.position.x = s / 2; c.add(e); const e2 = e.clone(); if (a > .5) e2.position.z = -s / 2; else e2.position.x = -s / 2; c.add(e2); }
      c.position.set(x, 0, z); c.rotation.y = r; g.add(c); } PROTO.crate = sh(g); }
  // kum torbaları: dört sıra, birleştirilmiş tek geometri
  { const bags = [], bg = new THREE.CapsuleGeometry(.17, .42, 4, 10); bg.rotateZ(PI / 2); bg.scale(1, .55, 1.15); const r = seeded(5);
    for (let row = 0; row < 4; row++) for (let i = 0; i < 6; i++) for (let k = 0; k < 2; k++) { const g = bg.clone(), m = new THREE.Matrix4().makeRotationY((k ? PI / 2 : 0) + (r() - .5) * .15); const off = row % 2 ? .3 : 0;
      if (k === 0) m.setPosition(-.75 + ((i * .32 + off) % 1.6), .1 + row * .19, i < 3 ? -.8 : .8); else m.setPosition(i < 3 ? -.8 : .8, .1 + row * .19, -.6 + ((i % 3) * .5 + off) % 1.5); g.applyMatrix4(m); bags.push(g); }
    const fill = new THREE.BoxGeometry(1.4, .7, 1.4); fill.translate(0, .35, 0); bags.push(fill);
    const geo = mergeGeometries(bags.map(g => g.toNonIndexed())); geo.computeVertexNormals(); PROTO.bags = sh(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#a8916a', normalMap: TEX.cloth, roughness: .95 }))); }
  // beton bariyerler (New Jersey kesiti)
  { const s = new THREE.Shape(); s.moveTo(-.4, 0); s.lineTo(.4, 0); s.lineTo(.4, .08); s.lineTo(.2, .26); s.lineTo(.12, .8); s.lineTo(-.12, .8); s.lineTo(-.2, .26); s.lineTo(-.4, .08); s.closePath();
    const eg = new THREE.ExtrudeGeometry(s, { depth: 1.95, bevelEnabled: true, bevelSize: .02, bevelThickness: .02, bevelSegments: 1 }); eg.translate(0, 0, -.975); const uvs = eg.attributes.uv; for (let i = 0; i < uvs.count; i++) uvs.setXY(i, uvs.getX(i) * .5, uvs.getY(i) * .5);
    const cm = new THREE.MeshStandardMaterial({ map: TEX.conc, normalMap: TEX.concN, roughness: .92 }), g = new THREE.Group(); for (const x of [-.5, .5]) { const m = new THREE.Mesh(eg, cm); m.position.x = x; m.rotation.y = (x > 0 ? .04 : -.03); g.add(m); }
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(.02, .1, 1.9), M('#d8a31f', { roughness: .7 })); stripe.position.set(-.89, .5, 0); stripe.rotation.z = .14; g.add(stripe); PROTO.jersey = sh(g); }
  // palet üstünde variller
  { const g = new THREE.Group(), wm = new THREE.MeshStandardMaterial({ map: TEX.wood, normalMap: TEX.woodN, roughness: .9 });
    for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(box, wm); s.scale.set(1.9, .03, .16); s.position.set(0, .11, -.8 + i * .4); g.add(s); } for (const z of [-.8, 0, .8]) { const b = new THREE.Mesh(box, wm); b.scale.set(1.9, .1, .12); b.position.z = z; g.add(b); }
    const dg = new THREE.CylinderGeometry(.29, .29, .78, 20); dg.translate(0, .39, 0); const ring = new THREE.TorusGeometry(.29, .015, 6, 20); ring.rotateX(PI / 2);
    const dms = ['#8c2f25', '#2c4d6b', '#4b5b36'].map(c => new THREE.MeshStandardMaterial({ map: TEX.paint(c), roughnessMap: TEX.paintR, roughness: 1, metalness: .55 }));
    [[-.45, -.45], [.45, -.45], [-.45, .45], [.45, .45]].forEach(([x, z], i) => { const d = new THREE.Mesh(dg, dms[i % 3]); d.position.set(x, .14, z); d.rotation.y = i; g.add(d); for (const y of [.14 + .26, .14 + .52]) { const rr = new THREE.Mesh(ring, dms[i % 3]); rr.position.set(x, y, z); g.add(rr); } });
    PROTO.drums = sh(g); }
}

/* ---------- Her yeni oyunda yeniden kurulan parçalar ---------- */
let crateM = [];
function buildWorld() {
  buildLand(); buildProtos(); world.clear(); crateM = [];
  const L = [PROTO.crate, PROTO.bags, PROTO.jersey, PROTO.drums];
  for (const c of blocks) if (c.k === 'L' || c.k === 'H') { const g = (c.k === 'H' ? PROTO.H[c.v] : L[c.v]).clone(); g.position.set(c.cx, 0, c.cy); g.rotation.y = floor(((c.x * 13 + c.y * 7) % 4)) * PI / 2 + (c.k === 'L' ? ((c.x * 31 + c.y * 17) % 7 - 3) * .02 : 0); world.add(g); c.mesh = g; crateM.push(g); }
  // kilitli geçitler: çelik direkler ve lazer çiti
  for (const d of doorCells) if (d.lock) { const g = new THREE.Group(), [x0, y0] = d.cells[0], [x2, y2] = d.cells[2], ax = d.ax === 'x', Lw = 3 * F, pm = M('#2f2d2c', { metalness: .8, roughness: .4 });
    for (const [x, y] of [[x0, y0], [x2 + (ax ? 0 : 1), y2 + (ax ? 1 : 0)]]) { const p = new THREE.Mesh(new THREE.BoxGeometry(.22, 3, .22), pm); p.position.set(ax ? (x + .5) * F : x * F, 1.5, ax ? y * F : (y + .5) * F); p.castShadow = true; g.add(p); const lamp = new THREE.Mesh(new THREE.BoxGeometry(.1, .1, .1), new THREE.MeshBasicMaterial({ color: '#ff3b3b' })); lamp.position.copy(p.position); lamp.position.y = 3.05; g.add(lamp); }
    const beams = new THREE.Group(); for (const h of [.45, .9, 1.35, 1.8, 2.25]) { const b = new THREE.Mesh(new THREE.BoxGeometry(ax ? .02 : Lw, .025, ax ? Lw : .02), new THREE.MeshBasicMaterial({ color: '#ff4040', transparent: true, opacity: .95 })); b.position.set(ax ? (x0 + .5) * F : x0 * F + Lw / 2, h, ax ? y0 * F + Lw / 2 : (y0 + .5) * F); beams.add(b); }
    const gl = glowSprite('#ff3030', 5, .35); gl.position.set(d.x, 1.3, d.y); beams.add(gl); g.add(beams); d.beams = beams; world.add(g); }
  // deliller: yere düşmüş veri tableti
  for (const c of clues) { const g = new THREE.Group(), t = new THREE.Group(), b = new THREE.Mesh(new THREE.BoxGeometry(.32, .025, .22), M('#262626', { metalness: .4, roughness: .4 })), s = new THREE.Mesh(new THREE.PlaneGeometry(.27, .17), new THREE.MeshBasicMaterial({ color: '#ffd58a' }));
    s.rotation.x = -PI / 2; s.position.y = .014; t.add(b, s); t.position.y = .5; t.rotation.x = -.4; g.add(t, glowSprite('#ffc860', 1.6, .55)); g.children[1].position.y = .5; g.position.set(c.x, 0, c.y); world.add(g); c.mesh = g; c.spin = t; }
  for (const it of items) if ('pn'.includes(it.k)) { kmats(); const g = new THREE.Group(), id = it.k === 'p' ? 'shotgun' : 'rail', sp = new THREE.Group(), gg = (GUNT[id] ||= gunTpl(id)).g.clone(); gg.scale.setScalar(1.5); gg.position.set(0, .8, -.4); sp.add(gg); g.add(sp); const r = { g: sp };
    const st = new THREE.Mesh(box, M('#2a2a2a', { metalness: .6, roughness: .5 })); st.scale.set(1.2, .5, .6); st.castShadow = st.receiveShadow = true; g.add(st); const gl = glowSprite('#ffd27a', 2, .4); gl.position.y = .9; g.add(gl); g.position.set(it.x, 0, it.y); world.add(g); it.mesh = g; it.spin = r.g; }
  for (const it of items) if ('ha'.includes(it.k)) { const g = new THREE.Group(), h = it.k === 'h', b = new THREE.Mesh(box, h ? M('#e9e5de', { roughness: .4 }) : M('#4a5634', { roughness: .6, metalness: .5 })); b.scale.set(.5, .26, .34); g.add(b);
    if (h) { for (const [w, d] of [[.26, .07], [.07, .26]]) { const x = new THREE.Mesh(new THREE.BoxGeometry(w, .005, d), M('#c3261f', { roughness: .5 })); x.position.y = .262; g.add(x); } } else { const x = new THREE.Mesh(new THREE.BoxGeometry(.4, .03, .05), M('#d8c27a')); x.position.set(0, .2, .175); g.add(x); }
    const hd = new THREE.Mesh(new THREE.BoxGeometry(.18, .04, .04), M('#222')); hd.position.y = .29; g.add(hd); g.traverse(o => { if (o.isMesh) o.castShadow = true; }); const gl = glowSprite(h ? '#ff8a7a' : '#a8f0c0', 1, .35); gl.position.y = .3; g.add(gl); g.position.set(it.x, 0, it.y); world.add(g); it.mesh = g; }
  // kontrol noktaları: üç ayaklı işaret feneri
  for (const c of checks) { const g = new THREE.Group(), pm = M('#2f2d2c', { metalness: .7, roughness: .45 }); for (let i = 0; i < 3; i++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(.025, .035, 1.4), pm); l.position.set(cos(i * 2.1) * .3, .65, sin(i * 2.1) * .3); l.rotation.set(sin(i * 2.1) * .22, 0, -cos(i * 2.1) * .22); l.castShadow = true; g.add(l); }
    const p = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, 1.2), pm); p.position.y = 1.7; const bulb = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, .18, 12), new THREE.MeshBasicMaterial({ color: '#fff0d8' })); bulb.position.y = 2.35; const gl = glowSprite('#fff0d8', 1.2, .55); gl.position.y = 2.35; g.add(p, bulb, gl); g.position.set(c.x, 0, c.y); world.add(g); c.mesh = g; c.bulb = bulb; c.gl = gl; }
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
  bomber(big) { const s = big ? '#b81f3a' : '#3a7be0', bl = big ? '#ff9a6a' : '#9fd0ff', sh = big ? '#2a1a4a' : '#d62f6a', sp = big ? '#ffc23a' : '#ffd23a', hn = '#f0e0c0';
    const body = [...alienBody({ skin: s, belly: bl, claw: hn, b: 1.22, t: 1.32, cl: .07 }), pell([0, 1.36, -.1], [.25, .22, .16], 'chest', sh, .07, { pat: 2 }), pell([0, 1.1, -.08], [.2, .14, .12], ['hips', 'spine', 1.0, 1.14], sh, .06, { pat: 2 }),
      ...MIR((x, S) => [pell([x * .23, 1.45, -.03], [.11, .08, .1], 'arm' + S, sh, .04, { pat: 2, wk: .012 }), pell(foreMid(S, .45).map((v, i) => v + (i === 2 ? -.02 : 0)), [.06, .09, .06], 'fore' + S, sh, .03, { pat: 2 }), pell([x * .104, .34, .05], [.06, .12, .05], 'shin' + S, sh, .03, { pat: 2 })]).flat()];
    const head = [pell([0, 1.6, .035], [.085, .07, .088], 'head', s, .03), pcap([-.065, 1.635, .085], [.065, 1.635, .085], .026, .026, 'head', sh, .02), pcap([0, 1.5, -.02], [0, 1.6, .0], .06, .055, 'head', s, .04)];
    return { body, head, h: .03, hh: .012, rough: .45, tint: dots(sp, 13, .3, 2), kit(add) {
      for (const [x, y] of [[0, 1.655], [-.04, 1.645], [.04, 1.645]]) add('head', SPH(.012, 10, 8), glow(big ? '#ff7a1a' : '#7dff5a'), [x, y, .11], [0, 0, 0], 'glow');
      for (const k of [-1, 1]) add('head', CYL(.016, .003, .09, 8), hn, [k * .04, 1.555, .135], [1.25, k * .5, 0], 'gloss');
      for (let i = 0; i < 4; i++) for (const k of [-1, 1]) add('chest', CYL(.03, 0, .12, 8), hn, [k * (.12 + i * .02), 1.55 - i * .1, -.2 - i * .02], [-.8, 0, k * -.5], 'gloss');
      for (let i = 0; i < 4; i++) { const a = -.7 + i * .47; add('hips', SPH(.04, 10, 8), glow(big ? '#ff7a1a' : '#7dff5a'), [sin(a) * .2, 1.0, cos(a) * .15], [0, 0, 0], 'glow'); }
      if (big) { for (const k of [-1, 1]) { add('head', CYL(.05, .008, .32, 10), hn, [k * .12, 1.75, -.02], [-.5, 0, k * -.85], 'gloss'); add('head', CYL(.03, .004, .18, 8), hn, [k * .07, 1.7, .08], [-.3, 0, k * -.4], 'gloss'); }
        add('chest', SPH(.07, 14, 10), glow('#ff6a1a'), [0, 1.3, .17], [0, 0, 0], 'glow', [1, 1, .6]); } },
      extra(r) { const p = palm('R'), c = big ? '#ff7a1a' : '#7dff5a'; r.nade = new THREE.Mesh(SPH(.07, 14, 10), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.3, roughness: .3 })); r.nade.position.set(p[0] - BR.handR[1], p[1] - BR.handR[2] - .01, p[2] - BR.handR[3] + .02); r.B.handR.add(r.nade);
        r.fl = flashSprite(c, .8); r.fl.position.copy(r.nade.position); r.B.handR.add(r.fl); r.muz = r.fl; if (big) { r.crane = r.B.chest; r.g.scale.setScalar(1.6); r.scale = 1.6; } } }; },
};
CTYPES.boss = () => CTYPES.bomber(true);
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
  const ck = 'tpl:' + type + ':' + hashS(CTYPES[type] + humanBody + humanHead + alienBody + sdfMesh + sdfField + stripes + dots + JSON.stringify(BR)), hp = RP('head');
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
// üç havuz: ışık alan kırıntı ve kovanlar, parlayan kıvılcımlar, kameraya dönük toz bulutları
const PMAX = 600, pool = (geo, mat) => { const m = new THREE.InstancedMesh(geo, mat, PMAX); m.frustumCulled = false; m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(PMAX * 3), 3); m.count = 0; scene.add(m); return m; };
const pIM = pool(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: .7, metalness: .2 }));
const kIM = pool(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
let sIM = null; const smokeMat = () => new THREE.MeshBasicMaterial({ map: TEX.puff, transparent: true, depthWrite: false, opacity: .55 });
const tracers = [...Array(28)].map(() => { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, .5), new THREE.MeshBasicMaterial({ color: '#ffe9a8', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); m.visible = false; scene.add(m); return { m, t: 0 }; });
const fx = new THREE.Group(); scene.add(fx);
const decalG = new THREE.CircleGeometry(1, 10); decalG.rotateX(-PI / 2); let decals = [];
const _o = new THREE.Object3D(), _c = new THREE.Color();

/* ---------- Oyun durumu ---------- */
let done = false, bodies = [], drops = [], P, hunter, foes, shots, bombs, parts, texts, state = 'menu', tm = 0, stop = 0, flow = null, flowK = '', flowT = 0, stat, cp, seen, zone = -1, tipT = 0, msgT = 0, tips = {};
let yaw = -PI / 2, pitch = -.08, aim = 0, recoil = 0, shakeV = 0, hitT = 0;
const aggro = () => tune.aggro / 100;
const say = (t, d = 1.6) => { $('msg').textContent = t; $('msg').style.opacity = 1; msgT = d; };
const tip = (k, t) => { if (tips[k]) return; tips[k] = 1; $('tip').textContent = t; $('tip').style.opacity = 1; tipT = 5; };
const shake = v => shakeV = min(1, shakeV + v * tune.shake / 100);
function burst(x, y, z, n, col, v = 4, s = .07, life = .5) { _c.set(col); const hsl = {}; _c.getHSL(hsl); const kind = hsl.l > .72 || (hsl.s > .8 && hsl.l > .6) ? 1 : 0; if (kind) _c.multiplyScalar(3); for (let i = 0; i < n && parts.length < PMAX * 2; i++) { const a = random() * 6.28, q = random() * v; parts.push({ x, y, z, vx: cos(a) * q, vy: sin(a) * q, vz: rnd(.5, v), l: rnd(.4, 1) * life, m: life, c: _c.clone(), s: (kind ? .6 : 1) * s * rnd(.5, 1.4), gr: 11, kind }); } }
function casing(x, y, z, a) { parts.push({ x, y, z, vx: cos(a) * rnd(1.5, 2.5), vy: sin(a) * rnd(1.5, 2.5), vz: rnd(1.5, 2.6), l: 1.2, m: 1.2, c: new THREE.Color('#b8913f'), s: .018, gr: 9.8, kind: 0 }); }
const smoke = (x, y, z, n, col = '#c98a72', s = .25) => { _c.set(col); for (let i = 0; i < n && parts.length < PMAX; i++) parts.push({ x: x + rnd(-.3, .3), y: y + rnd(-.3, .3), z, vx: rnd(-.6, .6), vy: rnd(-.6, .6), vz: rnd(.4, 1.4), l: rnd(.6, 1.2), m: 1.2, c: _c.clone(), s: s * rnd(1.6, 3), gr: -.4, sm: 1, kind: 2 }); };
function decal(x, y, s, col, a = .5) { let d; if (decals.length > 90) { d = decals.shift(); } else { d = new THREE.Mesh(decalG, new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); d.receiveShadow = true; world.add(d); }
  d.material.color.set(col); d.material.opacity = a; d.position.set(x, .02, y); d.scale.set(s * rnd(.6, 1), 1, s * rnd(.6, 1)); d.rotation.y = random() * 6; decals.push(d); }
function tracer(a, b, col, w = .03) { w *= .4; const t = tracers.find(t => t.t <= 0) || tracers[0]; t.m.visible = true; t.t = .06; t.m.material.color.set(col); t.m.position.copy(a); t.m.lookAt(b); t.m.scale.set(w, w, a.distanceTo(b)); t.m.material.opacity = 1; }

function newGame() {
  resetMap(); buildWorld(); if (!sIM) sIM = pool(new THREE.PlaneGeometry(1, 1), smokeMat()); decals = []; seen = new Set(); for (const c of fx.children.slice()) fx.remove(c);
  if (hunter) scene.remove(hunter.g); for (const b of bodies) scene.remove(b.g); bodies = []; drops = []; hunter = makeHunter(); scene.add(hunter.g);
  P = { x: start.x, y: start.y, r: CFG.player.r, hp: 100, a: -PI / 2, low: false, pop: 0, vx: 0, vy: 0, z: 0, vz: 0, cl: null, land: 0, air: 0, cz: 0, dash: 0, dcd: 0, inv: 0, guns: {}, w: 'rifle', last: 'pistol', sw: 0, trig: false, rel: 0, cd: 0, mcd: 0, mt: 0, ph: 0, flash: 0, muz: 0, lh: CFG.player.h };
  give('pistol'); give('rifle'); wield('rifle', true);
  if (foes) for (const e of foes) scene.remove(e.m.g); foes = spots.map(s => spawnFoe(s)); cp = { x: start.x, y: start.y };
  shots = []; bombs = []; parts = []; texts = []; stat = { t: 0, shots: 0, hits: 0, heads: 0, melee: 0, kills: 0, broken: 0, dmg: 0, quiet: 0, deaths: 0 };
  tips = {}; zone = -1; done = false; yaw = -PI / 2; pitch = -.08; for (const d of doorCells) if (d.lock) gate(d, d.lock === 'boss');
  for (const c of cells) if (c && c.k === 'W') c.ns = 1;
}
// silah envanteri: her silahın kendi şarjörü ve yedeği; tabancanın yedeği sınırsız
function give(id) { const W = GUN[id]; if (P.guns[id]) { P.guns[id].res = min(W.reserve * 2, P.guns[id].res + W.reserve); return false; } P.guns[id] = { mag: W.mag, res: W.reserve }; return true; }
function addAmmo(f) { for (const k in P.guns) { const W = GUN[k]; if (k !== 'pistol') P.guns[k].res = min(W.reserve * 2, P.guns[k].res + ceil(W.reserve * f)); } }
function wield(id, now) { if (!P.guns[id] || (P.w === id && !now)) return; if (P.w !== id) P.last = P.w; P.w = id; P.rel = 0; P.sw = now ? 0 : .32; hunter.wield(id); if (!now) SFX.rel(); }
function cycle(d) { const ks = Object.keys(GUN).filter(k => P.guns[k]), i = ks.indexOf(P.w); wield(ks[(i + d + ks.length) % ks.length]); }
function spawnFoe(s) {
  const c = s.k === 'boss' ? CFG.boss : CFG.enemy[s.k], m = makeFoe(s.k); scene.add(m.g);
  const e = { k: s.k, home: s, room: roomId(s.x, s.y), x: s.x, y: s.y, r: c.r, hp: c.hp, max: c.hp, a: random() * 6.28, in: 0, vx: 0, vy: 0, ph: random() * 6, st: 'idle', t: rnd(.5, 3), flash: 0, stun: 0, low: false, n: 0, path: null, seed: random(), awake: false, alert: 0, lost: 0, m, z: 0 };
  m.g.position.set(e.x, 0, e.y); return e; }
function respawn() {
  P.x = cp.x; P.y = cp.y + .8; P.hp = 100; P.vx = P.vy = 0; P.z = P.vz = P.cz = 0; P.cl = null; P.dash = P.inv = 0; for (const k in P.guns) { const g = P.guns[k], W = GUN[k]; g.mag = W.mag; g.res = max(g.res, W.reserve * .6); } P.rel = 0; P.low = false; resetRig(hunter); hunter.wield(P.w); for (const b of bodies) scene.remove(b.g); bodies = [];
  for (const e of foes) { scene.remove(e.m.g); if (e.las) fx.remove(e.las); } foes = foes.filter(e => !e.summon && !e.dead).map(e => { const f = spawnFoe(e.home); if (e.k !== 'boss') f.hp = e.hp; return f; });
  for (const s of shots) fx.remove(s.mesh); for (const b of bombs) fx.remove(b.g); shots = []; bombs = []; stat.deaths++; say('Son işaretten devam'); zone = -1;
}
function wake(e) {
  if (e.awake || e.dead) return; e.awake = true; e.alert = .7; e.lost = 0; e.st = e.k === 'gunner' ? 'aim' : 'go'; e.t = e.k === 'gunner' ? .8 : .25; e.goal = null; SFX.warn();
  texts.push({ x: e.x, y: e.y, z: (CFG.enemy[e.k] || CFG.boss).h + .5, t: 1, s: '!', c: '#ff3b5c' });
  for (const o of foes) if (!o.awake && !o.dead && o.room === e.room && hypot(o.x - e.x, o.y - e.y) < 11) o.wakeT = rnd(.35, .9);
}

/* ---------- Izgara: yol bulma, çarpışma, görüş ---------- */
function field(gx, gy) {
  const d = new Int16Array(NF * NF).fill(-1), q = [floor(clamp(gy, 0, NF - 1)) * NF + floor(clamp(gx, 0, NF - 1))]; d[q[0]] = 0;
  for (let i = 0; i < q.length; i++) { const c = q[i], x = c % NF, y = c / NF | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + a, Y = y + b, k = Y * NF + X; if (X < 0 || Y < 0 || X >= NF || Y >= NF || d[k] >= 0 || (cells[k] && cells[k].hp > 0)) continue; d[k] = d[c] + 1; q.push(k); } }
  return d;
}
function follow(e, d) {
  const x = floor(e.x), y = floor(e.y); let best = d[y * NF + x], bx = 0, by = 0; if (best < 0) best = 999;
  const ok = (X, Y) => X >= 0 && Y >= 0 && X < NF && Y < NF && d[Y * NF + X] >= 0;
  for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { if (!a && !b || !ok(x + a, y + b)) continue; if (a && b && (!ok(x + a, y) || !ok(x, y + b))) continue; const v = d[(y + b) * NF + x + a] + (a && b ? .4 : 0); if (v < best) { best = v; bx = a; by = b; } }
  if (!bx && !by) return null; return atan2(y + by + .5 - e.y, x + bx + .5 - e.x);
}
// z verilirse (oyuncu) ayak hizasının biraz üstüne kadar olan bloklar engel sayılmaz: üstlerine basılır. Geçitlere hiç basılmaz.
function collide(o, z) {
  for (let k = 0; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
    const c = solid(floor(o.x) + i + .5, floor(o.y) + j + .5); if (!c || (z !== undefined && c.k !== 'G' && c.h <= z + STEP)) continue;
    const nx = clamp(o.x, c.x, c.x + 1), ny = clamp(o.y, c.y, c.y + 1), dx = o.x - nx, dy = o.y - ny, d = hypot(dx, dy);
    if (d === 0) { const l = o.x - c.x, r = c.x + 1 - o.x, t = o.y - c.y, b = c.y + 1 - o.y, m = min(l, r, t, b); if (m === l) o.x = c.x - o.r; else if (m === r) o.x = c.x + 1 + o.r; else if (m === t) o.y = c.y - o.r; else o.y = c.y + 1 + o.r; }
    else if (d < o.r) { o.x = nx + dx / d * o.r; o.y = ny + dy / d * o.r; }
  }
  o.x = clamp(o.x, o.r, NF - o.r); o.y = clamp(o.y, o.r, NF - o.r);
}
// yükseklik değişen ışın: (x0,y0,h0) → (x1,y1,h1) arasında kesen siper
const STEP = .36, CLIMB = 2.5; // basamak yüksekliği; tırmanılabilen en yüksek blok (konteyner, sandık, iç duvar). Kanyon duvarı ve geçit tırmanılmaz.
function groundAt(x, y, r, zmax) { let g = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const c = solid(floor(x) + i + .5, floor(y) + j + .5); if (!c || c.k === 'G' || c.h > zmax) continue;
  if (hypot(x - clamp(x, c.x, c.x + 1), y - clamp(y, c.y, c.y + 1)) < r) g = max(g, c.h); } return g; }
function rayH(x0, y0, h0, x1, y1, h1) { const d = hypot(x1 - x0, y1 - y0), n = ceil(d / .12); for (let i = 1; i < n; i++) { const t = i / n, c = solid(lerp(x0, x1, t), lerp(y0, y1, t)); if (c && c.h > lerp(h0, h1, t)) return c; } return null; }
const ray = (x0, y0, x1, y1, h) => rayH(x0, y0, h, x1, y1, h);
function nearLow(o) { for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const c = solid(floor(o.x) + i + .5, floor(o.y) + j + .5); if (c && c.k === 'L' && hypot(o.x - clamp(o.x, c.x, c.x + 1), o.y - clamp(o.y, c.y, c.y + 1)) < .6) return c; } }
const isLow = o => o === P ? P.low && P.pop <= 0 && P.dash <= 0 : o.low;
const chest = o => o === P ? P.z + (isLow(P) ? .55 : 1.1) : (o.low ? .6 : (CFG.enemy[o.k] || CFG.boss).h * .7);
const tall = o => o === P ? P.z + (isLow(P) ? CFG.player.hLow : CFG.player.h) : o.k === 'boss' ? CFG.boss.h : o.low ? .95 : CFG.enemy[o.k].h;

/* ---------- Hasar ---------- */
function hurtCover(c, d) {
  if (c.hp <= 0 || c.k === 'W' || c.k === 'G') return; const b = c.b; b.hp -= d / (tune.cover / 100); b.hit = .12;
  if (b.hp <= 0) { b.hp = 0; flowK = ''; stat.broken++; world.remove(b.mesh); burst(b.cx, b.cy, b.h * .5, 30, CPAL[b.v][0], 7, .14, .9); burst(b.cx, b.cy, .4, 16, CPAL[b.v][1], 6, .12, .9); smoke(b.cx, b.cy, .3, 10); decal(b.cx, b.cy, 1.8, '#7c3f43', .35); SFX.crash(); shake(.25); tip('break', 'Siperler kırılır. Dayanacak yenisini gözüne kestir.'); for (const e of foes) e.hpath = null; }
}
function hurtPlayer(d, x, y) {
  if (P.inv > 0 || state !== 'play') return; if (x !== undefined) P.hitA = atan2(P.y - y, P.x - x); P.hp -= d; stat.dmg += d; P.flash = .2; shake(.35); SFX.hurt(); burst(P.x, P.y, 1, 8, '#e8382f', 4); P.hurtA = atan2(y - P.y, x - P.x); P.hurtT = 1;
  if (P.hp <= 0) { P.hp = 0; state = 'dead'; stop = .25; burst(P.x, P.y, .9, 30, '#e8382f', 6, .1, .9); if (document.pointerLockElement) document.exitPointerLock(); setTimeout(() => screen('dead'), 1000); }
}
function hurtFoe(e, d, a, how) {
  if (e.dead || e.in > 0) return; if (!e.awake && e.k !== 'boss') { if (how === 'melee') { d *= 3; if (d >= e.hp) { stat.quiet++; texts.push({ x: e.x, y: e.y, z: 1.6, t: 1, s: 'Sessiz', c: '#6ff0e2' }); } } wake(e); }
  e.hp -= d; e.flash = .09; e.hitA = a; const kb = e.k === 'boss' ? 14 : e.k === 'bomber' ? 2.5 : 1; e.vx += cos(a) * d * .07 / kb; e.vy += sin(a) * d * .07 / kb; burst(e.x, e.y, chest(e), 4, FOE[e.k], 2.5, .035, .4); smoke(e.x, e.y, chest(e), 1, '#7a4a3c', .12);
  if (e.hp > 0) return; e.dead = true; if (e.las) { fx.remove(e.las); e.las = null; } stat.kills++; SFX.kill(); stop = max(stop, how === 'melee' ? .07 : .03); shake(.12); killRig(e.m, a, e.a); bodies.push(e.m); if (bodies.length > 14) scene.remove(bodies.shift().g);
  burst(e.x, e.y, .9, 10, FOE[e.k], 2.5, .04, .6); smoke(e.x, e.y, .3, 3, '#a87a62', .3); decal(e.x + cos(a) * .9, e.y + sin(a) * .9, .7, FOE[e.k], .4);
  if (e.k === 'boss') return bossDown(e);
  if (how === 'melee') { stat.melee++; P.hp = min(100, P.hp + 10); addAmmo(.2); texts.push({ x: P.x, y: P.y, z: 2, t: .8, s: '+cephane', c: '#6ff0e2' }); }
  else if (random() < .3) { addAmmo(.1); texts.push({ x: e.x, y: e.y, z: 1.4, t: .8, s: '+cephane', c: '#6ff0e2' }); }
  if (e.k === 'bomber') bombs.push(mkBomb(e.x, e.y, e.x, e.y, .45, 1.8, 30, true));
}
const FOE = { runner: '#6fd23a', gunner: '#3ad0e8', bomber: '#e8c03a', boss: '#d63aa0' }; // uzaylı kanı: isabet ve ölüm izi
function mkBomb(sx, sy, x, y, t, R, dmg, own) { const b = { sx, sy, x, y, t, T: t, R, dmg, own, g: new THREE.Group() };
  if (dmg) { const ring = new THREE.Mesh(new THREE.RingGeometry(R * .93, R, 40), new THREE.MeshBasicMaterial({ color: '#fff0d8', transparent: true, opacity: .9, depthWrite: false })), fill = new THREE.Mesh(new THREE.CircleGeometry(R, 40), new THREE.MeshBasicMaterial({ color: '#e8382f', transparent: true, opacity: .35, depthWrite: false }));
    ring.rotation.x = fill.rotation.x = -PI / 2; ring.position.set(x, .05, y); fill.position.set(x, .045, y); b.g.add(ring, fill); b.fill = fill; }
  if (!own) { const ball = new THREE.Mesh(new THREE.SphereGeometry(.16, 10, 8), new THREE.MeshStandardMaterial({ color: '#5aff3a', emissive: '#3aff20', emissiveIntensity: 1.2, roughness: .3 })), gl = glowSprite('#9aff5a', 1.2, .9); b.ball = new THREE.Group(); b.ball.add(ball, gl); b.g.add(b.ball); }
  fx.add(b.g); return b; }
function explode(b) {
  hear(b.x, b.y, 9); shake(.6); SFX.boom(); stop = max(stop, .04); flash.position.set(b.x, 1, b.y); flash.intensity = 60; const gl = glowSprite('#ffb15a', b.R * 4, 1); gl.position.set(b.x, .8, b.y); fx.add(gl); texts.push({ sprite: gl, t: .35 });
  burst(b.x, b.y, .3, 26, '#ffd27a', 8, .11, .6); burst(b.x, b.y, .3, 14, '#e8382f', 6, .12, .7); smoke(b.x, b.y, .4, 14, '#6d4756', .5); decal(b.x, b.y, 1.5, '#5b2c3c', .4);
  { const seen = new Set(); for (let Y = max(0, floor(b.y - 3)); Y < min(NF, b.y + 3); Y++) for (let X = max(0, floor(b.x - 3)); X < min(NF, b.x + 3); X++) { const c = cells[Y * NF + X]; if (c && c.hp > 0 && !seen.has(c.b) && hypot(c.x + .5 - b.x, c.y + .5 - b.y) < b.R + .3) { seen.add(c.b); hurtCover(c, 60); } } }
  const d = hypot(P.x - b.x, P.y - b.y, P.z * .8); if (d < b.R && b.dmg) hurtPlayer(b.dmg * (d < b.R * .6 ? 1 : .6), b.x, b.y);
  for (const e of foes) { const q = hypot(e.x - b.x, e.y - b.y); if (q < b.R) hurtFoe(e, b.own ? 60 : 20, atan2(e.y - b.y, e.x - b.x)); }
}
function fireFoe(o, a, tz, v, dmg) { const z = o.low ? .7 : o.k === 'boss' ? 2 : 1.25, d = max(1, hypot(P.x - o.x, P.y - o.y)), m = new THREE.Group();
  m.add(new THREE.Mesh(new THREE.SphereGeometry(.07, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffd9e2' })), glowSprite('#ff3b5c', .9, .9)); fx.add(m);
  shots.push({ x: o.x + cos(a) * .5, y: o.y + sin(a) * .5, z, vx: cos(a) * v, vy: sin(a) * v, vz: (tz - z) / d * v, dmg, l: 2, mesh: m }); }
/* ---------- Düşman yapay zekâsı ---------- */
function sees(e, d, to) {
  if (state !== 'play') return 0; const r = P.low ? CFG.sight * .6 : CFG.sight;
  if (d < 1.8) return 3; if (d > r || abs(adiff(to, e.a)) > (d < 4 ? 2 : 1.05)) return 0;
  return rayH(e.x, e.y, e.k === 'runner' ? .8 : 1.45, P.x, P.y, tall(P) - .15) ? 0 : d < 4 ? 3 : 1.4;
}
function sleepy(e, dt, d, to) {
  if (e.wakeT > 0 && (e.wakeT -= dt) <= 0) return wake(e);
  const v = sees(e, d, to); e.sus = clamp((e.sus || 0) + (v ? v * dt : -dt * .5), 0, 1); if (e.sus >= .6) return wake(e);
  if (e.st === 'home') { const q = hypot(e.home.x - e.x, e.home.y - e.y); if (q < .4) { e.st = 'idle'; return; } if (!e.hpath) e.hpath = field(e.home.x, e.home.y); const a = q < 1.2 ? atan2(e.home.y - e.y, e.home.x - e.x) : follow(e, e.hpath); walk(e, a, CFG.enemy[e.k].v * .6, dt); if (a != null) e.a += adiff(a, e.a) * min(1, dt * 8); return; }
  if (e.sus > 0) { e.a += adiff(to, e.a) * min(1, dt * 2.5 * e.sus); return; }
  e.t -= dt; if (e.t <= 0) { e.t = rnd(1.6, 3.8); e.la = random() * 6.28; e.wm = e.k === 'runner' && random() < .6; if (hypot(e.home.x - e.x, e.home.y - e.y) > 2) e.la = atan2(e.home.y - e.y, e.home.x - e.x); }
  if (e.la != null) e.a += adiff(e.la, e.a) * min(1, dt * 2.2);
  if (e.wm && e.t > 1) { const x = e.x, y = e.y; walk(e, e.a, CFG.enemy[e.k].v * .22, dt); if (solid(e.x + cos(e.a) * .4, e.y + sin(e.a) * .4)) { e.x = x; e.y = y; e.wm = false; } }
}
function hear(x, y, R) { for (const e of foes) if (!e.awake && !e.dead && e.k !== 'boss' && hypot(e.x - x, e.y - y) < R && (e.room === roomId(x, y) || !ray(e.x, e.y, x, y, 2.5))) { if (hypot(e.x - x, e.y - y) < R * .6) e.wakeT = e.wakeT > 0 ? e.wakeT : rnd(.2, .5); else e.sus = max(e.sus || 0, .4); } }
function pickCover(e) {
  let best = null, bs = -99;
  for (let Y = max(0, floor(P.y) - 14); Y < min(NF, P.y + 14); Y++) for (let X = max(0, floor(P.x) - 14); X < min(NF, P.x + 14); X++) { const c = cells[Y * NF + X]; if (!c || c.hp <= 0 || c.k !== 'L') continue;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = c.x + .5 + a * .92, y = c.y + .5 + b * .92; if (x < .3 || y < .3 || x > NF - .3 || y > NF - .3 || solid(x, y)) continue;
      const dx = P.x - x, dy = P.y - y, d = hypot(dx, dy); if (d < 4 || d > 15 || (-a * dx - b * dy) / d < .6) continue; if (foes.some(f => f !== e && f.goal && hypot(f.goal.x - x, f.goal.y - y) < .9)) continue;
      let s = -abs(d - 7) * .35 - hypot(e.x - x, e.y - y) * .22 + random(); const an = atan2(y - P.y, x - P.x); for (const f of foes) if (f !== e && f.k === 'gunner' && f.goal) s += abs(adiff(an, atan2(f.goal.y - P.y, f.goal.x - P.x))) * .5; if (rayH(x, y, 1.25, P.x, P.y, 1.1)) s -= 3; if (s > bs) { bs = s; best = { x, y, c }; } } }
  return best;
}
function walk(e, a, v, dt) { if (a == null) return; e.x += cos(a) * v * dt; e.y += sin(a) * v * dt; e.ph += v * dt * 2.8; }
function updFoe(e, dt) {
  const c = CFG.enemy[e.k] || CFG.boss; if (e.in > 0) { e.in -= dt; if (e.in <= 0) { smoke(e.x, e.y, .1, 8, '#f0c09a', .35); shake(.06); } return; }
  e.flash -= dt; e.x += e.vx * dt; e.y += e.vy * dt; const f = Math.exp(-dt * 9); e.vx *= f; e.vy *= f;
  const dx = P.x - e.x, dy = P.y - e.y, d = hypot(dx, dy), to = atan2(dy, dx), A = aggro(); let face = to; e.t -= dt * (e.st === 'aim' || e.st === 'wind' ? 1 : A);
  for (const o of foes) if (o !== e && !o.dead) { const q = hypot(e.x - o.x, e.y - o.y), m = e.r + o.r + .12; if (q < m && q > .001) { e.x += (e.x - o.x) / q * (m - q) * .4; e.y += (e.y - o.y) / q * (m - q) * .4; } }
  if (e.stun > 0) { e.stun -= dt; e.low = false; collide(e); return; }
  if (e.k === 'boss') return updBoss(e, dt, d, to);
  if (!e.awake) { sleepy(e, dt, d, to); collide(e); return; }
  if (d > CFG.leash && ray(e.x, e.y, P.x, P.y, 1.8)) { if ((e.lost += dt) > 5) { e.awake = false; e.st = 'home'; e.low = false; e.goal = null; return; } } else e.lost = 0;
  if (e.k === 'runner') {
    if (e.st === 'go') { const a = d < 2.2 && !ray(e.x, e.y, P.x, P.y, .5) ? to : follow(e, flow); walk(e, a, c.v * (.85 + e.seed * .3), dt); if (a != null) face = a; if (d < 1.6) { e.st = 'wind'; e.t = .36; e.la = to; SFX.warn(); } }
    else if (e.st === 'wind') { if (e.t <= 0) { e.st = 'lunge'; e.t = .16; e.hitd = false; } else if (e.t > .12) e.la = to; face = e.la; }
    else if (e.st === 'lunge') { face = e.la; e.x += cos(e.la) * 9 * dt; e.y += sin(e.la) * 9 * dt; if (!e.hitd && d < .9 && P.z < 1.2) { e.hitd = true; hurtPlayer(c.dmg, e.x, e.y); } if (e.t <= 0) { e.st = 'rest'; e.t = .55; } }
    else if (e.t <= 0) e.st = 'go';
  } else if (e.k === 'gunner') {
    if (e.st === 'go') { e.low = false; if (!e.goal) { e.goal = pickCover(e); e.path = e.goal && field(e.goal.x, e.goal.y); e.t = 5; }
      if (e.goal) { const q = hypot(e.goal.x - e.x, e.goal.y - e.y), a = q < 1 ? atan2(e.goal.y - e.y, e.goal.x - e.x) : follow(e, e.path); walk(e, a, c.v * 1.15, dt); if (a != null) face = a; if (q < .16 || (e.t <= 0 && q < 1.5)) { e.st = 'duck'; e.low = true; e.t = rnd(.4, .9); e.n = 0; } else if (e.t <= -3) e.goal = null; if (d < 3.2 && random() < dt) { e.goal = null; e.st = 'aim'; e.t = .45; } }
      else { if (d > 7) walk(e, follow(e, flow), c.v, dt); else if (random() < dt * 1.4) { e.st = 'aim'; e.t = .55; } if (d > 7 && random() < dt * .5) { e.st = 'aim'; e.t = .55; } } }
    else if (e.st === 'duck') { const cov = e.goal && e.goal.c.hp > 0, g2 = e.goal && ((e.goal.c.x + .5 - e.x) * dx + (e.goal.c.y + .5 - e.y) * dy) / d; e.low = !!cov; if (!cov || g2 < .25 || d < 2.4 || e.n >= 3 || (e.n && rayH(e.x, e.y, 1.25, P.x, P.y, chest(P)))) { e.goal = null; e.st = 'go'; } else if (e.t <= 0) { e.st = 'aim'; e.t = .6; } }
    else if (e.st === 'aim') { e.low = false; if (e.t > .45 && !e.w) { e.w = 1; SFX.warn(); } if (e.t <= 0) { e.st = 'burst'; e.b = 3; e.t = 0; e.w = 0; } }
    else if (e.st === 'burst') { if (e.t <= 0) { e.t = .13; e.b--; e.muz = .06; fireFoe(e, to + rnd(-.06, .06), chest(P), 12, c.dmg); SFX.eshot(); if (e.b <= 0) { e.n++; if (e.goal) { e.st = 'duck'; e.t = rnd(.8, 1.5); } else e.st = 'go'; } } }
    e.muz = (e.muz || 0) - dt;
  } else {
    if (e.st === 'go') { const los = !ray(e.x, e.y, P.x, P.y, 2); if (d > 8 || !los && d > 5) { const a = follow(e, flow); walk(e, a, c.v, dt); if (a != null) face = a; } else if (d < 4.5) walk(e, to + PI, c.v * .9, dt); if (e.t <= 0 && d < 12) { e.st = 'wind'; e.t = .55; SFX.warn(); } }
    else if (e.st === 'wind' && e.t <= 0) { const L = P.low || hypot(P.vx, P.vy) < 1 ? 0 : .45; bombs.push(mkBomb(e.x, e.y, clamp(P.x + P.vx * L, .4, NF - .4), clamp(P.y + P.vy * L, .4, NF - .4), 1.2, 1.7, c.dmg)); e.st = 'go'; e.t = rnd(2.4, 3.4); tip('bomb', 'Yerdeki kırmızı halka bombanın düşeceği yer. Siperde olsan da çık.'); }
  }
  e.a += adiff(face, e.a) * min(1, dt * 12); collide(e);
}
function updBoss(e, dt, d, to) {
  const c = CFG.boss, ph = e.hp / e.max; let face = to;
  if (!e.awake) { e.a = to; return; }
  if (!e.called) e.called = 0; if ((ph < .66 && e.called < 1) || (ph < .33 && e.called < 2)) { e.called++; say(e.called === 1 ? 'Kızıl Vinç adamlarını çağırıyor' : 'Son takviye'); for (let i = 0; i < 2 + e.called; i++) { const s = [[RS * 2 + 3, 2.5], [RS * 2 + 13, 2.5], [RS * 2 + 3, 14], [RS * 2 + 13, 14]][(i + e.called) % 4], f = spawnFoe({ x: (s[0] + .5) * F, y: (s[1] + .5) * F, k: i === 2 ? 'gunner' : 'runner' }); f.in = .9; f.summon = true; foes.push(f); wake(f); } }
  if (e.st === 'idle' || e.st === 'go' || e.st === 'aim') { e.st = 'move'; e.t = rnd(1.2, 2.2); e.tg = { x: (RS * 2 + rnd(3, 13)) * F, y: rnd(3, 13) * F }; }
  if (e.st === 'move') { if (hypot(e.tg.x - e.x, e.tg.y - e.y) > .5) walk(e, atan2(e.tg.y - e.y, e.tg.x - e.x), c.v, dt);
    if (e.t <= 0) { const r = random(); if (ph < .6 && r < .3 && d > 3) { e.st = 'cwind'; e.t = .85; e.la = to; SFX.warn(); } else if (r < .62) { e.st = 'fwind'; e.t = .6; SFX.warn(); } else { e.st = 'bwind'; e.t = .55; SFX.warn(); } } }
  else if (e.st === 'fwind') { if (e.t <= 0) { const n = ph < .6 ? 9 : 7; for (let i = 0; i < n; i++) fireFoe(e, to + (i - (n - 1) / 2) * .12, chest(P), 10, c.dmg); e.muz = .1; SFX.eshot(); shake(.15); e.rep = (e.rep || 0) + 1; if (e.rep < (ph < .6 ? 3 : 2)) { e.st = 'fwind'; e.t = .38; } else { e.rep = 0; e.st = 'move'; e.t = rnd(.8, 1.6); e.tg = { x: (RS * 2 + rnd(3, 13)) * F, y: rnd(3, 13) * F }; } } }
  else if (e.st === 'bwind') { if (e.t <= 0) { const n = ph < .6 ? 5 : 3; for (let i = 0; i < n; i++) { const a = random() * 6.28, q = i ? rnd(1.2, 3) : 0; bombs.push(mkBomb(e.x, e.y, clamp(P.x + cos(a) * q, 1, NF - 1), clamp(P.y + sin(a) * q, 1, NF - 1), 1.1 + i * .15, 1.6, 26)); } e.st = 'move'; e.t = rnd(1, 1.8); } }
  else if (e.st === 'cwind') { face = e.la; if (e.t > .25) e.la = to; if (e.t <= 0) { e.st = 'charge'; e.t = .7; e.hitd = false; shake(.2); } }
  else if (e.st === 'charge') { face = e.la; for (let i = 0; i < 3; i++) { e.x += cos(e.la) * 11 * dt / 3; e.y += sin(e.la) * 11 * dt / 3; const cc = solid(e.x + cos(e.la) * .8, e.y + sin(e.la) * .8); if (cc) { if (cc.k === 'L' || cc.k === 'H') hurtCover(cc, 400); else { e.t = 0; e.stun = .9; shake(.5); SFX.crash(); break; } } }
    if (!e.hitd && d < 1.3 && P.z < 2) { e.hitd = true; hurtPlayer(30, e.x, e.y); P.vx += cos(e.la) * 9; P.vy += sin(e.la) * 9; } if (e.t <= 0) { e.st = 'move'; e.t = rnd(1, 1.6); } }
  e.muz = (e.muz || 0) - dt; e.a += adiff(face, e.a) * min(1, dt * 6); collide(e);
}
function gate(d, open) { d.open = open; for (const [x, y] of d.cells) { const c = cellAt((x + .5) * F, (y + .5) * F); c.hp = open ? 0 : c.full; } if (d.beams) d.beams.visible = !open; flowK = ''; if (foes) for (const e of foes) e.hpath = null; }
function bossDown(e) { stop = .5; shake(1); for (let i = 0; i < 6; i++) setTimeout(() => { if (state === 'play') bombs.push(mkBomb(e.x + rnd(-1.5, 1.5), e.y + rnd(-1.5, 1.5), e.x, e.y, .01, 1.4, 0, true)); }, i * 160);
  for (const o of foes) if (o !== e && !o.dead && (o.summon || o.room === e.room)) { o.hp = 1; hurtFoe(o, 9, 0); } say('Kızıl Vinç düştü. Sözleşme tamam', 3); gate(doorCells.find(d => d.lock === 'boss'), true); done = true;
  setTimeout(() => { if (state === 'play') { say('Serbestsin: dilediğin gibi gez, bitirmek için gemine dön', 5); SFX.pick(); } }, 3200); }
// boss sonrası: gemiye (iniş noktası) dönünce sözleşme kapanır
function finish() { state = 'won'; if (document.pointerLockElement) document.exitPointerLock(); screen('won'); }
function world_(dt) { if (done && hypot(P.x - start.x, P.y - start.y) < 3.2 && P.z < .5) return finish();
  const id = roomId(P.x, P.y); if (id !== zone) { zone = id; if (!seen.has(id)) { seen.add(id); say(roomName(id), 1.8); } }
  for (const c of checks) if (!c.on && hypot(c.x - P.x, c.y - P.y) < 1.4) { for (const o of checks) { o.on = o === c; o.bulb.material.color.set(o.on ? '#6ff0e2' : '#fff0d8'); o.gl.material.color.set(o.on ? '#6ff0e2' : '#fff0d8'); } cp = c; P.hp = max(P.hp, 70); for (const k in P.guns) P.guns[k].res = max(P.guns[k].res, GUN[k].reserve * .6); say('İşaret alındı', 1.4); SFX.pick(); burst(c.x, c.y, 2.2, 20, '#6ff0e2', 4); }
  for (const it of items) if (!it.t && hypot(it.x - P.x, it.y - P.y) < 1.2) { it.t = 1; world.remove(it.mesh); if (it.k === 'h') { P.hp = min(100, P.hp + 45); texts.push({ x: P.x, y: P.y, z: 2, t: .9, s: '+45 can', c: '#ff8a7a' }); }
    else if (it.k === 'a') { addAmmo(.4); texts.push({ x: P.x, y: P.y, z: 2, t: .9, s: '+cephane', c: '#6ff0e2' }); }
    else { const id = it.k === 'p' ? 'shotgun' : 'rail', W = GUN[id]; give(id); wield(id); say(W.n + ' alındı', 1.8); tip('gun' + id, mode === 'kb' ? `${W.key} ya da fare tekerleği ile silah değiştir. Q önceki silaha döner.` : mode === 'gp' ? 'Y ile silah değiştir.' : 'Silah düğmesiyle silah değiştir.'); } SFX.pick(); }
  for (const c of clues) if (!c.got && hypot(c.x - P.x, c.y - P.y) < 1.3) { c.got = true; world.remove(c.mesh); SFX.wave(); const n = clues.filter(o => o.got).length; burst(c.x, c.y, .7, 24, '#ffe9a8', 4);
    $('tip').textContent = CLUE_TXT[min(n - 1, 1)]; $('tip').style.opacity = 1; tipT = 6; say('Delil ' + n + ' / ' + clues.length, 1.6); if (n === clues.length) gate(doorCells.find(d => d.lock === 'clue'), true); }
  const bd = doorCells.find(d => d.lock === 'boss'), boss = foes.find(e => e.k === 'boss' && !e.dead);
  if (boss && !boss.awake && P.x > 34.2 * F && P.y < 16 * F) { gate(bd, false); boss.awake = true; boss.st = 'move'; boss.t = 1.6; boss.tg = { x: boss.x, y: boss.y }; say('Kızıl Vinç', 2.2); SFX.wave(); shake(.4); }
  else if (boss && !boss.awake && !bd.open && P.x < 33 * F) gate(bd, true);
}
function objective() { if (done) return { x: start.x, y: start.y };
  const i = routeIdx(zone); if (i < 0) return null; const k = clues.find(c => !c.got && roomId(c.x, c.y) === zone); if (k) return { x: k.x, y: k.y };
  if (!clues.every(c => c.got)) { const n = clues.find(c => !c.got); if (routeIdx(roomId(n.x, n.y)) > i) { const d = doorCells[i]; return d && { x: d.x, y: d.y }; } return { x: n.x, y: n.y }; }
  if (i >= ROUTE.length - 1) return null; const d = doorCells[i]; return { x: d.x, y: d.y };
}
/* ---------- Girdi ---------- */
const K = {}, MS = { d: false, aim: false }, TCH = { mv: null, lk: null, fire: false, aimT: false }; let mode = 'kb', pads = {}, locked = false;
const press = { dash: 0, melee: 0, rel: 0, jump: 0 };
addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; K[e.code] = 1; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code) && state === 'play') e.preventDefault(); if (e.repeat || state !== 'play') { if (!e.repeat && e.code === 'KeyF') toggleFull(); if (!e.repeat && state === 'pause' && e.code === 'KeyP') resume(); return; }
  setMode('kb'); if (e.code === 'Space') press.jump = .2; if (e.code === 'KeyX' || e.code === 'AltLeft' || e.code === 'AltRight') { press.dash = .15; e.preventDefault(); } if (e.code === 'KeyC' || e.code.startsWith('Control')) P.low = !P.low; if (e.code === 'KeyE' || e.code === 'KeyV') press.melee = .15; if (e.code === 'KeyF') toggleFull(); if (e.code === 'KeyR') press.rel = .1; if (e.code === 'KeyP') pause(); if (e.code === 'KeyQ') wield(P.last); const n = +e.code.replace('Digit', ''); if (n >= 1 && n <= 4) wield(Object.keys(GUN)[n - 1]); });
addEventListener('wheel', e => { if (state !== 'play' || mode !== 'kb') return; const t = performance.now(); if (t - (P.wt || 0) < 140) return; P.wt = t; cycle(e.deltaY > 0 ? 1 : -1); }, { passive: true });
addEventListener('keyup', e => K[e.code] = 0);
addEventListener('blur', () => { for (const k in K) K[k] = 0; MS.d = MS.aim = false; if (state === 'play') pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') pause(); });
document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === cv; if (!locked && state === 'play' && mode === 'kb') pause(); });
cv.addEventListener('contextmenu', e => e.preventDefault());
const lockIt = () => { if (mode === 'kb' && !locked && cv.requestPointerLock) { try { const r = cv.requestPointerLock({ unadjustedMovement: true }); if (r && r.catch) r.catch(() => { try { cv.requestPointerLock(); } catch (x) {} }); } catch (x) {} } };
const look = (dx, dy, s = 1) => { const k = CFG.cam.sens * tune.sens / 100 * s * (aim > .5 ? max(.3, GUN[P.w].fov / 75) : 1); yaw += dx * k; pitch = clamp(pitch - dy * k * (tune.invert ? -1 : 1), -.75, .55); };
cv.addEventListener('pointerdown', e => { if (state !== 'play') return; e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (x) {}
  if (e.pointerType === 'touch') { setMode('tc'); const s = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY }; if (e.clientX < innerWidth * .4 && !TCH.mv) TCH.mv = s; else TCH.lk = s; }
  else { setMode('kb'); lockIt(); if (e.button === 2) MS.aim = true; else if (e.button === 1) press.melee = .15; else MS.d = true; } });
cv.addEventListener('pointermove', e => { if (e.pointerType === 'touch') { const s = TCH.mv && TCH.mv.id === e.pointerId ? TCH.mv : TCH.lk && TCH.lk.id === e.pointerId ? TCH.lk : null; if (!s) return; if (s === TCH.lk) look(e.clientX - s.x, e.clientY - s.y, 1.6); s.x = e.clientX; s.y = e.clientY; if (s === TCH.mv) { const d = hypot(s.x - s.x0, s.y - s.y0); if (d > 60) { s.x0 = s.x - (s.x - s.x0) / d * 60; s.y0 = s.y - (s.y - s.y0) / d * 60; } } }
  else if (state === 'play' && mode === 'kb') look(e.movementX || 0, e.movementY || 0); });
const up = e => { if (e.pointerType === 'touch') { if (TCH.mv && TCH.mv.id === e.pointerId) TCH.mv = null; if (TCH.lk && TCH.lk.id === e.pointerId) TCH.lk = null; } else { if (e.button === 2) MS.aim = false; else MS.d = false; } };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
for (const ev of ['gesturestart', 'dblclick']) document.addEventListener(ev, e => e.preventDefault());
// dokunmatik düğmeler; ateş düğmesi basılıyken kaydırınca nişan da kayar
const tb = (id, f) => $(id).addEventListener('pointerdown', e => { e.preventDefault(); if (state === 'play') f(); });
tb('bDash', () => press.dash = .15); tb('bJump', () => press.jump = .2); tb('bLow', () => P.low = !P.low); tb('bMel', () => press.melee = .15); tb('bRel', () => press.rel = .1); tb('bAim', () => TCH.aimT = !TCH.aimT); tb('bWep', () => cycle(1));
{ const b = $('bFire'); let s = null; b.addEventListener('pointerdown', e => { e.preventDefault(); TCH.fire = true; s = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { b.setPointerCapture(e.pointerId); } catch (x) {} });
  b.addEventListener('pointermove', e => { if (s && s.id === e.pointerId) { look(e.clientX - s.x, e.clientY - s.y, 1.6); s.x = e.clientX; s.y = e.clientY; } });
  for (const ev of ['pointerup', 'pointercancel']) b.addEventListener(ev, () => { TCH.fire = false; s = null; }); }
function setMode(m) { if (mode === m) return; mode = m; $('touch').hidden = m !== 'tc' || state !== 'play'; document.body.classList.toggle('tc', m === 'tc'); document.body.classList.toggle('gp', m === 'gp'); if (m === 'gp' && !$('start').hidden) tab('gp'); }
function pad() { let p = null; try { for (const q of navigator.getGamepads()) if (q && q.connected) { p = q; break; } } catch (e) {} if (!p) return null;
  const b = i => p.buttons[i] && p.buttons[i].value > .4, edge = i => { const v = b(i), r = v && !pads[i]; pads[i] = v; return r; }, ax = (i, j) => { const x = p.axes[i] || 0, y = p.axes[j] || 0, l = hypot(x, y); return l < .18 ? null : { x: x / max(1, l), y: y / max(1, l), l: min(1, l) }; };
  const o = { mv: ax(0, 1), lk: ax(2, 3), fire: b(7), aim: b(6), jump: edge(0), dash: edge(1), low: edge(10), mel: edge(2) || edge(11), rel: edge(5) || edge(13), wep: edge(3) || edge(15) ? 1 : edge(4) || edge(14) ? -1 : 0, st: edge(9) }; if (o.mv || o.lk || o.fire || o.jump || o.dash || o.low || o.mel) setMode('gp'); return o; }

/* ---------- Nişan: kameradan ışın, namludan mermi ---------- */
const camDir = () => V(cos(yaw) * cos(pitch), sin(pitch), sin(yaw) * cos(pitch));
function march(o, d, t0, t1, skip) { // ilk çarpılan: düşman, siper, kaya ya da zemin
  const cand = foes.filter(e => !e.dead && e.in <= 0 && e !== skip && (() => { const wx = e.x - o.x, wz = e.y - o.z, t = wx * d.x + wz * d.z; return t > t0 - 2 && t < t1 + 2 && hypot(wx - d.x * t, wz - d.z * t) < 2.5; })());
  for (let t = t0; t < t1; t += .07) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
    if (y <= 0) return { t, p: V(x, .02, z), ground: 1 };
    for (const e of cand) { const r = e.r + .04, h = tall(e); if (y < h && hypot(x - e.x, z - e.y) < r * (y > h * .86 ? .55 : 1)) return { t, p: V(x, y, z), foe: e, head: y > h * .86 }; }
    const c = solid(x, z); if (c && y < c.h) return { t, p: V(x, y, z), cell: c }; }
  return { t: t1, p: V(o.x + d.x * t1, o.y + d.y * t1, o.z + d.z * t1) };
}
const muzzleW = () => hunter.muz.getWorldPosition(V(0, 0, 0));
// mermi nişangâhın gösterdiği yere gider: ışın kameradan atılır. Namlu yalnızca dibindeki siperle (silah siperin içindeyken) kesilir.
function shoot(W) {
  const o = cam.position, base = camDir(), m = muzzleW(), back = hypot(o.x - P.x, o.z - P.y) + .25, sp = W.spread * (isLow(P) ? .7 : 1) * (aim > .5 ? .45 : 1.3) + recoil * .015 * W.kick;
  let hitAny = false, head = false;
  for (let i = 0; i < W.pel; i++) {
    const d = base.clone(); if (sp > 0) { d.x += rnd(-sp, sp); d.y += rnd(-sp, sp) * .8; d.z += rnd(-sp, sp); d.normalize(); }
    let h = march(o, d, back, W.range);
    const to = h.p.clone().sub(m), L = to.length(); to.normalize(); const near = march(m, to, .02, min(1.1, L - .05)); if (near.cell) h = near;
    tracer(m, h.p, W.pel > 1 ? '#ffd9a0' : W.dmg > 40 ? '#bff8ff' : '#ffe9a8', W.dmg > 40 ? .05 : W.pel > 1 ? .02 : .035);
    const fo = h.t > W.fall ? max(.35, 1 - (h.t - W.fall) / W.fall) : 1;
    if (h.foe) { const e = h.foe, k = h.head ? W.head : 1; hitAny = true; head = head || h.head; if (h.head) stat.heads++; hurtFoe(e, W.dmg * k * fo, atan2(to.z, to.x)); burst(h.p.x, h.p.z, h.p.y, W.pel > 1 ? 2 : 4, FOE[e.k], 2, .03, .35); }
    else if (h.cell) { hurtCover(h.cell, W.dmg * .45 * fo); burst(h.p.x - to.x * .05, h.p.z - to.z * .05, h.p.y, W.pel > 1 ? 2 : 5, '#ffe9a8', 3, .04, .3); if (random() < .4) SFX.clang(); }
    else if (h.ground) burst(h.p.x, h.p.z, .05, W.pel > 1 ? 2 : 4, '#f0b587', 2, .05, .3);
  }
  stat.shots++; if (hitAny) { stat.hits++; hitT = head ? .2 : .12; $('cross').classList.toggle('head', head); SFX.hit(); }
}

/* ---------- Oyuncu ---------- */
// tutunma noktası: a yönündeki ilk blok; üstü ayaktan 2.45 m'den yüksek değilse ve üstünde duracak boş yer varsa
function climbSpot(a) { const ca = cos(a), sa = sin(a);
  for (const d of [.4, .6, .85]) { const c = solid(P.x + ca * d, P.y + sa * d); if (!c) continue; const h = c.h; if (c.k === 'G' || h > CLIMB || h - P.z <= STEP || h - P.z > 2.45) return null;
    for (const e of [.42, .25, .62]) { const x = P.x + ca * (d + e), y = P.y + sa * (d + e); if (groundAt(x, y, P.r * .7, h + .05) >= h - .05 && freeAt(x, y, P.r, h)) return { t: 0, T: .26 + (h - P.z) * .11, x0: P.x, y0: P.y, z0: P.z, x1: x, y1: y, z1: h }; }
    return null; } return null; }
const freeAt = (x, y, r, z) => { for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const c = solid(floor(x) + i + .5, floor(y) + j + .5); if (c && (c.k === 'G' || c.h > z + STEP) && hypot(x - clamp(x, c.x, c.x + 1), y - clamp(y, c.y, c.y + 1)) < r) return false; } return true; };
function updPlayer(dt) {
  const gp = pad(); let mx = 0, my = 0, sp = 1, fire = false, aiming = false;
  if (gp) { if (gp.st) return pause(); if (gp.jump) press.jump = .2; if (gp.dash) press.dash = .15; if (gp.low) P.low = !P.low; if (gp.mel) press.melee = .15; if (gp.rel) press.rel = .1; if (gp.wep) cycle(gp.wep); if (gp.lk) { const s = gp.lk.l * gp.lk.l * 2.6 * dt * (aim > .5 ? .55 : 1) * tune.sens / 100; yaw += gp.lk.x * s; pitch = clamp(pitch - gp.lk.y * s * .7 * (tune.invert ? -1 : 1), -.75, .55); } }
  const fx2 = cos(yaw), fy = sin(yaw), rx = -sin(yaw), ry = cos(yaw);
  let f = (K.KeyW || K.ArrowUp ? 1 : 0) - (K.KeyS || K.ArrowDown ? 1 : 0), s = (K.KeyD || K.ArrowRight ? 1 : 0) - (K.KeyA || K.ArrowLeft ? 1 : 0);
  if (!f && !s && gp && gp.mv) { f = -gp.mv.y; s = gp.mv.x; sp = gp.mv.l; } else if (!f && !s && TCH.mv) { const dx = TCH.mv.x - TCH.mv.x0, dy = TCH.mv.y - TCH.mv.y0, l = hypot(dx, dy); if (l > 8) { f = -dy / l; s = dx / l; sp = min(1, l / 50); } }
  if (f || s) { mx = fx2 * f + rx * s; my = fy * f + ry * s; const l = hypot(mx, my); mx /= l; my /= l; }
  if (mode === 'kb') { fire = MS.d; aiming = MS.aim; } else if (mode === 'tc') { fire = TCH.fire; aiming = TCH.aimT; } else if (gp) { fire = gp.fire; aiming = gp.aim; }
  aim = lerp(aim, aiming ? 1 : 0, min(1, dt * 12));
  // dokunmatik ve oyun kolunda nişan yardımı: nişangâha yakın düşmana hafif çekim
  if (mode !== 'kb') { let best = null, bs = .09; const o = cam.position; for (const e of foes) { if (e.dead || e.in > 0 || !e.awake) continue; const dx = e.x - o.x, dz = e.y - o.z, dy = chest(e) - o.y, ya = atan2(dz, dx), pa = atan2(dy, hypot(dx, dz)), q = hypot(adiff(ya, yaw), pa - pitch); if (q < bs && !march(o, V(cos(pa) * cos(ya), sin(pa), cos(pa) * sin(ya)), 2, hypot(dx, dz, dy) - .3).cell) { bs = q; best = [ya, pa]; } }
    if (best) { const k = min(1, dt * (fire || aiming ? 6 : 2.5)); yaw += adiff(best[0], yaw) * k; pitch += (best[1] - pitch) * k; } }
  // atılma
  P.dcd -= dt; P.inv -= dt; P.pop -= dt; P.flash -= dt; P.muz -= dt; P.mt -= dt; P.hurtT = max(0, (P.hurtT || 0) - dt);
  if (press.dash > 0 && P.dcd <= 0) { press.dash = 0; P.dash = CFG.player.dashT; P.inv = CFG.player.dashT + .06; P.dcd = CFG.player.dashCd; P.da = mx || my ? atan2(my, mx) : yaw + PI; P.low = false; SFX.dash(); smoke(P.x, P.y, .1, 6, '#f0c09a', .25); }
  const run = !aiming && !fire && f > .3 && (K.ShiftLeft || K.ShiftRight || (mode !== 'kb' && sp > .95)), low = isLow(P), v = (low ? CFG.player.low : run ? CFG.player.run : CFG.player.speed * (aiming ? .7 : 1)) * sp; P.run = run && !low;
  if (run && P.low) P.low = false;
  if (P.dash > 0) { P.dash -= dt; P.vx = cos(P.da) * CFG.player.dashV; P.vy = sin(P.da) * CFG.player.dashV; } else { const k = min(1, dt * (P.air > 0 ? 6 : 16)); P.vx = lerp(P.vx, mx * v, k); P.vy = lerp(P.vy, my * v, k); }
  // zıplama ve tırmanma: önünde uzanılabilir bir konteyner, sandık ya da iç duvar varsa kenarına tutunup çıkar; yoksa zıplar
  press.jump -= dt; P.land = max(0, P.land - dt * 4);
  if (press.jump > 0 && !P.cl) { const c = climbSpot(mx || my ? atan2(my, mx) : P.a); if (c) { press.jump = 0; P.cl = c; P.vz = 0; P.low = false; P.dash = 0; SFX.dash(); }
    else if (P.air < .12 && P.vz <= 0) { press.jump = 0; P.vz = CFG.player.jumpV; P.air = .12; P.low = false; smoke(P.x, P.y, P.z + .05, 4, '#f0c09a', .2); } }
  if (P.cl) { const c = P.cl; c.t += dt; const k = min(1, c.t / c.T); P.z = lerp(c.z0, c.z1, 1 - (1 - min(1, k * 1.5)) ** 2); const kx = k * k; P.x = lerp(c.x0, c.x1, kx); P.y = lerp(c.y0, c.y1, kx); P.vx = P.vy = 0;
    if (k >= 1) { P.cl = null; P.z = c.z1; P.vz = 0; P.air = 0; P.land = .5; smoke(P.x, P.y, P.z + .05, 4, '#f0c09a', .2); } }
  else { for (let i = 0; i < 3; i++) { P.x += P.vx * dt / 3; P.y += P.vy * dt / 3; collide(P, P.z); }
    const gz = groundAt(P.x, P.y, P.r * .7, P.z + STEP); if (P.z > gz + .001 || P.vz > 0) { P.vz -= CFG.player.grav * dt; P.z += P.vz * dt; P.air += dt; }
    if (P.z <= gz) { if (P.air > .2 && P.vz < -4) { P.land = min(1, -P.vz / 11); smoke(P.x, P.y, gz + .05, 5, '#f0c09a', .22); if (P.vz < -8) shake(.08); } P.z = gz; P.vz = 0; P.air = 0; } }
  const mv = hypot(P.vx, P.vy); P.ph += mv * dt * 2.4; if (mv > 3.5 && random() < dt * 6) smoke(P.x, P.y, 0, 1, '#f0c09a', .16);
  // yüz: nişan alırken ya da ateş ederken kameraya, yoksa yürüdüğü yöne
  if (aiming || fire || P.pop > -.6) P.a += adiff(yaw, P.a) * min(1, dt * 20); else if (mv > .5) P.a += adiff(atan2(P.vy, P.vx), P.a) * min(1, dt * 10);
  // silah: değiştirme, doldurma, atış
  const W = GUN[P.w], gs = P.guns[P.w]; P.cd -= dt; P.sw -= dt; recoil = max(0, recoil - dt * 4);
  if (P.rel > 0) { P.rel -= dt; if (P.rel <= 0) { const n = min(W.mag - gs.mag, gs.res); gs.mag += n; if (gs.res !== Infinity) gs.res -= n; SFX.pick(); } }
  else if ((press.rel > 0 || (gs.mag <= 0 && !fire) || (gs.mag <= 0 && P.cd <= -.15)) && gs.mag < W.mag && gs.res > 0 && P.sw <= 0) { P.rel = W.reload; P.relT = W.reload; press.rel = 0; SFX.rel(); if (W.mag && hunter.guns[P.w].mag) burst(P.x, P.y, .9, 2, '#5b5f6e', 1.5, .05, .4); }
  if (fire && P.dash <= 0) { P.pop = .25;
    const pull = W.auto || !P.trig;
    if (gs.mag <= 0 && gs.res <= 0 && P.cd <= 0 && pull) { P.cd = .3; SFX.empty(); tip('empty' + P.w, 'Bu silahın cephanesi bitti. 1 ile tabancaya geç; tabancanın yedeği sınırsız.'); }
    else if (pull && P.cd <= 0 && P.rel <= 0 && P.sw <= 0 && gs.mag > 0 && abs(adiff(yaw, P.a)) < .6) { P.cd = 1 / W.rate; gs.mag--; P.muz = .05; shoot(W); SFX.shot(W); if (W.pel === 1) { const gp = hunter.gunH.getWorldPosition(V(0, 0, 0)); casing(gp.x, gp.z, gp.y + .03, P.a + PI / 2 + rnd(-.3, .3)); } shake(.03 + W.kick * .1); recoil = min(1.4, recoil + W.kick); pitch = min(.55, pitch + .008 * W.kick * (aim > .5 ? .5 : 1)); P.kick = .12; flash.position.copy(muzzleW()); flash.intensity = 14; hear(P.x, P.y, W.loud * (W.auto && stat.shots % 3 ? .5 : 1)); }
    else if (!pull && gs.mag <= 0 && !P.trig) {} }
  P.trig = fire; P.kick = max(0, (P.kick || 0) - dt);
  // yakın dövüş
  P.mcd -= dt;
  if (press.melee > 0 && P.mcd <= 0) { press.melee = 0; P.mcd = CFG.melee.cd; P.mt = .2; P.pop = .3; SFX.swing(); let h = false;
    for (const e of foes) { if (e.dead || e.in > 0 || hypot(e.x - P.x, e.y - P.y) > CFG.melee.reach + e.r) continue; const a = atan2(e.y - P.y, e.x - P.x); if (abs(adiff(a, P.a)) < 1.3) { hurtFoe(e, CFG.melee.dmg, a, 'melee'); e.stun = .35; e.vx += cos(a) * 4; e.vy += sin(a) * 4; h = true; } }
    if (h) { stop = max(stop, .06); shake(.2); } else { P.vx += cos(P.a) * 4; P.vy += sin(P.a) * 4; } }
  for (const k in press) press[k] -= dt;
  if (nearLow(P) && !P.low && tm > 3 && foes.some(e => e.awake)) tip('low', { kb: 'C ile eğil: önündeki alçak siper mermiyi keser.', tc: 'Eğil düğmesi: önündeki alçak siper mermiyi keser.', gp: 'B ile eğil: önündeki alçak siper mermiyi keser.' }[mode]);
}
/* ---------- Güncelleme ---------- */
function updShots(dt) {
  for (const s of shots) { s.l -= dt; const n = ceil(hypot(s.vx, s.vy) * dt / .1);
    for (let i = 0; i < n && s.l > 0; i++) { s.x += s.vx * dt / n; s.y += s.vy * dt / n; s.z += s.vz * dt / n;
      if (s.x < -1 || s.y < -1 || s.x > NF + 1 || s.y > NF + 1 || s.z < 0) { if (s.z < 0) burst(s.x, s.y, .05, 3, '#f0b587', 2, .05, .3); s.l = 0; break; }
      const c = solid(s.x, s.y); if (c && s.z < c.h) { s.l = 0; hurtCover(c, s.dmg * .9); burst(s.x - s.vx * .01, s.y - s.vy * .01, s.z, 5, '#ffd9e2', 4, .05, .3); if (random() < .5) SFX.clang(); break; }
      if (state === 'play' && P.inv <= 0 && hypot(P.x - s.x, P.y - s.y) < P.r + .1 && s.z < tall(P) && s.z > P.z - .1) { s.l = 0; hurtPlayer(s.dmg, s.x - s.vx, s.y - s.vy); }
      else if (P.inv > 0 && hypot(P.x - s.x, P.y - s.y) < .8 && !s.nm) { s.nm = 1; } }
    s.mesh.position.set(s.x, s.z, s.y); if (s.l <= 0) fx.remove(s.mesh); }
  shots = shots.filter(s => s.l > 0);
}
function update(dt) {
  tm += dt; if (msgT > 0 && (msgT -= dt) <= 0) $('msg').style.opacity = 0; if (tipT > 0 && (tipT -= dt) <= 0) $('tip').style.opacity = 0;
  shakeV = max(0, shakeV - dt * 2.2); hitT -= dt; flash.intensity *= Math.exp(-dt * 22);
  if (stop > 0) { stop -= dt; return; }
  if (state === 'play') { stat.t += dt; updPlayer(dt); if (state !== 'play') return;
    flowT -= dt; const k = floor(P.x) + ',' + floor(P.y); if ((k !== flowK || !flow) && flowT <= 0) { flow = field(P.x, P.y); flowK = k; flowT = .12; }
    world_(dt); }
  for (const e of foes) updFoe(e, dt); foes = foes.filter(e => !e.dead); updShots(dt);
  for (const b of bombs) { b.t -= dt; const k = 1 - b.t / b.T; if (b.fill) b.fill.scale.setScalar(max(.01, k)); if (b.ball) b.ball.position.set(lerp(b.sx, b.x, k), 1.4 * (1 - k) + sin(k * PI) * 4, lerp(b.sy, b.y, k)); if (b.t <= 0) { explode(b); fx.remove(b.g); } } bombs = bombs.filter(b => b.t > 0);
  for (const p of parts) { p.l -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vz -= p.gr * dt; if (p.z < 0) { p.z = 0; p.vz *= -.35; p.vx *= .6; p.vy *= .6; } } parts = parts.filter(p => p.l > 0);
  for (const t of texts) { t.t -= dt; if (t.sprite) { t.sprite.material.opacity = max(0, t.t / .35); t.sprite.scale.multiplyScalar(1 + dt * 3); if (t.t <= 0) fx.remove(t.sprite); } else t.z += dt * .8; } texts = texts.filter(t => t.t > 0);
  for (const t of tracers) if (t.t > 0) { t.t -= dt; t.m.material.opacity = max(0, t.t / .06); if (t.t <= 0) t.m.visible = false; }
}

/* ---------- Görüntü eşitleme ---------- */
const _d = V(0, 0, 0), _p = V(0, 0, 0);
function sync(dt) {
  // avcı
  const h = hunter, low = isLow(P); h.g.visible = state !== 'menu'; h.g.position.set(P.x, P.z, P.y); h.g.rotation.y = PI / 2 - P.a;
  if (state === 'dead') { if (!h.an.dead) killRig(h, P.hitA ?? P.a + PI, P.a); deathAnim(h, dt); }
  else if (state !== 'menu') { const ready = (P.pop > -.6 || aim > .1 || P.cd > 0) && !P.run ? 1 : 0;
    animRig(h, { a: P.a, vx: P.vx, vy: P.vy, low, pitch, mode: 'gun', gun: P.w, ready, sprint: (P.run || P.cl || P.air > .1) && P.rel <= 0, air: P.cl || P.air > .06 ? 1 : 0, drop: P.land * .16, lean: P.cl ? sin(min(1, P.cl.t / P.cl.T) * PI) * .7 : 0, kick: (P.kick || 0) * GUN[P.w].kick, rl: P.rel > 0 ? 1 - P.rel / (P.relT || 1) : -1, sw: P.sw > 0 ? 1 - P.sw / .32 : 0, mt: P.mt > 0 ? 1 - P.mt / .2 : -1, flash: P.flash, hitA: P.hitA, muz: P.muz > 0, st: P.run ? 'run' : 'go' }, dt);
    h.fl.scale.setScalar(GUN[P.w].pel > 1 || GUN[P.w].dmg > 40 ? 1.5 : .9); }
  for (const m of h.ms) m.emissive.setRGB(P.flash > 0 ? P.flash * .5 : 0, 0, 0);
  // düşmanlar
  for (const e of foes) { if (e.dead) continue; const m = e.m, g = m.g; g.position.set(e.x, e.in > 0 ? e.in * e.in * 8 : 0, e.y); g.rotation.y = PI / 2 - e.a;
    const vx = dt > 0 ? (e.x - (e.lx ?? e.x)) / dt : 0, vy = dt > 0 ? (e.y - (e.ly ?? e.y)) / dt : 0; e.lx = e.x; e.ly = e.y;
    g.visible = e.in < .6 && hypot(e.x - cam.position.x, e.y - cam.position.z) < 75; if (!g.visible) continue;
    const dP = hypot(P.x - e.x, P.y - e.y), ptc = atan2(chest(P) - (e.low ? .9 : 1.42 * m.scale), dP);
    const o = { a: e.a, vx: clamp(vx, -12, 12), vy: clamp(vy, -12, 12), low: e.low, st: e.st, awake: e.awake, flash: e.flash, hitA: e.hitA, muz: e.muz > 0, heavy: e.k === 'bomber' || e.k === 'boss', kind: e.k };
    if (e.k === 'gunner') { const ai = e.st === 'aim' || e.st === 'burst'; Object.assign(o, { mode: 'gun', gun: 'rifle', ready: ai || (e.awake && e.st !== 'duck') ? 1 : 0, pitch: ai || e.awake ? ptc : -.1, kick: e.muz > 0 ? .5 + random() * .2 : 0, rl: -1, sw: 0, mt: -1 });
      m.visor.material.emissive.set(ai ? '#ff2030' : m.vIdle || '#000000'); m.visor.material.emissiveIntensity = ai ? 3 : m.vIdle ? 1.4 : 0; }
    else Object.assign(o, { mode: 'free', pitch: e.awake ? ptc : -.05 });
    animRig(m, o, dt);
    if (e.k === 'gunner') { if (e.st === 'aim') { if (!e.las) { e.las = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, .5), new THREE.MeshBasicMaterial({ color: '#ff3040', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); fx.add(e.las); } e.las.visible = true; m.muz.getWorldPosition(_p); e.las.position.copy(_p); e.las.lookAt(P.x, chest(P), P.y); e.las.scale.set(.008, .008, _p.distanceTo(V(P.x, chest(P), P.y))); e.las.material.opacity = .25 + .6 * (1 - e.t / .6); } else if (e.las) e.las.visible = false; }
    const fl = e.flash > 0 ? e.flash * 2 : 0; for (const mm of m.ms) mm.emissive.setRGB(fl * .6, fl * .25, fl * .2); }
  for (const e of foes) if (e.dead && e.las) { fx.remove(e.las); e.las = null; }
  // cesetler: devrilir, bir süre yatar, sonra toprağa gömülür
  for (let i = bodies.length - 1; i >= 0; i--) { const r = bodies[i]; deathAnim(r, dt); for (const mm of r.ms) mm.emissive.setRGB(0, 0, 0); if (r.an.dead.t > 12) r.g.position.y -= dt * .25; if (r.an.dead.t > 15) { scene.remove(r.g); bodies.splice(i, 1); } }
  updDrops(dt);
  // parçacıklar
  { const n = [0, 0, 0], P3 = [pIM, kIM, sIM]; for (const p of parts) { if (n[p.kind] >= PMAX) continue; const im = P3[p.kind], i = n[p.kind]++, k = p.l / p.m, s = p.kind === 2 ? p.s * (1.8 - k) : p.s * min(1, k * 2.5);
      _o.position.set(p.x, p.z, p.y); if (p.kind === 2) { _o.quaternion.copy(cam.quaternion); _o.scale.setScalar(s); } else if (p.kind === 1) { _o.rotation.set(0, 0, 0); _o.lookAt(p.x + p.vx, p.z + p.vz, p.y + p.vy); _o.scale.set(s * .35, s * .35, s * (1.5 + hypot(p.vx, p.vy, p.vz) * .06)); } else { _o.rotation.set(p.x * 3, p.y * 3, p.l * 4); _o.scale.setScalar(s); }
      _o.updateMatrix(); im.setMatrixAt(i, _o.matrix); _c.copy(p.c); if (p.kind === 2) _c.multiplyScalar(min(1, k * 1.6)); im.setColorAt(i, _c); }
    P3.forEach((im, j) => { im.count = n[j]; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }); }
  for (const c of clues) if (!c.got) { c.spin.rotation.y += dt * 1.5; c.spin.position.y = .5 + sin(tm * 3) * .06; }
  for (const it of items) if (!it.t) (it.spin || it.mesh).rotation.y += dt;
  // kamera: omuz üstü, nişanda yaklaşır; kayaya girmez
  const C = CFG.cam, d = camDir(), rx = -sin(yaw), rz = cos(yaw), side = lerp(C.side, C.aimSide, aim), back = lerp(C.back, C.aimBack, aim);
  P.cz += (P.z - P.cz) * min(1, dt * (P.cl ? 10 : 16)); const piv = V(P.x, (state === 'menu' ? 1.2 : low ? .95 : 1.5) + C.up + P.cz, P.y); if (state === 'menu') { yaw += dt * .05; }
  let want = piv.clone().addScaledVector(d, -back); want.x += rx * side; want.z += rz * side;
  const st = piv.clone(); st.x += rx * side * .4; st.z += rz * side * .4; { const c = cellAt(st.x, st.z); if (c && c.hp > 0 && st.y < c.h + .15) st.copy(piv); } const dir = want.clone().sub(st), L = dir.length(); dir.normalize(); let tt = L;
  for (let t = 0; t < L; t += .06) { const x = st.x + dir.x * t, y = st.y + dir.y * t, z = st.z + dir.z * t, c = cellAt(x, z); if ((c && c.hp > 0 && y < c.h + .15) || y < .25) { tt = max(.2, t - .2); break; } }
  cam.position.copy(st).addScaledVector(dir, tt); const sh = shakeV * shakeV * .25; cam.position.x += rnd(-sh, sh); cam.position.y += rnd(-sh, sh);
  _d.copy(cam.position).addScaledVector(d, 20); cam.lookAt(_d); const fov = lerp(C.fov + (P.run ? 6 : 0), GUN[P.w].fov, aim); if (abs(cam.fov - fov) > .05) { cam.fov = fov; cam.updateProjectionMatrix(); }
  h.g.visible = h.g.visible && (tt > 1.3 || state === 'dead');
  sun.position.set(P.x + SUN.x * 40, SUN.y * 40, P.y + SUN.z * 40); sun.target.position.set(P.x, 0, P.y);
}

/* ---------- Arayüz ---------- */
const labels = []; let hudK = '';
function proj(x, y, z) { _p.set(x, y, z).project(cam); return [(_p.x + 1) / 2 * innerWidth, (1 - _p.y) / 2 * innerHeight, _p.z < 1]; }
function hud() {
  const W = innerWidth, H = innerHeight; let n = 0; const lab = (x, y, s, c, big) => { let el = labels[n]; if (!el) { el = document.createElement('div'); el.className = 'lab'; $('labels').appendChild(el); labels.push(el); } el.style.display = ''; el.textContent = s; el.style.color = c; el.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`; el.style.fontSize = big ? '34px' : '22px'; n++; };
  if (state === 'play' || state === 'dead') { for (const t of texts) if (!t.sprite) { const [x, y, ok] = proj(t.x, t.z, t.y); if (ok) lab(x, y, t.s, t.c || '#e6fffb', t.s === '!'); }
    for (const e of foes) if (!e.awake && e.sus > .05 && e.k !== 'boss') { const [x, y, ok] = proj(e.x, CFG.enemy[e.k].h + .45, e.y); if (ok && hypot(e.x - P.x, e.y - P.y) < 32) lab(x, y, '?', `rgba(255,233,168,${min(1, e.sus * 1.6)})`, 1); } }
  for (let i = n; i < labels.length; i++) labels[i].style.display = 'none';
  // hedef işareti
  const ob = state === 'play' && objective(), om = $('obj'); if (ob) { const [x, y, ok] = proj(ob.x, 2.2, ob.y), inS = ok && x > 30 && x < W - 30 && y > 30 && y < H - 30; om.hidden = false;
    if (inS) { om.className = 'in'; om.style.transform = `translate(${x}px,${y + sin(tm * 4) * 4}px) translate(-50%,-100%)`; om.textContent = round(hypot(ob.x - P.x, ob.y - P.y)) + ' m'; }
    else { const a = atan2(ob.y - P.y, ob.x - P.x) - yaw, ex = W / 2 + sin(a) * (W / 2 - 50), ey = H / 2 - cos(a) * (H / 2 - 50) * (ok || abs(adiff(a, 0)) < PI / 2 ? 1 : 1); om.className = 'out'; om.textContent = ''; om.style.transform = `translate(${clamp(ex, 30, W - 30)}px,${clamp(ey, 30, H - 30)}px) translate(-50%,-50%) rotate(${a}rad)`; } } else om.hidden = true;
  // hasar yönü
  const hr = $('hurt'); hr.style.opacity = P.hurtT > 0 ? P.hurtT : 0; if (P.hurtT > 0) hr.style.transform = `translate(-50%,-50%) rotate(${(P.hurtA - yaw) + PI / 2}rad)`;
  $('vig').style.opacity = P.flash > 0 ? .9 : P.hp < 30 ? .5 : 0;
  const cr = $('cross'); cr.style.setProperty('--s', (14 + recoil * 14 + (1 - aim) * 6) + 'px'); cr.classList.toggle('hit', hitT > 0); cr.classList.toggle('rel', P.rel > 0);
  { const W = GUN[P.w], g = P.guns[P.w], rl = P.rel > 0 ? 1 - P.rel / (P.relT || 1) : 0; $('relr').classList.toggle('on', P.rel > 0); $('relc').style.strokeDashoffset = 151 * (1 - rl);
    const msg = P.rel > 0 ? 'Şarjör değişiyor' : g.mag <= 0 && g.res <= 0 ? 'Cephane yok: başka silaha geç' : g.mag <= W.mag * .25 && g.res > 0 ? (mode === 'kb' ? 'R: doldur' : mode === 'gp' ? 'RB: doldur' : 'Doldur') : ''; const rb = $('rlab'); if (rb.textContent !== msg) rb.textContent = msg; rb.classList.toggle('on', !!msg); }
  $('dash').style.transform = `scaleX(${clamp(1 - P.dcd / CFG.player.dashCd, 0, 1)})`;
  const boss = foes.find(e => e.k === 'boss' && e.awake), nc = clues.filter(c => c.got).length;
  const goal = done ? 'Sözleşme tamam: gez ya da gemine dön' : boss ? 'Kızıl Vinç\'i alt et' : nc < clues.length ? `Delilleri bul: ${nc} / ${clues.length}` : routeIdx(zone) >= ROUTE.length - 2 ? 'Çete kampına gir' : 'İzi takip et: çete kampı';
  const gs = P.guns[P.w], k = [round(P.hp), P.w, gs.mag, gs.res, Object.keys(P.guns).length, P.rel > 0, mode, zone, goal, P.low, boss ? round(boss.hp) : -1, TCH.aimT].join(); if (k === hudK) return; hudK = k;
  $('hp').style.transform = `scaleX(${P.hp / 100})`; const GW = GUN[P.w]; $('gname').textContent = GW.n; $('ammo').innerHTML = `${gs.mag} <small>/ ${gs.res === Infinity ? '∞' : gs.res}</small>`; $('ammo').className = gs.mag <= 0 ? 'out' : gs.mag <= GW.mag * .25 ? 'low' : '';
  $('guns').innerHTML = Object.keys(GUN).map(id => `<span class="${id === P.w ? 'on' : ''} ${P.guns[id] ? '' : 'no'}">${mode === 'kb' ? GUN[id].key + ' ' : ''}${GUN[id].n}</span>`).join('');
  $('wave').innerHTML = `${zone >= 0 ? roomName(zone) : ''}<small>${goal}</small>`; $('bLow').classList.toggle('on', P.low); $('bAim').classList.toggle('on', TCH.aimT);
  $('boss').hidden = !boss; if (boss) $('bossHp').style.transform = `scaleX(${max(0, boss.hp / boss.max)})`;
}

/* ---------- Ekranlar ---------- */
const CTL = {
  kb: [['W A S D', 'Hareket'], ['Fare', 'Bak; sol tuş ateş, sağ tuş nişan'], ['Boşluk', 'Zıpla; konteyner, sandık ya da alçak duvara dönükken tırman'], ['X ya da Option', 'Atıl, kısa süre hasar almazsın'], ['C', 'Eğil ya da kalk'], ['E', 'Yakın vuruş; fark edilmeden tek darbe'], ['Shift', 'Koş'], ['R', 'Şarjör değiştir'], ['1 2 3 4, tekerlek, Q', 'Silah değiştir'], ['F', 'Tam ekran'], ['Esc', 'Duraklat']],
  tc: [['Sol baş parmak', 'Hareket'], ['Sağda kaydır', 'Bak'], ['Ateş', 'Basılı tut; kaydırınca nişan da kayar'], ['Nişan', 'Yakınlaştır ya da bırak'], ['Çubuğu sonuna it', 'Koş'], ['Silah', 'Sıradaki silah'], ['Zıpla', 'Zıpla ya da önündeki konteynere, sandığa tırman'], ['Atıl, Eğil, Vur, Doldur', 'Diğer hareketler']],
  gp: [['Sol analog', 'Hareket'], ['Sağ analog', 'Bak'], ['RT, LT', 'Ateş ve nişan'], ['A', 'Zıpla ya da tırman'], ['B', 'Atıl'], ['Sol analoğa bas', 'Eğil ya da kalk'], ['X', 'Yakın vuruş'], ['RB', 'Şarjör değiştir'], ['Y, LB', 'Silah değiştir'], ['Çubuğu sonuna it', 'Koş'], ['Start', 'Duraklat'], ['Menüde', 'Yön tuşu ya da sol analog gezer, A seçer, B geri döner']] };
function tab(k) { for (const b of $('tabs').children) b.setAttribute('aria-pressed', b.dataset.k === k); $('ctl').innerHTML = CTL[k].map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join(''); }
$('tabs').addEventListener('click', e => e.target.dataset.k && tab(e.target.dataset.k));
function show(id) { for (const s of ['start', 'pause']) $(s).hidden = s !== id; $('hud').hidden = !!id; $('touch').hidden = !!id || mode !== 'tc'; document.body.classList.toggle('tc', mode === 'tc'); $('again').hidden = state === 'won'; if (id && mode === 'gp') setTimeout(focusFirst, 30); }
function pause() { if (state !== 'play') return; state = 'pause'; MS.d = MS.aim = false; TCH.fire = false; $('ptitle').textContent = 'Duraklatıldı'; $('pbody').innerHTML = done ? '<p>Sözleşme tamam. Dilediğin kadar gez; bitirmek için iniş noktasındaki gemine dön.</p>' : ''; $('res').textContent = 'Devam et'; show('pause'); if (document.pointerLockElement) document.exitPointerLock(); }
function screen(k) { const acc = stat.shots ? round(stat.hits / stat.shots * 100) : 0, mm = floor(stat.t / 60), ss = String(floor(stat.t % 60)).padStart(2, '0'); $('ptitle').textContent = k === 'won' ? 'Sözleşme tamam' : 'Avcı düştü';
  $('pbody').innerHTML = `<dl><dt>Bölge</dt><dd>${roomName(zone)}</dd><dt>Süre</dt><dd>${mm}:${ss}</dd><dt>Delil</dt><dd>${clues.filter(c => c.got).length} / ${clues.length}</dd><dt>İsabet</dt><dd>%${acc}, kafadan ${stat.heads}</dd><dt>Alt edilen</dt><dd>${stat.kills}, sessizce ${stat.quiet}</dd><dt>Düşüş</dt><dd>${stat.deaths + (k === 'won' ? 0 : 1)}</dd></dl>`; $('res').textContent = k === 'won' ? 'Yeniden oyna' : 'Son işaretten devam et'; show('pause'); $('pause').scrollTop = 0; }
function go() { audio(); state = 'play'; newGame(); show(''); say(roomName(roomId(P.x, P.y)), 2); lockIt(); }
function resume() { audio(); if (state === 'pause') { state = 'play'; show(''); } else if (state === 'won') return go(); else { state = 'play'; respawn(); show(''); } lockIt(); }
$('play').addEventListener('pointerdown', e => { if (e.pointerType === 'touch') setMode('tc'); }); $('res').addEventListener('pointerdown', e => { if (e.pointerType === 'touch') setMode('tc'); });
$('play').addEventListener('click', () => go()); $('res').addEventListener('click', resume); $('again').addEventListener('click', () => go()); $('pau').addEventListener('click', e => { e.currentTarget.blur(); pause(); });
$('snd').addEventListener('click', e => { mute = !mute; e.currentTarget.textContent = mute ? 'Ses kapalı' : 'Ses açık'; e.currentTarget.blur(); if (master) master.gain.value = mute ? 0 : .5; });
// tam ekran: Safari için webkit önekli yol da denenir; izin yoksa tarayıcıda açma yolu gösterilir
const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
async function toggleFull() { const d = document.documentElement, rq = d.requestFullscreen || d.webkitRequestFullscreen, ex = document.exitFullscreen || document.webkitExitFullscreen;
  try { if (fsEl()) await ex.call(document); else { if (!rq) throw 0; await rq.call(d, { navigationUI: 'hide' }); } } catch (e) { $('fsnote').hidden = $('fsnote2').hidden = false; if (state === 'play') pause(); } }
const fsLab = () => { const t = fsEl() ? 'Tam ekrandan çık' : 'Tam ekran'; for (const id of ['full', 'full0']) $(id).textContent = t; $('fsb').textContent = fsEl() ? 'Küçült' : 'Tam ekran'; resize(); };
for (const ev of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(ev, () => { fsLab(); if (fsEl() && state === 'play') lockIt(); });
for (const id of ['full', 'full0', 'fsb']) $(id).addEventListener('click', e => { e.stopPropagation(); toggleFull(); });
for (const k of ['sens', 'aggro', 'cover', 'shake']) { const K2 = k[0].toUpperCase() + k.slice(1), i = $('s' + K2), f = () => { $('v' + K2).textContent = '%' + tune[k]; }; i.value = tune[k]; f(); i.addEventListener('input', () => { tune[k] = +i.value; f(); try { localStorage.setItem('lc3-tune', JSON.stringify(tune)); } catch (e) {} }); }
{ const b = $('sGfx'), L = ['Düşük', 'Orta', 'Yüksek'], f = () => b.textContent = 'Grafik: ' + L[gfx]; f(); b.addEventListener('click', () => { gfx = (gfx + 1) % 3; tune.gfx = gfx; quality = 1; setupPost(); f(); try { localStorage.setItem('lc3-tune', JSON.stringify(tune)); } catch (e) {} }); }
$('sInv').checked = !!tune.invert; $('sInv').addEventListener('change', e => { tune.invert = e.target.checked ? 1 : 0; try { localStorage.setItem('lc3-tune', JSON.stringify(tune)); } catch (x) {} });

/* ---------- Oyun kolu: kendiliğinden tanıma ve menüde gezinme ---------- */
// Tarayıcı kolu çoğu zaman ilk tuşa basılınca gösterir; bu yüzden hem olay dinlenir hem her karede yoklanır.
let gpSeen = false, gpWas = '', navHold = 0; const navPrev = {};
function gpNote(t) { const n = $('gpnote'); n.textContent = t; n.classList.add('on'); clearTimeout(n.tm); n.tm = setTimeout(() => n.classList.remove('on'), 2400); }
function gpFound() { if (gpSeen) return; gpSeen = true; setMode('gp'); gpNote('Oyun kolu bağlandı'); if (state !== 'play') focusFirst(); }
addEventListener('gamepadconnected', gpFound);
addEventListener('gamepaddisconnected', () => { let any = false; try { any = [...navigator.getGamepads()].some(q => q && q.connected); } catch (e) {} if (!any) { gpSeen = false; gpNote('Oyun kolu ayrıldı'); if (mode === 'gp') setMode('kb'); if (state === 'play') pause(); } });
const navItems = () => { const scr = ['start', 'pause'].map($).find(x => !x.hidden); return scr ? [...scr.querySelectorAll('button,input,a')].filter(x => !x.closest('[hidden]') && x.getClientRects().length) : []; };
function focusFirst() { const it = navItems(); if (!it.length || it.includes(document.activeElement)) return; const p = it.find(x => x.classList.contains('go')) || it[0]; p.focus(); p.scrollIntoView({ block: 'nearest' }); }
function navMove(dx, dy) { const it = navItems(), cur = document.activeElement; if (!it.includes(cur)) return focusFirst();
  if (dx && cur.type === 'range') { const st = +cur.step || 1; cur.value = clamp(+cur.value + dx * st, +cur.min, +cur.max); cur.dispatchEvent(new Event('input', { bubbles: true })); return; }
  const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2; let best = null, bs = 1e9;
  for (const x of it) { if (x === cur) continue; const b = x.getBoundingClientRect(), vx = b.left + b.width / 2 - ax, vy = b.top + b.height / 2 - ay, along = vx * dx + vy * dy, side = abs(dx ? vy : vx); if (along <= 4) continue; const sc = dy ? round(along / 12) * 1e4 + side : along + side * 2.5; if (sc < bs) { bs = sc; best = x; } }
  if (!best && dy) { const i = it.indexOf(cur); best = it[(i + dy + it.length) % it.length]; } if (best) { best.focus(); best.scrollIntoView({ block: 'nearest' }); SFX.warn(); } }
function menuPad(dt) { let p = null; try { for (const q of navigator.getGamepads()) if (q && q.connected) { p = q; break; } } catch (e) {} if (!p) return;
  const b = i => !!(p.buttons[i] && p.buttons[i].value > .5); if (!gpSeen && p.buttons.some(x => x.pressed)) gpFound();
  const ui = state !== 'play'; if (ui !== (gpWas === 'ui')) { for (let i = 0; i < p.buttons.length; i++) { navPrev[i] = b(i); pads[i] = b(i); } gpWas = ui ? 'ui' : 'play'; return; } // geçişte basılı tuş iki kez sayılmaz
  if (!ui) return;
  const e = i => { const v = b(i), r = v && !navPrev[i]; navPrev[i] = v; return r; }, A = e(0), B = e(1), St = e(9);
  const ax = p.axes[0] || 0, ay = p.axes[1] || 0, dx = (b(15) ? 1 : 0) - (b(14) ? 1 : 0) || (abs(ax) > .55 ? Math.sign(ax) : 0), dy = (b(13) ? 1 : 0) - (b(12) ? 1 : 0) || (abs(ay) > .55 ? Math.sign(ay) : 0);
  if ((A || B || St || dx || dy) && mode !== 'gp') setMode('gp');
  if (dx || dy) { if (navHold <= 0) { navMove(dx, dy); navHold = navHold < 0 ? .11 : .34; } else if ((navHold -= dt) <= 0) navHold = -1e-6; } else navHold = 0;
  const cur = document.activeElement;
  if (A) { if (navItems().includes(cur)) cur.click(); else focusFirst(); }
  if (St) { if (!$('start').hidden) { if (!$('play').disabled) go(); } else resume(); }
  if (B && !$('pause').hidden && state === 'pause') resume();
}
let last = 0, manual = false, slow = 0;
function frame(t) { requestAnimationFrame(frame); if (manual) return; const raw = (t - last) / 1000 || 0, dt = min(.033, raw); last = t;
  if (state === 'play' && raw > 0) { slow = raw > .024 ? slow + raw : max(0, slow - raw * .5); if (slow > 2) { slow = 0; if (gfx >= 2) { gfx = 1; setupPost(); } else if (quality > .6) { quality *= .85; resize(); } } }
  menuPad(min(.05, raw)); if (state !== 'pause') update(dt); sync(dt); render(); if (!$('hud').hidden) hud(); }
// açılış: adımlar arasında tarayıcıya nefes aldırılır, Başla düğmesi ilerlemeyi gösterir; üretilen geometri önbellekten gelir
const breathe = () => new Promise(r => { let d = 0; const f = () => { if (!d) { d = 1; r(); } }; requestAnimationFrame(() => setTimeout(f, 0)); setTimeout(f, 60); });
async function boot() { const pl = $('play'), prog = f => { pl.textContent = 'Yükleniyor %' + Math.round(f * 100); }; pl.disabled = true; prog(.02); resize(); await breathe();
  await gcOpen(); prog(.1); await breathe(); resetMap(); buildLand(); prog(.35); await breathe(); buildProtos(); kmats(); prog(.42); await breathe();
  const ts = ['hunter', 'runner', 'gunner', 'bomber', 'boss']; for (let i = 0; i < ts.length; i++) { TPL[ts[i]] ||= buildTpl(ts[i]); prog(.42 + .4 * (i + 1) / ts.length); await breathe(); }
  gcTidy(); newGame(); setupPost(); prog(.88); await breathe();
  state = 'menu'; yaw = -PI * .3; pitch = -.12; P.x = start.x + 3; P.y = start.y - 5; $('msg').style.opacity = 0; tab(matchMedia('(pointer:coarse)').matches ? 'tc' : 'kb'); try { if ([...navigator.getGamepads()].some(q => q && q.connected)) gpFound(); } catch (e) {} addEventListener('resize', resize);
  try { if (R.compileAsync) { R.setRenderTarget(composer ? composer.readBuffer : null); await Promise.race([R.compileAsync(scene, cam), new Promise(r => setTimeout(r, 4000))]); } } catch (e) {} R.setRenderTarget(null); sync(0); render(); prog(1); pl.disabled = false; pl.textContent = 'Başla'; requestAnimationFrame(frame); }
const LCH = { CFG, R, tune, step(n, dt = 1 / 60, draw = true) { manual = true; for (let i = 0; i < n; i++) { if (state !== 'pause') update(dt); sync(dt); } if (draw) { render(); hud(); } }, get s() { return { P, foes, shots, bombs, cells, items, state, zone, clues, checks, doorCells, stat, K, MS, press, TCH, cam, yaw, pitch }; }, set yaw(v) { yaw = v; }, set pitch(v) { pitch = v; }, go, setMode, menuPad, navMove, navItems, respawn, wake, gate, give, wield, objective, hurtFoe, hurtPlayer, resume, pause };
boot().then(() => { window.LC = LCH; });
