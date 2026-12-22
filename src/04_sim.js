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
