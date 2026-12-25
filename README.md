# Lost Contract

Tarayıcıda oynanan izometrik siberpunk nişancı. Ödül avcısı tek tabanca ve az mermiyle başlar, neon şehri bölge bölge geçer, aranan hedefleri avlar, silah bulur ve kredisiyle silahlarını ve kendini güçlendirir. Mac ve iPad tarayıcısında çalışır; klavye-fare, dokunmatik ve oyun kolu destekler.

Bölgeler: Terminal 7 (Kapı Bekçisi) ve Aşağı Çarşı (Cam Göz, Baron). Eski omuz kameralı sürüm `omuz/` altında durur.

## Oynamak

`index.html` dosyasını bir web sunucusundan açın (GitHub Pages ya da `npx http-server`). Oyun, three.js 0.187.0 ve eklentiler `game.min.js` içinde tek pakettir. Dokular, modeller ve sesler açılışta kodla üretilir. İlerleme tarayıcıda saklanır.

## Kaynak

`src/` parçaları `build.sh` ile birleşir; sayfanın aslı `sayfa.html`.

- `01_core.js`: denge değerleri, ses, geometri önbelleği
- `02_tex.js`: yöntemsel dokular
- `03_render.js`: ışık haritası, ıslak zemin yansıması, son işleme
- `04_level.js`: yapı parçaları, Terminal 7, yol bulma
- `04b_city.js`: Aşağı Çarşı ve bölge tanımları (`LEVELS`)
- `05_chars.js`, `06_anim.js`: karakterler ve animasyon
- `07_sim.js`: çatışma, düşman yapay zekâsı, bölge akışı
- `07b_prog.js`: kredi, geliştirmeler, eşyalar, kayıt
- `08_loop.js`: kamera, giriş, arayüz, döngü
