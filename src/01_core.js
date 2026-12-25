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
