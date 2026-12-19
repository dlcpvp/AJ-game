/* TRANSOCKS 重制版 —— 核心玩法：玩家、子弹、碰撞、连击、掉落、成长 */
(function () {
  'use strict';
  const TS = window.TS, U = TS.U, W = TS.W, H = TS.H, Fx = TS.Fx, Spr = TS.Spr, D = TS.Data, A = TS.Audio, I = TS.Input;
  const DASH_SPD = 330, DASH_TIME = 0.15, COMBO_TIME = 3.6, SHIELD_MAX = 239; // 239：原版 player.shield 的初始值
  const TIERS = [0, 10, 25, 50, 100, 200], MULTS = [1, 1.5, 2, 3, 4, 5];
  let uid = 1;

  const G = (TS.Game = {
    active: false, mode: 'voyage', paused: false, over: false,
    enemies: [], shots: [], bullets: [], picks: [], lasers: [],
    player: null, boss: null, score: 0, combo: 0, comboT: 0, tier: 0,
    t: 0, realT: 0, ts: 1, tsTarget: 1, slowT: 0, hitStop: 0, pendingLevel: 0, gemChain: 0, gemChainT: 0,
    stats: null, diff: D.DIFFS[1], retries: 0, timeLeft: 0,

    start(mode) {
      const S = TS.Save.data;
      this.mode = mode; this.diff = D.DIFFS[S.settings.difficulty] || D.DIFFS[1];
      this.enemies.length = 0; this.shots.length = 0; this.bullets.length = 0; this.picks.length = 0; this.lasers.length = 0;
      Fx.reset();
      this.score = 0; this.combo = 0; this.comboT = 0; this.tier = 0; this.t = 0; this.realT = 0;
      this.ts = 1; this.tsTarget = 1; this.slowT = 0; this.hitStop = 0; this.pendingLevel = 0; this.boss = null;
      this.stats = { kills: 0, maxCombo: 0, grazes: 0, weaves: 0, hits: 0, dmgTaken: 0, bossKills: 0, burstBest: 0, bursts: 0, stage: 0, wave: 0, noHitBoss: false, level: 1, cleared: false, hitBy: {} };
      this.player = newPlayer();
      computeStats(this.player);
      this.active = true; this.over = false; this.paused = false; this.endT = 0; this.result = null;
      S.stats.runs++;
      A.pitchReset();
      this.dirStart(mode);
    },
    stop() { this.active = false; this.over = true; },
    mult() { return MULTS[this.tier]; },
    comboFrac() { return this.combo > 0 ? U.clamp(this.comboT / COMBO_TIME, 0, 1) : 0; },
    nextTier() { return this.tier < TIERS.length - 1 ? TIERS[this.tier + 1] : 0; },
    alive() { return this.active && !this.player.dead && !this.over; },

    // ---------- 敌方子弹 ----------
    aim(x, y) { return Math.atan2(this.player.y - y, this.player.x - x); },
    fire(x, y, ang, spd, o) {
      if (this.bullets.length > 760) return null;
      o = o || {};
      const size = o.size || 0, set = Spr.eb[o.col || 'pink'], s = o.grin ? Spr.s.grin : set[size];
      spd *= this.diff.bullet;
      const b = { x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, r: o.grin ? 4 : [1.5, 2.3, 3.6][size], s, col: o.grin ? '#ff3d3d' : set.col,
        dmg: o.dmg || (size === 2 ? 40 : size === 1 ? 32 : 26), t: 0, grazed: false, bounce: o.bounce || 0, ax: o.ax || 0, ay: o.ay || 0, life: o.life || 14, grin: !!o.grin, gsz: size };
      this.bullets.push(b);
      return b;
    },
    fireRing(x, y, n, spd, o, off) {
      for (let i = 0; i < n; i++) this.fire(x, y, (off || 0) + (i / n) * U.TAU, spd, o);
    },
    fireFan(x, y, ang, n, spread, spd, o) {
      for (let i = 0; i < n; i++) this.fire(x, y, ang + (n > 1 ? (i / (n - 1) - 0.5) * spread : 0), spd, o);
    },
    clearBullets(chips) {
      const n = this.bullets.length;
      for (const b of this.bullets) {
        Fx.burst(b.x, b.y, 2, [b.col, '#ffffff'], 30, 0.3, { glow: 1 });
        if (chips && Math.random() < 0.6) this.drop('chip', b.x, b.y);
      }
      this.bullets.length = 0;
      return n;
    },

    // ---------- 掉落 ----------
    drop(kind, x, y, val) {
      if (this.picks.length > 260 && kind !== 'heart') return;
      const a = Math.random() * U.TAU, sp = kind === 'chip' ? 20 : U.rand(25, 75);
      this.picks.push({ kind, x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30, t: 0, mag: kind === 'chip', sp: 60, val: val || 1, ph: Math.random() * 6 });
    },
    magnetAll() { for (const p of this.picks) p.mag = true; },

    // ---------- 伤害与击杀 ----------
    hitTest(e, x, y, r) {
      if (e.hw) return Math.abs(x - e.x) < e.hw + r && Math.abs(y - e.y) < e.hh + r;
      const dx = x - e.x, dy = y - e.y, rr = e.r + r;
      return dx * dx + dy * dy < rr * rr;
    },
    damage(e, dmg, x, y, crit, quiet) {
      if (e.dead || e.inv > 0 || e.dying) return false;
      const p = this.player;
      if (p.bladeBuff > 0) dmg *= 1.25;
      e.hp -= dmg;
      if (!(e.flashCd > 0)) { e.flash = 0.05; e.flashCd = e.def.boss ? 0.16 : 0.11; } // 连续命中时闪烁而不是一直发白
      if (crit) { if (!(e.numCd > 0)) { e.numCd = 0.09; Fx.text(x + U.rand(-5, 5), y - 7, Math.round(dmg), { col: '#ffe082', size: 6.5, dur: 0.55 }); } A.sfx('crit'); }
      else if (!quiet) A.sfx('hit');
      Fx.burst(x, y, crit ? 5 : 2, crit ? ['#ffffff', '#ffe082', '#ffca28'] : ['#ffd9d2', '#ff8a65', '#ffffff'], 70, 0.2, { glow: crit ? 1 : 0 });
      if (e.def.boss && this.combo > 0) this.comboT = COMBO_TIME; // 打头目时连击不会断
      if (e.hp <= 0) this.kill(e);
      return true;
    },
    kill(e) {
      if (e.dead) return;
      const def = e.def, p = this.player, st = p.st;
      if (def.boss) { this.bossDown(e); return; }
      e.dead = true;
      this.stats.kills++;
      TS.Save.data.stats.kills++;
      TS.Save.data.codex[e.type] = (TS.Save.data.codex[e.type] || 0) + 1;
      this.addCombo(1);
      const pts = Math.round(def.score * (e.elite ? 3 : 1) * this.mult());
      this.score += pts;
      if (def.score >= 150 || e.elite) Fx.text(e.x, e.y - e.r - 2, U.fmt(pts), { col: e.elite ? '#ffd54f' : '#ffffff', size: e.elite ? 7 : 5, dur: 0.7 });
      // 星屑
      let xp = def.xp * (e.elite ? 3 : 1);
      if (e.type === 'golden') { xp = 0; for (let i = 0; i < 6; i++) this.drop('gemBig', e.x, e.y, 5); for (let i = 0; i < 6; i++) this.drop('gem', e.x, e.y, 1); this.drop('heart', e.x, e.y); }
      while (xp >= 5) { this.drop('gemBig', e.x, e.y, 5); xp -= 5; }
      while (xp > 0) { this.drop('gem', e.x, e.y, 1); xp--; }
      const need = p.shield / p.maxShield < 0.45 ? 1.9 : 1;
      if (e.type !== 'golden' && Math.random() < (e.elite ? 0.5 : 0.03) * need) this.drop('heart', e.x, e.y);
      this.addHeart(e.type === 'imp' ? 1.2 : e.elite ? 6 : 2.4);
      // 演出：碎成自己的像素
      const s = Spr.s[def.spr[0]], big = e.elite || def.hp >= 60;
      Fx.shatter(s, e.x, e.y, big ? 85 : 62, e.vx || 0, e.vy || 0);
      Fx.ring(e.x, e.y, 2, big ? 26 : 15, 0.28, '#ffffff', 1);
      Fx.glow(e.x, e.y, big ? 60 : 36, '#ffb380', 0.9);
      Fx.shake(big ? 0.22 : 0.07);
      A.sfx(big ? 'killBig' : 'kill');
      if (big) this.hitStop = Math.max(this.hitStop, 0.035);
      // 爆爆刺：被打爆时伤到周围的怪
      if (e.type === 'mine') this.blast(e.x, e.y, 38, 70 * this.stageHp(), '#ff8a80');
      else if (st.nova > 0 && Math.random() < st.nova) this.blast(e.x, e.y, st.novaR, st.dmg * 3.5, '#ffca28');
      if (this.onKill) this.onKill(e);
    },
    blast(x, y, r, dmg, col) {
      Fx.ring(x, y, 3, r, 0.3, col, 2);
      Fx.glow(x, y, r * 2.4, col, 1);
      Fx.burst(x, y, 16, [col, '#ffffff'], 120, 0.4, { glow: 1, size: 1 });
      Fx.shake(0.15);
      for (const o of this.enemies) if (!o.dead && this.hitTest(o, x, y, r)) this.damage(o, dmg, o.x, o.y, false, true);
    },
    stageHp() { return this.dir ? this.dir.hpMul : 1; },
    addCombo(n) {
      this.combo += n; this.comboT = COMBO_TIME;
      if (this.combo > this.stats.maxCombo) this.stats.maxCombo = this.combo;
      if (this.tier < TIERS.length - 1 && this.combo >= TIERS[this.tier + 1]) {
        this.tier++;
        const p = this.player;
        Fx.text(p.x, p.y - 20, '连击 x' + MULTS[this.tier], { col: ['#fff', '#b3e5fc', '#80deea', '#ffe082', '#ffab40', '#ff5252'][this.tier], size: 9, cn: true, dur: 1.1, vy: -14 });
        Fx.ring(p.x, p.y, 4, 30 + this.tier * 6, 0.4, '#ffe082', 1);
        A.sfx('combo', this.tier);
        if (this.combo >= 100) this.unlock('combo100');
      }
    },
    breakCombo() { this.combo = 0; this.comboT = 0; this.tier = 0; },
    addHeart(v) {
      const p = this.player;
      if (p.heart >= 100) return;
      p.heart = Math.min(100, p.heart + v * p.st.heartGain);
      if (p.heart >= 100) {
        A.sfx('burstReady');
        Fx.text(p.x, p.y - 18, '心爆就绪', { col: '#ff8a80', size: 8, cn: true, dur: 1.2, vy: -12 });
        Fx.ring(p.x, p.y, 4, 26, 0.5, '#ff5252', 1);
      }
    },
    heal(v) {
      const p = this.player;
      p.shield = Math.min(p.maxShield, p.shield + v);
    },
    unlock(id) {
      const S = TS.Save.data;
      if (S.ach[id]) return;
      S.ach[id] = Date.now();
      TS.Save.commit();
      const a = D.ACH.find((x) => x.id === id);
      if (a && TS.UI) TS.UI.toast('成就解锁 · ' + a.name, a.desc, 'ach');
      A.sfx('toast');
    },

    // ---------- 玩家受伤 / 死亡 ----------
    hurt(dmg, x, y, src) {
      const p = this.player;
      if (p.dead || p.inv > 0 || p.dashT > 0 || this.over || this.safe) return false;
      dmg = Math.round(dmg * this.diff.dmg);
      this.stats.hitBy[src || '?'] = (this.stats.hitBy[src || '?'] || 0) + 1;
      p.shield -= dmg; p.inv = 1.3; p.face = 'Hurt'; p.faceT = 0.7;
      this.stats.hits++; this.stats.dmgTaken += dmg; this.bossHits = (this.bossHits || 0) + 1;
      this.breakCombo();
      this.hitStop = 0.09; this.slow(0.45, 0.35);
      Fx.shake(0.6); Fx.flash('#ff1744', 0.34, 0.4);
      Fx.burst(p.x, p.y, 18, ['#ff5252', '#ffebee', '#d50000'], 130, 0.5, { size: 1, glow: 1 });
      Fx.ring(p.x, p.y, 4, 34, 0.35, '#ff5252', 2);
      Fx.text(p.x, p.y - 14, '-' + dmg, { col: '#ff5252', size: 8, dur: 0.9 });
      A.sfx('hurt'); I.rumble(180, 0.8);
      if (TS.UI) TS.UI.pulse('shield');
      // 受击时抹掉身边的子弹，避免连续中弹
      for (let i = this.bullets.length - 1; i >= 0; i--) { const b = this.bullets[i]; if (Math.hypot(b.x - p.x, b.y - p.y) < 30) this.bullets.splice(i, 1); }
      if (p.shield <= 0) { p.shield = 0; this.die(); }
      return true;
    },
    die() {
      const p = this.player;
      p.dead = true; this.phase = 'dead'; this.endT = 2.1;
      Fx.shatter(Spr.s.playerIdle, p.x, p.y, 120);
      Fx.shatter(Spr.s.heartBigGrey, p.x, p.y, 90);
      Fx.ring(p.x, p.y, 4, 90, 0.7, '#ffffff', 2); Fx.ring(p.x, p.y, 4, 50, 0.5, '#ff5252', 2);
      Fx.glow(p.x, p.y, 160, '#ff5252', 1);
      Fx.shake(1); Fx.flash('#ffffff', 0.6, 0.5);
      this.hitStop = 0.18; this.slow(0.22, 1.6);
      A.sfx('explode'); A.pitchDrop(); I.rumble(500, 1);
    },
    slow(scale, dur) { this.ts = Math.min(this.ts, scale); this.tsTarget = scale; this.slowT = dur; },

    // ---------- 升级 ----------
    gainXp(v) {
      const p = this.player;
      p.xp += v;
      while (p.xp >= p.xpNext) { p.xp -= p.xpNext; p.lvl++; p.xpNext = Math.floor(p.xpNext * 1.14 + 2.6); this.pendingLevel++; }
      this.stats.level = p.lvl;
    },
    rollUpgrades(n) {
      const p = this.player, pool = D.UPGRADES.filter((u) => (p.up[u.id] || 0) < u.max);
      U.shuffle(pool);
      // 尽量保证三选一里至少有一个攻击向选项
      const out = pool.slice(0, n);
      if (out.length === n && !out.some((u) => u.cat === 'atk')) { const atk = pool.slice(n).find((u) => u.cat === 'atk'); if (atk) out[n - 1] = atk; }
      return out;
    },
    applyUpgrade(id) {
      const p = this.player, u = D.UP[id];
      p.up[id] = (p.up[id] || 0) + 1;
      computeStats(p);
      if (id === 'shield') this.heal(60);
      if (p.up[id] >= u.max) this.unlock('maxed');
      while (p.buddies.length < p.st.buddy) p.buddies.push({ x: p.x, y: p.y, fireT: 0.2 * p.buddies.length });
      Fx.ring(p.x, p.y, 4, 40, 0.5, '#ffe082', 2);
      Fx.burst(p.x, p.y, 24, ['#ffe082', '#ffffff', '#4dd0e1'], 110, 0.6, { glow: 1 });
    },
    openLevelUp(reward) {
      const opts = this.rollUpgrades(3);
      if (!opts.length) { this.score += 2000; this.heal(40); this.pendingLevel = 0; Fx.text(this.player.x, this.player.y - 16, '+2000', { col: '#ffe082', size: 8 }); return false; }
      this.paused = true;
      A.sfx(reward ? 'pick' : 'levelup');
      TS.UI.levelUp(opts, reward, (id) => {
        this.applyUpgrade(id);
        A.sfx('pick');
        this.paused = false;
        this.player.inv = Math.max(this.player.inv, 0.6);
        if (!reward) this.pendingLevel = Math.max(0, this.pendingLevel - 1);
        if (reward && this.afterReward) { const f = this.afterReward; this.afterReward = null; f(); }
      });
      return true;
    },

    // ---------- 主循环 ----------
    update(rdt) {
      if (!this.active || this.paused) return;
      this.realT += rdt;
      if (this.hitStop > 0) { this.hitStop -= rdt; Fx.update(0, rdt); return; }
      if (this.slowT > 0) { this.slowT -= rdt; if (this.slowT <= 0) this.tsTarget = 1; }
      this.ts = U.approach(this.ts, this.tsTarget, rdt * 2.8);
      const dt = rdt * this.ts, p = this.player;
      this.t += dt;
      if (!p.dead && !this.over) TS.Save.data.stats.playTime += rdt;

      this.dirUpdate(dt, rdt);
      updatePlayer(p, dt, rdt);
      this.updateEnemies(dt);
      updateShots(dt);
      updateBullets(dt);
      updateLasers(dt);
      updatePicks(dt);
      collide(dt);

      // 连击倒计时
      // 连击倒计时：场上没有敌人（波次间隙）时不流逝
      if (this.combo > 0 && !this.safe && this.enemies.length > 0) { this.comboT -= dt; if (this.comboT <= 0) this.breakCombo(); }
      if (this.gemChainT > 0) { this.gemChainT -= rdt; if (this.gemChainT <= 0) this.gemChain = 0; }

      // 清理
      prune(this.enemies); prune(this.shots); prune(this.bullets); prune(this.picks); prune(this.lasers);
      Fx.update(dt, rdt);

      if (this.pendingLevel > 0 && this.alive() && !this.safe && this.phase !== 'victory') this.openLevelUp(false);
      if (this.stats.grazes >= 200) this.unlock('graze200');

      if (this.endT > 0) { this.endT -= rdt; if (this.endT <= 0) this.finish(); }
    },
    finish() {
      if (this.over) return;
      this.over = true;
      const st = this.stats, p = this.player, S = TS.Save.data, win = !p.dead;
      if (win && this.mode !== 'endless') this.score += Math.round(p.shield) * 30;
      S.stats.bestCombo = Math.max(S.stats.bestCombo, st.maxCombo);
      if (this.mode === 'classic') S.stats.classicBestKills = Math.max(S.stats.classicBestKills, st.kills);
      if (this.mode === 'endless') S.stats.endlessBestWave = Math.max(S.stats.endlessBestWave, st.wave);
      if (this.mode === 'voyage' && win) S.stats.voyageClears++;
      TS.Save.commit();
      this.result = { mode: this.mode, win, score: Math.round(this.score), kills: st.kills, maxCombo: st.maxCombo, grazes: st.grazes, weaves: st.weaves, hits: st.hits,
        time: this.mode === 'classic' ? Math.min(120, 120 - this.timeLeft) : this.t, level: p.lvl, stage: st.stage, wave: st.wave, bossKills: st.bossKills, retry: this.retries, rank: rankOf(this, win), shield: Math.round(p.shield), up: Object.assign({}, p.up) };
      if (TS.onGameEnd) TS.onGameEnd(this.result);
    },

    // ---------- 绘制 ----------
    draw(ctx) {
      const p = this.player, sx = Fx.shakeX, sy = Fx.shakeY;
      ctx.save();
      ctx.translate(sx, sy);
      // 掉落物
      for (const k of this.picks) {
        if (k.t > 7.5 && !k.mag && ((k.t * 12) | 0) % 2) continue;
        const s = k.kind === 'heart' ? Spr.s.heartS : k.kind === 'gemBig' ? Spr.s.gemBig : k.kind === 'chip' ? Spr.s.chip : Spr.s.gem;
        const bob = k.mag ? 0 : Math.sin(k.t * 4 + k.ph) * 1.2;
        Spr.draw(ctx, s, k.x, k.y + bob);
        if (k.kind === 'heart') Fx.glow(k.x, k.y, 26, '#ff5252', 0.55 + 0.25 * Math.sin(k.t * 6));
        else if (k.kind !== 'chip') Fx.glow(k.x, k.y, k.kind === 'gemBig' ? 18 : 12, k.kind === 'gemBig' ? '#ffca28' : '#4dd0e1', 0.5);
      }
      if (this.dir && this.dir.state === 'victory') {
        // 破晓：海之心从海面升起
        const t = this.dir.t, hy = 176 - U.easeOut(U.clamp(t / 4, 0, 1)) * 68 + Math.sin(t * 1.8) * 2, hs = Spr.s.heartHuge;
        Spr.draw(ctx, hs, W / 2, hy);
        Fx.glow(W / 2, hy, 170 + 20 * Math.sin(t * 5), '#ff5252', 0.42);
        if (((t * 60) | 0) % 3 === 0) Fx.spawn(W / 2 + U.rand(-14, 14), hy + U.rand(-12, 12), U.rand(-14, 14), -U.rand(10, 34), U.rand(0.6, 1.3), U.pick(['#ff8a80', '#ffffff', '#ffd0d0']), 1, 0, 0, 1);
      }
      Fx.drawGhosts(ctx);
      this.drawEnemies(ctx);
      drawLasers(ctx);
      // 玩家子弹：半透明，让敌弹始终是画面里最醒目的东西
      ctx.globalAlpha = 0.8;
      for (const b of this.shots) {
        if (b.kind === 1) { const s = Spr.arrows[((Math.round((b.ang / U.TAU) * 16) % 16) + 16) % 16]; Spr.draw(ctx, s, b.x, b.y); Fx.glow(b.x, b.y, 16, '#ff8a65', 0.6); }
        else { Spr.draw(ctx, b.s, b.x, b.y); Fx.glow(b.x, b.y, b.crit ? 16 : 11, b.crit ? '#ffca28' : '#ff5a4a', 0.3); }
      }
      ctx.globalAlpha = 1;
      if (!p.dead) drawPlayer(ctx, p);
      Fx.draw(ctx);
      // 敌方子弹画在最上层，保证可读
      for (const b of this.bullets) {
        Spr.draw(ctx, b.s, b.x, b.y);
        Fx.glow(b.x, b.y, b.grin ? 26 : 10 + b.gsz * 7, b.col, 0.6);
      }
      if (!p.dead && (I.focus || TS.Save.data.settings.hitbox)) {
        // 专注：显示判定点
        const x = Math.round(p.x), y = Math.round(p.y);
        ctx.fillStyle = '#16101f'; ctx.fillRect(x - 2, y - 2, 5, 5);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 1, y - 1, 3, 3);
        ctx.fillStyle = '#ff1744'; ctx.fillRect(x, y, 1, 1);
        if (I.focus) {
          ctx.fillStyle = 'rgba(255,255,255,0.75)';
          const gr = p.st.grazeR;
          for (let i = 0; i < 10; i++) { const a = this.realT * 2 + (i / 10) * U.TAU; ctx.fillRect(Math.round(p.x + Math.cos(a) * gr), Math.round(p.y + Math.sin(a) * gr), 1, 1); }
        }
      }
      ctx.restore();
    },
  });

  function prune(arr) {
    let j = 0;
    for (let i = 0; i < arr.length; i++) if (!arr[i].dead) arr[j++] = arr[i];
    arr.length = j;
  }

  // ---------- 玩家 ----------
  function newPlayer() {
    return { x: W / 2, y: H - 52, vx: 0, vy: 0, r: 2.3, shield: SHIELD_MAX, maxShield: SHIELD_MAX, inv: 1.6, dashT: 0, dashCd: 0, dashDx: 0, dashDy: -1, dashN: 0, ghostT: 0,
      fireT: 0.3, arrowT: 1, heart: 0, lvl: 1, xp: 0, xpNext: 5, up: {}, st: {}, face: 'Idle', faceT: 0, blinkT: 2.5, tilt: 0, buddies: [], regenT: 0, dead: false,
      lastDx: 0, lastDy: -1, bladeBuff: 0, lowT: 0, flameT: 0 };
  }
  function computeStats(p) {
    const L = (id) => p.up[id] || 0, st = p.st;
    st.dmg = 10 * (1 + 0.22 * L('power'));
    st.rate = 6.5 * (1 + 0.16 * L('rapid'));
    st.multi = L('multi'); st.pierce = L('pierce'); st.bounce = L('ricochet'); st.bounceDmg = L('ricochet') >= 2 ? 1.4 : 1;
    st.crit = 0.12 * L('crit');
    st.arrowN = [0, 1, 2, 2, 3][L('arrow')]; st.arrowCd = L('arrow') >= 3 ? 1.26 : 1.8; st.arrowDmg = L('arrow') >= 4 ? 3.6 : 2.6;
    st.buddy = L('buddy');
    st.nova = [0, 0.25, 0.4, 0.55][L('nova')]; st.novaR = L('nova') >= 3 ? 36 : 27;
    const oldMax = p.maxShield;
    p.maxShield = SHIELD_MAX + 40 * L('shield');
    if (p.maxShield > oldMax) p.shield += p.maxShield - oldMax;
    st.regen = [0, 4, 8, 12][L('regen')];
    st.magnet = 30 * (1 + 0.5 * L('magnet'));
    st.dashCd = 1.5 * Math.pow(0.82, L('dashcd'));
    st.dashDmg = 3 * (L('dashblade') >= 1 ? 2 : 1) * (L('dashblade') >= 3 ? 2 : 1);
    st.bladeBuff = L('dashblade') >= 2; st.refund = L('dashblade') >= 3 ? 1 : 0.5;
    st.heartGain = 1 + 0.3 * L('heart');
    st.grazeR = 11 * (L('graze') >= 1 ? 1.4 : 1); st.grazeCd = L('graze') >= 1 ? 0.12 : 0; st.grazeMul = L('graze') >= 2 ? 2 : 1;
  }
  G.computeStats = computeStats;

  function updatePlayer(p, dt, rdt) {
    if (p.dead) return;
    const st = p.st, focus = I.focus;
    p.inv = Math.max(0, p.inv - dt); p.dashCd = Math.max(0, p.dashCd - dt); p.bladeBuff = Math.max(0, p.bladeBuff - dt);
    const mx = G.over ? 0 : I.mx, my = G.over ? 0 : I.my;
    if (mx || my) { const m = Math.hypot(mx, my); p.lastDx = mx / m; p.lastDy = my / m; }
    // 穿梭（冲刺）
    if (I.dash && p.dashCd <= 0 && p.dashT <= 0 && !G.over) {
      p.dashT = DASH_TIME; p.dashCd = st.dashCd; p.dashN = 0; p.ghostT = 0;
      if (mx || my) { p.dashDx = p.lastDx; p.dashDy = p.lastDy; } else { p.dashDx = 0; p.dashDy = -1; }
      p.inv = Math.max(p.inv, DASH_TIME + 0.1);
      A.sfx('dash');
      Fx.burst(p.x, p.y, 10, ['#ffffff', '#7fe9ff', '#ff8a80'], 90, 0.3, { dir: Math.atan2(-p.dashDy, -p.dashDx), spread: 1.2, glow: 1 });
    }
    if (p.dashT > 0) {
      p.dashT -= dt;
      p.vx = p.dashDx * DASH_SPD; p.vy = p.dashDy * DASH_SPD;
      p.ghostT -= dt;
      if (p.ghostT <= 0) { p.ghostT = 0.02; Fx.ghost((p.dashN > 0 ? Spr.s.playerGhost2 : Spr.s.playerGhost).c, p.x, p.y, 0.3, 0.6); }
      Fx.glow(p.x, p.y, 34, '#7fe9ff', 0.7);
      if (p.dashT <= 0) { p.vx *= 0.3; p.vy *= 0.3; }
    } else {
      const sp = focus ? 58 : 134;
      p.vx = U.damp(p.vx, mx * sp, 26, dt); p.vy = U.damp(p.vy, my * sp, 26, dt);
    }
    p.x = U.clamp(p.x + p.vx * dt + (G.over ? 0 : I.tdx), 9, W - 9);
    p.y = U.clamp(p.y + p.vy * dt + (G.over ? 0 : I.tdy), 12, H - 8);
    p.tilt = U.damp(p.tilt, U.clamp(p.vx / 134, -1, 1), 12, dt);

    // 射击
    p.fireT -= dt;
    const want = (TS.Save.data.settings.autofire || I.fire || I.isTouch) && !G.safe && G.phase !== 'victory';
    if (want && p.fireT <= 0) { shoot(p, focus); p.fireT = 1 / st.rate; }
    if (st.arrowN > 0) {
      p.arrowT -= dt;
      if (p.arrowT <= 0 && G.enemies.length && want) {
        for (let i = 0; i < st.arrowN; i++) {
          const a = (i - (st.arrowN - 1) / 2) * 0.7;
          G.shots.push({ kind: 1, x: p.x, y: p.y - 6, ang: a, vx: 0, vy: 0, dmg: st.dmg * st.arrowDmg, pierce: 0, bounce: 0, crit: false, r: 4, t: 0, s: null, target: null, hits: null });
        }
        A.sfx('arrow'); p.arrowT = st.arrowCd;
      }
    }
    for (let i = 0; i < p.buddies.length; i++) {
      const b = p.buddies[i], side = i === 0 ? -1 : 1;
      b.x = U.damp(b.x, p.x + side * 17, 9, dt); b.y = U.damp(b.y, p.y + 7 + Math.sin(G.t * 3 + i * 2) * 2, 9, dt);
      b.fireT -= dt;
      if (want && b.fireT <= 0) {
        b.fireT = 0.3;
        G.shots.push({ kind: 2, x: b.x, y: b.y - 4, vx: 0, vy: -300, dmg: st.dmg * 0.45, pierce: 0, bounce: 0, crit: false, r: 2, t: 0, s: Spr.s.buddyShot, hits: null });
      }
    }
    if (st.regen > 0) { p.regenT += dt; if (p.regenT >= 5) { p.regenT = 0; if (p.shield < p.maxShield) { G.heal(st.regen); Fx.text(p.x, p.y - 12, '+' + st.regen, { col: '#69f0ae', size: 5 }); } } }
    // 心爆
    if (I.burst && p.heart >= 100 && !G.over) burst(p);
    // 表情
    if (p.faceT > 0) { p.faceT -= rdt; if (p.faceT <= 0) p.face = 'Idle'; }
    else { p.blinkT -= rdt; if (p.blinkT <= 0) { p.face = 'Blink'; p.faceT = 0.12; p.blinkT = U.rand(2, 5); } }
    // 低护盾警报
    if (p.shield / p.maxShield < 0.3) { p.lowT -= rdt; if (p.lowT <= 0) { A.sfx('low'); p.lowT = 1.15; } }
    // 尾焰
    p.flameT -= dt;
    if (p.flameT <= 0) {
      p.flameT = 0.03;
      Fx.spawn(p.x + U.rand(-3, 3) - p.tilt * 2, p.y + 6, U.rand(-8, 8) - p.vx * 0.15, U.rand(30, 60), U.rand(0.12, 0.28), U.pick(['#ffca28', '#ff7043', '#ffebee']), 1, 0, 0, 1);
    }
  }

  function shoot(p, focus) {
    const st = p.st, sp = 345, k = focus ? 0.4 : 1;
    const add = (ox, oy, ang, dm) => {
      const crit = st.crit > 0 && Math.random() < st.crit;
      G.shots.push({ kind: 0, x: p.x + ox, y: p.y - 6 + oy, vx: Math.sin(ang) * sp, vy: -Math.cos(ang) * sp, dmg: st.dmg * dm * (crit ? 2.2 : 1), pierce: st.pierce, bounce: st.bounce, crit,
        r: 3, t: 0, s: crit ? Spr.s.shotCrit : dm >= 1 && st.dmg > 18 ? Spr.s.shotBig : Spr.s.shot, hits: null });
    };
    const m = st.multi;
    if (m === 0) add(0, 0, 0, 1);
    else {
      add(-5, 2, 0, 1); add(5, 2, 0, 1);
      if (m >= 2) { add(-6, 2, -0.2 * k, 0.7); add(6, 2, 0.2 * k, 0.7); }
      if (m >= 3) { add(-7, 3, -0.42 * k, 0.6); add(7, 3, 0.42 * k, 0.6); }
    }
    A.sfx('shoot');
    Fx.glow(p.x, p.y - 7, 16, '#ffab91', 0.8);
  }

  function burst(p) {
    p.heart = 0; p.inv = Math.max(p.inv, 1.8); p.face = 'Grin'; p.faceT = 1.4;
    const n = G.clearBullets(true);
    G.stats.bursts++; G.stats.burstBest = Math.max(G.stats.burstBest, n);
    if (n >= 40) G.unlock('burst40');
    for (const l of G.lasers) if (l.tele <= 0) l.fire = Math.min(l.fire, 0.1);
    const dmg = 140 * G.stageHp() + p.st.dmg * 9;
    for (const e of G.enemies) if (!e.dead && e.y > -20) G.damage(e, e.def.boss ? dmg * 2 : dmg, e.x, e.y, false, true);
    Fx.shatter(Spr.s.heartBig, p.x, p.y, 170);
    for (let i = 0; i < 4; i++) Fx.ring(p.x, p.y, 6, 120 + i * 80, 0.5 + i * 0.16, i % 2 ? '#ffffff' : '#ff5252', 2);
    Fx.glow(p.x, p.y, 260, '#ff8a80', 1);
    Fx.flash('#ffffff', 0.55, 0.5); Fx.shake(0.9);
    Fx.text(p.x, p.y - 22, '心爆！', { col: '#ff8a80', size: 12, cn: true, dur: 1.2, vy: -10 });
    if (n > 0) Fx.text(p.x, p.y - 36, '消弹 ' + n, { col: '#ffe082', size: 7, cn: true, dur: 1.3, vy: -8 });
    G.score += n * 30;
    G.hitStop = 0.14;
    A.sfx('burst'); I.rumble(400, 1);
    if (TS.UI) TS.UI.pulse('heart');
  }

  function drawPlayer(ctx, p) {
    const blink = p.inv > 0 && p.dashT <= 0 && ((G.realT * 16) | 0) % 2 === 0;
    for (const b of p.buddies) { Spr.draw(ctx, Spr.s.buddy, b.x, b.y); Fx.glow(b.x, b.y, 16, '#ff5a4a', 0.4); }
    if (blink) ctx.globalAlpha = 0.45;
    const s = Spr.s['player' + p.face] || Spr.s.playerIdle;
    Spr.draw(ctx, s, p.x, p.y);
    ctx.globalAlpha = 1;
    Fx.glow(p.x, p.y, 30, '#ff5a4a', 0.45);
    if (p.heart >= 100) {
      // 心爆就绪：身边环绕一颗小爱心
      const a = G.realT * 4;
      Spr.draw(ctx, Spr.s.heartS, p.x + Math.cos(a) * 13, p.y + Math.sin(a) * 9);
      Fx.glow(p.x, p.y, 44, '#ff5252', 0.4 + 0.2 * Math.sin(G.realT * 8));
    }
    if (p.bladeBuff > 0) Fx.glow(p.x, p.y, 40, '#7fe9ff', 0.5);
  }

  // ---------- 玩家子弹 ----------
  function updateShots(dt) {
    const shots = G.shots, en = G.enemies;
    for (let i = 0; i < shots.length; i++) {
      const b = shots[i];
      b.t += dt;
      if (b.kind === 1) {
        // 追踪箭
        if (!b.target || b.target.dead) {
          let best = null, bd = 1e9;
          for (const e of en) { if (e.dead || e.y < -6 || e.type === 'golden' && en.length > 1) continue; const d = (e.x - b.x) * (e.x - b.x) + (e.y - b.y) * (e.y - b.y); if (d < bd) { bd = d; best = e; } }
          b.target = best;
        }
        if (b.target) {
          const want = Math.atan2(b.target.x - b.x, -(b.target.y - b.y));
          let d = want - b.ang;
          while (d > Math.PI) d -= U.TAU; while (d < -Math.PI) d += U.TAU;
          b.ang += U.clamp(d, -7 * dt, 7 * dt);
        }
        const sp = Math.min(260, 110 + b.t * 320);
        b.vx = Math.sin(b.ang) * sp; b.vy = -Math.cos(b.ang) * sp;
        if (b.t > 3.5) b.dead = true;
        if (((b.t * 60) | 0) % 2 === 0) Fx.spawn(b.x, b.y, 0, 0, 0.18, '#ffab91', 1, 0, 0, 1);
      }
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.bounce > 0) {
        if (b.x < 3 && b.vx < 0) { b.vx = -b.vx; b.x = 3; bounceShot(b); }
        else if (b.x > W - 3 && b.vx > 0) { b.vx = -b.vx; b.x = W - 3; bounceShot(b); }
        else if (b.y < 3 && b.vy < 0) { b.vy = -b.vy * 0.8; b.vx += U.rand(-60, 60); b.y = 3; bounceShot(b); }
      }
      if (b.y < -10 || b.y > H + 10 || b.x < -10 || b.x > W + 10) { b.dead = true; continue; }
      for (let j = 0; j < en.length; j++) {
        const e = en[j];
        if (e.dead || e.inv > 0 || e.dying || !G.hitTest(e, b.x, b.y, b.r)) continue;
        if (b.hits && b.hits.indexOf(e.id) >= 0) continue;
        G.damage(e, b.dmg, b.x, b.y, b.crit);
        if (b.pierce > 0 && b.kind === 0) { b.pierce--; (b.hits = b.hits || []).push(e.id); }
        else { b.dead = true; break; }
      }
    }
  }
  function bounceShot(b) {
    b.bounce--; b.dmg *= G.player.st.bounceDmg; b.hits = null;
    Fx.burst(b.x, b.y, 3, ['#ffffff', '#ff8a80'], 50, 0.2, { glow: 1 });
  }

  // ---------- 敌方子弹 ----------
  function updateBullets(dt) {
    const bs = G.bullets;
    for (let i = 0; i < bs.length; i++) {
      const b = bs[i];
      b.t += dt;
      if (b.ax || b.ay) { b.vx += b.ax * dt; b.vy += b.ay * dt; }
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.bounce > 0) {
        // 原版被注释掉的“特殊子弹”：碰到四边都会反弹
        let hit = false;
        if (b.x < 5 && b.vx < 0) { b.vx = -b.vx; hit = true; } else if (b.x > W - 5 && b.vx > 0) { b.vx = -b.vx; hit = true; }
        if (b.y < 5 && b.vy < 0) { b.vy = -b.vy; hit = true; } else if (b.y > H - 5 && b.vy > 0) { b.vy = -b.vy; hit = true; }
        if (hit) { b.bounce--; A.sfx('bounce'); Fx.burst(b.x, b.y, 4, [b.col, '#ffffff'], 50, 0.25, { glow: 1 }); }
      }
      if (b.t > b.life || b.x < -14 || b.x > W + 14 || b.y < -14 || b.y > H + 14) b.dead = true;
    }
  }

  // ---------- 光束 ----------
  // { x, y, ang, len, w, tele, fire, dmg, col, upd(l, dt) }
  G.laser = function (o) {
    const l = Object.assign({ len: 520, w: 8, tele: 0.8, fire: 1, dmg: 45, col: '#ff4fa3', t: 0, dead: false, started: false }, o);
    G.lasers.push(l);
    return l;
  };
  function updateLasers(dt) {
    const p = G.player;
    for (const l of G.lasers) {
      if (l.owner && (l.owner.dead || l.owner.dying)) { l.dead = true; continue; }
      l.t += dt;
      if (l.upd) l.upd(l, dt);
      if (l.tele > 0) { l.tele -= dt; if (l.tele <= 0 && !l.started) { l.started = true; A.sfx('laser', l.fire); Fx.shake(0.3); } continue; }
      l.fire -= dt;
      if (l.fire <= 0) { l.dead = true; continue; }
      // 点到线段的距离
      const dx = Math.cos(l.ang), dy = Math.sin(l.ang), px = p.x - l.x, py = p.y - l.y, along = px * dx + py * dy;
      if (along > 0 && along < l.len) {
        const perp = Math.abs(px * dy - py * dx);
        if (perp < l.w / 2 + p.r - 0.5) G.hurt(l.dmg, p.x, p.y, 'laser');
        else if (perp < l.w / 2 + p.st.grazeR && !p.dead && ((G.t * 10) | 0) !== l.gz) { l.gz = (G.t * 10) | 0; graze(p, p.x, p.y, 0.5); }
      }
    }
  }
  function drawLasers(ctx) {
    for (const l of G.lasers) {
      ctx.save();
      ctx.translate(Math.round(l.x), Math.round(l.y));
      ctx.rotate(l.ang);
      if (l.tele > 0) {
        // 预警线：越接近发射越亮
        const k = 1 - U.clamp(l.tele / (l.tele0 || 0.8), 0, 1);
        ctx.globalAlpha = 0.25 + 0.5 * k * (((G.realT * 14) | 0) % 2 ? 1 : 0.55);
        ctx.fillStyle = l.col;
        for (let d = 4; d < l.len; d += 6) ctx.fillRect(d, -0.5, 3, 1);
        ctx.globalAlpha = 0.1 + 0.12 * k;
        ctx.fillRect(0, -l.w / 2, l.len, l.w);
      } else {
        const k = Math.min(1, l.fire * 6), w = l.w * k * (0.9 + 0.1 * Math.sin(G.realT * 50));
        ctx.fillStyle = l.col; ctx.fillRect(0, -w / 2 - 1, l.len, w + 2);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, -w / 4, l.len, w / 2);
      }
      ctx.restore();
      ctx.globalAlpha = 1;
      if (l.tele <= 0) for (let d = 0; d < l.len; d += 26) Fx.glow(l.x + Math.cos(l.ang) * d, l.y + Math.sin(l.ang) * d, l.w * 5, l.col, 0.7);
    }
  }

  // ---------- 掉落物 ----------
  function updatePicks(dt) {
    const p = G.player, mr = p.st.magnet;
    for (const k of G.picks) {
      k.t += dt;
      const dx = p.x - k.x, dy = p.y - k.y, d = Math.hypot(dx, dy) + 0.001;
      if (p.dead) k.mag = false;
      else if (!k.mag && d < mr) k.mag = true;
      if (k.mag) {
        k.sp = Math.min(380, k.sp + 620 * dt);
        k.x += (dx / d) * k.sp * dt; k.y += (dy / d) * k.sp * dt;
        if (d < 8) { collect(k, p); k.dead = true; }
      } else {
        k.vx *= Math.max(0, 1 - 2.2 * dt); k.vy = U.approach(k.vy, 24, 140 * dt);
        k.x += k.vx * dt; k.y += k.vy * dt;
        if (k.x < 6) { k.x = 6; k.vx = Math.abs(k.vx); } else if (k.x > W - 6) { k.x = W - 6; k.vx = -Math.abs(k.vx); }
        if (k.y > H - 12) { k.y = H - 12; k.vy = 0; }
        if (k.t > 9.5) k.dead = true;
      }
    }
  }
  function collect(k, p) {
    if (k.kind === 'heart') {
      G.heal(45);
      Fx.text(p.x, p.y - 14, '+45', { col: '#ff8a80', size: 7 });
      Fx.ring(p.x, p.y, 3, 24, 0.4, '#ff8a80', 1);
      A.sfx('heart'); if (TS.UI) TS.UI.pulse('shield');
    } else if (k.kind === 'chip') {
      G.score += 15 * G.mult();
      if (!A.limit('chip', 40)) A.tone('sine', 1900, 2400, 0.03, 0.025);
    } else {
      G.gainXp(k.val);
      G.score += 10 * k.val * G.mult();
      G.gemChain = Math.min(12, G.gemChain + 1); G.gemChainT = 0.45;
      A.sfx('gem', G.gemChain);
      Fx.spawn(p.x, p.y - 6, U.rand(-20, 20), -40, 0.25, k.kind === 'gemBig' ? '#ffe082' : '#80deea', 1, 0, 2, 1);
    }
  }

  function graze(p, x, y, k) {
    const st = p.st;
    G.stats.grazes++;
    G.score += Math.round(20 * G.mult() * st.grazeMul * k);
    G.addHeart(0.75 * st.grazeMul * k);
    if (st.grazeCd) p.dashCd = Math.max(0, p.dashCd - st.grazeCd);
    Fx.spawn(x, y, U.rand(-30, 30), U.rand(-30, 30), 0.25, '#ffffff', 1, 0, 2, 1);
    Fx.spawn(p.x, p.y, (x - p.x) * 4, (y - p.y) * 4, 0.18, '#b3e5fc', 1, 0, 4, 1);
    A.sfx('graze');
  }

  // ---------- 碰撞 ----------
  function collide(dt) {
    const p = G.player;
    if (p.dead) return;
    const st = p.st, dashing = p.dashT > 0;
    // 敌人 × 玩家
    for (const e of G.enemies) {
      if (e.dead || e.dying || e.y < -10) continue;
      if (dashing) {
        // 穿梭：穿过敌人 = 造成伤害、返还冷却、充能
        if (e.wovenT > 0 || !G.hitTest(e, p.x, p.y, 9)) continue;
        e.wovenT = 0.35;
        p.dashN++;
        G.stats.weaves++; TS.Save.data.stats.weaves++;
        G.unlock('weave1');
        const dmg = st.dmg * st.dashDmg * (e.def.boss ? 2 : 1);
        Fx.line(p.x - p.dashDx * 26, p.y - p.dashDy * 26, p.x + p.dashDx * 26, p.y + p.dashDy * 26, 0.22, '#ffffff', 2);
        Fx.ring(e.x, e.y, 3, 22, 0.25, '#7fe9ff', 1);
        Fx.burst(e.x, e.y, 10, ['#7fe9ff', '#ffffff'], 120, 0.3, { glow: 1, dir: Math.atan2(p.dashDy, p.dashDx), spread: 1 });
        Fx.text(e.x, (e.hh ? e.y + e.hh + 8 : e.y - e.r - 6), p.dashN > 1 ? '穿梭 x' + p.dashN : '穿梭！', { col: '#7fe9ff', size: 8, cn: true, dur: 0.75 });
        A.sfx('weave', p.dashN);
        G.score += Math.round(100 * p.dashN * G.mult());
        G.addHeart(5);
        p.dashCd = Math.max(0, p.dashCd - st.dashCd * st.refund);
        if (st.bladeBuff) p.bladeBuff = 3;
        G.hitStop = Math.max(G.hitStop, 0.03);
        G.damage(e, dmg, e.x, e.y, false, true);
      } else if (e.def.contact > 0 && p.inv <= 0 && G.hitTest(e, p.x, p.y, p.r + (e.hw ? -2 : -e.r * 0.28))) {
        if (G.hurt(e.def.contact, e.x, e.y, e.type + (e.st ? ':' + e.st : '')) && !e.def.boss && e.type !== 'frost') G.damage(e, 30 * G.stageHp(), e.x, e.y, false, true);
      }
      if (e.wovenT > 0) e.wovenT -= dt;
    }
    // 敌弹 × 玩家
    const bs = G.bullets, gr = st.grazeR;
    for (let i = 0; i < bs.length; i++) {
      const b = bs[i];
      if (b.dead) continue;
      const dx = b.x - p.x, dy = b.y - p.y, d2 = dx * dx + dy * dy, hr = b.r + p.r;
      if (d2 < hr * hr && p.inv <= 0 && !dashing) { if (G.hurt(b.dmg, b.x, b.y, 'bullet')) b.dead = true; }
      else if (!b.grazed && d2 < (gr + b.r) * (gr + b.r)) { b.grazed = true; graze(p, b.x, b.y, 1); }
    }
  }

  function rankOf(g, win) {
    const st = g.stats;
    let pts = 0;
    if (g.mode === 'voyage') {
      pts += st.bossKills * 17 + (win ? 9 : 0);
      pts += st.hits <= 3 ? 22 : st.hits <= 7 ? 14 : st.hits <= 12 ? 7 : 0;
      pts += st.maxCombo >= 100 ? 12 : st.maxCombo >= 50 ? 8 : st.maxCombo >= 25 ? 4 : 0;
      pts += st.weaves >= 30 ? 6 : st.weaves >= 10 ? 3 : 0;
    } else if (g.mode === 'classic') {
      pts += win ? 40 : Math.min(30, (g.t / 120) * 30);
      pts += st.kills >= 220 ? 35 : st.kills >= 160 ? 27 : st.kills >= 110 ? 19 : st.kills >= 60 ? 11 : st.kills > 33 ? 6 : 0;
      pts += st.hits === 0 ? 15 : st.hits <= 2 ? 9 : st.hits <= 4 ? 4 : 0;
      pts += st.maxCombo >= 100 ? 10 : st.maxCombo >= 50 ? 6 : 0;
    } else {
      pts += Math.min(70, st.wave * 3.2) + (st.maxCombo >= 100 ? 15 : st.maxCombo >= 50 ? 8 : 0) + Math.min(15, st.bossKills * 5);
    }
    return pts >= 88 ? 'S' : pts >= 70 ? 'A' : pts >= 50 ? 'B' : pts >= 28 ? 'C' : 'D';
  }
})();
