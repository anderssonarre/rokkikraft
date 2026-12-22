#!/bin/sh
# Bygger js/vendor/three-r187.min.js. Behövs bara när three.js byts till en ny version (spelet i övrigt har inget byggsteg).
#   sh tools/three/bygg.sh
set -e
V=0.187.0; R=$(cd "$(dirname "$0")/../.." && pwd); D=$(mktemp -d); trap 'rm -rf "$D"' EXIT
cp "$R/tools/three/ingang.js" "$R/tools/three/anpassa.mjs" "$D/"; cd "$D"; npm init -y > /dev/null; npm i --silent three@$V esbuild@0.25
node anpassa.mjs
# Object.assign: vanliga egenskaper i stället för esbuilds getters (snabbare uppslag i ritloopen)
npx esbuild ingang.js --bundle --minify --format=iife --global-name=THREE --target=es2020 --legal-comments=none \
  --banner:js="/** @license three.js r187 (MIT) Copyright 2010-2026 Three.js Authors, med GLTFLoader – byggd av tools/three/bygg.sh */" \
  --footer:js="THREE=Object.assign({},THREE);" --outfile="$R/js/vendor/three-r187.min.js"
cp node_modules/three/LICENSE "$R/js/vendor/three.LICENSE.txt"
