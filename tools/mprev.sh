#!/bin/bash
# モデルの みほんシート:  tools/mprev.sh <id> <out.png> [base]
#   4まい: ①ひるの そと（こまかい メッシュ） ②ななめ うえから ③ぎゃっこう（あらい メッシュ・ちいさく 3つ） ④へやの なか
id=$1; out=$2; base=${3:-../assets/}
T=$(mktemp -d)
D=$(dirname "$0")
node $D/mshot.js $T/1.png "base=$base&ids=$id&lod=hi&az=50&el=45&kx=-0.3&ky=0.4" 760 560 &
node $D/mshot.js $T/2.png "base=$base&ids=$id&lod=hi&az=-60&el=55&kx=1.1&ky=-1.2&gnd=4&ga=8a8a86&gb=9a9892&gc=6d6d6a&cloud=0.1" 760 560 &
wait
node $D/mshot.js $T/3.png "base=$base&ids=$id,$id,$id&lod=lo&az=195&el=18&kx=-0.5&ky=0.9&sun=4&pad=2.6&flip=1" 760 560 &
node $D/mshot.js $T/4.png "base=$base&ids=$id&lod=hi&gnd=2&back=4&ga=b98a5c&gb=a67848&gc=7a5230&ba=d9cfc0&bb=efe8dc&az=125&el=35&kx=0.5&ky=-0.5&ap=0.5&soft=5&sun=2.2" 760 560 &
wait
python3 $D/sheet.py "$out" 2 $T/1.png $T/2.png $T/3.png $T/4.png
rm -rf $T
