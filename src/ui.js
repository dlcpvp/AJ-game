/* TRANSOCKS 重制版 —— 界面：菜单、HUD、升级、暂停、结算、排行榜、档案馆、设置 */
(function () {
  'use strict';
  const TS = window.TS, U = TS.U, D = TS.Data, A = TS.Audio, I = TS.Input, Spr = TS.Spr;
  const G = () => TS.Game, S = () => TS.Save.data;
  const el = U.el, esc = U.esc;

  const UI = (TS.UI = {
    root: null, stack: [], nav: { els: [], i: -1 }, urls: new Map(), lockT: 0, hc: {}, bannerT: 0, captionT: 0, toastQ: [], legacyCv: null, legacyT: 0, dev: '',

    // 把像素画布转成 <img>
    url(c) { let u = this.urls.get(c); if (!u) { u = c.toDataURL(); this.urls.set(c, u); } return u; },
    img(c, zoom, cls) { return '<img class="px ' + (cls || '') + '" draggable="false" src="' + this.url(c) + '" style="width:calc(var(--u)*' + (c.width * (zoom || 1)).toFixed(2) + ');height:calc(var(--u)*' + (c.height * (zoom || 1)).toFixed(2) + ')">'; },
    icon(id, zoom) { const c = Spr.icons[id]; return c ? this.img(c, zoom || 3) : ''; },
    keys() {
      const d = I.device;
      if (d === 'pad') return { fire: 'A', dash: 'B', burst: 'Y', focus: 'LB', pause: 'START', ok: 'A', back: 'B' };
      if (d === 'touch') return { fire: '自动', dash: '穿梭', burst: '心爆', focus: '—', pause: 'II', ok: '点按', back: '返回' };
      return { fire: 'Z', dash: 'X', burst: 'C', focus: 'Shift', pause: 'Esc', ok: 'Enter', back: 'Esc' };
    },

    init() {
      const r = (this.root = document.getElementById('ui'));
      // HUD
      const hud = (this.hud = el('div', 'hidden'));
      hud.id = 'hud';
      hud.innerHTML =
        '<div class="hud-tl"><div class="lbl">SCORE</div><div class="score" id="h-score">0</div><div class="timer" id="h-time">120.00</div>' +
        '<div class="combo" id="h-combo"><span class="mult">x1</span><span class="cnt"></span><div class="cbar"><i></i></div></div></div>' +
        '<div class="hud-tc"><div class="stage" id="h-stage"></div><div class="sub" id="h-sub"></div>' +
        '<div class="boss hidden" id="h-boss"><div class="bname"></div><div class="bbar"><b></b><i></i></div></div></div>' +
        '<div class="hud-tr"><div class="kills" id="h-kills"></div></div>' +
        '<div class="hud-bl"><div class="heartm" id="h-heart">' + this.img(Spr.title.heartGrey, 2) + this.img(Spr.title.heartRed, 2, 'fill') + '</div>' +
        '<div class="keys"><div id="h-burst"></div><div id="h-dashl"></div><div class="dbar" id="h-dash"><i></i></div></div></div>' +
        '<div class="hud-br"><div class="shield" id="h-shield"><div class="slabel">护盾<b>239</b><span>/ 239</span></div><div class="sbar"><b></b><i></i></div></div></div>' +
        '<div class="hud-xp"><span id="h-lv">LV 1</span><div class="xbar"><i></i></div></div>' +
        '<div id="pausebtn"><i></i><i></i></div>';
      r.appendChild(hud);
      hud.querySelector('#pausebtn').addEventListener('click', () => TS.App.pause());
      const q = (s) => hud.querySelector(s);
      this.h = { score: q('#h-score'), time: q('#h-time'), combo: q('#h-combo'), mult: q('#h-combo .mult'), cnt: q('#h-combo .cnt'), cbar: q('#h-combo .cbar i'), stage: q('#h-stage'), sub: q('#h-sub'),
        boss: q('#h-boss'), bname: q('#h-boss .bname'), bbar: q('#h-boss .bbar i'), bbar2: q('#h-boss .bbar b'), bwrap: q('#h-boss .bbar'), kills: q('#h-kills'), heart: q('#h-heart'), hfill: q('#h-heart .fill'),
        burst: q('#h-burst'), dashl: q('#h-dashl'), dash: q('#h-dash'), dashi: q('#h-dash i'), shield: q('#h-shield'), sval: q('#h-shield b'), smax: q('#h-shield span'), sbar: q('#h-shield .sbar i'), sbar2: q('#h-shield .sbar b'),
        lv: q('#h-lv'), xbar: q('.xbar i') };
      // 横幅、字幕、提示
      this.bannerEl = el('div', 'hidden'); this.bannerEl.id = 'banner'; r.appendChild(this.bannerEl);
      this.captionEl = el('div', 'hidden'); this.captionEl.id = 'caption'; r.appendChild(this.captionEl);
      this.hintEl = el('div', 'hidden'); this.hintEl.id = 'hint'; r.appendChild(this.hintEl);
      this.toasts = el('div'); this.toasts.id = 'toasts'; r.appendChild(this.toasts);
      // 触屏按钮
      const t = (this.touch = el('div')); t.id = 'touch';
      t.innerHTML = '<div class="tb" id="t-dash">穿梭</div><div class="tb" id="t-burst">心爆</div>';
      r.appendChild(t);
      t.querySelector('#t-dash').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); I.touchDash = true; });
      t.querySelector('#t-burst').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); I.touchBurst = true; });
    },

    // ---------- 屏幕栈 ----------
    open(name, arg) {
      const node = SCREENS[name].call(this, arg || {});
      node.id = name; node.classList.add('screen');
      this.root.appendChild(node);
      this.stack.push({ name, el: node });
      this.bind(node);
      this.lockT = 0.28;
      return node;
    },
    close(silent) {
      const top = this.stack.pop();
      if (!top) return;
      if (top.el._onClose) top.el._onClose();
      top.el.remove();
      const prev = this.top();
      if (prev) this.bind(prev.el, prev.el._focus);
      else this.nav = { els: [], i: -1 };
      if (!silent) A.sfx('back');
    },
    closeAll() { while (this.stack.length) this.close(true); },
    top() { return this.stack[this.stack.length - 1]; },
    has(name) { return this.stack.some((s) => s.name === name); },
    rebuild(name, arg) {
      // 原地重建（切换标签页、修改设置后刷新）
      const i = this.stack.findIndex((s) => s.name === name);
      if (i < 0) return;
      const old = this.stack[i].el, keep = arg && arg.focus !== undefined ? arg.focus : this.nav.i;
      if (old._onClose) old._onClose();
      const node = SCREENS[name].call(this, arg || {});
      node.id = name; node.classList.add('screen');
      const p = node.querySelector('.enter'); if (p) p.classList.remove('enter');
      old.replaceWith(node);
      this.stack[i].el = node;
      if (i === this.stack.length - 1) this.bind(node, keep);
    },
    bind(node, focusIdx) {
      const els = Array.from(node.querySelectorAll('[data-nav]'));
      this.nav = { els, i: -1 };
      els.forEach((e, i) => {
        if (e._bound) return;
        e._bound = true;
        e.addEventListener('pointerenter', (ev) => { if (ev.pointerType !== 'touch' && this.top() && this.top().el === node) this.focus(i); });
        e.addEventListener('click', (ev) => {
          if (this.top() && this.top().el !== node) return;
          this.focus(i, true);
          if (e._act) e._act(ev); else if (e._adj) e._adj(1);
        });
      });
      let i = focusIdx !== undefined && focusIdx >= 0 && focusIdx < els.length ? focusIdx : els.findIndex((e) => e.hasAttribute('data-default'));
      if (i < 0) i = 0;
      this.focus(i, true);
    },
    focus(i, silent) {
      const n = this.nav;
      if (i === n.i || !n.els[i]) return;
      if (n.els[n.i]) n.els[n.i].classList.remove('focus');
      n.i = i;
      const e = n.els[i];
      e.classList.add('focus');
      const top = this.top(); if (top) top.el._focus = i;
      if (e._onFocus) e._onFocus();
      if (e.scrollIntoView && e.closest('.scroll')) e.scrollIntoView({ block: 'nearest' });
      if (!silent) A.sfx('select');
    },
    move(dx, dy) {
      const n = this.nav, cur = n.els[n.i];
      if (!cur) return;
      if (dx && cur._adj) { cur._adj(dx); return; }
      const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
      let best = -1, bs = 1e9;
      n.els.forEach((e, i) => {
        if (i === n.i) return;
        const b = e.getBoundingClientRect(), bx = b.left + b.width / 2, by = b.top + b.height / 2;
        const prim = dx ? (bx - ax) * dx : (by - ay) * dy, orth = dx ? Math.abs(by - ay) : Math.abs(bx - ax);
        if (prim < 3) return;
        const sc = prim + orth * 2.6;
        if (sc < bs) { bs = sc; best = i; }
      });
      if (best < 0 && dy) {
        // 竖向循环
        let far = -1, fs = -1e9;
        n.els.forEach((e, i) => { const b = e.getBoundingClientRect(), v = (b.top + b.height / 2 - ay) * -dy - Math.abs(b.left + b.width / 2 - ax) * 3; if (v > fs && i !== n.i) { fs = v; far = i; } });
        if (far >= 0 && fs > 3) best = far;
      }
      if (best >= 0) this.focus(best);
    },

    update(dt) {
      // 设备切换时刷新按键提示
      if (I.device !== this.dev) { this.dev = I.device; this.hc = {}; }
      if (this.lockT > 0) this.lockT -= dt;
      const top = this.top(), n = I.nav;
      if (top) {
        if (n.up) this.move(0, -1); else if (n.down) this.move(0, 1);
        if (n.left) this.move(-1, 0); else if (n.right) this.move(1, 0);
        if (top.el._keys) top.el._keys();
        if (this.lockT <= 0) {
          if (n.ok) { const e = this.nav.els[this.nav.i]; if (e) { if (e._act) e._act(); else if (e._adj) e._adj(1); } }
          else if (n.back && top.el._back) top.el._back();
        }
      }
      if (this.bannerT > 0) { this.bannerT -= dt; if (this.bannerT <= 0.4) this.bannerEl.classList.add('out'); if (this.bannerT <= 0) this.bannerEl.classList.add('hidden'); }
      if (this.captionT > 0) { this.captionT -= dt; if (this.captionT <= 0) this.captionEl.classList.add('hidden'); }
      if (this.hintT > 0 && !(G().paused)) { this.hintT -= dt; if (this.hintT <= 0) this.hintEl.classList.add('hidden'); }
      if (!this.hud.classList.contains('hidden')) this.updateHud();
      if (this.legacyCv) {
        this.legacyT += dt;
        const f = Spr.title.frames[Math.floor(this.legacyT / 0.67) % 8]; // 原版：每帧停留 10 tick @15fps
        this.legacyCv.getContext('2d').drawImage(f, 0, 0);
      }
    },

    // ---------- HUD ----------
    showHud(on) { this.hud.classList.toggle('hidden', !on); this.touch.classList.toggle('on', !!on); this.hc = {}; },
    set(key, val, fn) { if (this.hc[key] !== val) { this.hc[key] = val; fn(val); } },
    updateHud() {
      const g = G(), p = g.player, h = this.h, d = g.dir;
      if (!p || !d) return;
      this.set('score', Math.round(g.score), (v) => (h.score.textContent = U.fmt(v)));
      const classic = g.mode === 'classic';
      this.set('time', classic ? g.timeLeft.toFixed(2) : U.time(g.t, true), (v) => (h.time.textContent = v));
      this.set('hot', classic && g.timeLeft <= 10 && g.timeLeft > 0, (v) => h.time.classList.toggle('hot', v));
      this.set('comboOn', g.combo >= 3, (v) => h.combo.classList.toggle('on', v));
      this.set('mult', g.tier, (v) => { h.mult.textContent = 'x' + g.mult(); h.combo.className = 'combo t' + v + (g.combo >= 3 ? ' on' : ''); });
      this.set('cnt', g.combo, (v) => (h.cnt.textContent = v + ' 连击'));
      this.set('cbar', Math.round(g.comboFrac() * 40), (v) => (h.cbar.style.width = v * 2.5 + '%'));
      this.set('stage', d.label, (v) => (h.stage.textContent = v));
      this.set('sub', d.sub, (v) => (h.sub.textContent = v));
      // 头目血条
      const b = g.boss;
      this.set('boss', b ? b.id : 0, (v) => {
        h.boss.classList.toggle('hidden', !v);
        if (v) {
          h.bname.textContent = b.def.name;
          h.bwrap.querySelectorAll('u').forEach((x) => x.remove());
          if (b.type === 'bigred') for (const f of [33.3, 66.6]) { const u = el('u'); u.style.left = f + '%'; h.bwrap.appendChild(u); }
          else { const u = el('u'); u.style.left = '45%'; h.bwrap.appendChild(u); }
        }
      });
      if (b) this.set('bhp', Math.round((Math.max(0, b.hp) / b.maxHp) * 400), (v) => { h.bbar.style.width = v / 4 + '%'; h.bbar2.style.width = v / 4 + '%'; });
      this.set('kills', g.stats.kills + (classic ? 'c' : ''), () => {
        const k = g.stats.kills;
        h.kills.innerHTML = '击杀<b>' + k + '</b>' + (classic ? (k > 33 ? '<small class="beat">已超越 2021 年的纪录 33</small>' : '<small>2021 年的纪录 33</small>') : '');
      });
      // 心爆
      const hp = Math.round(p.heart);
      this.set('heart', hp, (v) => { h.hfill.style.clipPath = 'inset(' + (100 - v) + '% 0 0 0)'; h.heart.classList.toggle('ready', v >= 100); if (this.touch) this.touch.querySelector('#t-burst').classList.toggle('rdy', v >= 100); });
      const k = this.keys();
      this.set('burstl', (hp >= 100 ? 'r' : 'n') + this.dev, () => (h.burst.innerHTML = hp >= 100 ? '<span class="rdy">心爆就绪</span> <kbd>' + k.burst + '</kbd>' : '心爆 <kbd>' + k.burst + '</kbd>'));
      this.set('dashl', this.dev, () => (h.dashl.innerHTML = '穿梭 <kbd>' + k.dash + '</kbd>'));
      const df = p.st.dashCd > 0 ? 1 - U.clamp(p.dashCd / p.st.dashCd, 0, 1) : 1;
      this.set('dash', Math.round(df * 30), (v) => { h.dashi.style.width = (v / 30) * 100 + '%'; h.dash.classList.toggle('cd', v < 30); });
      // 护盾（位置与原版一致：右下角）
      this.set('sval', Math.ceil(p.shield), (v) => { h.sval.textContent = v; const f = (v / p.maxShield) * 100; h.sbar.style.width = f + '%'; h.sbar2.style.width = f + '%'; h.shield.classList.toggle('low', v / p.maxShield < 0.3); });
      this.set('smax', p.maxShield, (v) => (h.smax.textContent = '/ ' + v));
      this.set('lv', p.lvl, (v) => (h.lv.textContent = 'LV ' + v));
      this.set('xp', Math.round((p.xp / p.xpNext) * 200), (v) => (h.xbar.style.width = v / 2 + '%'));
    },
    pulse(which) {
      const e = which === 'heart' ? this.h.heart : this.h.shield;
      e.classList.remove('pulse'); void e.offsetWidth; e.classList.add('pulse');
    },
    banner(a, b, kind, dur) {
      const e = this.bannerEl;
      e.className = (kind || 'stage') + (/^[\x20-\x7e]+$/.test(a) ? ' arcfont' : '');
      e.innerHTML = '<div class="bg"></div><div class="a">' + esc(a) + '</div><div class="b">' + esc(b || '') + '</div>';
      this.bannerT = dur || 2.6;
    },
    caption(text, dur, small) {
      const e = this.captionEl;
      e.className = small ? 'small' : '';
      e.textContent = text;
      // 重新触发淡入动画
      e.style.animation = 'none'; void e.offsetWidth; e.style.animation = '';
      this.captionT = dur || 3;
    },
    hint(html, dur) {
      const e = this.hintEl;
      e.className = ''; e.innerHTML = html;
      e.style.animation = 'none'; void e.offsetWidth; e.style.animation = '';
      this.hintT = dur || 6;
    },
    toast(title, text, kind) {
      const t = el('div', 'toast ' + (kind || ''), '<b>' + esc(title) + '</b><span>' + esc(text || '') + '</span>');
      this.toasts.appendChild(t);
      setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 320); }, 3600);
    },
    clearOverlays() { this.bannerT = 0; this.captionT = 0; this.hintT = 0; this.bannerEl.classList.add('hidden'); this.captionEl.classList.add('hidden'); this.hintEl.classList.add('hidden'); },
    levelUp(opts, reward, cb) { this.open('levelup', { opts, reward, cb }); },
    buildRow(up) {
      let h = '';
      for (const u of D.UPGRADES) { const lv = up[u.id] || 0; if (lv) h += '<div class="b" title="' + u.name + '">' + this.icon(u.icon, 1) + '<em>' + lv + '</em></div>'; }
      return h;
    },
  });

  // 便捷：创建带行为的按钮
  function btn(label, small, cls, act) {
    const b = el('div', 'btn ' + (cls || ''), esc(label) + (small ? '<small>' + esc(small) + '</small>' : ''));
    b.setAttribute('data-nav', '');
    b._act = () => { A.sfx('confirm'); act(); };
    return b;
  }
  function panel(cls, html) { const s = el('div', 'dim'); const p = el('div', 'panel enter ' + (cls || ''), html); s.appendChild(p); s._p = p; return s; }

  const SCREENS = {
    // ---------- 标题菜单 ----------
    title() {
      const s = el('div'), st = S();
      s.innerHTML = '<div class="tag">穿梭 <span>REMASTERED</span> 2021 → 2026</div><div class="menu"></div><div class="panel info"></div>' +
        '<div class="foot"><span>原作 Jason Xiao · Alex Li · 2021.03.07 &nbsp;|&nbsp; 重制版 ' + TS.VERSION + '</span><span class="kh"></span></div>';
      const menu = s.querySelector('.menu'), info = s.querySelector('.info'), k = this.keys();
      s.querySelector('.kh').innerHTML = I.device === 'touch' ? '点按选择' : '<kbd>↑</kbd><kbd>↓</kbd> 选择 &nbsp; <kbd>' + k.ok + '</kbd> 确认';
      const best = (m) => { const b = st.boards[m][0]; return b ? U.fmt(b.score) : '—'; };
      const sp = (n, z) => this.img(Spr.s[n].c, z || 1);
      const art = (id) => ({
        voyage: sp('chief', 0.5) + sp('matriarchA', 0.5) + sp('bigred', 0.36),
        classic: sp('ogre') + sp('cyclopsA') + sp('ogre') + sp('cyclopsB'),
        endless: sp('impA') + sp('jellyA') + sp('frost') + sp('emberA') + sp('mineA') + sp('golden'),
        board: sp('gemBig', 2) + sp('gem', 2) + sp('gemBig', 2),
        archive: this.img(Spr.title.heartGrey, 1) + this.img(Spr.title.heartRed, 1),
        how: sp('playerIdle', 1.5) + sp('shot', 1.5),
        settings: sp('buddy', 2),
      }[id] || '');
      const items = [
        { id: 'voyage', cls: 'go', run: () => TS.App.startGame('voyage'), best: () => '<span>最高分<b>' + best('voyage') + '</b></span><span>通关<b>' + st.stats.voyageClears + '</b></span>' },
        { id: 'classic', run: () => TS.App.startGame('classic'), best: () => '<span>最高分<b>' + best('classic') + '</b></span><span>最多击杀<b>' + st.stats.classicBestKills + '</b></span><span>2021 纪录<b>33</b></span>' },
        { id: 'endless', run: () => TS.App.startGame('endless'), best: () => '<span>最高分<b>' + best('endless') + '</b></span><span>最远<b>' + st.stats.endlessBestWave + '</b>波</span>' },
        { id: 'board', name: '排行榜', en: 'RANKING', desc: '每个模式保留前十名。排序规则沿用原版：分数优先，其次时间，再次重试次数。2021 年留下的那份纪录也还在。', run: () => this.open('board') },
        { id: 'archive', name: '档案馆', en: 'ARCHIVE', desc: '敌人图鉴、成就，以及 2021 年原版的素材与“当年 / 现在”对照。', run: () => this.open('archive') },
        { id: 'how', name: '操作说明', en: 'HOW TO PLAY', desc: '移动、穿梭、擦弹、心爆、专注——两分钟看完。', run: () => this.open('how') },
        { id: 'settings', name: '设置', en: 'OPTIONS', desc: '音量、难度、画面特效、自动开火、全屏。', run: () => this.open('settings') },
      ];
      for (const it of items) {
        const m = D.MODES[it.id] || it;
        const b = btn(m.name, m.en, it.cls, it.run);
        b._onFocus = () => {
          info.innerHTML = '<div class="txt"><div class="en">' + m.en + '</div><div class="nm">' + m.name + '</div><div class="ds">' + m.desc + '</div>' + (it.best ? '<div class="best">' + it.best() + '</div>' : '') + '</div><div class="art">' + art(it.id) + '</div>';
        };
        menu.appendChild(b);
      }
      return s;
    },

    // ---------- 操作说明 ----------
    how(arg) {
      const k = this.keys(), pad = I.device === 'pad';
      const s = panel('wide auto',
        '<h2>操作说明 <small>HOW TO PLAY</small></h2><div class="how">' +
        '<div class="ctl">' +
        '<div><b>移动</b>' + (pad ? '<kbd>左摇杆</kbd>' : '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd><span>或方向键</span>') + '</div>' +
        '<div><b>射击</b><kbd>' + k.fire + '</kbd><span>默认自动开火</span></div>' +
        '<div><b>穿梭</b><kbd>' + k.dash + '</kbd>' + (pad ? '' : '<span>或 K / 空格</span>') + '</div>' +
        '<div><b>心爆</b><kbd>' + k.burst + '</kbd>' + (pad ? '' : '<span>或 L</span>') + '</div>' +
        '<div><b>专注</b><kbd>' + k.focus + '</kbd><span>慢速 · 显示判定点</span></div></div>' +
        '<div><h4>' + this.img(Spr.s.playerIdle.c, 1) + '穿梭</h4><p>向移动方向冲刺一小段，全程无敌。<b>穿过敌人</b>会造成伤害、返还一半冷却、给爱心充能——这是这款游戏名字的由来，也是最重要的保命与进攻手段。</p></div>' +
        '<div><h4>' + this.img(Spr.title.heartRed, 0.8) + '心爆</h4><p>击杀、擦弹、穿梭都会让左下角的爱心由灰变红。充满后释放：清空全屏弹幕并重创所有敌人。和原版标题画面里那颗慢慢变红的心是同一颗。</p></div>' +
        '<div><h4>' + this.img(Spr.eb.pink[2].c, 1) + '擦弹与判定</h4><p>真正会被击中的只有身体中心的一个小点。让子弹贴着身体飞过叫“擦弹”，会加分、充能。按住专注键可以看见判定点。</p></div>' +
        '<div><h4>' + this.img(Spr.s.gem.c, 1.4) + '星屑与强化</h4><p>敌人掉落星屑，集满升级，三选一强化。连续击杀会累积连击倍率，被击中则清零。护盾初始 239 点——和 2021 年一样。</p></div>' +
        '</div><div class="footrow"><span class="hint">' + (arg.start ? '准备好了就出发 · 随时可以在暂停菜单里再看一遍' : '<kbd>F</kbd> 切换全屏') + '</span></div>');
      const row = s.querySelector('.footrow');
      if (arg.start) row.appendChild(btn('出发', 'GO', 'go', () => { S().seenHow = true; TS.Save.commit(); arg.start(); }));
      else row.appendChild(btn('返回', 'BACK', '', () => this.close()));
      s._back = () => { if (arg.start) { S().seenHow = true; TS.Save.commit(); arg.start(); } else this.close(); };
      return s;
    },

    // ---------- 设置 ----------
    settings() {
      const st = S().settings, s = panel('wide', '<h2>设置 <small>OPTIONS</small></h2><div class="body"><div class="scroll opts"></div></div><div class="footrow"><span class="hint"><kbd>←</kbd><kbd>→</kbd> 调整</span></div>');
      const list = s.querySelector('.opts');
      const apply = () => { A.setVol(st.music, st.sfx); TS.Fx.shakeMul = st.shake; TS.Save.commit(); };
      const seg = (v) => { let h = '<div class="seg">'; for (let i = 1; i <= 10; i++) h += '<i class="' + (i <= Math.round(v * 10) ? 'on' : '') + '"></i>'; return h + '</div>'; };
      const opt = (label, sub, render, adj) => {
        const o = el('div', 'opt');
        o.setAttribute('data-nav', '');
        const draw = () => (o.innerHTML = '<div class="ol">' + label + (sub ? '<small>' + sub + '</small>' : '') + '</div><span class="arr">&lt;</span><div class="ov ' + (render.cn ? 'cn' : '') + '">' + render() + '</div><span class="arr">&gt;</span>');
        o._adj = (d) => { adj(d); apply(); draw(); A.sfx('select'); };
        draw();
        list.appendChild(o);
      };
      const cn = (f) => { f.cn = true; return f; };
      const onoff = (v) => (v ? '开' : '关');
      opt('音乐音量', '原版主题曲 bgm.mp3 与头目战音乐', () => seg(st.music), (d) => (st.music = U.clamp(Math.round(st.music * 10 + d) / 10, 0, 1)));
      opt('音效音量', '', () => seg(st.sfx), (d) => (st.sfx = U.clamp(Math.round(st.sfx * 10 + d) / 10, 0, 1)));
      opt('难度', D.DIFFS[st.difficulty].tip, cn(() => D.DIFFS[st.difficulty].name), (d) => { st.difficulty = (st.difficulty + d + 3) % 3; this.rebuild('settings'); });
      opt('自动开火', '关闭后需要按住射击键', cn(() => onoff(st.autofire)), () => (st.autofire = !st.autofire));
      opt('画面震动', '', cn(() => ['关', '弱', '标准'][st.shake === 0 ? 0 : st.shake < 1 ? 1 : 2]), (d) => { const a = [0, 0.5, 1], i = (a.indexOf(st.shake) + d + 3) % 3; st.shake = a[i]; });
      opt('光晕特效', '子弹与爆炸的柔光', cn(() => onoff(st.bloom)), () => (st.bloom = !st.bloom));
      opt('扫描线', '复古显像管风格', cn(() => onoff(st.crt)), () => (st.crt = !st.crt));
      opt('常显判定点', '不按专注键也显示中心判定点', cn(() => onoff(st.hitbox)), () => (st.hitbox = !st.hitbox));
      opt('全屏', '', cn(() => onoff(!!document.fullscreenElement)), () => { TS.App.fullscreen(); setTimeout(() => this.rebuild('settings'), 300); });
      const row = s.querySelector('.footrow');
      const right = el('div', 'row');
      right.appendChild(btn('清除存档', '', 'quit', () => this.open('confirm', { text: '清除所有排行榜、成就和图鉴记录？<br>这个操作无法撤销。', yes: '清除', act: () => { TS.Save.reset(); A.setVol(S().settings.music, S().settings.sfx); this.close(true); this.rebuild('settings'); this.toast('存档已清除', ''); } })));
      right.appendChild(btn('返回', 'BACK', '', () => this.close()));
      row.appendChild(right);
      s._back = () => this.close();
      return s;
    },

    confirm(arg) {
      const s = panel('', '<p>' + arg.text + '</p><div class="acts"></div>');
      const a = s.querySelector('.acts');
      const no = btn('取消', '', '', () => this.close()); no.setAttribute('data-default', '');
      a.appendChild(no);
      a.appendChild(btn(arg.yes || '确定', '', 'quit', () => arg.act()));
      s._back = () => this.close();
      return s;
    },

    // ---------- 排行榜 ----------
    board(arg) {
      const tab = arg.tab || 'voyage', hi = arg.hi;
      const s = panel('wide', '<h2>排行榜 <small>RANKING · TOP 10</small></h2><div class="tabs"></div><div class="body"><div class="scroll"></div></div><div class="footrow"><span class="hint">排序沿用原版：分数 → 时间 → 重试次数</span></div>');
      const tabs = s.querySelector('.tabs'), body = s.querySelector('.scroll');
      const defs = [['voyage', '远征'], ['classic', '经典 120 秒'], ['endless', '无尽长夜'], ['legacy', '2021 原版']];
      defs.forEach(([id, name], i) => {
        const t = el('div', 'tab' + (id === tab ? ' on' : ''), name);
        t.setAttribute('data-nav', ''); if (id === tab) t.setAttribute('data-default', '');
        t._act = () => { A.sfx('select'); this.rebuild('board', { tab: id, hi, focus: i }); };
        tabs.appendChild(t);
      });
      if (tab === 'legacy') {
        let h = '<table class="board"><tr><th>#</th><th>SCORE（击杀数）</th><th>RETRY</th><th>TIME</th></tr>';
        TS.LEGACY_BOARD.forEach((r, i) => (h += '<tr><td class="rk">' + (i + 1) + '</td><td class="n">' + r.score + '</td><td class="n">' + r.retry + '</td><td class="n">' + r.time.toFixed(2) + '</td></tr>'));
        body.innerHTML = h + '</table><p class="hint" style="margin-top:calc(var(--u)*3)">原样取自 Transocks.py_log1.txt。那时一击杀算一分，名字输入框只会把名字 print 出来，所以这份榜单没有名字。<br>去「经典 120 秒」试试，能不能超过第一名的 33。</p>';
      } else {
        const list = S().boards[tab];
        if (!list.length) body.innerHTML = '<div class="empty">还没有记录。<br>打一局，把名字写上来。</div>';
        else {
          let h = '<table class="board"><tr><th>#</th><th>名字</th><th>分数</th><th>评级</th><th>击杀</th><th>连击</th><th>' + (tab === 'endless' ? '波次' : '时间') + '</th><th>重试</th></tr>';
          list.forEach((r, i) => (h += '<tr class="' + (r.id === hi ? 'me' : '') + '"><td class="rk">' + (i + 1) + '</td><td>' + esc(r.name) + (r.win ? ' ★' : '') + '</td><td class="n">' + U.fmt(r.score) + '</td><td class="rnk">' + r.rank + '</td><td class="n">' + r.kills + '</td><td class="n">' + r.combo +
            '</td><td class="n">' + (tab === 'endless' ? r.wave : U.time(r.time)) + '</td><td class="n">' + r.retry + '</td></tr>'));
          body.innerHTML = h + '</table>';
        }
      }
      s.querySelector('.footrow').appendChild(btn('返回', 'BACK', '', () => this.close()));
      s._back = () => this.close();
      return s;
    },

    // ---------- 档案馆 ----------
    archive(arg) {
      const tab = arg.tab || 'codex', st = S();
      const got = D.ACH.filter((a) => st.ach[a.id]).length;
      const s = panel('wide', '<h2>档案馆 <small>ARCHIVE</small></h2><div class="tabs"></div><div class="body"><div class="scroll"></div></div><div class="footrow"><span class="hint">累计击杀 ' + U.fmt(st.stats.kills) + ' · 累计穿梭 ' + U.fmt(st.stats.weaves) + ' · 最高连击 ' + st.stats.bestCombo + ' · 游玩 ' + U.time(st.stats.playTime) + '</span></div>');
      const tabs = s.querySelector('.tabs'), body = s.querySelector('.scroll');
      [['codex', '图鉴'], ['ach', '成就 ' + got + '/' + D.ACH.length], ['legacy', '2021 原版']].forEach(([id, name], i) => {
        const t = el('div', 'tab' + (id === tab ? ' on' : ''), name);
        t.setAttribute('data-nav', ''); if (id === tab) t.setAttribute('data-default', '');
        t._act = () => { A.sfx('select'); this.rebuild('archive', { tab: id, focus: i }); };
        tabs.appendChild(t);
      });
      if (tab === 'codex') {
        let h = '<div class="codex">';
        for (const id in D.ENEMIES) {
          const e = D.ENEMIES[id], n = st.codex[id] || 0, c = Spr.s[e.spr[0]].c;
          const z = c.width > 100 ? 28 / c.width : c.width > 40 ? 24 / c.height : c.width > 18 ? 1 : 1.6;
          h += '<div class="cx' + (n ? '' : ' locked') + '"><div class="pic">' + this.img(c, z) + '</div><div><div class="nm">' + (n ? e.name : '？？？') +
            (n ? (e.boss ? '<em>头目</em>' : e.isNew ? '<em class="new">新</em>' : '<em class="old">2021</em>') : '') + '</div><div class="ds">' + (n ? e.desc : '尚未击败。') + '</div>' + (n ? '<div class="kc">× ' + n + '</div>' : '') + '</div></div>';
        }
        body.innerHTML = h + '</div>';
      } else if (tab === 'ach') {
        let h = '<div class="achs">';
        for (const a of D.ACH) h += '<div class="ach' + (st.ach[a.id] ? ' got' : '') + '"><b>' + (st.ach[a.id] ? '★ ' : '☆ ') + a.name + '</b><span>' + a.desc + '</span></div>';
        body.innerHTML = h + '</div>';
      } else {
        const A0 = TS.ASSETS.img, im = (k, hgt) => '<img class="px" draggable="false" src="' + A0[k] + '" style="height:calc(var(--u)*' + hgt + ')">';
        body.innerHTML = '<div class="legacyw"><div class="l"><canvas class="px" width="140" height="80"></canvas>' +
          '<div class="cap">2021 年的标题画面，8 帧循环（background1–8.png）。日夜交替，爱心由灰变红，最后两帧 S 还会翻面。重制版的标志就是从这张图里抠出来的手写字。</div>' +
          '<div class="sprites">' + im('player', 9) + im('bullet', 13) + im('mob1', 22) + im('mob2a', 22) + im('boss', 11) + '</div>' +
          '<div class="cap">原版精灵：player / bullet / mob1 / mob2.1 / boss.png</div></div>' +
          '<div class="r"><h4>当年 / 现在</h4><table class="vs"><tr><td>2021</td><td>2026</td></tr>' +
          '<tr><td>Boss 类整段被注释掉</td><td>大红作为最终头目登场，三个阶段</td></tr>' +
          '<tr><td>“特殊子弹”被注释掉</td><td>成为强化「弹跳弹」，也是大红的招式</td></tr>' +
          '<tr><td>controller.py 写好了没接上</td><td>完整的手柄支持（含震动）</td></tr>' +
          '<tr><td>名字输入框只会 print</td><td>可以记名的前十排行榜</td></tr>' +
          '<tr><td>bullet.png、mob2.2.png 没用上</td><td>追踪箭；独眼的两帧动画</td></tr>' +
          '<tr><td>按一下 Z 打一发</td><td>自动连射 + 穿梭 + 心爆</td></tr>' +
          '<tr><td>300 帧、怪每帧横移 9 像素</td><td>按时间步进，速度可读可躲</td></tr>' +
          '<tr><td>死亡时分数清零</td><td>分数保留，带评级与统计</td></tr>' +
          '<tr><td>护盾 239 · 撞击 80 · 倒计时 120</td><td>原样保留</td></tr></table>' +
          '<p class="hint" style="margin-top:calc(var(--u)*3)">原作：Jason Xiao、Alex Li —— Transocks，2021 年 3 月 7 日。<br>主题曲 bgm.mp3 与全部原版图片均原样沿用。</p></div></div>';
        this.legacyCv = body.querySelector('canvas'); this.legacyT = 0;
        s._onClose = () => (this.legacyCv = null);
      }
      s.querySelector('.footrow').appendChild(btn('返回', 'BACK', '', () => this.close()));
      s._back = () => this.close();
      return s;
    },

    // ---------- 升级三选一 ----------
    levelup(arg) {
      const g = G(), p = g.player, s = el('div', 'dim');
      s.innerHTML = '<div class="lt"><b>' + (arg.reward ? 'REWARD' : 'LEVEL UP') + '</b><span>' + (arg.reward ? '头目战利品 · 选择一项强化' : '等级 ' + p.lvl + ' · 选择一项强化') + '</span></div><div class="cards"></div><div class="build">' + this.buildRow(p.up) + '</div>';
      const cards = s.querySelector('.cards');
      const cat = { atk: '攻击', def: '防御', util: '机动' };
      arg.opts.forEach((u, i) => {
        const lv = p.up[u.id] || 0, c = el('div', 'card');
        let pips = '';
        for (let k = 0; k < u.max; k++) pips += '<i class="' + (k < lv ? 'on' : k === lv ? 'new' : '') + '"></i>';
        c.innerHTML = '<div class="cat ' + u.cat + '">' + cat[u.cat] + '</div><div class="ckey">' + (i + 1) + '</div><div class="icon">' + this.icon(u.icon, 3) + '</div><div class="cname">' + u.name + '</div><div class="pips">' + pips + '</div><div class="cdesc">' + D.upDesc(u, lv + 1) + '</div>' + (u.note ? '<div class="cnote">' + u.note + '</div>' : '');
        c.setAttribute('data-nav', ''); if (i === 1) c.setAttribute('data-default', '');
        c._act = () => { if (s._done) return; s._done = true; this.close(true); arg.cb(u.id); };
        cards.appendChild(c);
      });
      s._keys = () => { for (let i = 0; i < arg.opts.length; i++) if (I.hit['Digit' + (i + 1)] || I.hit['Numpad' + (i + 1)]) { const c = this.nav.els[i]; if (c && this.lockT <= 0) c._act(); } };
      return s;
    },

    // ---------- 暂停 ----------
    pause() {
      const g = G(), s = panel('', '<div class="pt">PAUSED</div><div class="tip">' + U.pick(D.TIPS) + '</div><div class="blist"></div><div class="build" style="margin-top:calc(var(--u)*4)">' + this.buildRow(g.player.up) + '</div>');
      const l = s.querySelector('.blist');
      l.appendChild(btn('继续', 'CONTINUE', 'go', () => TS.App.resume()));
      l.appendChild(btn('重新开始', 'RETRY', '', () => this.open('confirm', { text: '放弃这一局，重新开始？', yes: '重新开始', act: () => TS.App.retry() })));
      l.appendChild(btn('操作说明', 'HOW TO', '', () => this.open('how')));
      l.appendChild(btn('设置', 'OPTIONS', '', () => this.open('settings')));
      l.appendChild(btn('退出', 'QUIT', 'quit', () => this.open('confirm', { text: '退出到标题画面？<br>这一局的进度不会保留。', yes: '退出', act: () => TS.App.quit() })));
      s._back = () => { A.sfx('confirm'); TS.App.resume(); };
      return s;
    },

    // ---------- 通关结尾 ----------
    ending(arg) {
      const s = el('div', 'ending');
      s.innerHTML = '<div class="top"><div class="e e1">破 晓</div><div class="e e2">怪物退回了洞顶。海之心红得像一颗小小的太阳。</div></div>' +
        '<div class="bot"><div class="e e3">' + this.img(Spr.title.logoNative, 1.2) + '</div>' +
        '<div class="e e4"><span>原作 · 2021</span><b>Jason Xiao &nbsp;·&nbsp; Alex Li</b><span>重制 · 2026</span></div>' +
        '<div class="e e6">「可以重写了」<small>—— 2021 年留在这个仓库里的一条提交记录</small></div>' +
        '<div class="e e7">五年后，它被重写了。谢谢你把它留到今天。</div></div><div class="skip">' + (I.device === 'touch' ? '点按继续' : '按 <kbd>' + this.keys().ok + '</kbd> 继续') + '</div>';
      let done = false;
      const fin = () => { if (done) return; done = true; clearTimeout(tm); this.close(true); arg.done(); };
      const tm = setTimeout(fin, 15500);
      const b = el('div', 'skiphit'); b.setAttribute('data-nav', ''); b._act = fin; s.appendChild(b);
      s._back = fin;
      return s;
    },

    // ---------- 结算 ----------
    result(r) {
      const st = S(), mode = D.MODES[r.mode], win = r.win;
      const title = win ? (r.mode === 'classic' ? 'TIME UP' : 'CLEAR') : 'GAME OVER';
      const sub = win ? (r.mode === 'classic' ? '守住了 120 秒' : '破晓 · 远征完成') : r.mode === 'voyage' ? '倒在了 ' + D.STAGES[r.stage].night + ' · ' + D.STAGES[r.stage].name : r.mode === 'endless' ? '倒在了第 ' + r.wave + ' 波' : '撑了 ' + r.time.toFixed(2) + ' 秒';
      const s = panel('', '<div class="top"><div class="ttl"><b>' + title + '</b><span>' + mode.name + ' · ' + sub + '</span></div><div class="rank ' + r.rank + '"><b>' + r.rank + '</b><span>评级</span></div></div>' +
        '<div class="big"><label>SCORE</label><b>' + U.fmt(r.score) + '</b>' + (win && r.mode !== 'endless' ? '<em>含剩余护盾奖励 ' + r.shield + ' × 30</em>' : '') + '</div>' +
        '<div class="stats"><div>击杀<b>' + r.kills + '</b></div><div>最高连击<b>' + r.maxCombo + '</b></div><div>擦弹<b>' + r.grazes + '</b></div><div>穿梭命中<b>' + r.weaves + '</b></div>' +
        '<div>时间<b>' + U.time(r.time) + '</b></div><div>等级<b>' + r.level + '</b></div><div>被击中<b>' + r.hits + '</b></div><div>重试<b>' + r.retry + '</b></div></div>' +
        (r.mode === 'classic' ? '<div class="legacy">' + (r.kills > 33 ? '2021 年排行榜的第一名是 <b>33</b> 只。这一局你打了 <b>' + r.kills + '</b> 只——五年前的自己被超过了。' : '2021 年排行榜的第一名是 <b>33</b> 只，这一局是 <b>' + r.kills + '</b> 只。还差 ' + (34 - r.kills) + ' 只就能超过当年的自己。') + '</div>' : '') +
        '<div class="entry"></div><div class="acts"></div>');
      s.classList.add(win ? 'win' : 'lose');
      const entry = s.querySelector('.entry'), acts = s.querySelector('.acts');
      let savedId = null;
      const hasEntry = r.score > 0 && TS.Save.wouldRank(r.mode, r.score);
      if (hasEntry) {
        entry.innerHTML = '<label>进入前十！留下名字：</label><input maxlength="10" spellcheck="false" autocomplete="off" placeholder="名字">';
        const inp = entry.querySelector('input');
        inp.value = st.name || '';
        const save = () => {
          if (savedId) return;
          const name = (inp.value || '').trim().slice(0, 10) || '无名守夜人';
          st.name = name;
          const e = { name, score: r.score, kills: r.kills, combo: r.maxCombo, time: Math.round(r.time * 100) / 100, retry: r.retry, rank: r.rank, wave: r.wave, win: r.win };
          const pos = TS.Save.addScore(r.mode, e);
          savedId = e.id;
          A.sfx('pick');
          entry.innerHTML = '<label>已记录 · 「' + esc(name) + '」排在第 ' + (pos + 1) + ' 名</label>';
          this.bind(s, 0);
        };
        inp.setAttribute('data-nav', '');
        inp._act = () => inp.focus();
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); inp.blur(); save(); } e.stopPropagation(); });
        const sb = btn('记录', 'SAVE', 'go', save);
        sb.setAttribute('data-default', '');
        entry.appendChild(sb);
      } else entry.remove();
      const retry = btn('再来一局', 'RETRY', 'go', () => TS.App.retry());
      if (!hasEntry) retry.setAttribute('data-default', '');
      acts.appendChild(retry);
      acts.appendChild(btn('排行榜', 'RANKING', '', () => this.open('board', { tab: r.mode, hi: savedId })));
      acts.appendChild(btn('退出', 'QUIT', 'quit', () => TS.App.quit()));
      return s;
    },
  };
})();
