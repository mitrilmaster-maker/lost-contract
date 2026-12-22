# Lost Contract

Tarayıcıda oynanan, omuz kameralı 3D ödül avcısı nişancı oyunu. Mac ve iPad tarayıcısında çalışır; klavye-fare, dokunmatik ve oyun kolu destekler.

## Oynamak

`index.html` dosyasını bir web sunucusundan açın (GitHub Pages ya da `npx http-server`). Sayfa `game.min.js` dosyasını yükler: oyun, three.js 0.187.0 ve kullanılan eklentiler tek küçültülmüş pakettedir (yaklaşık 210 KB sıkıştırılmış). Kanyon ve karakter geometrisi ilk açılışta üretilir, tarayıcının IndexedDB'sinde saklanır; sonraki açılışlar daha hızlıdır.

## Kaynak

Oyun kodu `src/` içindeki parçalardan oluşur. Parçaları sırayla birleştirince `game.js` olur:

```sh
cat src/0*.js > game.js
```

`game.min.js` paketini esbuild ile yeniden üretmek için `build.sh` dosyasına bakın (three@0.187.0 ve esbuild gerekir).

- `01_head.js`: ayarlar, silahlar, harita
- `01b_tex.js`: açılışta çizilen dokular
- `02_scene.js`: ışık, gökyüzü, kanyon, siperler
- `03_chars.js`: iskeletli karakterler: avcı ve renkli uzaylı düşmanlar (uzaklık alanından üretilen gövdeler)
- `03b_anim.js`: yürüme, nişan, doldurma, saldırı ve ölüm animasyonları
- `04_sim.js`, `05_ai.js`, `06_player.js`, `07_loop.js`: oyun akışı, düşman yapay zekâsı, oyuncu, döngü ve menüler
