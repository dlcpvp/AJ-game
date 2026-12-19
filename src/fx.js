/* TRANSOCKS 重制版 —— 粒子、光晕、震屏、飘字 */
(function () {
  'use strict';
  const TS = window.TS, U = TS.U, mk = TS.mkCanvas, W = TS.W, H = TS.H;
  const MAXP = 2800;
  const Fx = (TS.Fx = {
    n: 0,
    x: new Float32Array(MAXP), y: new Float32Array(MAXP), vx: new Float32Array(MAXP), vy: new Float32Array(MAXP),
    life: new Float32Array(MAXP), max: new Float32Array(MAXP), grav: new Float32Array(MAXP), drag: new Float32Array(MAXP),
    size: new Uint8Array(MAXP), glowF: new Uint8Array(MAXP), col: new Array(MAXP),
    rings: [], texts: [], ghosts: [], lines: [], glowQ: [], glowCache: {},
    trauma: 0, shakeX: 0, shakeY: 0, shakeMul: 1,
    flashA: 0, flashCol: '#ffffff', flashDur: 0.2,
    reset() {
      this.n = 0; this.rings.length = 0; this.texts.length = 0; this.ghosts.length = 0; this.lines.length = 0; this.glowQ.length = 0;
      this.trauma = 0; this.flashA = 0;
    },
    spawn(x, y, vx, vy, life, col, size, grav, drag, glow) {
      let i = this.n;
      if (i >= MAXP) i = (Math.random() * MAXP) | 0; else this.n++;
      this.x[i] = x; this.y[i] = y; this.vx[i] = vx; this.vy[i] = vy;
      this.life[i] = this.max[i] = life; this.col[i] = col; this.size[i] = size || 1;
      this.grav[i] = grav || 0; this.drag[i] = drag || 0; this.glowF[i] = glow ? 1 : 0;
    },
    burst(x, y, n, cols, spd, life, o) {
      o = o || {};
      for (let i = 0; i < n; i++) {
        const a = o.dir !== undefined ? o.dir + (Math.random() - 0.5) * (o.spread || 1) : Math.random() * U.TAU;
        const s = spd * (0.25 + Math.random() * 0.9);
        this.spawn(x + (Math.random() - 0.5) * (o.jit || 0), y + (Math.random() - 0.5) * (o.jit || 0), Math.cos(a) * s, Math.sin(a) * s,
          life * (0.5 + Math.random() * 0.8), typeof cols === 'string' ? cols : cols[(Math.random() * cols.length) | 0],
          o.size ? (Math.random() < 0.3 ? o.size + 1 : o.size) : 1, o.grav || 0, o.drag === undefined ? 2.5 : o.drag, o.glow);
      }
    },
    // 把精灵炸成它自己的像素
    shatter(s, x, y, power, bvx, bvy) {
      const px = s.px, ox = x - s.w / 2, oy = y - s.h / 2, step = px.n > 700 ? 3 : px.n > 260 ? 2 : 1;
      power = power || 60;
      for (let i = (Math.random() * step) | 0; i < px.n; i += step) {
        const dx = px.xs[i] - s.w / 2, dy = px.ys[i] - s.h / 2, d = Math.hypot(dx, dy) + 0.5;
        const sp = power * (0.35 + Math.random() * 0.9);
        this.spawn(ox + px.xs[i], oy + px.ys[i], (dx / d) * sp + (bvx || 0) * 0.3 + (Math.random() - 0.5) * 20, (dy / d) * sp + (bvy || 0) * 0.3 - 18 + (Math.random() - 0.5) * 20,
          0.35 + Math.random() * 0.75, px.cols[i], step > 1 && Math.random() < 0.5 ? 2 : 1, 150, 1.6, 0);
      }
    },
    ring(x, y, r0, r1, dur, col, w) { this.rings.push({ x, y, r0, r1, t: 0, dur, col, w: w || 1 }); },
    line(x0, y0, x1, y1, dur, col, w) { this.lines.push({ x0, y0, x1, y1, t: 0, dur, col, w: w || 1 }); },
    ghost(c, x, y, dur, a) { this.ghosts.push({ c, x, y, t: 0, dur, a: a === undefined ? 0.6 : a }); },
    text(x, y, str, o) {
      o = o || {};
      if (this.texts.length > 70) this.texts.shift();
      this.texts.push({ x, y, str: String(str), col: o.col || '#ffffff', size: o.size || 7, t: 0, dur: o.dur || 0.8, vy: o.vy === undefined ? -22 : o.vy, cn: !!o.cn, bold: !!o.bold, pop: o.pop === undefined ? 1 : o.pop });
    },
    shake(a) { this.trauma = Math.min(1, this.trauma + a); },
    flash(col, a, dur) { if (a >= this.flashA) { this.flashCol = col; this.flashA = a; this.flashDur = dur || 0.25; this.flashMax = a; } },
    glow(x, y, r, col, a) { if (this.glowQ.length < 420) this.glowQ.push(x, y, r, col, a === undefined ? 1 : a); },
    glowSprite(col) {
      let c = this.glowCache[col];
      if (!c) {
        c = this.glowCache[col] = mk(32, 32);
        const g = c.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
        gr.addColorStop(0, U.rgba(col, 1)); gr.addColorStop(0.3, U.rgba(col, 0.5)); gr.addColorStop(0.65, U.rgba(col, 0.14)); gr.addColorStop(1, U.rgba(col, 0));
        g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
      }
      return c;
    },
    update(dt, realDt) {
      // 粒子
      let n = this.n;
      for (let i = 0; i < n; i++) {
        const l = (this.life[i] -= dt);
        if (l <= 0) {
          n--;
          this.x[i] = this.x[n]; this.y[i] = this.y[n]; this.vx[i] = this.vx[n]; this.vy[i] = this.vy[n];
          this.life[i] = this.life[n]; this.max[i] = this.max[n]; this.col[i] = this.col[n]; this.size[i] = this.size[n];
          this.grav[i] = this.grav[n]; this.drag[i] = this.drag[n]; this.glowF[i] = this.glowF[n];
          i--; continue;
        }
        const dr = this.drag[i];
        if (dr) { const k = Math.max(0, 1 - dr * dt); this.vx[i] *= k; this.vy[i] *= k; }
        this.vy[i] += this.grav[i] * dt;
        this.x[i] += this.vx[i] * dt; this.y[i] += this.vy[i] * dt;
      }
      this.n = n;
      for (let i = this.rings.length - 1; i >= 0; i--) { const r = this.rings[i]; r.t += dt; if (r.t >= r.dur) this.rings.splice(i, 1); }
      for (let i = this.lines.length - 1; i >= 0; i--) { const r = this.lines[i]; r.t += dt; if (r.t >= r.dur) this.lines.splice(i, 1); }
      for (let i = this.ghosts.length - 1; i >= 0; i--) { const g = this.ghosts[i]; g.t += dt; if (g.t >= g.dur) this.ghosts.splice(i, 1); }
      for (let i = this.texts.length - 1; i >= 0; i--) { const t = this.texts[i]; t.t += realDt; t.y += t.vy * realDt; t.vy *= Math.max(0, 1 - 2.2 * realDt); if (t.t >= t.dur) this.texts.splice(i, 1); }
      // 震屏（trauma 模型）
      this.trauma = Math.max(0, this.trauma - realDt * 1.9);
      const s = this.trauma * this.trauma * 7 * this.shakeMul;
      this.shakeX = Math.round((Math.random() * 2 - 1) * s);
      this.shakeY = Math.round((Math.random() * 2 - 1) * s);
      if (this.flashA > 0) this.flashA = Math.max(0, this.flashA - (realDt / this.flashDur) * (this.flashMax || 1));
    },
    drawGhosts(ctx) {
      for (const g of this.ghosts) {
        ctx.globalAlpha = g.a * (1 - g.t / g.dur);
        ctx.drawImage(g.c, Math.round(g.x - g.c.width / 2), Math.round(g.y - g.c.height / 2));
      }
      ctx.globalAlpha = 1;
    },
    draw(ctx) {
      // 粒子
      const n = this.n;
      let last = null;
      for (let i = 0; i < n; i++) {
        const k = this.life[i] / this.max[i];
        if (k < 0.25 && ((i + (this.life[i] * 60) | 0) & 1)) continue; // 末段闪烁着消失
        const c = this.col[i];
        if (c !== last) { ctx.fillStyle = c; last = c; }
        const s = this.size[i];
        ctx.fillRect(this.x[i] | 0, this.y[i] | 0, s, s);
      }
      // 冲击波环
      for (const r of this.rings) {
        const k = r.t / r.dur, rad = r.r0 + (r.r1 - r.r0) * U.easeOut(k);
        ctx.globalAlpha = Math.min(1, (1 - k) * 1.6);
        ctx.fillStyle = r.col;
        const steps = Math.max(12, Math.ceil(rad * 6.6)), w = r.w;
        for (let i = 0; i < steps; i++) {
          const a = (i / steps) * U.TAU;
          ctx.fillRect(Math.round(r.x + Math.cos(a) * rad), Math.round(r.y + Math.sin(a) * rad), w, w);
        }
      }
      ctx.globalAlpha = 1;
      for (const l of this.lines) {
        const k = l.t / l.dur;
        ctx.globalAlpha = 1 - k;
        ctx.fillStyle = l.col;
        const dx = l.x1 - l.x0, dy = l.y1 - l.y0, steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
        for (let i = 0; i <= steps; i++) ctx.fillRect(Math.round(l.x0 + (dx * i) / steps), Math.round(l.y0 + (dy * i) / steps), l.w, l.w);
      }
      ctx.globalAlpha = 1;
    },
    // 发光层（半分辨率，合成时再模糊叠加）
    drawGlow(g) {
      g.globalCompositeOperation = 'lighter';
      const q = this.glowQ;
      for (let i = 0; i < q.length; i += 5) {
        const r = q[i + 2];
        g.globalAlpha = q[i + 4];
        g.drawImage(this.glowSprite(q[i + 3]), (q[i] - r) / 2, (q[i + 1] - r) / 2, r, r);
      }
      g.globalAlpha = 0.9;
      const n = this.n;
      for (let i = 0; i < n; i++) {
        if (!this.glowF[i]) continue;
        g.fillStyle = this.col[i];
        g.fillRect(this.x[i] / 2 - 0.5, this.y[i] / 2 - 0.5, 1.5, 1.5);
      }
      for (const r of this.rings) {
        const k = r.t / r.dur, rad = (r.r0 + (r.r1 - r.r0) * U.easeOut(k)) / 2;
        g.globalAlpha = (1 - k) * 0.7;
        g.strokeStyle = r.col; g.lineWidth = 1.5;
        g.beginPath(); g.arc(r.x / 2, r.y / 2, Math.max(0.5, rad), 0, U.TAU); g.stroke();
      }
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
      q.length = 0;
    },
    // 飘字：直接画在高分辨率的最终画面上，保持清晰
    drawTexts(d, S, ox, oy) {
      d.textAlign = 'center'; d.textBaseline = 'middle'; d.lineJoin = 'round';
      for (const t of this.texts) {
        const k = t.t / t.dur, a = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
        const pop = t.pop ? 1 + Math.max(0, 0.18 - t.t) * 3.2 : 1;
        const px = Math.max(8, t.size * S * pop);
        d.font = (t.cn ? '900 ' + px + 'px ' + TS.FONT_CN : px + 'px ' + TS.FONT_ARCADE);
        d.globalAlpha = a;
        const x = (t.x + ox) * S, y = (t.y + oy) * S;
        d.lineWidth = Math.max(2, px * 0.24);
        d.strokeStyle = 'rgba(14,8,26,0.92)';
        d.strokeText(t.str, x, y);
        d.fillStyle = t.col;
        d.fillText(t.str, x, y);
      }
      d.globalAlpha = 1;
    },
  });
  TS.FONT_CN = '"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans CJK SC","Source Han Sans SC","WenQuanYi Micro Hei",sans-serif';
  TS.FONT_ARCADE = 'Arcade,"Courier New",monospace';
})();
