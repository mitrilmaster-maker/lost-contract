#!/bin/bash
# src/ parçaları birleşip game.js olur; game.min.js oyun + three.js + eklentilerin tek paketidir; index.html sayfa.html'den üretilir.
# Bir kez: npm install --no-save three@0.187.0 esbuild
set -e; cd "$(dirname "$0")"; export LC_ALL=C
cat src/0*.js > game.js; node --check game.js
./node_modules/.bin/esbuild game.js --bundle --minify --format=esm --target=es2020 --outfile=game.min.js --log-level=warning
python3 - <<'PY'
import re, hashlib
s = open('sayfa.html').read(); v = hashlib.md5(open('game.min.js', 'rb').read()).hexdigest()[:8]
icons = '''<link rel="apple-touch-icon" href="icons/icon-180.png">
<link rel="apple-touch-icon" sizes="167x167" href="icons/icon-167.png">
<link rel="apple-touch-icon" sizes="152x152" href="icons/icon-152.png">
<link rel="icon" type="image/png" sizes="192x192" href="icons/icon-192.png">
<link rel="manifest" href="manifest.webmanifest">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Lost Contract">
<meta name="apple-mobile-web-app-status-bar-style" content="black">
<meta name="theme-color" content="#0d0809">
<link rel="modulepreload" href="game.min.js?v=%s">
''' % v
s = re.sub(r'<script type="importmap">.*?</script>\n', '', s, flags=re.S)
s = s.replace('<script type="module" src="game.js">', '<script type="module" src="game.min.js?v=%s">' % v).replace('<meta name="claude:search"', icons + '<meta name="claude:search"', 1)
open('index.html', 'w').write(s)
PY
