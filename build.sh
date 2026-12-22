#!/bin/bash
# site/ yerel deneme, pub/ Claude sayfası (CDN), repo/ GitHub Pages (tek paket)
set -e; cd /home/user/lc3d
cat src/0*.js > site/game.js && node --check site/game.js
CDN=https://cdn.jsdelivr.net/npm/three@0.187.0
mkdir -p pub && cp site/game.js pub/game.js
python3 - <<PY
s=open('site/index.html').read()
s=s.replace('"three": "./lib/three.module.js", "three/addons/": "./lib/addons/"','"three": "$CDN/build/three.module.js", "three/addons/": "$CDN/examples/jsm/"')
s=s.replace('href="./lib/three.','href="$CDN/build/three.').replace('href="./lib/addons/','href="$CDN/examples/jsm/')
open('pub/index.html','w').write(s)
PY
# GitHub: three ve eklentiler oyunla birlikte tek küçültülmüş dosyada
./bld/node_modules/.bin/esbuild site/game.js --bundle --minify --format=esm --target=es2020 --outfile=/home/user/lc-repo/game.min.js --log-level=warning --alias:three=./bld/node_modules/three --alias:three/addons=./bld/node_modules/three/examples/jsm
python3 - <<'PY'
import re
s=open('/home/user/lc3d/site/index.html').read(); r=open('/home/user/lc-repo/index.html').read()
head_icons=r[r.index('<link rel="apple-touch-icon"'):r.index('<meta name="claude:search"')]
s=re.sub(r'<!--pre-->.*?<!--/pre-->\n','',s,flags=re.S)
s=re.sub(r'<script type="importmap">.*?</script>\n','',s,flags=re.S)
s=s.replace('<script type="module" src="game.js"></script>','<script type="module" src="game.min.js?v=__V__"></script>')
s=s.replace('<meta name="claude:search"',head_icons+'<meta name="claude:search"',1)
s=s.replace('<link rel="preconnect"','<link rel="modulepreload" href="game.min.js?v=__V__">\n<link rel="preconnect"',1)
import hashlib; v=hashlib.md5(open('/home/user/lc-repo/game.min.js','rb').read()).hexdigest()[:8]
s=s.replace('__V__',v)
open('/home/user/lc-repo/index.html','w').write(s)
PY
cp site/game.js /home/user/lc-repo/game.js; rm -rf /home/user/lc-repo/src; cp -r src /home/user/lc-repo/src; cp build.sh /home/user/lc-repo/build.sh
ls -la /home/user/lc-repo/game.min.js pub/
