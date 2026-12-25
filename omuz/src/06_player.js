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
