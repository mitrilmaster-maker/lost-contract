/* ---------- Görüntü: ışık haritası, aynalı ıslak zemin, sis, son işleme ---------- */
// Neon ışıkların hepsi (70'ten fazla) açılışta bir ışık haritasına işlenir: her noktada gelen renk ve baskın yön saklanır.
// Bütün malzemeler bu haritayı okur; böylece ışık sayısı kare hızını etkilemez. Yalnız namlu ve patlama ışıkları canlıdır.
const cv = $('c');
const R = new THREE.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance' });
R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.NoToneMapping; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap; R.shadowMap.autoUpdate = false; R.info.autoReset = false;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, 4, 260); scene.add(cam);
const ABYSS = new THREE.Color(.30, .035, .018), CEIL = new THREE.Color(.012, .008, .011), ABY2 = new THREE.Color(.16, .05, 0), CLEAR = new THREE.Color(.24, .03, .016);
const moon = new THREE.DirectionalLight('#8fb4ff', .95); moon.castShadow = true; moon.shadow.mapSize.set(2048, 2048); Object.assign(moon.shadow.camera, { left: -21, right: 21, top: 21, bottom: -21, near: 1, far: 70 }); moon.shadow.bias = -.0006; moon.shadow.normalBias = .04; moon.shadow.radius = 2.5; scene.add(moon, moon.target);
const MOON = V(-.5, .8, -.12).normalize();
scene.add(new THREE.HemisphereLight('#6f8cb0', '#5a2418', .22));
// canlı ışık havuzu: namlu, isabet ve patlamalar sırayla kullanır
const lamps = [...Array(5)].map(() => { const l = new THREE.PointLight('#fff', 0, 11, 1.7); scene.add(l); return { l, t: 0, T: 1, i: 0 }; });
function blink(x, y, z, col, i, T) { let b = lamps[1]; for (let k = 1; k < 5; k++) if (lamps[k].l.intensity < b.l.intensity) b = lamps[k]; b.l.position.set(x, y, z); b.l.color.set(col); b.i = i; b.t = b.T = T; b.l.intensity = i; }

const LM = { x0: -8, z0: -8, w: 94, h: 82, s: .2, L: [] }; LM.nx = round(LM.w / LM.s); LM.nz = round(LM.h / LM.s); LM.H = new Float32Array(LM.nx * LM.nz);
const lamp = (x, y, z, col, i, r = 9) => { const c = new THREE.Color(col); LM.L.push([x, y, z, c.r * i, c.g * i, c.b * i, r]); };
const hAt = (x, z) => { const i = floor((x - LM.x0) / LM.s), j = floor((z - LM.z0) / LM.s); return i < 0 || j < 0 || i >= LM.nx || j >= LM.nz ? 0 : LM.H[j * LM.nx + i]; };
const U = { uLA: { value: null }, uLB: { value: null }, uOrg: { value: new THREE.Vector4(LM.x0, LM.z0, 1 / LM.w, 1 / LM.h) }, uNoise: { value: null }, uRefl: { value: null }, uRefM: { value: new THREE.Matrix4() }, uReflK: { value: 1 }, uTime: { value: 0 }, uAlarm: { value: 0 }, uAby: { value: ABYSS }, uAb2: { value: ABY2 }, uRain: { value: 0 } };
function bakeLights() {
  for (const t of [U.uLA, U.uLB]) if (t.value) t.value.dispose();
  const { nx, nz, s, x0, z0, H } = LM, n = nx * nz, C = new Float32Array(n * 4), D = new Float32Array(n * 3), half = THREE.DataUtils.toHalfFloat;
  for (const [lx, ly, lz, r, g, b, rad] of LM.L) {
    const lum = r * .3 + g * .5 + b * .2 + (r + g + b) * .1, i0 = max(0, floor((lx - rad - x0) / s)), i1 = min(nx - 1, ceil((lx + rad - x0) / s)), j0 = max(0, floor((lz - rad - z0) / s)), j1 = min(nz - 1, ceil((lz + rad - z0) / s));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * nx + i, px = x0 + (i + .5) * s, pz = z0 + (j + .5) * s, py = min(H[k], ly - .05) + .15, dx = lx - px, dy = ly - py, dz = lz - pz, d2 = dx * dx + dy * dy + dz * dz, d = sqrt(d2); if (d > rad) continue;
      let vis = 1; const dh = hypot(dx, dz), st = max(1, ceil(dh / .35)); // siperler neon ışığını keser
      for (let q = 1; q < st; q++) { const t = q / st, hh = hAt(px + dx * t, pz + dz * t), y = py + dy * t; if (hh > y) { vis -= .3 * min(1, (hh - y) * 4); if (vis <= .08) { vis = .08; break; } } }
      const f = 1 - (d / rad) ** 4, a = f * f / (d2 + 1.2) * vis, w = a * lum; C[k * 4] += r * a; C[k * 4 + 1] += g * a; C[k * 4 + 2] += b * a; C[k * 4 + 3] += w * ly; D[k * 3] += dx / d * w; D[k * 3 + 1] += dy / d * w; D[k * 3 + 2] += dz / d * w;
    }
  }
  const A = new Uint16Array(n * 4), B = new Uint16Array(n * 4), DR = [...Array(12)].map((_, i) => [cos(i * PI / 6), sin(i * PI / 6)]);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, px = x0 + (i + .5) * s, pz = z0 + (j + .5) * s, h = H[k]; let oc = 0; for (const [a, b] of DR) { let m = 0; for (const d of [.25, .6, 1.1, 1.8]) m = max(m, (hAt(px + a * d, pz + b * d) - h) / (d + .25)); oc += min(1, m * .8); }
    const ao = 1 - oc / 12 * .85, w = max(1e-6, C[k * 4] * .3 + C[k * 4 + 1] * .5 + C[k * 4 + 2] * .2 + (C[k * 4] + C[k * 4 + 1] + C[k * 4 + 2]) * .1);
    for (let c = 0; c < 3; c++) { A[k * 4 + c] = half(C[k * 4 + c]); B[k * 4 + c] = half(D[k * 3 + c] / w); } A[k * 4 + 3] = half(C[k * 4 + 3] / w); B[k * 4 + 3] = half(ao);
  }
  const tex = d => { const t = new THREE.DataTexture(d, nx, nz, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
  U.uLA.value = tex(A); U.uLB.value = tex(B); U.uNoise.value = TEX.noise;
}
// bütün malzemelere eklenen ortak gölgelendirici parçaları
const G_VARY = 'varying vec3 vWP;\n', G_PARS = G_VARY + 'uniform sampler2D uLA, uLB, uNoise, uRefl; uniform vec4 uOrg; uniform mat4 uRefM; uniform float uReflK, uTime, uAlarm; uniform vec3 uAby, uAb2; uniform float uRain;\n';
const G_ABYSS = `{ float dp = max(0., -vWP.y - .4), f = 1. - exp(-dp * .062); vec3 fc = uAby * (1. + .55 * sin(vWP.x * .06 + 1.) * cos(vWP.z * .05)) + uAb2 * smoothstep(-6., -34., vWP.y) * (.5 + .5 * sin(vWP.x * .11 + vWP.z * .07)); gl_FragColor.rgb = clamp(mix(gl_FragColor.rgb, fc, f), 0., 60.); }\n`;
const wpV = '#include <project_vertex>\n{ vec4 q = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nq = instanceMatrix * q;\n#endif\nvWP = (modelMatrix * q).xyz; }';
function patchStd(sh) {
  Object.assign(sh.uniforms, U); const fl = this.userData.floor; sh.vertexShader = G_VARY + sh.vertexShader.replace('#include <project_vertex>', wpV);
  let f = G_PARS + (fl ? 'float pud = 0.;\n' : '') + sh.fragmentShader;
  if (fl) f = f.replace('#include <clearcoat_normal_fragment_begin>', `{ float pn = texture2D(uNoise, vWP.xz * .031).r * .62 + texture2D(uNoise, vWP.zx * .117 + .37).r * .38; pud = smoothstep(.47 - .045 * uRain, .60 - .045 * uRain, pn); roughnessFactor = mix(roughnessFactor * .82, .05, pud); normal = normalize(mix(normal, nonPerturbedNormal, pud * .94)); diffuseColor.rgb *= 1. - .5 * pud; if (uRain > 0.) for (int k = 0; k < 2; k++) { vec2 q = vWP.xz * (1.7 + float(k) * .9) + float(k) * 7.3, c = floor(q), o = fract(sin(vec2(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3)))) * 43758.5453); float t = fract(uTime * .85 + o.x * 7.); vec2 d = fract(q) - .3 - o * .4; float l = length(d), w = sin((l - t * .42) * 62.) * smoothstep(.07, 0., abs(l - t * .42)) * (1. - t) * uRain; normal = normalize(normal + (viewMatrix * vec4(d.x / (l + .01), 0., d.y / (l + .01), 0.)).xyz * w * (.12 + .3 * pud)); } }\n#include <clearcoat_normal_fragment_begin>`);
  f = f.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  ` + (fl ? 'reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(.05));' : '') + `
  { vec3 nw = inverseTransformDirection(normal, viewMatrix); vec2 luv = (vWP.xz + nw.xz * .42 - uOrg.xy) * uOrg.zw; vec4 la = texture2D(uLA, luv), lb = texture2D(uLB, luv);
    float hh = la.a, k1 = hh / 3.2, k2 = (vWP.y - hh) / 3.2; vec3 E = la.rgb * min(2.6, (1. + k1 * k1) / (1. + k2 * k2)) * step(-3., vWP.y) * mix(lb.a, 1., clamp(vWP.y * .6, 0., .8)); E += vec3(1.1, .05, .03) * uAlarm * (.35 + .65 * max(0., dot(nw, vec3(-.5, .4, .7))));
    vec3 dw = lb.xyz; dw.y = mix(dw.y, (hh - vWP.y) * .3, clamp(vWP.y * .3, 0., .8)); float foc = clamp(length(lb.xyz), 0., 1.); IncidentLight dl; dl.color = E * foc * 2.6; dl.direction = normalize((viewMatrix * vec4(normalize(dw + vec3(0., 1e-3, 0.)), 0.)).xyz); dl.visible = true;
    RE_Direct(dl, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
    reflectedLight.indirectDiffuse += E * (1.15 - .75 * foc) * BRDF_Lambert(material.diffuseContribution) * 2.2; reflectedLight.indirectSpecular *= mix(.35, 1., lb.a); reflectedLight.indirectDiffuse *= lb.a; }`);
  f = f.replace('#include <opaque_fragment>', (fl ? `{ vec4 rp = uRefM * vec4(vWP, 1.); vec3 nw = inverseTransformDirection(normal, viewMatrix); vec2 ruv = rp.xy / rp.w + nw.xz * .035; float lod = mix(4.2, .7, pud); vec3 rf = textureLod(uRefl, ruv, lod).rgb; if (pud < .5) rf = rf * .5 + .25 * (textureLod(uRefl, ruv + vec2(0., .02), lod).rgb + textureLod(uRefl, ruv - vec2(0., .02), lod).rgb); outgoingLight += min(rf, vec3(7.)) * mix(.085, .5, pud) * uReflK; }\n` : '') + '#include <opaque_fragment>\n' + G_ABYSS);
  if (fl) f = f.replace('vec3 totalSpecular = ', 'reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(mix(.22, .9, pud)));\n\tvec3 totalSpecular = ');
  sh.fragmentShader = f;
}
function patchBasic(sh) { Object.assign(sh.uniforms, U); sh.vertexShader = G_VARY + sh.vertexShader.replace('#include <project_vertex>', wpV); sh.fragmentShader = G_PARS + sh.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n' + (this.blending === THREE.AdditiveBlending ? '' : G_ABYSS)); }
THREE.MeshStandardMaterial.prototype.onBeforeCompile = patchStd; THREE.MeshStandardMaterial.prototype.customProgramCacheKey = function () { return 'lci-s' + (this.userData.floor ? 'f' : ''); };
THREE.MeshBasicMaterial.prototype.onBeforeCompile = patchBasic; THREE.MeshBasicMaterial.prototype.customProgramCacheKey = function () { return 'lci-b' + (this.blending === THREE.AdditiveBlending ? 'a' : ''); };

// metal yansımaları için küçük bir neon oda
function buildEnv() {
  const pm = new THREE.PMREMGenerator(R), s = new THREE.Scene(), add = (c, i, w, h, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color(c).multiplyScalar(i) } }, vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 c;void main(){gl_FragColor=vec4(c,1.);}' })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  s.background = new THREE.Color(.035, .03, .042); add('#ff3018', 5, 9, 1.2, -6, 1.5, 7); add('#20d8ff', 6, 1.2, 6, 8, 3, -5); add('#ffd0a0', 7, 3, 3, 1, 9, 2); add('#ff5a20', 3, 12, 2, 5, -2, 8); add('#a8d0ff', 4, 5, 1, -8, 5, -4); add('#ff2050', 4, .8, 5, -9, 2, 2);
  scene.environment = pm.fromScene(s, .02, .1, 60).texture; scene.environmentIntensity = .6; pm.dispose();
}

/* ---- zemin aynası: sahne y=0 düzlemine göre bir kez de tersten çizilir ---- */
const MIR_ = { rt: null, cam: new THREE.PerspectiveCamera(), hide: [], on: true, n: V(0, 1, 0) };
function renderMirror() {
  const c = MIR_.cam; if (!MIR_.rt) return; const p = cam.position, d = cam.getWorldDirection(V()), up = V(0, 1, 0).applyQuaternion(cam.quaternion);
  c.position.set(p.x, -p.y, p.z); c.up.set(up.x, -up.y, up.z); c.lookAt(p.x + d.x, -(p.y + d.y), p.z + d.z); c.projectionMatrix.copy(cam.projectionMatrix); c.updateMatrixWorld();
  U.uRefM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
  // yakın düzlemi zemine yasla: zeminin altındakiler aynaya girmesin
  const pl = new THREE.Plane().setFromNormalAndCoplanarPoint(MIR_.n, V(0, .015, 0)).applyMatrix4(c.matrixWorldInverse), P4 = c.projectionMatrix, cp = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), q = new THREE.Vector4((Math.sign(cp.x) + P4.elements[8]) / P4.elements[0], (Math.sign(cp.y) + P4.elements[9]) / P4.elements[5], -1, (1 + P4.elements[10]) / P4.elements[14]);
  cp.multiplyScalar(2 / cp.dot(q)); P4.elements[2] = cp.x; P4.elements[6] = cp.y; P4.elements[10] = cp.z + 1; P4.elements[14] = cp.w;
  const vis = MIR_.hide.map(o => o.visible); MIR_.hide.forEach(o => o.visible = false); R.setClearColor(CEIL, 1); R.setRenderTarget(MIR_.rt); R.clear(); R.render(scene, c); R.setRenderTarget(null); MIR_.hide.forEach((o, i) => o.visible = vis[i]);
}

/* ---- son işleme: parlama, kenarlarda netlik kaybı, renk ayarı, mercek kusurları ---- */
const FINAL = { uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, uA: { value: 1 }, uHurt: { value: 0 }, uKick: { value: 0 }, uPx: { value: new THREE.Vector2() } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uT, uA, uHurt, uKick; uniform vec2 uPx;
  float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  vec3 aces(vec3 c){ c = mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777) * c; c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .4329510) + .238081); return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602) * c, 0., 1.); }
  void main(){ vec2 q = vUv - .5; float r2 = dot(q * vec2(min(uA, 1.6) * .7, 1.), q * vec2(min(uA, 1.6) * .7, 1.)), bl = smoothstep(.27, .56, abs(q.y)) * 4.5; vec2 ca = q * r2 * (.006 + uKick * .02); vec3 c;
    c.r = texture2D(tDiffuse, vUv + ca).r; c.g = texture2D(tDiffuse, vUv).g; c.b = texture2D(tDiffuse, vUv - ca).b;
    if (bl > .05) { vec3 s = c; for (int i = 0; i < 10; i++) { float a = float(i) * 2.4, l = sqrt((float(i) + .5) / 10.); s += min(texture2D(tDiffuse, vUv + vec2(cos(a), sin(a)) * l * bl * uPx).rgb, vec3(6.)); } c = s / 11.; }
    c *= 1.22 * (1. - r2 * 1.05); c = aces(c); c = pow(c, vec3(1. / 2.2)); float l = dot(c, vec3(.3, .55, .15));
    c = mix(vec3(l), c, 1.12); c += vec3(-.012, .006, .02) * (1. - smoothstep(0., .35, l)); c = mix(c, c * c * (3. - 2. * c), .32);
    c = mix(c, vec3(.75, .03, .02), clamp(uHurt * smoothstep(.06, .42, r2), 0., .75)); c += (h(vUv * 917. + fract(uT)) - .5) * .028; gl_FragColor = vec4(c, 1.); }` };
let gfx = store.get('lci-gfx', coarse ? 1 : 2), quality = 1, composer = null, bloom = null, fin = null;
function setupPost() {
  if (composer) composer.dispose(); if (MIR_.rt) { MIR_.rt.dispose(); MIR_.rt = null; }
  composer = new EffectComposer(R, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: gfx ? 4 : 0 })); const rp = new RenderPass(scene, cam); rp.clearColor = CLEAR; rp.clearAlpha = 1; composer.addPass(rp);
  bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .5, .62, 1.05); composer.addPass(bloom); fin = new ShaderPass(FINAL); composer.addPass(fin);
  if (gfx) { MIR_.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); U.uRefl.value = MIR_.rt.texture; } else U.uRefl.value = null; U.uReflK.value = gfx ? 1 : 0; resize();
}
function resize() {
  const W = innerWidth, H = innerHeight, d = clamp(min(devicePixelRatio || 1, [1, 1.5, 2][gfx]) * quality, .5, 2); R.setPixelRatio(d); R.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); composer.setPixelRatio(d); composer.setSize(W, H);
  fin.uniforms.uA.value = W / H; fin.uniforms.uPx.value.set(1 / W, 1 / H); if (MIR_.rt) { const k = gfx > 1 ? .5 : .36; MIR_.rt.setSize(max(8, round(W * d * k)), max(8, round(H * d * k))); }
}
function render() { R.info.reset(); R.shadowMap.needsUpdate = true; if (MIR_.rt) renderMirror(); composer.render(); }
