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
