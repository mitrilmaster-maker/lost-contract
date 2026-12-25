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
