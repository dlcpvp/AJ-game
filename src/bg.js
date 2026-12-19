/* TRANSOCKS 重制版 —— 程序化像素背景
 * 构图沿用原版：上半是天空（星星 / 顶部云带 / 洞顶），下半是分层的像素海面。
 * 四套主题对应原版标题动画里的昼夜循环：暮色 → 星夜 → 赤潮 → 破晓。
 */
(function () {
  'use strict';
  const TS = window.TS, U = TS.U, mk = TS.mkCanvas, cx = TS.ctx2d, W = TS.W, H = TS.H;
  const HORIZON = 150;
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

  const THEMES = {
    dusk: {
      sky: ['#241640', '#3d2260', '#6d3677', '#a84d7c', '#dd7462', '#f4a968', '#fbd58f'],
      stars: 0.45, starCols: ['#ffffff', '#f8bbd0'],
      body: { kind: 'sun', x: 318, y: 152, r: 27, col: '#fff6cf', col2: '#ffd57e', halo: '#ffb36b' },
      ceil: '#33222f', ceilEdge: '#5a4037',
      sea: ['#8a96d4', '#6f7dc4', '#5663ab', '#40488c'],
      crest: ['#dfe3fb', '#a9b3e6', '#8591d2', '#6a74bc'],
      glint: '#fff6d6', refl: '#ffe2a0', island: 1, isleCol: '#3f3558', treeMul: 0.62, treeTint: '#4a3566',
      clouds: ['#f2a67c', '#c9697c'], dim: 0.16,
    },
    night: {
      sky: ['#010208', '#03040f', '#060a1e', '#0a1230', '#0f1b47', '#15275c'],
      stars: 1, starCols: ['#ffffff', '#ffffff', '#b24bd6', '#9c27b0'],
      body: { kind: 'moon', x: 384, y: 50, r: 14, col: '#f6f3e2', col2: '#c9cee6', halo: '#8fa8ff' },
      cloudTop: '#fbe4ec', cloudTopShade: '#d9b8c8',
      sea: ['#00a7be', '#1d86dc', '#1a72c8', '#3646a2'],
      crest: ['#8af3ff', '#6cbcf8', '#55a2ea', '#6170c6'],
      foamDark: '#00606f',
      glint: '#e6fbff', refl: '#eef0ff', hdch: 1, shooting: 1, dim: 0.75,
    },
    crimson: {
      sky: ['#080104', '#150309', '#2a0610', '#4a0a18', '#701320', '#992124'],
      stars: 0.5, starCols: ['#ffcdd2', '#ff8a80'],
      body: { kind: 'moon', x: 240, y: 62, r: 25, col: '#ff7a57', col2: '#d8382c', halo: '#ff3d2e', blood: 1 },
      ceil: '#5e1614', ceilEdge: '#b3423a',
      sea: ['#74305c', '#582654', '#401d4a', '#2c153a'],
      crest: ['#ff9d8c', '#b85a80', '#7c3e6e', '#573068'],
      glint: '#ffb8a0', refl: '#ff7a57', embers: 1, dim: 0.12,
    },
    dawn: {
      sky: ['#5b8fd0', '#8db6e2', '#c9d9ee', '#f6dcc8', '#fbe7b6', '#fcf9d3'],
      stars: 0, starCols: ['#ffffff'],
      body: { kind: 'sun', x: 150, y: 151, r: 24, col: '#ffffff', col2: '#fff3b0', halo: '#ffe9a0' },
      ceil: '#52433b', ceilEdge: '#6b574d',
      sea: ['#a2a8ce', '#8d98cf', '#7986c4', '#6674b6'],
      crest: ['#f4f5ff', '#c3c9ee', '#a3acde', '#8c97d0'],
      glint: '#ffffff', refl: '#fffbe0', island: 1, isleCol: '#7c86b8', treeMul: 1, clouds: ['#ffffff', '#f3d7d0'], dim: 0.05,
    },
  };

  function ditherGradient(w, h, stops) {
    const c = mk(w, h), x = cx(c, true), id = x.createImageData(w, h), d = id.data;
    const cols = stops.map(U.hexRgb), n = cols.length - 1;
    for (let y = 0; y < h; y++) {
      // 越靠近地平线色带越密，像落日的渐层
      const t = Math.pow(y / (h - 1), 1.35) * n;
      const i = Math.min(n - 1, Math.floor(t)), fr = t - i;
      for (let px = 0; px < w; px++) {
        const th = (BAYER[(y & 3) * 4 + (px & 3)] + 0.5) / 16;
        const col = fr > th ? cols[i + 1] : cols[i], o = (y * w + px) * 4;
        d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = 255;
      }
    }
    x.putImageData(id, 0, 0);
    return c;
  }

  function profile(rnd, amp, n) {
    const a = [], f1 = 1 + Math.floor(rnd() * 2), f2 = 3 + Math.floor(rnd() * 3), f3 = 7 + Math.floor(rnd() * 5);
    const p1 = rnd() * U.TAU, p2 = rnd() * U.TAU, p3 = rnd() * U.TAU;
    let hold = 0, last = 0;
    for (let i = 0; i < n; i++) {
      const u = (i / n) * U.TAU;
      const v = Math.sin(u * f1 + p1) * amp * 0.55 + Math.sin(u * f2 + p2) * amp * 0.3 + Math.sin(u * f3 + p3) * amp * 0.15;
      // 台阶状：保持几个像素再变化，接近原版海浪的块面感
      if (hold <= 0) { last = Math.round(v + (rnd() - 0.5) * 1.2); hold = 2 + Math.floor(rnd() * 5); }
      hold--;
      a.push(last);
    }
    return a;
  }

  function seaStrip(th, k, rnd) {
    const amp = [4, 3.5, 4, 4.5][k], hgt = H - HORIZON + 14, c = mk(W, hgt), x = cx(c);
    const pr = profile(rnd, amp, W), top = 8;
    for (let px = 0; px < W; px++) {
      const y = top - pr[px];
      x.fillStyle = th.sea[k];
      x.fillRect(px, y, 1, hgt - y);
      x.fillStyle = th.crest[k];
      x.fillRect(px, y, 1, 1);
      if (k === 0 && th.foamDark) {
        // 原版最上层海浪边缘的深青色碎沫
        x.fillStyle = th.foamDark;
        x.fillRect(px, y - 1, 1, 1);
        if (rnd() < 0.3) x.fillRect(px, y - 2, 1, 1);
      } else if (rnd() < 0.12) {
        x.fillStyle = th.crest[k];
        x.fillRect(px, y - 1, 1, 1);
      }
      if (rnd() < 0.08) { x.fillStyle = th.crest[k]; x.globalAlpha = 0.5; x.fillRect(px, y + 2 + Math.floor(rnd() * 4), 1 + Math.floor(rnd() * 3), 1); x.globalAlpha = 1; }
    }
    return c;
  }

  function disc(r, col, col2, opt) {
    const s = r * 2 + 1, c = mk(s, s), x = cx(c, true), id = x.createImageData(s, s), d = new Uint32Array(id.data.buffer);
    const pk = (h) => { const q = U.hexRgb(h); return (255 << 24 | q[2] << 16 | q[1] << 8 | q[0]) >>> 0; };
    const a = pk(col), b = pk(col2), dk = pk(U.mix(col2, '#000000', 0.25));
    const craters = opt && opt.craters ? [[-0.3, -0.25, 0.22], [0.35, 0.1, 0.17], [-0.1, 0.45, 0.14], [0.2, -0.5, 0.1]] : [];
    for (let y = 0; y < s; y++) for (let px = 0; px < s; px++) {
      const dx = px - r, dy = y - r, dist = Math.hypot(dx, dy);
      if (dist > r + 0.2) continue;
      let col3 = a;
      // 右下方的月相阴影（抖动）
      const sh = (dx + dy) / r;
      if (sh > 0.55 || (sh > 0.25 && (px + y) % 2 === 0)) col3 = b;
      for (const cr of craters) if (Math.hypot(dx - cr[0] * r, dy - cr[1] * r) < cr[2] * r) col3 = col3 === a ? b : dk;
      d[y * s + px] = col3;
    }
    x.putImageData(id, 0, 0);
    return c;
  }
  function halo(r, col) {
    const s = r * 2, c = mk(s, s), x = c.getContext('2d');
    const g = x.createRadialGradient(r, r, 0, r, r, r);
    g.addColorStop(0, U.rgba(col, 0.55)); g.addColorStop(0.35, U.rgba(col, 0.2)); g.addColorStop(1, U.rgba(col, 0));
    x.fillStyle = g; x.fillRect(0, 0, s, s);
    return c;
  }
  function cloud(rnd, w, h, col, shade) {
    const c = mk(w, h), x = cx(c);
    const blobs = 4 + Math.floor(rnd() * 4);
    for (let pass = 0; pass < 2; pass++) {
      x.fillStyle = pass ? col : shade;
      const r2 = U.rng(Math.floor(rnd() * 99999) + 1);
      for (let i = 0; i < blobs; i++) {
        const bw = Math.floor(w * (0.25 + r2() * 0.4)), bx = Math.floor(r2() * (w - bw)), bh = 2 + Math.floor(r2() * (h - 3)), by = h - bh - (pass ? 1 : 0);
        x.fillRect(bx, by, bw, bh);
        x.fillRect(bx + 2, by - 1, bw - 4, 1);
      }
      x.fillRect(2, h - 2 - (pass ? 1 : 0), w - 4, 2);
      if (!pass) rnd();
    }
    return c;
  }
  function shadeCanvas(c, mul, tint) {
    const T = TS.Spr.tools, b = T.buf(c), o = new Uint32Array(b.d.length), tc = tint ? U.hexRgb(tint) : null;
    for (let i = 0; i < o.length; i++) {
      const p = b.d[i];
      if (!(p >>> 24)) continue;
      let r = (p & 255) * mul, g = ((p >> 8) & 255) * mul, bl = ((p >> 16) & 255) * mul;
      if (tc) { r = r * 0.45 + tc[0] * 0.55; g = g * 0.45 + tc[1] * 0.55; bl = bl * 0.45 + tc[2] * 0.55; }
      o[i] = (255 << 24 | (bl & 255) << 16 | (g & 255) << 8 | (r & 255)) >>> 0;
    }
    return T.fromBuf(b.w, b.h, o);
  }

  function build(name) {
    const th = THEMES[name], rnd = U.rng(name.length * 7919 + name.charCodeAt(0) * 131);
    const L = { name, th };
    L.sky = ditherGradient(W, HORIZON + 12, th.sky);
    // 星星：白色与紫色的小方块（原版配方）
    L.stars = [];
    if (th.stars > 0) {
      const n = Math.floor(120 * th.stars);
      for (let i = 0; i < n; i++) {
        const y = Math.floor(Math.pow(rnd(), 1.5) * (HORIZON - 30)) + 4;
        L.stars.push({ x: Math.floor(rnd() * W), y, s: rnd() < 0.16 ? 2 : 1, col: th.starCols[Math.floor(rnd() * th.starCols.length)], ph: rnd() * U.TAU, sp: 0.6 + rnd() * 2.2, plus: rnd() < 0.05 });
      }
    }
    const b = th.body;
    L.body = disc(b.r, b.col, b.col2, { craters: b.kind === 'moon' });
    L.halo = halo(b.r * 3, b.halo);
    // 海面四层
    L.sea = [];
    const tops = [HORIZON, HORIZON + 26, HORIZON + 60, HORIZON + 94];
    for (let k = 0; k < 4; k++) {
      const glints = [];
      for (let i = 0; i < 16; i++) glints.push({ x: rnd() * W, y: 6 + rnd() * (k < 3 ? 24 : 18), w: 2 + Math.floor(rnd() * 4), ph: rnd() * U.TAU, sp: 0.8 + rnd() * 1.8 });
      L.sea.push({ c: seaStrip(th, k, rnd), top: tops[k] - 8, sp: (k % 2 ? -1 : 1) * (3 + k * 3.5), bob: 0.8 + k * 0.5, ph: rnd() * U.TAU, glints });
    }
    // 顶部：洞顶（取自原版标题画面的轮廓）或粉白云带（取自原版游戏背景）
    if (th.ceil) {
      const prof = TS.Spr.title.ceil, c = mk(W, 24), x = cx(c);
      for (let px = 0; px < W; px++) {
        // 原轮廓 140 列：放大 2 倍并镜像平铺，凑满 480
        let i = Math.floor(px / 2) % 280;
        if (i >= 140) i = 279 - i;
        const dpt = prof[i] * 2 + 3;
        x.fillStyle = th.ceil; x.fillRect(px, 0, 1, dpt);
        x.fillStyle = th.ceilEdge; x.fillRect(px, dpt - 2, 1, 2);
      }
      L.top = c;
    } else if (th.cloudTop) {
      const c = mk(W, 16), x = cx(c), pr = profile(rnd, 3, W);
      for (let px = 0; px < W; px++) {
        const dpt = 7 + pr[px];
        x.fillStyle = th.cloudTop; x.fillRect(px, 0, 1, dpt);
        x.fillStyle = th.cloudTopShade; x.fillRect(px, dpt - 1, 1, 1);
        if (rnd() < 0.25) x.fillRect(px, dpt - 2, 1, 1);
      }
      L.top = c; L.topScroll = 2.5;
    }
    L.clouds = [];
    if (th.clouds) for (let i = 0; i < 6; i++) {
      const w = 34 + Math.floor(rnd() * 50), h = 5 + Math.floor(rnd() * 5);
      L.clouds.push({ c: cloud(rnd, w, h, th.clouds[0], th.clouds[1]), x: rnd() * (W + 100), y: 34 + rnd() * 78, sp: 1.5 + rnd() * 3, a: 0.5 + rnd() * 0.35 });
    }
    if (th.island) {
      // 小岛：一条低矮的土丘 + 原版标题画面里的两棵松树（EPX 放大 2 倍）
      const trees = shadeCanvas(TS.Spr.tools.scale2x(TS.Spr.title.trees), th.treeMul, th.treeTint);
      const c = mk(170, 70), x = cx(c);
      x.fillStyle = th.isleCol;
      for (let px = 0; px < 170; px++) {
        const hgt = Math.round(9 * Math.pow(Math.sin((px / 169) * Math.PI), 0.7) + 1.3 * Math.sin(px * 0.45));
        x.fillRect(px, 62 - hgt, 1, hgt + 8);
      }
      x.drawImage(trees, 58, 62 - 6 - trees.height + 2);
      L.island = c;
    }
    L.embers = [];
    if (th.embers) for (let i = 0; i < 26; i++) L.embers.push({ x: rnd() * W, y: rnd() * H, sp: 6 + rnd() * 14, ph: rnd() * U.TAU, s: rnd() < 0.2 ? 2 : 1 });
    return L;
  }

  const Bg = (TS.Bg = {
    t: 0, cur: null, prev: null, fade: 1, fadeDur: 2.5, layers: {}, dim: 0, shoot: null, shootT: 4, HORIZON,
    init() {
      for (const k in THEMES) this.layers[k] = build(k);
      this.scratch = mk(W, H);
      this.sctx = cx(this.scratch);
      this.cur = this.layers.dusk;
    },
    set(name, instant, dur) {
      const L = this.layers[name];
      if (!L || L === this.cur) return;
      this.prev = instant ? null : this.cur;
      this.cur = L;
      this.fade = instant ? 1 : 0;
      this.fadeDur = dur || 2.5;
    },
    themeName() { return this.cur.name; },
    update(dt) {
      this.t += dt;
      if (this.fade < 1) { this.fade = Math.min(1, this.fade + dt / this.fadeDur); if (this.fade >= 1) this.prev = null; }
      if (this.cur.th.shooting) {
        this.shootT -= dt;
        if (this.shootT <= 0 && !this.shoot) { this.shoot = { x: U.rand(60, W - 40), y: U.rand(8, 50), t: 0 }; this.shootT = U.rand(5, 11); }
      }
      if (this.shoot) { this.shoot.t += dt; if (this.shoot.t > 0.7) this.shoot = null; }
    },
    draw(ctx) {
      if (this.prev && this.fade < 1) {
        this.drawTheme(ctx, this.prev);
        this.drawTheme(this.sctx, this.cur);
        ctx.globalAlpha = U.easeInOut(this.fade);
        ctx.drawImage(this.scratch, 0, 0);
        ctx.globalAlpha = 1;
      } else this.drawTheme(ctx, this.cur);
      const dim = this.dim * (1 + this.cur.th.dim);
      if (dim > 0.01) { ctx.fillStyle = 'rgba(6,4,18,' + Math.min(0.6, dim).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H); }
    },
    drawTheme(ctx, L) {
      const th = L.th, t = this.t, b = th.body;
      ctx.drawImage(L.sky, 0, 0);
      // 星星
      for (let i = 0; i < L.stars.length; i++) {
        const s = L.stars[i], v = Math.sin(t * s.sp + s.ph);
        if (v < -0.55) continue;
        ctx.globalAlpha = v > 0.3 ? 1 : 0.5;
        ctx.fillStyle = s.col;
        ctx.fillRect(s.x, s.y, s.s, s.s);
        if (s.plus && v > 0.6) { ctx.fillRect(s.x - 1, s.y, 3, 1); ctx.fillRect(s.x, s.y - 1, 1, 3); }
      }
      ctx.globalAlpha = 1;
      if (this.shoot && L === this.cur && th.shooting) {
        const s = this.shoot, k = s.t / 0.7;
        for (let i = 0; i < 9; i++) {
          ctx.globalAlpha = (1 - i / 9) * (1 - k);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(Math.round(s.x + (k * 90 - i * 3)), Math.round(s.y + (k * 45 - i * 1.5)), i < 2 ? 2 : 1, 1);
        }
        ctx.globalAlpha = 1;
      }
      // 日 / 月
      ctx.globalAlpha = 0.6 + 0.08 * Math.sin(t * 0.9);
      ctx.drawImage(L.halo, b.x - b.r * 3, b.y - b.r * 3);
      ctx.globalAlpha = 1;
      ctx.drawImage(L.body, b.x - b.r, b.y - b.r);
      // 流云
      for (const c of L.clouds) {
        const x = ((c.x + t * c.sp) % (W + 120)) - 100;
        ctx.globalAlpha = c.a;
        ctx.drawImage(c.c, Math.round(x), Math.round(c.y));
      }
      ctx.globalAlpha = 1;
      if (L.island) ctx.drawImage(L.island, 306, HORIZON - 58);
      // 海面
      for (let k = 0; k < 4; k++) {
        const s = L.sea[k];
        const off = Math.floor((((t * s.sp) % W) + W) % W), y = Math.round(s.top + Math.sin(t * 0.7 + s.ph) * s.bob);
        ctx.drawImage(s.c, -off, y);
        ctx.drawImage(s.c, W - off, y);
        ctx.fillStyle = th.glint;
        for (let i = 0; i < s.glints.length; i++) {
          const g = s.glints[i], v = Math.sin(t * g.sp + g.ph);
          if (v < 0.35) continue;
          ctx.globalAlpha = v > 0.8 ? 0.85 : 0.4;
          const gx = (((g.x - t * s.sp) % W) + W) % W;
          ctx.fillRect(Math.round(gx), Math.round(y + 8 + g.y), g.w, 1);
        }
        ctx.globalAlpha = 1;
        if (k === 0) {
          // 日月在水面的倒影：一列随波摇晃的短横线
          ctx.fillStyle = th.refl;
          for (let ry = HORIZON + 5; ry < H; ry += 3) {
            const d = (ry - HORIZON) / (H - HORIZON);
            const w = Math.round((b.r * 0.9) * (1 - d * 0.55) + Math.sin(t * 2.1 + ry * 0.8) * 3);
            if (w <= 0) continue;
            ctx.globalAlpha = (0.5 - d * 0.36) * (0.75 + 0.25 * Math.sin(t * 3 + ry));
            ctx.fillRect(Math.round(b.x - w / 2 + Math.sin(t * 1.3 + ry * 0.33) * 2.5), ry, w, 1);
          }
          ctx.globalAlpha = 1;
        }
      }
      // 顶部
      if (L.top) {
        if (L.topScroll) {
          const off = Math.floor((t * L.topScroll) % W);
          ctx.drawImage(L.top, -off, 0); ctx.drawImage(L.top, W - off, 0);
        } else ctx.drawImage(L.top, 0, 0);
      }
      if (th.hdch) { ctx.globalAlpha = 0.85; ctx.drawImage(TS.Spr.s.hdch.c, W - 23, 33); ctx.globalAlpha = 1; }
      // 余烬
      if (L.embers.length) {
        for (const e of L.embers) {
          const y = H - ((e.y + t * e.sp) % (H + 10)), x = e.x + Math.sin(t * 0.8 + e.ph) * 10;
          ctx.globalAlpha = 0.35 + 0.4 * Math.abs(Math.sin(t * 2 + e.ph));
          ctx.fillStyle = e.s > 1 ? '#ff8a65' : '#ffcc80';
          ctx.fillRect(Math.round(x), Math.round(y), e.s, e.s);
        }
        ctx.globalAlpha = 1;
      }
    },
  });
})();
