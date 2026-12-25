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
