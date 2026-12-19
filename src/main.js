/* TRANSOCKS 重制版 —— 启动、主循环、画面合成、场景切换 */
(function () {
  'use strict';
  const TS = window.TS, U = TS.U, W = TS.W, H = TS.H, mk = TS.mkCanvas, cx = TS.ctx2d;
  const Spr = TS.Spr, Bg = TS.Bg, Fx = TS.Fx, A = TS.Audio, I = TS.Input, G = TS.Game, UI = TS.UI;
  let view, vctx, world, wctx, glow, gctx, glowS, bctx, vig, vigRed, scan, scanS = 0;
  let SC = 4, cssScale = 2;

  function resize() {
    cssScale = Math.min(window.innerWidth / W, window.innerHeight / H);
    document.documentElement.style.setProperty('--u', cssScale + 'px');
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    // 先整数倍放大（保持像素锐利），再由 CSS 缩到窗口大小
    SC = U.clamp(Math.ceil(cssScale * dpr - 0.02), 1, 6);
    if (view.width !== W * SC) { view.width = W * SC; view.height = H * SC; }
  }
  function vignette(col, a0, a1) {
    const c = mk(W / 2, H / 2), x = c.getContext('2d');
    const g = x.createRadialGradient(W / 4, H / 4, H * 0.2, W / 4, H / 4, W * 0.3);
    g.addColorStop(0, U.rgba(col, a0)); g.addColorStop(1, U.rgba(col, a1));
    x.fillStyle = g; x.fillRect(0, 0, W / 2, H / 2);
    return c;
  }

  // ---------- 标题场景（画在像素世界里的部分） ----------
  const Title = {
    t: 0, hx: 200, hy: 238, cycleT: 0, cycle: ['dusk', 'night', 'crimson', 'dawn'], ci: 0, px: 170, py: 216, flame: 0,
    update(dt) {
      this.t += dt;
      this.cycleT += dt;
      if (this.cycleT > 16) { this.cycleT = 0; this.ci = (this.ci + 1) % 4; Bg.set(this.cycle[this.ci], false, 5); }
      // 原版标题动画：爱心沿着水面漂过去，由灰变红
      this.hx += dt * 17;
      if (this.hx > W + 40) this.hx = -40;
      const hy = 238 + Math.sin(this.t * 1.6) * 3;
      // 小红跟着爱心“守夜”
      this.px = U.damp(this.px, this.hx - 30 + Math.sin(this.t * 0.9) * 10, 2.2, dt);
      this.py = U.damp(this.py, hy - 22 + Math.sin(this.t * 2.3) * 4, 3, dt);
      this.hy = hy;
      this.flame -= dt;
      if (this.flame <= 0) { this.flame = 0.04; Fx.spawn(this.px + U.rand(-3, 3), this.py + 6, U.rand(-6, 6), U.rand(25, 50), U.rand(0.15, 0.3), U.pick(['#ffca28', '#ff7043', '#ffebee']), 1, 0, 0, 1); }
      if (Math.random() < dt * 5) Fx.spawn(this.hx + U.rand(-8, 8), hy + U.rand(-6, 6), U.rand(-6, 6), -U.rand(8, 20), U.rand(0.5, 1), U.pick(['#ff8a80', '#ffffff', '#ffd0d0']), 1, 0, 0, 1);
    },
    draw(ctx, alpha) {
      const logo = Spr.title.logo, lx = Math.round((W - logo.width) / 2), ly = Math.round(18 + Math.sin(this.t * 1.2) * 1.5);
      // 爱心：灰 → 红
      const k = U.clamp((this.hx + 40) / (W + 80), 0, 1), hg = Spr.title.heartGrey, hr = Spr.title.heartRed;
      const hx = Math.round(this.hx - hg.width / 2), hy = Math.round(this.hy - hg.height / 2);
      ctx.drawImage(hg, hx, hy);
      ctx.globalAlpha = U.clamp(k * 1.5 - 0.15, 0, 1); ctx.drawImage(hr, hx, hy); ctx.globalAlpha = 1;
      Fx.glow(this.hx, this.hy, 40 + k * 40, '#ff5252', 0.3 + k * 0.6);
      Spr.draw(ctx, Spr.s[((this.t * 0.35) % 1) > 0.94 ? 'playerBlink' : 'playerIdle'], this.px, this.py);
      Fx.glow(this.px, this.py, 30, '#ff5a4a', 0.5);
      Fx.draw(ctx);
      // 标志：原版手写的 TRANSOCK + 补上的 S
      ctx.globalAlpha = 0.45; ctx.drawImage(Spr.title.logoShadow, lx + 2, ly + 4); ctx.globalAlpha = 1;
      ctx.drawImage(logo, lx, ly);
      // 高光扫过
      const sw = ((this.t * 110) % 900) - 60;
      if (sw < logo.width + 20) {
        ctx.save(); ctx.beginPath();
        ctx.moveTo(lx + sw, ly); ctx.lineTo(lx + sw + 7, ly); ctx.lineTo(lx + sw - 9, ly + logo.height); ctx.lineTo(lx + sw - 16, ly + logo.height); ctx.closePath(); ctx.clip();
        ctx.globalAlpha = 0.4; ctx.drawImage(Spr.title.logoMask, lx, ly); ctx.restore(); ctx.globalAlpha = 1;
      }
      Fx.glow(W / 2, ly + 26, 300, '#6a3fd0', 0.22);
    },
  };

  // ---------- 开场：2021 → 2026 ----------
  const Intro = {
    t: 0, glitched: false,
    start() { this.t = 0; this.glitched = false; this.cap(2021); A.sfx('boot'); },
    cap(y) {
      let c = document.getElementById('introcap');
      if (!c) { c = U.el('div'); c.id = 'introcap'; UI.root.appendChild(c); const s = U.el('div', '', '按任意键跳过'); s.id = 'introskip'; UI.root.appendChild(s); }
      c.className = 'y' + y;
      c.innerHTML = y === 2021 ? '<b>2021</b>高中时的原版标题画面 · Transocks.py' : '<b>2026</b>重制版';
    },
    end() { for (const id of ['introcap', 'introskip']) { const e = document.getElementById(id); if (e) e.remove(); } },
    update(dt) {
      this.t += dt;
      if (this.t > 3.1 && !this.glitched) { this.glitched = true; A.sfx('glitch'); A.music('menu'); Fx.shake(0.5); }
      if (this.t > 3.75 && this.glitched !== 2) { this.glitched = 2; this.cap(2026); Fx.flash('#ffffff', 0.5, 0.5); }
      Title.update(dt);
      if (this.t > 5.2) App.toTitle();
    },
    draw(ctx) {
      const t = this.t, fr = Spr.title.frames[Math.min(7, Math.floor(t / 0.38))];
      const wipe = t < 3.1 ? 0 : U.easeInOut(U.clamp((t - 3.1) / 0.65, 0, 1));
      const wx = Math.round(wipe * (W + 30)) - 15;
      // 右侧：仍是 2021 的画面
      if (wipe < 1) {
        ctx.save(); ctx.beginPath(); ctx.rect(Math.max(0, wx), 0, W, H); ctx.clip();
        ctx.drawImage(fr, 0, 0, 140, 80, 0, -2, W, 274);
        if (t > 3.1) {
          // 故障条
          for (let i = 0; i < 9; i++) { const y = (Math.random() * H) | 0, h = 2 + ((Math.random() * 10) | 0); ctx.drawImage(fr, 0, (y / 274) * 80, 140, (h / 274) * 80, (Math.random() * 40 - 20) | 0, y, W, h); }
        }
        ctx.restore();
        if (t > 3.1) { ctx.fillStyle = '#ffffff'; ctx.fillRect(wx - 1, 0, 3, H); Fx.glow(wx, H / 2, 200, '#b47cf5', 1); Fx.glow(wx, 60, 200, '#ffffff', 0.8); Fx.glow(wx, 210, 200, '#ffffff', 0.8); }
      }
    },
  };

  // ---------- 应用状态 ----------
  const App = (TS.App = {
    state: 'load', t: 0, wipe: null, mode: 'voyage',
    async init() {
      view = document.getElementById('view'); vctx = view.getContext('2d');
      world = mk(W, H); wctx = cx(world);
      glow = mk(W / 2, H / 2); gctx = glow.getContext('2d');
      glowS = mk(W / 4, H / 4); bctx = glowS.getContext('2d');
      vig = vignette('#04020c', 0, 0.55); vigRed = vignette('#ff1744', 0, 0.6);
      resize();
      window.addEventListener('resize', resize);
      // 启动画面
      const boot = U.el('div', 'screen', '<div class="t1">TRANSOCKS</div><div class="bar"><i></i></div><div class="t3">正在读取 2021 年的素材…</div>');
      boot.id = 'boot';
      document.getElementById('ui').appendChild(boot);
      const bar = boot.querySelector('.bar i');
      TS.Save.load();
      bar.style.width = '20%';
      // 字体：原版的 arcadeclassic 与 LockClock
      try {
        const f1 = new FontFace('Arcade', 'url(' + TS.ASSETS.font.arcade + ')'), f2 = new FontFace('LockClock', 'url(' + TS.ASSETS.font.clock + ')');
        const loaded = await Promise.race([Promise.all([f1.load(), f2.load()]), new Promise((r) => setTimeout(() => r(null), 2500))]);
        if (loaded) loaded.forEach((f) => document.fonts.add(f));
      } catch (e) {}
      bar.style.width = '50%';
      await Spr.load();
      bar.style.width = '80%';
      // 标志的投影
      Spr.title.logoShadow = Spr.tools.mask(Spr.title.logo, '#0a0420');
      Bg.init();
      A.init(); I.init(); UI.init();
      I.bindTouch(document.getElementById('stage'), () => cssScale);
      const st = TS.Save.data.settings;
      A.setVol(st.music, st.sfx); Fx.shakeMul = st.shake;
      // 网页图标沿用原版：player.png
      try { const ic = mk(32, 32), ix = cx(ic); ix.drawImage(Spr.s.playerIdle.c, 0, 0, 17, 12, -1, 4, 34, 24); const l = document.createElement('link'); l.rel = 'icon'; l.href = ic.toDataURL(); document.head.appendChild(l); } catch (e) {}
      bar.style.width = '100%';
      boot.innerHTML = UI.img(Spr.s.hdch.c, 4) + '<div class="t1">TRANSOCKS</div><div class="t2">点击屏幕 或 按任意键</div><div class="t3">2021 → 2026 重制版 · 建议开启声音</div>';
      this.bootEl = boot;
      this.state = 'boot';
      TS.onGameEnd = (r) => this.onGameEnd(r);
      TS.onBlur = () => { if (this.state === 'game' && G.alive() && !G.paused) this.pause(); };
      const h = location.hash;
      if (h.indexOf('skip') >= 0) { this.bootEl.remove(); this.toTitle(); }
      let last = performance.now();
      const frame = (now) => {
        requestAnimationFrame(frame);
        let dt = (now - last) / 1000; last = now;
        if (dt > 0.1) dt = 0.1; if (dt <= 0) dt = 1 / 120;
        if (!this.manual) this.step(dt);
      };
      requestAnimationFrame(frame);
    },
    step(dt, noRender) {
      try { this.update(dt); if (!noRender) this.render(dt); else TS.Fx.glowQ.length = 0; } catch (e) { if (!this.err) { this.err = e; console.error(e); } }
      I.endFrame();
    },
    update(dt) {
      I.update(dt);
      A.update(dt);
      this.t += dt;
      switch (this.state) {
        case 'boot': if (I.any) { this.bootEl.remove(); A.gesture(); this.state = 'intro'; Bg.set('dusk', true); Intro.start(); } break;
        case 'intro': Intro.update(dt); if (I.any && Intro.t > 0.5) this.toTitle(); break;
        case 'title': Title.update(dt); break;
        case 'game':
          if (I.pause && !G.paused && !UI.top() && G.alive()) this.pause();
          else G.update(dt);
          break;
      }
      const inGame = this.state === 'game';
      if (!(inGame && G.paused)) Bg.update(dt);
      if (!inGame) Fx.update(dt, dt);
      Bg.dim = U.approach(Bg.dim, inGame ? 0.2 : 0, dt * 0.5);
      UI.update(dt);
      const w = this.wipe;
      if (w) { w.t += dt; if (!w.done && w.t >= w.dur / 2) { w.done = true; w.fn(); } if (w.t >= w.dur) this.wipe = null; }
    },
    render() {
      const st = TS.Save.data.settings, inGame = this.state === 'game';
      if (this.state === 'load' || this.state === 'boot') { vctx.fillStyle = '#05030c'; vctx.fillRect(0, 0, view.width, view.height); return; }
      // 1) 像素世界
      Bg.draw(wctx);
      if (this.state === 'intro') { Title.draw(wctx); Intro.draw(wctx); }
      else if (this.state === 'title') Title.draw(wctx);
      else if (inGame) G.draw(wctx);
      // 2) 发光层
      gctx.clearRect(0, 0, glow.width, glow.height);
      if (this.state === 'intro' && Intro.t < 3.1) Fx.glowQ.length = 0; // 2021 的画面不加光晕
      else Fx.drawGlow(gctx);
      // 3) 合成到屏幕
      const VW = view.width, VH = view.height;
      vctx.globalCompositeOperation = 'source-over'; vctx.globalAlpha = 1;
      vctx.imageSmoothingEnabled = false;
      vctx.drawImage(world, 0, 0, VW, VH);
      if (st.bloom) {
        bctx.clearRect(0, 0, glowS.width, glowS.height);
        bctx.drawImage(glow, 0, 0, glowS.width, glowS.height);
        vctx.imageSmoothingEnabled = true; vctx.imageSmoothingQuality = 'high';
        vctx.globalCompositeOperation = 'lighter';
        vctx.globalAlpha = 0.5; vctx.drawImage(glow, 0, 0, VW, VH);
        vctx.globalAlpha = 0.75; vctx.drawImage(glowS, 0, 0, VW, VH);
        vctx.globalCompositeOperation = 'source-over'; vctx.globalAlpha = 1;
      }
      vctx.imageSmoothingEnabled = true;
      vctx.drawImage(vig, 0, 0, VW, VH);
      if (inGame && G.player && !G.over) {
        const f = G.player.shield / G.player.maxShield;
        if (f < 0.3 && !G.player.dead) { vctx.globalAlpha = (0.3 - f) * 2.2 * (0.6 + 0.4 * Math.sin(this.t * 6)); vctx.drawImage(vigRed, 0, 0, VW, VH); vctx.globalAlpha = 1; }
      }
      if (Fx.flashA > 0.004) { vctx.globalAlpha = Math.min(1, Fx.flashA); vctx.fillStyle = Fx.flashCol; vctx.fillRect(0, 0, VW, VH); vctx.globalAlpha = 1; }
      if (st.crt) {
        if (scanS !== SC) { scanS = SC; const c = mk(1, SC); const x = c.getContext('2d'); x.fillStyle = 'rgba(0,0,0,0.22)'; x.fillRect(0, SC - Math.max(1, Math.round(SC / 3)), 1, Math.max(1, Math.round(SC / 3))); scan = vctx.createPattern(c, 'repeat'); }
        vctx.fillStyle = scan; vctx.fillRect(0, 0, VW, VH);
      }
      if (inGame) Fx.drawTexts(vctx, SC, Fx.shakeX, Fx.shakeY);
      // 4) 转场：斜向推进的像素方块
      const w = this.wipe;
      if (w) {
        const half = w.dur / 2, c = w.t < half ? w.t / half : 1 - (w.t - half) / half, B = 20 * SC, cols = Math.ceil(VW / B), rows = Math.ceil(VH / B);
        vctx.fillStyle = '#0a0618';
        for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
          const d = (x + y) / (cols + rows), k = U.clamp(c * 2.1 - (w.t < half ? d : 1 - d) * 1.1, 0, 1);
          if (k <= 0) continue;
          const s = Math.ceil(B * k) + (k >= 1 ? 1 : 0);
          vctx.fillRect(x * B + (B - s) / 2, y * B + (B - s) / 2, s, s);
        }
      }
    },
    wipeTo(fn, dur) { if (this.wipe && !this.wipe.done) return; this.wipe = { t: 0, dur: dur || 0.8, fn, done: false }; },

    toTitle() {
      Intro.end();
      this.state = 'title';
      UI.closeAll(); UI.showHud(false); UI.clearOverlays();
      A.music('menu'); A.duck(false); A.pitchReset();
      UI.open('title');
    },
    startGame(mode, isRetry) {
      const go = () => this.wipeTo(() => {
        this.mode = mode;
        UI.closeAll(); UI.clearOverlays();
        Fx.reset();
        this.state = 'game';
        if (!isRetry) G.retries = 0;
        A.duck(false);
        G.start(mode);
        UI.showHud(true);
      });
      if (!TS.Save.data.seenHow && !isRetry) UI.open('how', { start: go }); else go();
    },
    retry() { G.retries++; this.startGame(G.mode, true); }, // 原版的 times_retry
    quit() {
      this.wipeTo(() => { G.stop(); Fx.reset(); Bg.set('dusk', true); Title.ci = 0; Title.cycleT = 0; this.toTitle(); });
    },
    pause() {
      if (this.state !== 'game' || G.paused || !G.alive()) return;
      G.paused = true; A.duck(true); A.sfx('back');
      UI.open('pause');
    },
    resume() { UI.closeAll(); G.paused = false; A.duck(false); },
    onGameEnd(r) {
      UI.clearOverlays();
      if (r.win) A.music('menu'); else { A.sfx('gameover'); A.music('quiet'); }
      UI.open('result', r);
    },
    fullscreen() {
      try { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen(); } catch (e) {}
    },
  });

  window.addEventListener('keydown', (e) => { if (e.code === 'KeyF' && !(e.target && e.target.tagName === 'INPUT')) App.fullscreen(); });
  App.init();
})();
