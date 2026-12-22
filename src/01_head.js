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
