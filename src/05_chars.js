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
