#!/bin/sh
# 3D 화면 번들을 만들고, base.html에 패치를 차례로 적용해 index.html을 만든다.
set -e
cd "$(dirname "$0")/.."
(cd arcade3d && npm ci --silent && npm run build --silent)
cp build/base.html index.html
python3 build/wire.py
