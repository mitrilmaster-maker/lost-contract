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
