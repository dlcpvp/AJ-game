#!/usr/bin/env node
/* 把 2021 年原版的图片与字体打包成 data URI，写入 src/assets.js。
 * 这样 index.html 可以直接双击打开（file://），并且能对原版像素做读取与重绘。
 * 用法：node tools/pack-assets.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const b64 = (p) => fs.readFileSync(path.join(root, p)).toString('base64');

const img = {
  player: 'image/player.png',
  mob1: 'image/mob1.png',
  mob2a: 'image/mob2.1.png',
  mob2b: 'image/mob2.2.png',
  bullet: 'image/bullet.png',
  bullet2: 'image/bullet2.png',
  boss: 'image/boss.png',
  bgpic: 'image/backgroundPic.jpg',
};
for (let i = 1; i <= 8; i++) img['title' + i] = `image/background${i}.png`;

const font = {
  arcade: 'font/arcadeclassic.ttf',
  clock: 'font/LockClock.ttf',
};

const out = { img: {}, font: {} };
for (const k in img) {
  const mime = img[k].endsWith('.jpg') ? 'image/jpeg' : 'image/png';
  out.img[k] = `data:${mime};base64,${b64(img[k])}`;
}
for (const k in font) out.font[k] = `data:font/ttf;base64,${b64(font[k])}`;

const js =
  '/* 自动生成：node tools/pack-assets.js —— 请勿手改。内容为 2021 年原版素材。 */\n' +
  'window.TS = window.TS || {};\n' +
  'TS.ASSETS = ' + JSON.stringify(out) + ';\n';
fs.writeFileSync(path.join(root, 'src/assets.js'), js);
console.log('src/assets.js', (js.length / 1024).toFixed(1) + ' KB');
