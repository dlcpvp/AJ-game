/* TRANSOCKS 重制版 —— 像素美术
 * 1. 把 2021 年原版图片还原成“原生像素”（原图是放大后导出的）
 * 2. 从原版标题画面里抠出手写的 TRANSOCK 字样、爱心、松树、洞顶
 * 3. 以原版的配色和造型语言补画新的角色、子弹、图标
 */
(function () {
  'use strict';
  const TS = window.TS, U = TS.U, mk = TS.mkCanvas, cx = TS.ctx2d;
  const Spr = (TS.Spr = { s: {}, title: {}, icons: {} });

  // ---------- 像素缓冲工具 ----------
  function buf(c) {
    const id = cx(c, true).getImageData(0, 0, c.width, c.height);
    return { w: c.width, h: c.height, id, d: new Uint32Array(id.data.buffer) };
  }
  function fromBuf(w, h, d) {
    const c = mk(w, h), x = cx(c, true), id = x.createImageData(w, h);
    new Uint32Array(id.data.buffer).set(d);
    x.putImageData(id, 0, 0);
    return c;
  }
  function packHex(hex, a) {
    const c = U.hexRgb(hex);
    return ((a === undefined ? 255 : a) << 24) | (c[2] << 16) | (c[1] << 8) | c[0];
  }
  function loadImg(src) {
    return new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error('image load failed'));
      i.src = src;
    });
  }
  // 原图每个“艺术像素”占 block×block 个真实像素，取每块中心点还原
  function native(img, block) {
    const full = mk(img.width, img.height);
    cx(full, true).drawImage(img, 0, 0);
    const s = buf(full);
    const w = Math.round(img.width / block), h = Math.round(img.height / block);
    const out = new Uint32Array(w * h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const sx = Math.min(img.width - 1, Math.floor(x * block + block / 2));
        const sy = Math.min(img.height - 1, Math.floor(y * block + block / 2));
        const p = s.d[sy * s.w + sx];
        out[y * w + x] = p >>> 24 < 128 ? 0 : (p | 0xff000000) >>> 0;
      }
    return fromBuf(w, h, out);
  }
  function ascii(rows, pal) {
    const h = rows.length, w = rows[0].length, out = new Uint32Array(w * h);
    const cache = {};
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const ch = rows[y][x];
        if (!ch || ch === '.' || ch === ' ') continue;
        if (cache[ch] === undefined) cache[ch] = pal[ch] ? packHex(pal[ch]) >>> 0 : 0;
        out[y * w + x] = cache[ch];
      }
    return fromBuf(w, h, out);
  }
  function recolor(c, map) {
    const b = buf(c), m = {};
    for (const k in map) m[packHex(k) >>> 0] = packHex(map[k]) >>> 0;
    const out = new Uint32Array(b.d.length);
    for (let i = 0; i < b.d.length; i++) {
      const p = b.d[i];
      out[i] = p >>> 24 ? (m[p] !== undefined ? m[p] : p) : 0;
    }
    return fromBuf(b.w, b.h, out);
  }
  function scale2x(c) {
    const b = buf(c), w = b.w, h = b.h, s = b.d, o = new Uint32Array(w * h * 4);
    const g = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : s[y * w + x]);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const P = g(x, y), A = g(x, y - 1), B = g(x + 1, y), C = g(x - 1, y), D = g(x, y + 1);
        let p1 = P, p2 = P, p3 = P, p4 = P;
        if (C === A && C !== D && A !== B) p1 = A;
        if (A === B && A !== C && B !== D) p2 = B;
        if (D === C && D !== B && C !== A) p3 = C;
        if (B === D && B !== A && D !== C) p4 = D;
        const i = y * 2 * w * 2 + x * 2;
        o[i] = p1; o[i + 1] = p2; o[i + w * 2] = p3; o[i + w * 2 + 1] = p4;
      }
    return fromBuf(w * 2, h * 2, o);
  }
  function scale3x(c) {
    const b = buf(c), w = b.w, h = b.h, s = b.d, W = w * 3, o = new Uint32Array(W * h * 3);
    const g = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : s[y * w + x]);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const A = g(x - 1, y - 1), B = g(x, y - 1), C = g(x + 1, y - 1);
        const D = g(x - 1, y), E = g(x, y), F = g(x + 1, y);
        const G = g(x - 1, y + 1), H = g(x, y + 1), I = g(x + 1, y + 1);
        const r = [E, E, E, E, E, E, E, E, E];
        if (D === B && D !== H && B !== F) r[0] = D;
        if ((D === B && D !== H && B !== F && E !== C) || (B === F && B !== D && F !== H && E !== A)) r[1] = B;
        if (B === F && B !== D && F !== H) r[2] = F;
        if ((H === D && H !== F && D !== B && E !== A) || (D === B && D !== H && B !== F && E !== G)) r[3] = D;
        if ((B === F && B !== D && F !== H && E !== I) || (F === H && F !== B && H !== D && E !== C)) r[5] = F;
        if (H === D && H !== F && D !== B) r[6] = D;
        if ((F === H && F !== B && H !== D && E !== G) || (H === D && H !== F && D !== B && E !== I)) r[7] = H;
        if (F === H && F !== B && H !== D) r[8] = F;
        for (let k = 0; k < 9; k++) o[(y * 3 + ((k / 3) | 0)) * W + x * 3 + (k % 3)] = r[k];
      }
    return fromBuf(W, h * 3, o);
  }
  function outline(c, hex, alpha) {
    const b = buf(c), w = b.w + 2, h = b.h + 2, o = new Uint32Array(w * h);
    const col = packHex(hex, alpha === undefined ? 255 : alpha) >>> 0;
    for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) o[(y + 1) * w + x + 1] = b.d[y * b.w + x];
    const src = o.slice();
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (src[i] >>> 24) continue;
        if ((x > 0 && src[i - 1] >>> 24) || (x < w - 1 && src[i + 1] >>> 24) || (y > 0 && src[i - w] >>> 24) || (y < h - 1 && src[i + w] >>> 24)) o[i] = col;
      }
    return fromBuf(w, h, o);
  }
  function mask(c, hex) {
    const b = buf(c), col = packHex(hex || '#ffffff') >>> 0, o = new Uint32Array(b.d.length);
    for (let i = 0; i < o.length; i++) if (b.d[i] >>> 24) o[i] = col;
    return fromBuf(b.w, b.h, o);
  }
  function flipX(c) {
    const o = mk(c.width, c.height), x = cx(o);
    x.translate(c.width, 0); x.scale(-1, 1); x.drawImage(c, 0, 0);
    return o;
  }
  function rotate(c, ang) {
    const b = buf(c), sz = Math.ceil(Math.hypot(b.w, b.h)) | 1, o = new Uint32Array(sz * sz);
    const cs = Math.cos(-ang), sn = Math.sin(-ang), hc = (sz - 1) / 2, hx = (b.w - 1) / 2, hy = (b.h - 1) / 2;
    for (let y = 0; y < sz; y++)
      for (let x = 0; x < sz; x++) {
        const dx = x - hc, dy = y - hc;
        const sx = Math.round(dx * cs - dy * sn + hx), sy = Math.round(dx * sn + dy * cs + hy);
        if (sx >= 0 && sy >= 0 && sx < b.w && sy < b.h) o[y * sz + x] = b.d[sy * b.w + sx];
      }
    return fromBuf(sz, sz, o);
  }
  function crop(c, x0, y0, w, h) {
    const o = mk(w, h);
    cx(o).drawImage(c, -x0, -y0);
    return o;
  }
  function pad(c, l, t, r, btm) {
    const o = mk(c.width + l + r, c.height + t + btm);
    cx(o).drawImage(c, l, t);
    return o;
  }
  function pixelList(c, step) {
    const b = buf(c), xs = [], ys = [], cols = [];
    step = step || 1;
    for (let y = 0; y < b.h; y += step)
      for (let x = 0; x < b.w; x += step) {
        const p = b.d[y * b.w + x];
        if (p >>> 24 < 128) continue;
        xs.push(x); ys.push(y);
        cols.push('rgb(' + (p & 255) + ',' + ((p >> 8) & 255) + ',' + ((p >> 16) & 255) + ')');
      }
    return { xs, ys, cols, n: xs.length };
  }

  const OUT = '#16101f';
  // 注册一个精灵：自动描边、生成受击闪白版本、记录像素列表（死亡时碎成自己的像素）
  function reg(name, base, opt) {
    opt = opt || {};
    const c = opt.noOutline ? base : outline(base, opt.outline || OUT, opt.outlineAlpha);
    const s = { name, c, w: c.width, h: c.height, fl: mask(c, '#ffffff'), px: pixelList(c, opt.pxStep || (c.width > 40 ? 2 : 1)), base };
    if (opt.tint) s.tintC = mask(c, opt.tint);
    Spr.s[name] = s;
    return s;
  }
  Spr.tools = { ascii, recolor, scale2x, scale3x, outline, mask, flipX, rotate, crop, pad, native, buf, fromBuf, reg };

  Spr.draw = function (ctx, s, x, y, flash) {
    ctx.drawImage(flash ? s.fl : s.c, Math.round(x - s.w / 2), Math.round(y - s.h / 2));
  };

  // ---------- 敌方子弹（程序生成的光球） ----------
  function orb(r, col, coreCol) {
    const sz = Math.ceil(r * 2) + 1, o = new Uint32Array(sz * sz), c0 = (sz - 1) / 2;
    const main = packHex(col) >>> 0, core = packHex(coreCol || '#ffffff') >>> 0, mid = packHex(U.mix(col, '#ffffff', 0.5)) >>> 0;
    for (let y = 0; y < sz; y++)
      for (let x = 0; x < sz; x++) {
        const d = Math.hypot(x - c0, y - c0);
        if (d <= r + 0.25) o[y * sz + x] = d <= r * 0.42 ? core : d <= r * 0.7 ? mid : main;
      }
    return fromBuf(sz, sz, o);
  }

  // ---------- 大红（Boss）机体：按原版 boss.png 的造型与配色程序重绘 ----------
  function bigRedBody(w, h, cracked) {
    const o = new Uint32Array(w * h), rad = 11;
    const rim = packHex('#d32f2f') >>> 0, body = packHex('#c62828') >>> 0, hi = packHex('#e5524c') >>> 0, lo = packHex('#9f1d1d') >>> 0, lo2 = packHex('#b32222') >>> 0;
    const inside = (x, y, inset) => {
      const r = rad - inset, x0 = inset, y0 = inset, x1 = w - 1 - inset, y1 = h - 1 - inset;
      if (x < x0 || y < y0 || x > x1 || y > y1) return false;
      const qx = x < x0 + r ? x0 + r : x > x1 - r ? x1 - r : x, qy = y < y0 + r ? y0 + r : y > y1 - r ? y1 - r : y;
      return Math.hypot(x - qx, y - qy) <= r + 0.3;
    };
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        if (!inside(x, y, 0)) continue;
        let c = rim;
        if (inside(x, y, 3)) {
          c = body;
          if (!inside(x, y - 3, 3)) c = hi; // 顶部高光
          else if (!inside(x, y + 4, 3)) c = lo; // 底部阴影
          else if (!inside(x, y + 8, 3) && (x + y) % 2 === 0) c = lo2; // 抖动过渡
        }
        o[y * w + x] = c;
      }
    if (cracked) {
      const dark = packHex('#5e0f0f') >>> 0, rnd = U.rng(77);
      for (let k = 0; k < 7; k++) {
        let x = Math.floor(rnd() * (w - 30)) + 15, y = rnd() < 0.5 ? 3 : h - 4, dy = y < h / 2 ? 1 : -1;
        const len = 6 + Math.floor(rnd() * 12);
        for (let i = 0; i < len; i++) {
          if (inside(x, y, 1)) o[y * w + x] = dark;
          y += dy; if (rnd() < 0.6) x += rnd() < 0.5 ? -1 : 1;
        }
      }
    }
    return fromBuf(w, h, o);
  }

  // ---------- 从 2021 标题画面里提取元素 ----------
  function extractTitle(frames) {
    const f1 = buf(frames[0]), f5 = buf(frames[4]);
    const rgb = (p) => [p & 255, (p >> 8) & 255, (p >> 16) & 255];
    const near = (p, q, tol) => {
      const a = rgb(p), b = rgb(q);
      return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) <= tol;
    };
    // 1) 手写标题字（紫色像素）
    const isPurple = (p) => { const c = rgb(p); return c[2] > 120 && c[0] < 135 && c[1] < 115 && c[2] > c[0] + 25; };
    let x0 = 999, x1 = 0, y0 = 999, y1 = 0;
    for (let y = 2; y < 32; y++) for (let x = 0; x < f1.w; x++) if (isPurple(f1.d[y * f1.w + x])) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const lw = x1 - x0 + 1, lh = y1 - y0 + 1;
    const letters = new Uint8Array(lw * lh); // 1 = 深紫，2 = 浅紫
    for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) {
      const p = f1.d[(y + y0) * f1.w + x + x0];
      if (isPurple(p)) letters[y * lw + x] = rgb(p)[1] > 70 ? 2 : 1;
    }
    // 按空白列切出每个字母
    const colHas = (x) => { for (let y = 0; y < lh; y++) if (letters[y * lw + x]) return true; return false; };
    const glyphs = [];
    let st = -1;
    for (let x = 0; x <= lw; x++) {
      const has = x < lw && colHas(x);
      if (has && st < 0) st = x;
      if (!has && st >= 0) { glyphs.push([st, x - 1]); st = -1; }
    }
    Spr.title.letters = { w: lw, h: lh, data: letters, glyphs };

    // 2) 爱心：找纯黑描边的包围盒，再从边缘泛洪去掉背景
    function heartFrom(b) {
      let hx0 = 999, hx1 = 0, hy0 = 999, hy1 = 0;
      for (let y = 58; y < b.h; y++) for (let x = 0; x < b.w; x++) if ((b.d[y * b.w + x] & 0xffffff) === 0) { hx0 = Math.min(hx0, x); hx1 = Math.max(hx1, x); hy0 = Math.min(hy0, y); hy1 = Math.max(hy1, y); }
      const w = hx1 - hx0 + 3, h = hy1 - hy0 + 3, o = new Uint32Array(w * h), outside = new Uint8Array(w * h);
      const g = (x, y) => b.d[U.clamp(y + hy0 - 1, 0, b.h - 1) * b.w + U.clamp(x + hx0 - 1, 0, b.w - 1)];
      const stack = [0];
      outside[0] = 1;
      while (stack.length) {
        const i = stack.pop(), x = i % w, y = (i / w) | 0;
        const nb = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]];
        for (const [nx, ny] of nb) {
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const j = ny * w + nx;
          if (outside[j] || (g(nx, ny) & 0xffffff) === 0) continue;
          outside[j] = 1; stack.push(j);
        }
      }
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!outside[y * w + x]) o[y * w + x] = g(x, y);
      return crop(fromBuf(w, h, o), 1, 1, w - 2, h - 2);
    }
    Spr.title.heartRed = heartFrom(f5);
    Spr.title.heartGrey = heartFrom(f1);

    // 3) 松树：第 5 帧里（没有光晕遮挡）天空/海面以外的像素
    const sky = f5.d[30 * f5.w + 2], sea = f5.d[72 * f5.w + 60];
    const tx0 = 98, tx1 = 137, ty0 = 34, ty1 = 59, tw = tx1 - tx0 + 1, th = ty1 - ty0 + 1;
    const tree = new Uint32Array(tw * th);
    for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) {
      const p = f5.d[(y + ty0) * f5.w + x + tx0], c = rgb(p);
      if (near(p, sky, 40) || near(p, sea, 40)) continue;
      const green = c[1] > c[0] + 10 && c[1] > c[2] + 10, trunk = c[0] > c[2] + 10 && c[0] < 140 && c[1] < 110;
      if (green || trunk) tree[y * tw + x] = p;
    }
    Spr.title.trees = fromBuf(tw, th, tree);

    // 4) 洞顶轮廓：每一列从顶部往下数有多少个“洞顶色”像素
    const ceilCol = f1.d[0];
    const ceil = [];
    for (let x = 0; x < f1.w; x++) {
      let d = 0;
      while (d < 14) {
        const p = f1.d[d * f1.w + x], c = rgb(p);
        if (near(p, ceilCol, 90) && c[0] < 135) d++; else break;
      }
      ceil.push(d);
    }
    Spr.title.ceil = ceil;
    // 5) 海岸线轮廓（标题画面里那条起伏的水线）
    const shore = [];
    for (let x = 0; x < f5.w; x++) {
      let y = 48;
      while (y < 70 && !near(f5.d[y * f5.w + x], sea, 40)) y++;
      shore.push(y);
    }
    Spr.title.shore = shore;
  }

  // 用提取出的字母拼出 TRANSOCKS 标志（原画只写到 K，末尾的 S 复用同一份手写的 S）
  function buildLogo() {
    const L = Spr.title.letters, g = L.glyphs;
    // 期望顺序 T R A N S O C K；若切分数量不是 8，就退回整块使用
    let pieces = g.length === 8 ? g.slice() : [[0, L.w - 1]];
    if (g.length === 8) pieces.push(g[4]); // 追加 S
    const gap = 3;
    let W = 0;
    for (const p of pieces) W += p[1] - p[0] + 1 + gap;
    W -= gap;
    const o = new Uint32Array(W * L.h);
    const c1 = packHex('#53308a') >>> 0, c2 = packHex('#6f5faf') >>> 0;
    let ox = 0;
    const spans = [];
    for (const p of pieces) {
      const w = p[1] - p[0] + 1;
      for (let y = 0; y < L.h; y++) for (let x = 0; x < w; x++) {
        const v = L.data[y * L.w + p[0] + x];
        if (v) o[y * W + ox + x] = v === 1 ? c1 : c2;
      }
      spans.push([ox, w]);
      ox += w + gap;
    }
    const baseC = fromBuf(W, L.h, o);
    Spr.title.logoNative = baseC;
    Spr.title.logoSpans = spans;
    // 2 倍 EPX 放大：保留手写的笔画，抹平锯齿
    const big = scale2x(baseC);
    // 上色：自上而下的渐变 + 高光，保持“紫色手写”的辨识度
    const b = buf(big), out = new Uint32Array(b.d.length);
    const ramp = ['#f6e6ff', '#e3c4ff', '#c79bfb', '#a973f0', '#8d52dd', '#7440c4', '#5f34a6'];
    for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
      const p = b.d[y * b.w + x];
      if (!(p >>> 24)) continue;
      const t = y / (b.h - 1);
      let idx = Math.min(ramp.length - 1, Math.floor(t * ramp.length + ((x + y) % 2 ? 0.25 : -0.25)));
      idx = U.clamp(idx, 0, ramp.length - 1);
      const up = y > 0 ? b.d[(y - 1) * b.w + x] >>> 24 : 0;
      out[y * b.w + x] = packHex(up ? ramp[idx] : '#ffffff') >>> 0;
    }
    const col = fromBuf(b.w, b.h, out);
    const withOut = outline(outline(col, '#2a1250'), '#120822');
    Spr.title.logo = withOut;
    Spr.title.logoMask = mask(withOut, '#ffffff');
    Spr.title.logoScale = 2;
  }

  // ---------- 新绘制的像素美术 ----------
  const P = {
    player: { R: '#d50000', h: '#ff5a4a', s: '#9b0000', w: '#ffebee', p: '#ffebee' },
    mob1: { a: '#5d4037', b: '#795548', c: '#dd2c00', k: '#212121', w: '#fafafa' },
    jelly: { g: '#3b877b', G: '#90fadc', b: '#415df4', k: '#17304a', w: '#ffffff' },
    mine: { k: '#311b3b', p: '#8e24aa', P: '#ff5252', w: '#ffffff' },
    icon: { w: '#ffffff', k: '#1b1630', r: '#ff5252', R: '#c62828', o: '#ffa726', y: '#ffe082', g: '#9ccc65', c: '#4dd0e1', b: '#5c6bc0', p: '#b388ff', m: '#ff80ab', n: '#8d6e63', s: '#90a4ae' },
  };
  const ART = {
    playerIdle: [
      '.......h.......',
      '......hRR......',
      '.....hRRRR.....',
      '.p..hRRRRRR..p.',
      '.R.hRwRRRwRR.R.',
      'hRRRRRRRRRRRRRs',
      'RRRRRRRwRRRRRRs',
      'RRRRwRRRRRwRRRs',
      'RRRRRwwwwwRRRss',
      'sRRRRRRRRRRRsss',
    ],
    playerBlink: [
      '.......h.......',
      '......hRR......',
      '.....hRRRR.....',
      '.p..hRRRRRR..p.',
      '.R.hRRRRRRRR.R.',
      'hRRRwwRRRwwRRRs',
      'RRRRRRRwRRRRRRs',
      'RRRRwRRRRRwRRRs',
      'RRRRRwwwwwRRRss',
      'sRRRRRRRRRRRsss',
    ],
    playerHurt: [
      '.......h.......',
      '......hRR......',
      '.....hRRRR.....',
      '.p..hRwRRRw..p.',
      '.R.hRwRRRwRR.R.',
      'hRRRRRRRRRRRRRs',
      'RRRRRRwwwRRRRRs',
      'RRRRRRwRwRRRRRs',
      'RRRRRRwwwRRRRss',
      'sRRRRRRRRRRRsss',
    ],
    playerGrin: [
      '.......h.......',
      '......hRR......',
      '.....hRRRR.....',
      '.p..hwRRRwR..p.',
      '.R.hwRwRwRwR.R.',
      'hRRRRRRRRRRRRRs',
      'RRRRwwwwwwwRRRs',
      'RRRRwRwRwRwRRRs',
      'RRRRRwwwwwRRRss',
      'sRRRRRRRRRRRsss',
    ],
    buddy: [
      '...h...',
      '..hRR..',
      '.hRRRR.',
      'RwRRwRs',
      'RRwwRRs',
      'sRRRRss',
    ],
    shot: ['.w.', 'wWw', 'rWr', 'rRr', 'rRr', '.r.'],
    shotBig: ['..w..', '.wWw.', 'wWWWw', 'rWWWr', 'rRWRr', 'rRRRr', '.rRr.', '..r..'],
    buddyShot: ['w', 'W', 'r', 'r'],
    arrow: ['..r..', '.rRr.', 'rRRRr', 'rRwRr', '.rwr.', '..w..', '..w..', '..w..', '..w..', '.rwr.', 'r.w.r', '.r.r.'],
    impA: ['..aaaaa..', '.abbbbba.', 'abcccccba', 'abckckcba', 'abcccccba', 'abkwkwkba', '.abbbbba.', '..c...c..', '.cc...cc.'],
    impB: ['..aaaaa..', '.abbbbba.', 'abcccccba', 'abckckcba', 'abcccccba', 'abkwkwkba', '.abbbbba.', '.c.....c.', 'cc.....cc'],
    jellyA: ['...ggggg...', '..gGGGGGg..', '.gGwGGGGGg.', '.gGGkGkGGg.', 'gGGGGGGGGGg', 'gGGGGGGGGGg', '.gbgbgbgbg.', '..b.b.b.b..', '..b.b.b.b..', '.b..b.b..b.'],
    jellyB: ['...........', '...ggggg...', '..gGwGGGg..', '.gGGkGkGGg.', '.gGGGGGGGg.', '.gGGGGGGGg.', '..gbgbgbg..', '...b.b.b...', '...b.b.b...', '...b.b.b...'],
    mine: ['....k....', '.k.kkk.k.', '..kpppk..', '.kpPPPpk.', 'kkpPwPpkk', '.kpPPPpk.', '..kpppk..', '.k.kkk.k.', '....k....'],
    grin: ['..rrrrr..', '.rRRRRRr.', 'rRRRRRRRr', 'rRwRRRwRr', 'rRRRRRRRr', 'rRwwwwwRr', 'rRRRRRRRr', '.rRRRRRr.', '..rrrrr..'],
    gem: ['..c..', '.cwc.', 'cwCCc', '.cCc.', '..c..'],
    gemBig: ['...y...', '..ywy..', '.ywYYy.', 'ywYYYOy', '.yYYOy.', '..yOy..', '...y...'],
    chip: ['.y.', 'ywy', '.y.'],
    heartS: ['.rr.rr.', 'rwrrrrr', 'rrrrrrR', '.rrrrR.', '..rrR..', '...R...'],
    crown: ['y...y...y', 'yy.yyy.yy', 'yyyyyyyyy', 'yrygygyry', 'yyyyyyyyy'],
    hdch: ['r.r.rr..rrr.r.r', 'r.r.r.r.r...r.r', 'rrr.r.r.r...rrr', 'r.r.r.r.r...r.r', 'r.r.rr..rrr.r.r'],
  };
  const ICON = {
    rapid: ['....y....', '...yyy...', '..yy.yy..', '....o....', '...ooo...', '..oo.oo..', '....r....', '...rrr...', '..rr.rr..'],
    power: ['....w....', '...wrw...', '..wrrrw..', '.wrrwrrw.', '.wrwwwrw.', '.wrrwrrw.', '..wrrrw..', '...wrw...', '....w....'],
    multi: ['w...w...w', '.w..w..w.', '.w..w..w.', '..w.w.w..', '..w.w.w..', '...www...', '...rrr...', '..rrrrr..', '..rrrrr..'],
    pierce: ['....w....', '...www...', '..w.w.w..', '.cc.w.cc.', '....w....', '.cc.w.cc.', '....w....', '....w....', '....w....'],
    ricochet: ['s.......s', 's..w....s', 's.w.w...s', 'sw...w..s', 's.....w.s', 's......ws', 's.....w.s', 's....w..s', 's...r...s'],
    shield: ['.ccccccc.', '.cbbbbbc.', '.cbwbbbc.', '.cbwbbbc.', '.cbbbbbc.', '.cbbbbbc.', '..cbbbc..', '...cbc...', '....c....'],
    regen: ['....g....', '....g....', '..ggggg..', '....g....', '.rr.g.rr.', 'rrrrrrrrr', 'rrrrrrrrr', '.rrrrrrr.', '..rrrrr..', '...rrr...', '....r....'],
    magnet: ['.rr...rr.', '.rr...rr.', '.ww...ww.', '.ss...ss.', '.ss...ss.', '.ss...ss.', '.sss.sss.', '..sssss..', '...sss...'],
    crit: ['....y....', '....y....', '..y.y.y..', '...yyy...', 'yyyywyyyy', '...yyy...', '..y.y.y..', '....y....', '....y....'],
    dashcd: ['.........', 'ww..c....', '....cc...', 'www..cc..', '......cc.', 'www..cc..', '....cc...', 'ww..c....', '.........'],
    dashblade: ['.......ww', '......wcw', '.....wcw.', '....wcw..', '...wcw...', '..wcw....', '.wcw.....', 'mcw......', 'mm.......'],
    heart: ['.rr...rr.', 'rrrr.rrrr', 'rrrrrrrrr', 'wwrwrrwww', 'rrwrwrrrr', '.rrrwrrr.', '..rrrrr..', '...rrr...', '....r....'],
    graze: ['..pppp...', '.p....p..', 'p......p.', 'p...w...p', 'p..www..p', 'p...w....', '.p.......', '..p....m.', '...pp.mmm'],
    nova: ['o...o...o', '.o..o..o.', '..oyyyo..', '..yywyy..', 'ooywwwyoo', '..yywyy..', '..oyyyo..', '.o..o..o.', 'o...o...o'],
  };

  Spr.load = async function () {
    const A = TS.ASSETS.img;
    const names = ['player', 'mob1', 'mob2a', 'mob2b', 'bullet', 'boss', 'bgpic'];
    for (let i = 1; i <= 8; i++) names.push('title' + i);
    const imgs = {};
    await Promise.all(names.map(async (n) => (imgs[n] = await loadImg(A[n]))));
    Spr.orig = imgs; // 原图（档案馆与开场用）

    // --- 原版角色：还原为原生像素 ---
    const ogre = native(imgs.mob1, 4), cyA = native(imgs.mob2a, 4), cyB = native(imgs.mob2b, 4);
    reg('ogre', ogre);
    reg('cyclopsA', cyA);
    reg('cyclopsB', cyB);
    // 换色变体（沿用原版 Material 色系）
    const frost = { '#5d4037': '#37474f', '#795548': '#546e7a', '#dd2c00': '#29b6f6', '#ff9e80': '#b3e5fc' };
    reg('frost', recolor(ogre, frost));
    const gold = { '#5d4037': '#f57f17', '#795548': '#fbc02d', '#dd2c00': '#fff59d', '#ff9e80': '#ffffff' };
    reg('golden', recolor(ogre, gold));
    const ember = { '#77aa64': '#8e5bb5', '#3b877b': '#5e35b1', '#90fadc': '#ffb3ff', '#b33829': '#ff7043', '#415df4': '#ffd54f', '#c65846': '#ff8a65' };
    reg('emberA', recolor(cyA, ember));
    reg('emberB', recolor(cyB, ember));

    // --- 新增小怪 ---
    reg('impA', ascii(ART.impA, P.mob1));
    reg('impB', ascii(ART.impB, P.mob1));
    reg('jellyA', ascii(ART.jellyA, P.jelly));
    reg('jellyB', ascii(ART.jellyB, P.jelly));
    reg('mineA', ascii(ART.mine, P.mine));
    reg('mineB', ascii(ART.mine, { k: '#311b3b', p: '#ab47bc', P: '#ffab91', w: '#ffffff' }));

    // --- Boss ---
    const chief = pad(scale3x(ogre), 0, 6, 0, 0);
    const crown = scale2x(ascii(ART.crown, { y: '#ffd54f', r: '#ff5252', g: '#69f0ae' }));
    cx(chief).drawImage(crown, Math.round((chief.width - crown.width) / 2), 0);
    reg('chief', chief);
    const matA = scale3x(recolor(cyA, { '#77aa64': '#5f9a7a', '#3b877b': '#2e6f77' }));
    const matB = scale3x(recolor(cyB, { '#77aa64': '#5f9a7a', '#3b877b': '#2e6f77' }));
    reg('matriarchA', matA);
    reg('matriarchB', matB);
    reg('bigred', bigRedBody(168, 44, false));
    reg('bigredCracked', bigRedBody(168, 44, true));
    Spr.bossNative = native(imgs.boss, 16);

    // --- 玩家 ---
    for (const f of ['Idle', 'Blink', 'Hurt', 'Grin']) reg('player' + f, ascii(ART['player' + f], P.player), { outline: '#2a0408' });
    reg('buddy', ascii(ART.buddy, P.player), { outline: '#2a0408' });
    Spr.s.playerGhost = { c: mask(Spr.s.playerIdle.c, '#ff8a80'), w: Spr.s.playerIdle.w, h: Spr.s.playerIdle.h };
    Spr.s.playerGhost2 = { c: mask(Spr.s.playerIdle.c, '#7fe9ff'), w: Spr.s.playerIdle.w, h: Spr.s.playerIdle.h };
    Spr.playerOrig = native(imgs.player, 1);

    // --- 子弹 ---
    const shotPal = { W: '#ffffff', w: '#ffd9d2', r: '#ff5a4a', R: '#e74c3c' };
    reg('shot', ascii(ART.shot, shotPal), { outline: '#4a0a10', outlineAlpha: 170 });
    reg('shotBig', ascii(ART.shotBig, shotPal), { outline: '#4a0a10', outlineAlpha: 170 });
    reg('shotCrit', ascii(ART.shotBig, { W: '#ffffff', w: '#fff3c4', r: '#ffca28', R: '#ff8f00' }), { outline: '#4a2a00', outlineAlpha: 170 });
    reg('buddyShot', ascii(ART.buddyShot, shotPal), { outline: '#4a0a10', outlineAlpha: 170 });
    const arrowBase = ascii(ART.arrow, { r: '#e74c3c', R: '#ff8a80', w: '#fff3e0' });
    Spr.arrows = [];
    for (let i = 0; i < 16; i++) {
      const c = outline(rotate(arrowBase, (i / 16) * U.TAU), '#1a0a12');
      Spr.arrows.push({ c, w: c.width, h: c.height });
    }
    Spr.s.arrow = { c: outline(arrowBase, '#1a0a12'), w: 7, h: 14 };
    // 敌弹：0 小 1 中 2 大；颜色按来源区分
    const EB = (Spr.eb = {});
    const cols = { pink: '#ff4fa3', orange: '#ff9d2e', cyan: '#3fd8ff', violet: '#b07cff', red: '#ff3d3d', green: '#9cff57', white: '#dfe8ff' };
    const dark = { pink: '#3b0626', orange: '#3d1c00', cyan: '#04283a', violet: '#1d0b3d', red: '#3d0606', green: '#123006', white: '#1d2238' };
    for (const k in cols) {
      EB[k] = [1.6, 2.6, 4.2].map((r) => {
        const c = outline(orb(r, cols[k]), dark[k]);
        return { c, w: c.width, h: c.height };
      });
      EB[k].col = cols[k];
    }
    reg('grin', ascii(ART.grin, { r: '#d32f2f', R: '#c62828', w: '#ffffff' }));

    // --- 掉落物 ---
    reg('gem', ascii(ART.gem, { c: '#4dd0e1', w: '#ffffff', C: '#00acc1' }), { outline: '#062a33' });
    reg('gemBig', ascii(ART.gemBig, { y: '#ffe082', w: '#ffffff', Y: '#ffca28', O: '#ff8f00' }), { outline: '#3d2600' });
    reg('chip', ascii(ART.chip, { y: '#ffe082', w: '#ffffff' }), { noOutline: true });
    reg('heartS', ascii(ART.heartS, { r: '#ff5252', w: '#ffd0d0', R: '#c62828' }), { outline: '#2a0408' });
    reg('hdch', ascii(ART.hdch, { r: '#e11313' }), { noOutline: true });

    // --- 标题画面元素 ---
    const frames = [];
    for (let i = 1; i <= 8; i++) frames.push(native(imgs['title' + i], 10));
    Spr.title.frames = frames;
    extractTitle(frames);
    buildLogo();
    reg('heartBig', Spr.title.heartRed, { noOutline: true });
    reg('heartBigGrey', Spr.title.heartGrey, { noOutline: true });
    reg('heartHuge', scale2x(Spr.title.heartRed), { noOutline: true });

    // --- 强化图标 ---
    for (const k in ICON) Spr.icons[k] = outline(ascii(ICON[k], P.icon), '#0d0a18');
    Spr.icons.arrow = Spr.s.arrow.c;
    Spr.icons.buddy = Spr.s.buddy.c;
    Spr.icons.heartS = Spr.s.heartS.c;
  };

  // 画“大红”的脸（眼睛会盯着玩家，嘴会张开发射）
  Spr.bigRedFace = function (ctx, x, y, o) {
    const open = o.open || 0, mood = o.mood || 0;
    x = Math.round(x); y = Math.round(y);
    const ex = 27, ey = -9;
    const lx = Math.round(U.clamp(o.lookX || 0, -1, 1) * 1.6), ly = Math.round(U.clamp(o.lookY || 0, -1, 1) * 1.2);
    for (const s of [-1, 1]) {
      const px = x + s * ex - 3;
      if (o.blink) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(px, y + ey + 2, 6, 2);
      } else {
        ctx.fillStyle = mood >= 2 ? '#fff176' : '#ffffff';
        ctx.fillRect(px, y + ey, 6, 6);
        ctx.fillStyle = mood >= 1 ? '#b71c1c' : '#2b0a0a';
        ctx.fillRect(px + 2 + lx, y + ey + 2 + ly, 2, 2);
        if (mood >= 1) {
          // 怒眉
          ctx.fillStyle = '#7f1010';
          for (let i = 0; i < 6; i++) ctx.fillRect(px + (s < 0 ? i : 5 - i), y + ey - 3 + Math.floor(i / 2), 1, 2);
        }
      }
    }
    // 嘴：原版的白色横条 + 交错的牙缝
    const mw = 60, mh = 9 + Math.round(open * 9), mx = x - mw / 2, my = y + 1;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(mx, my, mw, mh);
    if (open > 0.15) {
      ctx.fillStyle = '#3d0808';
      ctx.fillRect(mx + 2, my + 4, mw - 4, mh - 8);
      if (o.charge) {
        ctx.fillStyle = o.charge > 0.5 ? '#fff59d' : '#ff8a65';
        const cw = Math.round((mw - 12) * o.charge);
        ctx.fillRect(x - cw / 2, my + 5, cw, Math.max(1, mh - 10));
      }
    }
    ctx.fillStyle = '#c62828';
    const th = 3;
    for (const tx of [19, 40]) ctx.fillRect(mx + tx, my, 2, th);
    for (const tx of [23, 36]) ctx.fillRect(mx + tx, my + mh - th, 2, th);
    if (open > 0.15) for (const tx of [9, 30, 50]) { ctx.fillRect(mx + tx, my, 1, th); ctx.fillRect(mx + tx + 2, my + mh - th, 1, th); }
  };
})();
