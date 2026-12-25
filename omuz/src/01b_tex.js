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

const TEX = {};
function buildTextures() {
  const S = 512;
  // kum: rüzgâr dalgaları, çakıl, koyu lekeler
  { const n = tileNoise(S, 1, 6, 4), m = tileNoise(S, 2, 4, 2), g = tileNoise(S, 3, 2, 64, .6), h = new Float32Array(S * S), A = hexRGB('#c4835a'), B = hexRGB('#dba57a'), C = hexRGB('#8a5a44'), t = [0, 0, 0];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x, rip = sin((x + n[i] * 60) / S * PI * 2 * 18) * .5 + .5, peb = g[i] > .76 ? (g[i] - .76) * 2 : 0; h[i] = rip * .25 + n[i] * .6 + peb; }
    TEX.sand = colorTex(S, (x, y, o) => { const i = y * S + x; mix3(A, B, clamp(n[i] * 1.6 - .3 + h[i] * .3, 0, 1), o); if (m[i] > .6) mix3(o, C, (m[i] - .6) * .7, o); if (g[i] > .78) mix3(o, C, (g[i] - .78) * 2.5, o); const k = .9 + random() * .12; o[0] *= k; o[1] *= k; o[2] *= k; });
    TEX.sandN = normalTex(h, S, 1.6); TEX.sandR = grayTex(n, S, v => .88 + v * .1); }
  // kaya: düzensiz kalınlıkta kumtaşı katmanları, dikey akıntı izleri (çöl verniği), ince kırık çizgileri
  { const n = tileNoise(S, 4, 6, 4, .55), d = tileNoise(S, 5, 5, 4, .55), st = tileNoise(S, 14, 4, 2, .5, 8), c = tileNoise(S, 15, 4, 8, .5), h = new Float32Array(S * S), lay = new Float32Array(S * S), r = seeded(77);
    const pal = ['#a9643f', '#c4805a', '#b8714c', '#d49a70', '#9a5638', '#c98b62', '#b06a46', '#dcae86'].map(hexRGB), Ln = 23, shade = Array.from({ length: Ln }, () => floor(r() * pal.length)), D = hexRGB('#4e2a1f'), t = [0, 0, 0];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x, L = (y / S + (n[i] - .5) * .09) * Ln, f = L - floor(L), cr = 1 - abs(c[i] * 2 - 1);
      lay[i] = L; h[i] = d[i] * .55 + (f < .12 ? -.25 + f * 2 : 0) + (cr > .94 ? -(cr - .94) * 8 : 0) + n[i] * .2; }
    TEX.rock = colorTex(S, (x, y, o) => { const i = y * S + x, L = lay[i], k0 = ((floor(L) % Ln) + Ln) % Ln, f = L - floor(L), A = pal[shade[k0]], B = pal[shade[(k0 + 1) % Ln]];
      mix3(A, B, f > .85 ? (f - .85) / .15 : 0, o); const v = .82 + d[i] * .3; o[0] *= v; o[1] *= v; o[2] *= v; const sk = clamp((st[i] - .62) * 2.2, 0, .3); mix3(o, D, sk, o); if (h[i] < .12) mix3(o, D, clamp((.12 - h[i]) * 2, 0, .5), o); const k = .93 + random() * .09; o[0] *= k; o[1] *= k; o[2] *= k; });
    TEX.rockN = normalTex(h, S, 2.4); TEX.rockR = grayTex(d, S, v => .8 + v * .18); }
  // boyalı oluklu metal: konteyner (renk ayrı, burada boya/pas/çizik maskesi)
  { const n = tileNoise(S, 6, 5, 4), r = tileNoise(S, 7, 5, 8, .6), h = new Float32Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x, u = (x / S * 12) % 1, rib = u < .18 ? u / .18 : u < .5 ? 1 : u < .68 ? 1 - (u - .5) / .18 : 0; h[i] = rib + (r[i] > .64 ? (r[i] - .64) * .8 : 0); }
    TEX.corrN = normalTex(h, S, 5);
    TEX.paint = col => { const P = hexRGB(col), R = hexRGB('#6b3420'), R2 = hexRGB('#a5532c'), W = hexRGB('#d8cfc2'), t = [0, 0, 0]; return colorTex(S, (x, y, o) => { const i = y * S + x, rust = clamp((r[i] - .6) * 5 + (y / S > .9 ? (y / S - .9) * 6 : 0), 0, 1); o[0] = P[0]; o[1] = P[1]; o[2] = P[2]; const k = .85 + n[i] * .25; o[0] *= k; o[1] *= k; o[2] *= k; if (n[i] > .78) mix3(o, W, .25, o); if (rust > 0) mix3(o, mix3(R, R2, n[i], t), rust, o); }); };
    TEX.paintR = grayTex(r, S, v => v > .6 ? .85 : .45 + v * .2); }
  // ahşap tahta: sandıklar
  { const n = tileNoise(S, 8, 5, 4), h = new Float32Array(S * S), A = hexRGB('#8a5b36'), B = hexRGB('#b98a58'), G = hexRGB('#4a2e1c');
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x, pl = (y / S * 5) % 1, gap = pl < .03 ? -1 : 0; h[i] = sin(x / S * 80 + n[i] * 12) * .1 + gap; }
    TEX.wood = colorTex(S, (x, y, o) => { const i = y * S + x, pl = floor(y / S * 5), gr = sin(x / S * 80 + n[i] * 12 + pl * 3) * .5 + .5; mix3(A, B, gr * .6 + ((pl * 37) % 7) / 14, o); if (h[i] < -.5) mix3(o, G, .9, o); });
    TEX.woodN = normalTex(h, S, 2); }
  // beton: lekeler, gözenek
  { const n = tileNoise(S, 9, 6, 4), p = tileNoise(S, 10, 2, 128, .5), A = hexRGB('#9c958c'), B = hexRGB('#c2bbb0'), D = hexRGB('#6d675f'), h = new Float32Array(S * S);
    for (let i = 0; i < S * S; i++) h[i] = n[i] * .3 - (p[i] > .75 ? .4 : 0);
    TEX.conc = colorTex(S, (x, y, o) => { const i = y * S + x; mix3(A, B, n[i], o); if (p[i] > .75) mix3(o, D, .6, o); if (n[i] < .3) mix3(o, D, (.3 - n[i]) * 2, o); });
    TEX.concN = normalTex(h, S, 1.4); }
  // kumaş ve deri için ince doku
  { const S2 = 256, n = tileNoise(S2, 11, 3, 32, .6), h = new Float32Array(S2 * S2); for (let y = 0; y < S2; y++) for (let x = 0; x < S2; x++) h[y * S2 + x] = (sin(x * PI / 2) * sin(y * PI / 2)) * .15 + n[y * S2 + x] * .6;
    TEX.cloth = normalTex(h, S2, 1.2); TEX.cloth.repeat.set(6, 6); const l = tileNoise(S2, 12, 4, 8); TEX.leather = normalTex(l, S2, 2); TEX.leather.repeat.set(3, 3); }
  // duman ve parlama için yumuşak lekeler
  { const c = texCanvas(128), q = c.getContext('2d'), g = q.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, '#ffffffcc'); g.addColorStop(.5, '#ffffff55'); g.addColorStop(1, '#ffffff00'); q.fillStyle = g; q.fillRect(0, 0, 128, 128);
    const n = tileNoise(128, 13, 4, 4); const im = q.getImageData(0, 0, 128, 128); for (let i = 0; i < 128 * 128; i++) im.data[i * 4 + 3] *= .5 + n[i]; q.putImageData(im, 0, 0); TEX.puff = new THREE.CanvasTexture(c); TEX.puff.colorSpace = THREE.SRGBColorSpace; }
  { const c = texCanvas(128), q = c.getContext('2d'); q.translate(64, 64); for (let i = 0; i < 6; i++) { q.rotate(PI / 3); const g = q.createLinearGradient(0, 0, 60, 0); g.addColorStop(0, '#fff6d8'); g.addColorStop(1, '#ffb05000'); q.fillStyle = g; q.beginPath(); q.moveTo(0, -9); q.lineTo(62, 0); q.lineTo(0, 9); q.fill(); }
    const g = q.createRadialGradient(0, 0, 0, 0, 0, 30); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#ffc07000'); q.fillStyle = g; q.fillRect(-64, -64, 128, 128); TEX.flash = new THREE.CanvasTexture(c); TEX.flash.colorSpace = THREE.SRGBColorSpace; }
}
