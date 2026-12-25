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
