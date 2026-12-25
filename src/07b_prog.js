/* ---------- Gelişim: kredi, silahlar, mermi, geliştirme ve kayıt ---------- */
const FRESH = () => ({ v: 1, lv: 'terminal', cp: 0, open: ['terminal', 'carsi'], cr: 0, w: 'pistol', guns: ['pistol'], up: { pistol: 0, rifle: 0, shotgun: 0, rail: 0, hp: 0, bag: 0, dash: 0, nade: 0 }, am: { pistol: 12 }, rs: { pistol: 24 }, fin: false });
let SV = store.get('lci-save', null); const hasSave = () => !!store.get('lci-save', null); if (!SV || SV.v !== 1 || !LEVELS[SV.lv]) SV = FRESH();
const save = () => store.set('lci-save', SV);
const UPS = {
  pistol: { n: 'Tabanca', d: 'Hasar +%20, şarjör +%15, hızlı doldurma', c: [90, 200, 380] }, rifle: { n: 'Tüfek', d: 'Hasar +%20, şarjör +%15, hızlı doldurma', c: [140, 300, 540] }, shotgun: { n: 'Pompalı', d: 'Hasar +%20, şarjör +%15, hızlı doldurma', c: [140, 300, 540] }, rail: { n: 'Raylı', d: 'Hasar +%20, şarjör +%15, hızlı doldurma', c: [180, 360, 620] },
  hp: { n: 'Zırh', d: '+20 can', c: [100, 220, 400] }, bag: { n: 'Mühimmat çantası', d: 'Yedek mermi +%25', c: [80, 180, 320] }, dash: { n: 'Refleks', d: 'Daha sık atılma, daha hızlı koşu', c: [100, 220, 400] }, nade: { n: 'Bomba', d: 'Hasar +%25, alan +%10', c: [100, 220, 400] },
};
const gDmg = w => GUN[w].dmg * (1 + .2 * SV.up[w]), gMag = w => round(GUN[w].mag * (1 + .15 * SV.up[w])), gRes = w => round(GUN[w].res * (1 + .25 * SV.up.bag)), maxHp = () => CFG.hp + 20 * SV.up.hp, dashCd = () => CFG.dashCd * (1 - .13 * SV.up.dash);
const fillOf = w => (P.am[w] + P.rs[w]) / (gMag(w) + gRes(w)), lowAmmo = () => SV.guns.every(w => fillOf(w) < .3);
function keepAmmo() { SV.am = { ...P.am }; SV.rs = { ...P.rs }; }
// kayıt noktasından dönüş: o anki mermi, ama her silahta en az bir yedek şarjör
function restock() { for (const w of SV.guns) { P.am[w] = max(SV.am[w] ?? gMag(w), min(gMag(w), GUN[w].mag)); P.rs[w] = max(SV.rs[w] ?? 0, GUN[w].mag * (w === 'pistol' ? 2 : 1)); } }
function addAmmo(w, n) { const k = min(n, gRes(w) - P.rs[w]); P.rs[w] += max(0, k); return max(0, k); }
let crShow = 0, crPop = 0; function earn(n) { SV.cr += n; crPop = 1.4; $('cp').textContent = '+' + n; SFX.cash(); }
function giveGun(w) { if (!SV.guns.includes(w)) { SV.guns = Object.keys(GUN).filter(g => g === w || SV.guns.includes(g)); P.am[w] = gMag(w); P.rs[w] = GUN[w].mag; say(GUN[w].n, 'Yeni silah', 2.6); SFX.gun(); const k = SV.guns.indexOf(w); wield(w); tip('gun', mode === 'tc' ? 'Silah düğmesiyle silahların arasında geç' : mode === 'gp' ? 'Y ile silahların arasında geç' : `Silahlar 1, 2, 3, 4 tuşlarında; fare tekerleğiyle de geçersin`); } else addAmmo(w, GUN[w].mag); keepAmmo(); save(); }

/* ---- yerdeki eşyalar ---- */
let items = [];
function item(t, x, z, o = {}) {
  if (!free(x, z, .3)) { const i = navI(x, z); x = (i % NAV.nx + .5) * NAV.s; z = (floor(i / NAV.nx) + .5) * NAV.s; }
  const g = new THREE.Group(), gun = !!GUN[t], col = gun ? '#ffb040' : t === 'ammo' ? '#ffd070' : '#ffc860', m = new THREE.Group(); g.add(m);
  if (gun) { const q = (GUNT[t] ||= gunTpl(t)).g.clone(); q.visible = true; q.scale.setScalar(1.9); q.position.z = -.35; m.add(q); m.position.y = 1; const b = new THREE.Mesh(new THREE.CylinderGeometry(.34, .34, 5, 20, 1, true).translate(0, 2.5, 0), add1({ color: colr(col, .5), opacity: .32, side: THREE.DoubleSide })); g.add(b); }
  else if (t === 'ammo') { const M = new THREE.MeshStandardMaterial({ color: '#5a6a3a', roughness: .6, metalness: .3 }), L = new THREE.MeshBasicMaterial({ color: colr(col, 2.4) }); const a = new THREE.Mesh(RB1(.8, .42, .5, .05), M), b = new THREE.Mesh(new THREE.BoxGeometry(.82, .06, .52), L), c = new THREE.Mesh(new THREE.BoxGeometry(.3, .05, .1), L); a.position.y = .24; b.position.y = .33; c.position.y = .47; a.castShadow = true; m.add(a, b, c); m.rotation.y = x; }
  else { const a = new THREE.Mesh(new THREE.BoxGeometry(.16, .3, .22), new THREE.MeshBasicMaterial({ color: colr(col, 1.7) })); a.position.y = .5; m.add(a); }
  const r = gun ? .75 : t === 'ammo' ? .7 : .28, l = new THREE.Mesh(new THREE.RingGeometry(r, r + .06, 32).rotateX(-PI / 2), add1({ color: colr(col, 1.8) })); l.position.y = .05; g.add(l); g.position.set(x, 0, z); fx.add(g); items.push({ t, x, z, g, m, gun, life: t === 'mag' ? 30 : 1e9, off: 0, ...o });
}
function placeItems(from) { items = []; const [cx, cz] = LEVEL.cps[from]; let k = 0; for (const [t, x, z, seg, re] of LEVEL.items) { if (GUN[t]) { if (SV.guns.includes(t)) continue; if (seg < from) { item(t, cx + 1.4, cz - 1.6 + k++ * 1.4); continue; } } else if (seg < from) continue; item(t, x, z, { re }); }
  if (from >= LEVEL.gateCp) for (const e of Object.values(LEVEL.elites || {})) if (!SV.guns.includes(e.drop)) item(e.drop, cx + 1.4, cz - 1.6 + k++ * 1.4); }
function updItems(dt) {
  crPop = max(0, crPop - dt);
  for (const o of items) { o.life -= dt; if (o.off > 0) { o.off -= dt; o.g.visible = o.off <= 0; continue; } if (o.t !== 'ammo') o.m.rotation.y += dt * 1.8; if (o.t === 'mag' && o.life < 5) o.m.visible = floor(o.life * 6) % 2 === 0; const d = hypot(o.x - P.x, o.z - P.z);
    if (o.t === 'mag') { const w = SV.guns.slice().sort((a, b) => fillOf(a) - fillOf(b))[0]; if (d < 2.4 && P.rs[w] < gRes(w)) { o.x += (P.x - o.x) * dt * 7; o.z += (P.z - o.z) * dt * 7; o.g.position.x = o.x; o.g.position.z = o.z; if (d < .5) { const n = addAmmo(w, ceil(GUN[w].mag * (w === 'pistol' ? 1 : .6))); note(`+${n} ${GUN[w].n}`); SFX.pick(); o.life = 0; } } }
    else if (d < 1.15) { if (o.gun) { giveGun(o.t); o.life = 0; } else { let n = 0; for (const w of SV.guns) n += addAmmo(w, ceil(gRes(w) * .35)); if (n) { note('Mermi alındı'); SFX.gun(); ringFx(o.x, o.z, 1.2, '#ffd070', .3); if (o.re) { o.off = 14; o.g.visible = false; } else o.life = 0; } } } if (o.life <= 0) fx.remove(o.g); } items = items.filter(o => o.life > 0);
}
let noteT = 0; const note = t => { $('nt').textContent = t; noteT = 1.6; };

/* ---- silahçı ---- */
const nearStation = () => STATION.some(s => hypot(s.x - P.x, s.z - P.z) < 2) && !foes.some(e => e.awake && hypot(e.x - P.x, e.z - P.z) < 16);
function use() { if (state === 'play' && nearStation()) { openShop(); return true; } return false; }
function openShop() { state = 'shop'; MS.d = MS.r = false; TCH.mv = TCH.lk = null; P.vx = P.vz = 0; drawShop(); show('shop'); $('shx').focus({ preventScroll: true }); }
function closeShop() { state = 'play'; keepAmmo(); save(); show(''); }
function drawShop() {
  $('shc').textContent = SV.cr + ' kredi'; const L = $('shl'), had = document.activeElement && document.activeElement.dataset.k; L.textContent = '';
  const row = (k, n, d, lv, cost) => { const e = document.createElement('div'), t = document.createElement('div'), b = document.createElement('b'), s = document.createElement('span'), p = document.createElement('i'), q = document.createElement('button'); e.className = 'up'; b.textContent = n; s.textContent = d; t.append(b, s); if (lv !== null) { p.setAttribute('role', 'img'); p.setAttribute('aria-label', `Seviye ${lv} / 3`); for (let i = 0; i < 3; i++) { const u = document.createElement('u'); if (i < lv) u.className = 'on'; p.append(u); } } q.type = 'button'; q.dataset.k = k; q.textContent = cost === null ? 'Tam' : cost; if (cost !== null) q.setAttribute('aria-label', `${n}: ${cost} kredi`); q.disabled = cost === null || cost > SV.cr; q.addEventListener('click', () => buy(k)); e.append(t, p, q); L.append(e); };
  const full = SV.guns.every(w => P.rs[w] >= gRes(w) && P.am[w] >= gMag(w)) && P.hp >= maxHp(); row('ammo', 'Mermi ve sağlık', 'Bütün silahları ve canı doldurur', null, full ? null : 50);
  for (const k of [...SV.guns, 'hp', 'bag', 'dash', 'nade']) row(k, UPS[k].n, UPS[k].d, SV.up[k], UPS[k].c[SV.up[k]] ?? null); if (had) { const f = [...L.querySelectorAll('button')].find(q => q.dataset.k === had && !q.disabled); (f || $('shx')).focus({ preventScroll: true }); }
}
function buy(k) { const c = k === 'ammo' ? 50 : UPS[k].c[SV.up[k]]; if (c === undefined || c > SV.cr) { SFX.no(); return; } SV.cr -= c; if (k === 'ammo') { for (const w of SV.guns) { P.am[w] = gMag(w); P.rs[w] = gRes(w); } P.hp = maxHp(); } else { SV.up[k]++; if (k === 'hp') P.hp += 20; if (GUN[k]) P.am[k] = gMag(k); } SFX.gun(); keepAmmo(); save(); drawShop(); }
function endContract() { SV.fin = true; SV.cp = 0; keepAmmo(); save(); state = 'pause'; $('pt').textContent = 'Sözleşme tamam'; $('pb').textContent = `Baron ve Cam Göz teslim edildi. Alt edilen: ${stat.kills}   Kredi: ${SV.cr}   Süre: ${floor(stat.t / 60)}:${String(floor(stat.t % 60)).padStart(2, '0')}`; $('res').textContent = 'Çarşıda gez'; show('pause'); }
