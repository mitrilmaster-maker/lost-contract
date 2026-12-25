/* ---------- Yöntemsel dokular: dış dosya yok, hepsi açılışta çiziliyor ---------- */
// Döşenebilir (kenarları birleşen) değer gürültüsü: her katman kendi periyodunda sarılır
function tileNoise(S, seed, oct = 5, base = 4, gain = .5, ax = 1) { // ax: yatayda kaç kat sık (dikey çizgiler için)
  const out = new Float32Array(S * S), r = seeded(seed * 7919 + 13); let amp = 1, tot = 0;
  for (let o = 0; o < oct; o++) { const P = base << o, PX = P * ax, g = new Float32Array(P * PX); for (let i = 0; i < g.length; i++) g[i] = r();
    for (let y = 0; y < S; y++) { const fy = y / S * P, y0 = floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty), y1 = (y0 + 1) % P;
      for (let x = 0; x < S; x++) { const fx = x / S * PX, x0 = floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx), x1 = (x0 + 1) % PX;
        const a = g[y0 * PX + x0], b = g[y0 * PX + x1], c = g[y1 * PX + x0], d = g[y1 * PX + x1]; out[y * S + x] += amp * (a + (b - a) * sx + (c - a + (a - b - c + d) * sx) * sy); } }
    tot += amp; amp *= gain; }
  for (let i = 0; i < out.length; i++) out[i] /= tot; return out;
}
const texCanvas = S => { const c = document.createElement('canvas'); c.width = c.height = S; return c; };
function toTex(c, srgb, rep = 1) { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; }
// yükseklikten normal haritası (Sobel)
function normalTex(h, S, k = 2) { const c = texCanvas(S), q = c.getContext('2d'), im = q.createImageData(S, S), d = im.data, H = (x, y) => h[((y + S) % S) * S + (x + S) % S];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const dx = (H(x + 1, y) - H(x - 1, y)) * k * S / 256, dy = (H(x, y + 1) - H(x, y - 1)) * k * S / 256, l = Math.hypot(dx, dy, 1), i = (y * S + x) * 4;
    d[i] = (-dx / l * .5 + .5) * 255; d[i + 1] = (dy / l * .5 + .5) * 255; d[i + 2] = (1 / l * .5 + .5) * 255; d[i + 3] = 255; }
  q.putImageData(im, 0, 0); return toTex(c, false); }
function grayTex(h, S, f) { const c = texCanvas(S), q = c.getContext('2d'), im = q.createImageData(S, S), d = im.data; for (let i = 0; i < S * S; i++) { const v = clamp(f(h[i], i), 0, 1) * 255; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; } q.putImageData(im, 0, 0); return toTex(c, false); }
function colorTex(S, f) { const c = texCanvas(S), q = c.getContext('2d'), im = q.createImageData(S, S), d = im.data, o = [0, 0, 0]; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { f(x, y, o); const i = (y * S + x) * 4; d[i] = clamp(o[0], 0, 255); d[i + 1] = clamp(o[1], 0, 255); d[i + 2] = clamp(o[2], 0, 255); d[i + 3] = 255; } q.putImageData(im, 0, 0); return toTex(c, true); }
const hexRGB = h => { const c = new THREE.Color(h); return [c.r * 255, c.g * 255, c.b * 255]; };
const mix3 = (a, b, t, o) => { o[0] = a[0] + (b[0] - a[0]) * t; o[1] = a[1] + (b[1] - a[1]) * t; o[2] = a[2] + (b[2] - a[2]) * t; return o; };

/* ---------- 3B değer gürültüsü ---------- */
const h3 = (x, y, z) => { const s = sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - floor(s); };
function n3(x, y, z) { const X = floor(x), Y = floor(y), Z = floor(z), u = x - X, v = y - Y, w = z - Z, f = t => t * t * (3 - 2 * t), a = f(u), b = f(v), c = f(w), L = (p, q, t) => p + (q - p) * t;
  return L(L(L(h3(X, Y, Z), h3(X + 1, Y, Z), a), L(h3(X, Y + 1, Z), h3(X + 1, Y + 1, Z), a), b), L(L(h3(X, Y, Z + 1), h3(X + 1, Y, Z + 1), a), L(h3(X, Y + 1, Z + 1), h3(X + 1, Y + 1, Z + 1), a), b), c) * 2 - 1; }
const fbm3 = (x, y, z) => n3(x, y, z) * .55 + n3(x * 2.1, y * 2.1, z * 2.1) * .3 + n3(x * 4.3, y * 4.3, z * 4.3) * .15;


const TEX = {};
// ortak kir haritaları: her yüzey dokusu bunlardan beslenir
function buildTextures() {
  const S = 512, big = tileNoise(S, 1, 6, 3), fine = tileNoise(S, 2, 4, 32, .6), streak = tileNoise(S, 3, 4, 2, .5, 16), H = () => new Float32Array(S * S);
  TEX.noise = grayTex(tileNoise(S, 4, 6, 4, .55), S, v => (v - .5) * 1.7 + .5);
  // sac paneller: ek yerleri, perçinler, çizikler, pas akıntısı (2 metrede bir tekrar eder)
  { const h = H(), wear = H(), r = seeded(8), cuts = [[0, 0, 256, 512], [256, 0, 256, 170], [256, 170, 256, 342]];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x; let e = 99; for (const [a, b, w, k] of cuts) if (x >= a && x < a + w && y >= b && y < b + k) e = min(x - a, a + w - 1 - x, y - b, b + k - 1 - y);
        let riv = 0; const gx = ((x + 14) % 128) - 28, gy = ((y + 14) % 85) - 28; if (e > 8 && e < 24 && gx * gx + gy * gy < 18) riv = .5; h[i] = (e < 4 ? 0 : e < 8 ? (e - 4) / 4 : 1) + riv + fine[i] * .08; wear[i] = clamp((9 - e) / 9, 0, 1); }
    for (let k = 0; k < 90; k++) { let x = r() * S, y = r() * S; const a = r() * 6.3, l = 10 + r() * 60; for (let t = 0; t < l; t++) { const i = (floor(y + S) % S) * S + (floor(x + S) % S); h[i] -= .12; wear[i] += .35; x += cos(a); y += sin(a); } }
    const rust = [92, 50, 30]; TEX.panel = colorTex(S, (x, y, o) => { const i = y * S + x, g = 168 + (big[i] - .5) * 90 - clamp((streak[i] - .56) * 170, 0, 42) - (h[i] < .5 ? 90 : 0) + wear[i] * 34; o[0] = o[1] = o[2] = g; const q = clamp((big[i] * .6 + fine[i] * .55 - .66) * 5, 0, .8); mix3(o, rust, q, o); });
    TEX.panelN = normalTex(h, S, 1.7); TEX.panelR = grayTex(big, S, (v, i) => .34 + v * .55 - wear[i] * .2 + fine[i] * .1); }
  // koyu taş karo: terminal zemini
  { const h = H(), id = H(); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x, row = floor(y / 128), xx = x, e = min(xx % 128, 127 - xx % 128, y % 128, 127 - y % 128); id[i] = h3(floor(xx / 128), row, 3); h[i] = (e < 2 ? 0 : e < 5 ? (e - 2) / 3 : 1) + fine[i] * .13 + id[i] * .12; }
    TEX.tile = colorTex(S, (x, y, o) => { const i = y * S + x, g = 122 + (id[i] - .5) * 34 + (big[i] - .5) * 80 + (fine[i] - .5) * 40 - (h[i] < .5 ? 74 : 0); o[0] = g * .97; o[1] = g; o[2] = g * 1.05; });
    TEX.tileN = normalTex(h, S, 1.5); TEX.tileR = grayTex(big, S, (v, i) => .3 + v * .5 + (h[i] < .5 ? .3 : 0)); }
  // baklava desenli çelik levha: rıhtım ve köprü
  { const h = H(); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x, u = x % 64 - 32, v = y % 64 - 32, k = (floor(x / 64) + floor(y / 64)) % 2, a = k ? u + v : u - v, b = k ? u - v : u + v, e = min(x % 256, 255 - x % 256, y % 512, 511 - y % 512); h[i] = (abs(a) < 6 && abs(b) < 30 ? .7 : 0) + (e < 3 ? -.9 : 0) + fine[i] * .1; }
    TEX.plate = colorTex(S, (x, y, o) => { const i = y * S + x, g = 128 + (big[i] - .5) * 100 + (h[i] > .5 ? 34 : 0) - (h[i] < -.5 ? 80 : 0); o[0] = o[1] = o[2] = g; mix3(o, [96, 54, 34], clamp((big[i] - .54) * 4.5, 0, .75), o); });
    TEX.plateN = normalTex(h, S, 1.6); TEX.plateR = grayTex(big, S, (v, i) => .36 + v * .5 - (h[i] > .5 ? .14 : 0)); }
  // yamalı ve çatlak asfalt: şehir sokakları
  { const h = H(), pt = H(); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x, e = min(x, 511 - x, y, 511 - y), p = x > 90 && x < 300 && y > 140 && y < 250 || x > 360 && x < 470 && y > 300 && y < 480; pt[i] = p ? 1 : 0; h[i] = fine[i] * .8 + big[i] * .3 + (p ? .12 : 0) - (e < 2 ? .5 : 0); }
    const r = seeded(91); for (let k = 0; k < 9; k++) { let x = r() * S, y = r() * S, a = r() * 6.3; for (let t = 0; t < 190; t++) { const i = (floor(y + S) % S) * S + (floor(x + S) % S); h[i] -= .6; h[(i + 1) % (S * S)] -= .3; a += (r() - .5) * .7; x += cos(a); y += sin(a); } }
    TEX.street = colorTex(S, (x, y, o) => { const i = y * S + x, g = 86 + (big[i] - .5) * 62 + (fine[i] - .5) * 66 - pt[i] * 22 - (h[i] < .1 ? 40 : 0); o[0] = g * .96; o[1] = g; o[2] = g * 1.08; }); TEX.streetN = normalTex(h, S, 1.3); TEX.streetR = grayTex(big, S, (v, i) => .42 + v * .5 - pt[i] * .1); }
  // uçurumdaki kuleler: ışıklı pencereler
  { const c = texCanvas(S), q = c.getContext('2d'), r = seeded(44); q.fillStyle = '#000'; q.fillRect(0, 0, S, S); for (let y = 0; y < 32; y++) { const lit = r() < .3 ? .6 : .13; for (let x = 0; x < 32; x++) if (r() < lit) { q.fillStyle = pick(['#ff9a4a', '#ffb870', '#ff5a3a', '#ff5a3a', '#5ad8e8', '#ffd9a8']); q.globalAlpha = .25 + r() * .75; q.fillRect(x * 16 + 3, y * 16 + 4, 10, 7); } } TEX.win = toTex(c, true); }
  // kumaş ve deri için ince doku
  { const S2 = 256, n = tileNoise(S2, 11, 3, 32, .6), h = new Float32Array(S2 * S2); for (let y = 0; y < S2; y++) for (let x = 0; x < S2; x++) h[y * S2 + x] = (sin(x * PI / 2) * sin(y * PI / 2)) * .15 + n[y * S2 + x] * .6;
    TEX.cloth = normalTex(h, S2, 1.2); TEX.cloth.repeat.set(6, 6); const l = tileNoise(S2, 12, 4, 8); TEX.leather = normalTex(l, S2, 2); TEX.leather.repeat.set(3, 3); }
  // duman ve parlama için yumuşak lekeler
  { const c = texCanvas(128), q = c.getContext('2d'), g = q.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, '#ffffffcc'); g.addColorStop(.5, '#ffffff55'); g.addColorStop(1, '#ffffff00'); q.fillStyle = g; q.fillRect(0, 0, 128, 128);
    const n = tileNoise(128, 13, 4, 4); const im = q.getImageData(0, 0, 128, 128); for (let i = 0; i < 128 * 128; i++) im.data[i * 4 + 3] *= .5 + n[i]; q.putImageData(im, 0, 0); TEX.puff = new THREE.CanvasTexture(c); TEX.puff.colorSpace = THREE.SRGBColorSpace; }
  { const c = texCanvas(128), q = c.getContext('2d'); q.translate(64, 64); for (let i = 0; i < 6; i++) { q.rotate(PI / 3); const g = q.createLinearGradient(0, 0, 60, 0); g.addColorStop(0, '#fff6d8'); g.addColorStop(1, '#ffb05000'); q.fillStyle = g; q.beginPath(); q.moveTo(0, -9); q.lineTo(62, 0); q.lineTo(0, 9); q.fill(); }
    const g = q.createRadialGradient(0, 0, 0, 0, 0, 30); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#ffc07000'); q.fillStyle = g; q.fillRect(-64, -64, 128, 128); TEX.flash = new THREE.CanvasTexture(c); TEX.flash.colorSpace = THREE.SRGBColorSpace; }
}
