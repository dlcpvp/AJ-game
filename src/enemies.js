/* TRANSOCKS 重制版 —— 敌人 AI、三个头目、关卡导演 */
(function () {
  'use strict';
  const TS = window.TS, U = TS.U, W = TS.W, H = TS.H, Fx = TS.Fx, Spr = TS.Spr, D = TS.Data, A = TS.Audio, G = TS.Game;
  let uid = 1;
  const PI = Math.PI;
  const setSt = (e, st) => { e.st = st; e.st_t = 0; };

  G.spawn = function (type, x, y, o) {
    o = o || {};
    const def = D.ENEMIES[type], d = this.dir;
    const hpMul = (def.boss ? o.hpMul || 1 : d.hpMul) * this.diff.hp * (o.elite ? 3.2 : 1);
    const e = { id: uid++, type, def, x, y, vx: 0, vy: 0, hp: def.hp * hpMul, maxHp: def.hp * hpMul, r: def.r, hw: def.hw, hh: def.hh, t: 0, st: 'in', st_t: 0, flash: 0, inv: 0,
      dead: false, dying: false, elite: !!o.elite, req: o.req !== false && type !== 'golden' && type !== 'mine', wraps: 0, wovenT: 0, frame: 0, tele: 0, o, sp: d.spd, sx: 0 };
    INIT[type](e, o);
    this.enemies.push(e);
    return e;
  };

  // ---------- 小怪初始化 ----------
  const INIT = {
    ogre(e) {
      // 原版 Mob：x_speed 随机、y_speed 向下，撞墙反弹
      e.vx = U.rand(-58, 58) * e.sp; if (Math.abs(e.vx) < 16) e.vx = U.pick([-22, 22]);
      e.vy = U.rand(34, 46) * e.sp;
    },
    imp(e, o) {
      e.x0 = o.x0 !== undefined ? o.x0 : e.x; e.ph = o.ph !== undefined ? o.ph : U.rand(0, U.TAU);
      e.amp = o.amp !== undefined ? o.amp : U.rand(16, 34); e.w = o.w || U.rand(1.6, 2.4); e.vy = (o.vy || U.rand(40, 52)) * e.sp;
    },
    cyclops(e, o) {
      e.hoverY = o.hoverY || U.rand(30, 100); e.fireT = U.rand(1.1, 2.2); e.x0 = U.clamp(e.x, 40, W - 40); e.ph = U.rand(0, U.TAU);
      if (o.bouncer) { INIT.ogre(e); e.bouncer = true; e.fireT = U.rand(2, 5); }
    },
    frost(e) { e.hoverY = 26; },
    ember(e, o) { e.hoverY = o.hoverY || U.rand(46, 84); e.x0 = U.clamp(e.x, 80, W - 80); e.fireT = 1.8; e.ph = U.rand(0, U.TAU); e.alt = 0; },
    jelly(e) { e.fireT = U.rand(1.4, 2.4); e.ph = U.rand(0, U.TAU); },
    mine(e) { e.vy = 17 * e.sp; e.ph = U.rand(0, U.TAU); e.arm = false; },
    golden(e) { e.vx = U.pick([-1, 1]) * U.rand(75, 105); e.vy = U.rand(50, 70); },
    chief(e) { e.pat = -1; e.inv = 99; },
    matriarch(e) { e.pat = -1; e.inv = 99; e.sa = 0; e.sdir = 1; },
    bigred(e) { e.pat = -1; e.inv = 99; e.phase = 1; e.vx = 26; e.flipT = 2; e.open = 0; e.openT = 0; e.sa = 0; e.blinkT = 3; e.charge = 0; },
  };

  // ---------- 小怪行为 ----------
  const AI = {
    ogre(e, dt) {
      e.x += e.vx * dt; e.y += e.vy * dt;
      if ((e.x < 11 && e.vx < 0) || (e.x > W - 11 && e.vx > 0)) e.vx = -e.vx;
      if (e.y > H + 14) { e.y = -14; e.x = U.rand(20, W - 20); e.wraps++; } // 原版：掉出底部就回到顶上
    },
    imp(e, dt) {
      e.y += e.vy * dt;
      const nx = e.x0 + Math.sin(e.t * e.w + e.ph) * e.amp;
      e.vx = (nx - e.x) / Math.max(dt, 0.001); e.x = U.clamp(nx, 6, W - 6);
      if (e.y > H + 10) { if (e.wraps < 2) { e.y = -10; e.wraps++; } else e.dead = true; }
    },
    cyclops(e, dt, p) {
      if (e.bouncer) AI.ogre(e, dt);
      else {
        if (e.st === 'in') { e.y = U.damp(e.y, e.hoverY, 3, dt); if (Math.abs(e.y - e.hoverY) < 2) setSt(e, 'hover'); }
        else e.y = e.hoverY + Math.sin(e.t * 1.7 + e.ph) * 3;
        e.x = e.x0 + Math.sin(e.t * 0.9 + e.ph) * 26;
      }
      if (e.bouncer && !G.dir.classicShoot) return;
      e.fireT -= dt;
      if (e.tele > 0) {
        e.tele -= dt;
        if (e.tele <= 0) {
          const n = G.dir.tier >= 1 && !e.bouncer ? 3 : 1;
          G.fireFan(e.x, e.y - 7, G.aim(e.x, e.y - 7), e.elite ? n + 2 : n, 0.2 * (n + (e.elite ? 1 : -1)), 76, { col: 'green', size: 1 });
          A.sfx('eshoot');
          e.fireT = e.bouncer ? U.rand(3, 6) : U.rand(2.2, 3.2);
        }
      } else if (e.fireT <= 0 && e.y > 12 && e.y < H - 40) e.tele = 0.5;
    },
    frost(e, dt, p) {
      switch (e.st) {
        case 'in': e.y = U.damp(e.y, e.hoverY, 4, dt); e.sx = 0; if (Math.abs(e.y - e.hoverY) < 2) setSt(e, 'track'); break;
        case 'track':
          e.x = U.approach(e.x, p.x, 85 * e.sp * dt);
          if (e.st_t > (e.elite ? 0.9 : 1.3)) { setSt(e, 'lock'); A.sfx('charge', 0.5); }
          break;
        case 'lock': e.sx = U.rand(-1.5, 1.5); if (e.st_t > 0.55) { setSt(e, 'dive'); e.vy = 60; e.sx = 0; } break;
        case 'dive':
          e.vy = Math.min(340, e.vy + 950 * dt); e.y += e.vy * dt;
          Fx.spawn(e.x + U.rand(-6, 6), e.y - 8, 0, -20, 0.25, U.pick(['#b3e5fc', '#29b6f6', '#ffffff']), 1, 0, 0, 1);
          if (e.y > H + 16) { e.y = -16; e.x = U.clamp(e.x, 20, W - 20); setSt(e, 'in'); e.wraps++; }
          break;
      }
    },
    ember(e, dt) {
      if (e.st === 'in') { e.y = U.damp(e.y, e.hoverY, 3, dt); if (Math.abs(e.y - e.hoverY) < 2) { setSt(e, 'hover'); e.t = 0; } }
      else { e.x = e.x0 + Math.sin(e.t * 0.8) * 62; e.y = e.hoverY + Math.sin(e.t * 1.6) * 17; }
      e.fireT -= dt;
      if (e.tele > 0) {
        e.tele -= dt;
        if (e.tele <= 0) {
          const n = (G.dir.tier >= 2 ? 14 : 10) + (e.elite ? 4 : 0);
          G.fireRing(e.x, e.y - 7, n, 54, { col: 'violet', size: 1 }, (e.alt++ % 2) * (PI / n));
          if (e.elite) G.fireRing(e.x, e.y - 7, n, 38, { col: 'violet', size: 0 }, PI / n);
          A.sfx('ering'); e.fireT = 2.7;
        }
      } else if (e.fireT <= 0 && e.st !== 'in') e.tele = 0.6;
    },
    jelly(e, dt) {
      const pulse = Math.sin(e.t * 3.2 + e.ph);
      e.y -= (9 + 36 * Math.max(0, pulse)) * e.sp * dt;
      e.x = U.clamp(e.x + Math.sin(e.t * 1.1 + e.ph) * 9 * dt, 8, W - 8);
      e.frame = pulse > 0 ? 0 : 1;
      e.fireT -= dt;
      if (e.fireT <= 0 && e.y < H - 16 && e.y > 30) {
        G.fireFan(e.x, e.y - 3, G.aim(e.x, e.y), G.dir.tier >= 2 ? 3 : 2, 0.45, 50, { col: 'pink', size: 0 });
        A.sfx('eshoot'); e.fireT = 2.6;
      }
      if (e.y < -14) e.dead = true;
    },
    mine(e, dt) {
      e.y += e.vy * dt; e.x = U.clamp(e.x + Math.sin(e.t * 1.3 + e.ph) * 11 * dt, 8, W - 8);
      if (!e.arm && (e.t > 7.5 || e.y > H * 0.7)) { e.arm = true; e.armT = 0.9; }
      if (e.arm) {
        e.armT -= dt;
        if (e.armT <= 0) {
          // 放着不管：炸成一圈弹幕
          G.fireRing(e.x, e.y, 10, 58, { col: 'orange', size: 1 }, U.rand(0, 1));
          Fx.ring(e.x, e.y, 3, 22, 0.3, '#ffab40', 2); Fx.burst(e.x, e.y, 14, ['#ffab40', '#8e24aa', '#ffffff'], 100, 0.4, { glow: 1 });
          A.sfx('ering'); e.dead = true;
        }
      }
    },
    golden(e, dt) {
      if (e.t > 9) { e.vy = U.approach(e.vy, -150, 400 * dt); e.y += e.vy * dt; e.x += e.vx * 0.3 * dt; if (e.y < -20) e.dead = true; }
      else {
        e.x += e.vx * dt; e.y += e.vy * dt;
        if ((e.x < 11 && e.vx < 0) || (e.x > W - 11 && e.vx > 0)) e.vx = -e.vx;
        if ((e.y < 14 && e.vy < 0) || (e.y > H * 0.62 && e.vy > 0)) e.vy = -e.vy;
      }
      if (((e.t * 30) | 0) % 3 === 0) Fx.spawn(e.x + U.rand(-8, 8), e.y + U.rand(-8, 8), 0, 12, 0.4, U.pick(['#fff59d', '#ffffff', '#ffca28']), 1, 0, 0, 1);
    },

    // ---------- 头目一：褐袍酋长 ----------
    chief(e, dt, p) {
      const enr = e.hp < e.maxHp * 0.45, k = enr ? 1.28 : 1;
      const next = () => {
        e.pat = (e.pat + 1) % 3;
        setSt(e, ['bounce', 'slamTrack', 'summon'][e.pat]); e.slams = 0; e.sub = 0;
        if (e.st === 'bounce') { e.vx = U.pick([-1, 1]) * 80 * k; e.vy = 62 * k; }
      };
      switch (e.st) {
        case 'in': e.y = U.damp(e.y, 62, 2.4, dt); if (e.y > 58) { e.inv = 0; next(); } break;
        case 'bounce': {
          e.x += e.vx * dt; e.y += e.vy * dt;
          let hit = false, hx = e.x, hy = e.y;
          if (e.x < 32 && e.vx < 0) { e.vx = -e.vx; hit = true; hx = 6; } else if (e.x > W - 32 && e.vx > 0) { e.vx = -e.vx; hit = true; hx = W - 6; }
          if (e.y < 42 && e.vy < 0) { e.vy = -e.vy; hit = true; hy = 14; } else if (e.y > 176 && e.vy > 0) { e.vy = -e.vy; hit = true; hy = 204; }
          if (hit) { G.fireRing(hx, hy, enr ? 14 : 10, 60, { col: 'orange', size: 1 }, U.rand(0, 1)); Fx.shake(0.3); Fx.ring(hx, hy, 3, 26, 0.3, '#ffab40', 2); A.sfx('bounce'); A.sfx('ering'); }
          if (e.st_t > 6.2) setSt(e, 'return');
          break;
        }
        case 'return': {
          const dx = W / 2 - e.x, dy = 62 - e.y, d = Math.hypot(dx, dy);
          if (d < 4) { e.vx = e.vy = 0; next(); } else { e.vx = (dx / d) * 110; e.vy = (dy / d) * 110; e.x += e.vx * dt; e.y += e.vy * dt; }
          break;
        }
        case 'slamTrack':
          e.y = U.damp(e.y, 44, 6, dt); e.x = U.approach(e.x, U.clamp(p.x, 34, W - 34), 125 * k * dt); e.sx = 0; e.vx = 0; e.vy = 0;
          if (e.st_t > 0.95) { setSt(e, 'slamWarn'); A.sfx('charge', 0.4); }
          break;
        case 'slamWarn': e.sx = U.rand(-2, 2); if (e.st_t > 0.45) { setSt(e, 'slamDrop'); e.vy = 80; e.sx = 0; } break;
        case 'slamDrop':
          e.vy += 1700 * dt; e.y += e.vy * dt;
          if (e.y >= 198) {
            e.y = 198; e.slams++;
            Fx.shake(0.75); Fx.ring(e.x, 222, 6, 80, 0.45, '#ffffff', 2); Fx.burst(e.x, 222, 30, ['#ffffff', '#b3e5fc', '#8d6e63'], 170, 0.6, { dir: -PI / 2, spread: 2.6 });
            A.sfx('slam'); TS.Input.rumble(200, 0.9);
            const n = enr ? 15 : 11;
            for (let i = 0; i < n; i++) G.fire(e.x, 214, PI + (i / (n - 1)) * PI, 78 + (i % 2) * 22, { col: 'orange', size: 1 });
            for (const s of [-1, 1]) for (let j = 0; j < 3; j++) G.fire(e.x + s * 20, 226, s > 0 ? 0 : PI, 95 + j * 30, { col: 'white', size: 2 });
            setSt(e, 'slamRest'); e.vy = 0;
          }
          break;
        case 'slamRest': if (e.st_t > 0.6) setSt(e, 'slamRise'); break;
        case 'slamRise':
          // 先笔直升回高处，再开始追踪——不会贴着地面横扫玩家
          e.vy = -200; e.y = U.approach(e.y, 44, 200 * dt);
          if (e.y <= 46) { if (e.slams < (enr ? 4 : 3)) setSt(e, 'slamTrack'); else setSt(e, 'return'); }
          break;
        case 'summon': {
          const dx = W / 2 - e.x, dy = 62 - e.y;
          e.x += dx * Math.min(1, 4 * dt); e.y += dy * Math.min(1, 4 * dt);
          if (e.sub === 0) { e.sub = 1; e.nextF = 0.5; for (let i = 0; i < 6; i++) G.spawn('imp', 60 + i * 72, -10 - (i % 2) * 14, { req: false }); A.sfx('wave'); }
          if (e.st_t > e.nextF) {
            e.nextF += enr ? 0.5 : 0.72;
            G.fireFan(e.x, e.y + 6, G.aim(e.x, e.y), 5, 0.95, 86, { col: 'orange', size: 1 }); A.sfx('eshoot');
          }
          if (e.st_t > 3.6) next();
          break;
        }
      }
    },

    // ---------- 头目二：沼眼之母 ----------
    matriarch(e, dt, p) {
      const enr = e.hp < e.maxHp * 0.45, ex = e.x - 1, ey = e.y - 22;
      const next = () => { e.pat = (e.pat + 1) % 3; setSt(e, ['spiral', 'gaze', 'spores'][e.pat]); e.sub = 0; e.cnt = 0; e.nextF = 0; e.sdir = -e.sdir; };
      switch (e.st) {
        case 'in': e.y = U.damp(e.y, 64, 2.4, dt); if (e.y > 60) { e.inv = 0; e.x0 = e.x; next(); } break;
        case 'spiral': {
          e.x = U.damp(e.x, W / 2 + Math.sin(e.st_t * 0.7) * 80, 3, dt);
          e.sa += e.sdir * 2.25 * dt;
          if (e.st_t > e.nextF && e.st_t > 0.6) {
            e.nextF = e.st_t + 0.085;
            const arms = enr ? 3 : 2;
            for (let a = 0; a < arms; a++) G.fire(ex, ey, e.sa + (a * U.TAU) / arms, 60, { col: 'pink', size: 0 });
            A.sfx('eshoot');
          }
          if (e.st_t > 6) next();
          break;
        }
        case 'gaze': {
          e.x = U.damp(e.x, U.clamp(p.x, 110, W - 110), 0.6, dt);
          if (e.sub === 0) {
            e.sub = 1; e.subT = 0;
            const tele = enr ? 0.8 : 1;
            A.sfx('charge', tele);
            e.beam = G.laser({ owner: e, x: ex, y: ey, ang: G.aim(ex, ey), w: 10, tele, tele0: tele, fire: 1.05, dmg: 55, col: '#ff4fa3', upd(l, d) {
              l.x = e.x - 1; l.y = e.y - 22;
              let want = Math.atan2(p.y - l.y, p.x - l.x) - l.ang;
              while (want > PI) want -= U.TAU; while (want < -PI) want += U.TAU;
              if (l.tele > 0.28) l.ang += want * Math.min(1, 7 * d);
              else if (l.tele <= 0) l.ang += U.clamp(want, -1, 1) * (enr ? 0.5 : 0.34) * d;
            } });
          }
          e.subT += dt;
          if (enr && e.beam && e.beam.tele <= 0 && e.subT > e.nextF) { e.nextF = e.subT + 0.3; G.fireRing(ex, ey, 6, 48, { col: 'pink', size: 0 }, e.subT); }
          if (e.subT > (enr ? 2.25 : 2.5)) { e.sub = 0; e.nextF = 0; e.cnt++; if (e.cnt >= (enr ? 4 : 3)) next(); }
          break;
        }
        case 'spores': {
          e.x = U.damp(e.x, W / 2, 2, dt);
          if (e.sub === 0) {
            e.sub = 1; e.nextF = 0.7;
            for (let i = 0; i < 4; i++) G.spawn('jelly', 50 + i * 126 + U.rand(-20, 20), H + 12 + i * 8, { req: false });
            for (let i = 0; i < (enr ? 3 : 2); i++) G.spawn('mine', U.rand(60, W - 60), -10 - i * 16, { req: false });
            A.sfx('wave');
          }
          if (e.st_t > e.nextF) { e.nextF += 1.05; G.fireRing(e.x, e.y, enr ? 16 : 12, 52, { col: 'violet', size: 1 }, e.nextF); A.sfx('ering'); }
          if (e.st_t > 4.4) next();
          break;
        }
      }
    },

    // ---------- 头目三：大红（2021 年被注释掉的 Boss） ----------
    bigred(e, dt, p) {
      const fr = e.hp / e.maxHp, ph = fr > 0.66 ? 1 : fr > 0.33 ? 2 : 3, mx = e.x, my = e.y + 8;
      if (ph > e.phase && e.st !== 'in') {
        // 进入下一阶段：清屏、短暂无敌、表情变化
        e.phase = ph; e.inv = 1.7; setSt(e, 'idle'); e.idle = 1.7; e.pat = -1; e.sx = 0;
        if (e.y > 62) e.rise = true;
        const n = G.clearBullets(true);
        for (const l of G.lasers) l.dead = true;
        Fx.ring(e.x, e.y, 10, 300, 0.8, '#ffffff', 3); Fx.flash('#ff1744', 0.4, 0.5); Fx.shake(0.9);
        A.sfx('phase');
        TS.UI.banner(ph === 2 ? '大红 · 发怒' : '大红 · 暴走', ph === 2 ? '它的眼睛开始发光了' : '机体出现裂纹，它要拼命了', 'warn', 2);
        G.score += n * 30;
      }
      const spd = [0, 26, 38, 52][e.phase];
      e.blinkT -= dt; if (e.blinkT < -0.12) e.blinkT = U.rand(2, 5);
      const patterns = e.phase === 1 ? ['fan', 'specials', 'rain'] : e.phase === 2 ? ['lasers', 'fan', 'specials', 'summon', 'rain'] : ['slamTrack', 'spiral', 'specials', 'lasers', 'fan'];
      const next = () => { e.pat = (e.pat + 1) % patterns.length; setSt(e, patterns[e.pat]); e.sub = 0; e.cnt = 0; e.nextF = 0.45; e.slams = 0; };
      const idle = (t) => { setSt(e, 'idle'); e.idle = t; };
      // 横向巡逻：碰到边界反弹，偶尔随机掉头（原版 Boss.update 里被注释掉的逻辑）
      const patrol = (mul) => {
        e.x += e.vx * dt * (mul === undefined ? 1 : mul);
        if (Math.abs(e.vx) !== spd) e.vx = U.sign(e.vx || 1) * spd;
        if (e.x < 94 && e.vx < 0) e.vx = -e.vx; else if (e.x > W - 94 && e.vx > 0) e.vx = -e.vx;
        e.flipT -= dt;
        if (e.flipT <= 0) { if (U.chance(0.5)) e.vx = -e.vx; e.flipT = U.rand(1.5, 3.5); }
      };
      let wantOpen = 0;
      if (e.rise) { e.y = U.damp(e.y, 58, 5, dt); if (e.y < 60) { e.y = 58; e.rise = false; } }
      switch (e.st) {
        case 'in': e.y = U.damp(e.y, 58, 2, dt); if (e.y > 55) { e.inv = 0; e.y = 58; idle(0.8); } break;
        case 'idle': patrol(); if (e.st_t > e.idle) next(); break;
        case 'fan': {
          patrol(0.6); wantOpen = 1;
          if (e.st_t > e.nextF) {
            e.nextF += e.phase === 1 ? 0.62 : 0.5;
            G.fireFan(mx, my + 6, G.aim(mx, my) + (e.cnt % 2 ? 0.11 : -0.11), e.phase === 1 ? 7 : 9, e.phase === 1 ? 1.5 : 1.9, 80, { col: 'red', size: 1 });
            A.sfx('ering'); e.cnt++;
            Fx.glow(mx, my + 6, 50, '#ff5252', 1);
          }
          if (e.cnt >= (e.phase === 1 ? 3 : 5)) idle(1.1);
          break;
        }
        case 'specials': {
          // 吐出会在四壁间反弹的“特殊子弹”
          patrol(0.5); wantOpen = 1;
          if (e.st_t > e.nextF) {
            e.nextF += 0.3;
            G.fire(mx, my + 8, U.rand(0.22, 0.78) * PI, U.rand(64, 82), { grin: true, bounce: 5 + e.phase, life: 11, dmg: 40 });
            A.sfx('bounce'); e.cnt++;
            Fx.burst(mx, my + 8, 6, ['#ff5252', '#ffffff'], 70, 0.3, { glow: 1 });
          }
          if (e.cnt >= 3 + e.phase) idle(1.4);
          break;
        }
        case 'rain':
          patrol(1.5); wantOpen = 0.4;
          if (e.st_t > e.nextF) {
            e.nextF += e.phase === 1 ? 0.11 : 0.085;
            G.fire(e.x + U.rand(-76, 76), e.y + 21, PI / 2 + U.rand(-0.16, 0.16), U.rand(50, 88), { col: 'orange', size: 0 });
            if (((e.st_t * 10) | 0) % 3 === 0) A.sfx('eshoot');
          }
          if (e.st_t > 3.8) idle(0.9);
          break;
        case 'lasers': {
          // 双眼射出两道竖直光束，同时慢慢逼近玩家
          if (e.sub === 0) {
            e.sub = 1;
            A.sfx('charge', 1);
            for (const s of [-1, 1]) G.laser({ owner: e, x: e.x + s * 27, y: e.y - 6, ang: PI / 2, w: 11, tele: 1.05, tele0: 1.05, fire: e.phase === 3 ? 3 : 2.4, dmg: 55, col: '#ff3d3d', upd(l) { l.x = e.x + s * 27; l.y = e.y - 6; } });
          }
          if (e.st_t > 1.05) { e.x = U.clamp(U.approach(e.x, p.x, (e.phase === 3 ? 44 : 32) * dt), 94, W - 94); }
          else patrol(0.3);
          if (e.phase === 3 && e.st_t > 1.3 && e.st_t > e.nextF) { e.nextF = e.st_t + 0.22; G.fire(e.x + U.rand(-76, 76), e.y + 21, PI / 2, U.rand(50, 80), { col: 'orange', size: 0 }); }
          if (e.st_t > (e.phase === 3 ? 4.3 : 3.7)) idle(1);
          break;
        }
        case 'summon':
          patrol(0.5); wantOpen = 0.6;
          if (e.sub === 0 && e.st_t > 0.4) {
            e.sub = 1; A.sfx('wave');
            G.spawn('ogre', e.x - 60, e.y + 10, { req: false }); G.spawn('ogre', e.x + 60, e.y + 10, { req: false });
            G.spawn('cyclops', 70, -12, { req: false, hoverY: 96 }); G.spawn('cyclops', W - 70, -12, { req: false, hoverY: 96 });
          }
          if (e.st_t > 1.8) idle(1.6);
          break;
        case 'slamTrack':
          e.y = U.damp(e.y, 56, 6, dt); e.x = U.approach(e.x, U.clamp(p.x, 86, W - 86), 190 * dt); e.sx = 0;
          if (e.st_t > 0.9) { setSt(e, 'slamWarn'); A.sfx('charge', 0.45); }
          break;
        case 'slamWarn': e.sx = U.rand(-2, 2); if (e.st_t > 0.48) { setSt(e, 'slamDrop'); e.vy = 60; e.sx = 0; } break;
        case 'slamDrop':
          e.vy += 1500 * dt; e.y += e.vy * dt; wantOpen = 1;
          if (e.y >= 200) {
            e.y = 200; e.slams++;
            Fx.shake(1); Fx.ring(e.x, 222, 8, 150, 0.5, '#ffffff', 3); Fx.burst(e.x, 224, 50, ['#ffffff', '#ff8a80', '#c62828'], 200, 0.7, { dir: -PI / 2, spread: 3, jit: 120 });
            A.sfx('slam'); TS.Input.rumble(300, 1);
            for (const s of [-1, 1]) {
              for (let i = 0; i < 9; i++) G.fire(e.x + s * 84, 210, (s > 0 ? -PI / 2 : -PI / 2) + s * (0.12 + i * 0.17), 70 + (i % 3) * 18, { col: 'red', size: 1 });
              for (let j = 0; j < 3; j++) G.fire(e.x + s * 84, 228, s > 0 ? 0 : PI, 90 + j * 34, { col: 'white', size: 2 });
            }
            setSt(e, 'slamRest'); e.vy = 0;
          }
          break;
        case 'slamRest':
          if (e.st_t > 0.7) { e.y = U.damp(e.y, 56, 4, dt); if (e.y < 62) { if (e.slams < 2) setSt(e, 'slamTrack'); else { e.y = 58; idle(0.8); } } }
          break;
        case 'spiral':
          patrol(0.35); wantOpen = 1; e.sa += 1.5 * dt;
          if (e.st_t > e.nextF) {
            e.nextF += 0.1;
            for (let a = 0; a < 4; a++) G.fire(mx, my + 6, e.sa + (a * PI) / 2, 64, { col: 'pink', size: 0 });
            if (e.cnt++ % 12 === 11) { G.fireFan(mx, my + 6, G.aim(mx, my), 3, 0.5, 96, { col: 'red', size: 2 }); A.sfx('ering'); }
            A.sfx('eshoot');
          }
          if (e.st_t > 5.4) idle(1.1);
          break;
      }
      e.open = U.damp(e.open, wantOpen, 10, dt);
    },
  };

  // 头目被击败：先爆炸演出，再真正移除
  G.bossDown = function (e) {
    if (e.dying) return;
    e.dying = true; e.dyT = 0; e.hp = 0; e.dyDur = e.type === 'bigred' ? 3.4 : 2.3; e.sx = 0;
    const n = this.clearBullets(true);
    this.score += n * 30;
    for (const l of this.lasers) l.dead = true;
    for (const o of this.enemies) if (o !== e && !o.dead) { o.dead = true; Fx.shatter(Spr.s[o.def.spr[0]], o.x, o.y, 70); }
    this.slow(0.3, 1.2); this.hitStop = 0.2;
    Fx.flash('#ffffff', 0.6, 0.5); Fx.shake(0.8);
    A.sfx('killBig'); A.music('none');
    this.safe = true;
  };
  function bossDying(e, dt) {
    e.dyT += dt;
    const w = e.hw || e.r, h = e.hh || e.r;
    if (((e.dyT * 60) | 0) % 6 === 0) {
      const x = e.x + U.rand(-w, w), y = e.y + U.rand(-h, h);
      Fx.burst(x, y, 12, ['#ffffff', '#ffca28', '#ff7043'], 120, 0.5, { glow: 1, size: 1 });
      Fx.ring(x, y, 2, 20, 0.3, '#ffca28', 2); Fx.glow(x, y, 70, '#ffab40', 1); Fx.shake(0.25);
      A.sfx('kill');
    }
    e.sx = U.rand(-2, 2);
    if (e.dyT >= e.dyDur) {
      e.dead = true; G.boss = null;
      const s = Spr.s[e.type === 'bigred' ? 'bigredCracked' : e.def.spr[0]];
      Fx.shatter(s, e.x, e.y, 190);
      for (let i = 0; i < 4; i++) Fx.ring(e.x, e.y, 10, 120 + i * 70, 0.6 + i * 0.15, i % 2 ? '#ffca28' : '#ffffff', 3);
      Fx.glow(e.x, e.y, 300, '#ffffff', 1);
      Fx.flash('#ffffff', 0.9, 0.9); Fx.shake(1);
      G.hitStop = 0.25; G.slow(0.35, 1.4);
      A.sfx('explode'); TS.Input.rumble(700, 1);
      const pts = Math.round(e.def.score * G.mult() * (e.o.hpMul || 1));
      G.score += pts; G.stats.bossKills++;
      Fx.text(e.x, e.y, U.fmt(pts), { col: '#ffe082', size: 12, dur: 1.6, vy: -10 });
      for (let i = 0; i < 9; i++) G.drop('gemBig', e.x + U.rand(-w, w), e.y + U.rand(-h, h), 5);
      for (let i = 0; i < 2; i++) G.drop('heart', e.x + U.rand(-20, 20), e.y);
      TS.Save.data.codex[e.type] = (TS.Save.data.codex[e.type] || 0) + 1;
      G.unlock(e.type === 'bigred' ? 'dawn' : e.type);
      if (!G.bossHits) G.unlock('nohit');
      G.addCombo(5);
    }
  }

  G.updateEnemies = function (dt) {
    const p = this.player, en = this.enemies;
    for (let i = 0; i < en.length; i++) {
      const e = en[i];
      if (e.dead) continue;
      e.t += dt; e.st_t += dt;
      if (e.flash > 0) e.flash -= dt;
      if (e.flashCd > 0) e.flashCd -= dt;
      if (e.numCd > 0) e.numCd -= dt;
      if (e.inv > 0 && e.inv < 50) e.inv -= dt;
      if (e.dying) { bossDying(e, dt); continue; }
      AI[e.type](e, dt, p);
      if (e.elite && ((e.t * 30) | 0) % 5 === 0) Fx.spawn(e.x + U.rand(-9, 9), e.y + U.rand(-9, 9), 0, -14, 0.4, '#ffd54f', 1, 0, 0, 1);
    }
  };

  G.drawEnemies = function (ctx) {
    const p = this.player;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const def = e.def, x = e.x + (e.sx || 0), y = e.y;
      let fr = def.anim && def.spr.length > 1 ? Math.floor(e.t / def.anim) % def.spr.length : 0;
      if (e.type === 'jelly') fr = e.frame;
      const flash = e.flash > 0 || (e.type === 'mine' && e.arm && ((e.t * 16) | 0) % 2 === 0);
      if (e.type === 'bigred') {
        if (e.st === 'slamTrack' || e.st === 'slamWarn') {
          ctx.fillStyle = 'rgba(255,23,68,' + (e.st === 'slamWarn' ? 0.3 + 0.2 * Math.sin(this.realT * 40) : 0.14) + ')';
          ctx.fillRect(Math.round(e.x - 84), 78, 168, H);
        }
        if (e.dying && ((e.dyT * 30) | 0) % 2) ctx.globalAlpha = 0.7;
        Spr.draw(ctx, Spr.s[e.phase >= 3 ? 'bigredCracked' : 'bigred'], x, y, false);
        if (flash) { ctx.globalAlpha = 0.5; Spr.draw(ctx, Spr.s.bigred, x, y, true); }
        ctx.globalAlpha = 1;
        Spr.bigRedFace(ctx, x, y, { open: e.open, mood: e.phase - 1, lookX: (p.x - e.x) / 120, lookY: (p.y - e.y) / 120, blink: e.blinkT < 0 || e.dying, charge: e.st === 'lasers' && e.st_t < 1.05 ? e.st_t : 0 });
        if (e.phase >= 2) for (const s of [-1, 1]) Fx.glow(x + s * 27, y - 6, 26, e.phase === 3 ? '#ffe082' : '#ff5252', 0.7);
        if (e.inv > 0 && e.inv < 50) Fx.glow(x, y, 220, '#ff5252', 0.5);
        continue;
      }
      const s = Spr.s[def.spr[fr]];
      if (e.type === 'chief' && (e.st === 'slamTrack' || e.st === 'slamWarn')) {
        ctx.fillStyle = 'rgba(255,171,64,' + (e.st === 'slamWarn' ? 0.32 + 0.2 * Math.sin(this.realT * 40) : 0.14) + ')';
        ctx.fillRect(Math.round(e.x - 26), 70, 52, H);
      }
      if (e.dying && ((e.dyT * 30) | 0) % 2) ctx.globalAlpha = 0.7;
      if (def.boss) {
        // 头目体型大，整只变白太刺眼：改为半透明的白色叠加
        Spr.draw(ctx, s, x, y, false);
        if (flash) { ctx.globalAlpha = 0.55; Spr.draw(ctx, s, x, y, true); }
      } else Spr.draw(ctx, s, x, y, flash);
      ctx.globalAlpha = 1;
      if (e.elite) Fx.glow(x, y, 44, '#ffd54f', 0.26 + 0.1 * Math.sin(e.t * 6));
      if (e.type === 'golden') Fx.glow(x, y, 40, '#fff59d', 0.3);
      // 蓄力提示
      if (e.tele > 0) {
        const k = 1 - e.tele / 0.6, col = e.type === 'ember' ? '#b07cff' : '#9cff57';
        Fx.glow(x - 0.5, y - 7.5, 14 + k * 22, col, 0.9);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(x - 1.5), Math.round(y - 8.5), 2, 2);
      }
      if (e.type === 'frost' && (e.st === 'lock' || e.st === 'track')) {
        ctx.fillStyle = e.st === 'lock' ? 'rgba(128,216,255,0.9)' : 'rgba(128,216,255,0.3)';
        for (let yy = e.y + 12 + ((this.realT * 40) | 0) % 6; yy < H; yy += 6) ctx.fillRect(Math.round(e.x), yy, 1, 3);
      }
      if (e.type === 'matriarch') { Fx.glow(x - 1, y - 22, e.st === 'gaze' ? 44 : 22, '#ff4fa3', 0.8); if (e.inv > 50) Fx.glow(x, y, 90, '#ff4fa3', 0.3); }
      if (e.type === 'mine') Fx.glow(x, y, 16, '#ff5252', e.arm ? 1 : 0.45);
      if (e.type === 'jelly') Fx.glow(x, y, 18, '#90fadc', 0.35);
    }
  };

  // =====================================================================
  //  关卡导演
  // =====================================================================
  const banner = (a, b, kind, dur) => { if (TS.UI) TS.UI.banner(a, b, kind, dur); };
  const ENDLESS_THEMES = ['night', 'crimson', 'dusk'], BOSSES = ['chief', 'matriarch', 'bigred'];

  G.dirStart = function (mode) {
    const d = (this.dir = { mode, stage: 0, wave: 0, waves: 0, state: 'intro', t: 0, queue: [], waveT: 0, timeout: 30, hpMul: 1, spd: 1, tier: 0, loop: 0, label: '', sub: '', spawnCd: 0, goldT: 28, classicShoot: false, tickN: 10 });
    this.phase = 'play'; this.safe = false; this.onKill = null; this.afterReward = null; this.bossHits = 0;
    if (mode === 'voyage') startStage(0, true);
    else if (mode === 'classic') {
      d.state = 'classic'; this.timeLeft = 120;
      TS.Bg.set('night', true); A.music('stage');
      d.label = '经典 120 秒'; d.sub = '2021 原版规则';
      banner('经典 120 秒', '倒计时 · 239 护盾 · 满屏反弹的怪 —— 2021 年的规则', 'stage', 3);
      this.onKill = () => { if (this.stats.kills > 33) this.unlock('beat2021'); };
    } else {
      d.state = 'intro'; d.label = '无尽长夜'; d.sub = '';
      TS.Bg.set('night', true); A.music('stage');
      banner('无尽长夜', '每 6 波一个头目 · 没有终点', 'stage', 3);
    }
  };

  function startStage(i, first) {
    const d = G.dir, st = D.STAGES[i];
    d.stage = i; d.wave = 0; d.waves = st.waves.length; d.state = 'intro'; d.t = 0; d.hpMul = st.hp; d.spd = st.spd; d.tier = i;
    d.label = st.night + ' · ' + st.name; d.sub = '';
    G.stats.stage = i; G.safe = false; G.bossHits = 0;
    TS.Bg.set(st.theme, first, 3);
    A.music('stage');
    banner(st.name, st.night + ' · NIGHT ' + (i + 1), 'stage', 3.2);
    if (TS.UI) TS.UI.caption(st.intro, 4.5);
  }

  function enqueue(groups) {
    const d = G.dir, q = d.queue;
    for (const g of groups) {
      const t0 = g.t || 0, n = g.n, veeX = U.rand(120, W - 120);
      for (let i = 0; i < n; i++) {
        const it = { t: t0, type: g.e, x: W / 2, y: -14, o: { elite: g.elite } };
        switch (g.f) {
          case 'rain': it.t = t0 + i * (g.gap || 0.4); it.x = U.rand(22, W - 22); break;
          case 'row': it.t = t0 + i * 0.14; it.x = (W * (i + 1)) / (n + 1) + U.rand(-10, 10); break;
          case 'vee': { const k = i - (n - 1) / 2; it.x = veeX + k * 19; it.t = t0 + Math.abs(k) * 0.17; it.o.amp = 8; it.o.vy = 46; break; }
          case 'snake': { const s = g.side || 1; it.t = t0 + i * 0.24; it.o.x0 = W / 2; it.o.amp = 185 * s; it.o.ph = 0; it.o.w = 1.15; it.o.vy = 26; it.x = W / 2; break; }
          case 'rise': it.t = t0 + i * (g.gap || 0.6); it.x = U.rand(30, W - 30); it.y = H + 12; break;
        }
        q.push(it);
      }
    }
    q.sort((a, b) => a.t - b.t);
  }

  function genWave(n) {
    const d = G.dir, pool = D.ENDLESS_POOL.filter((p) => p.from <= n), groups = [];
    let budget = 9 + n * 2.7, t = 0;
    const count = n < 4 ? 2 : n < 10 ? 3 : 4;
    for (let i = 0; i < count && budget > 0; i++) {
      const p = U.pick(pool), share = budget / (count - i);
      const num = U.clamp(Math.round(share / p.cost), p.min, p.max);
      const elite = n >= 5 && p.cost >= 3 && U.chance(Math.min(0.3, n * 0.012));
      groups.push({ e: p.e, f: p.f, n: elite ? Math.max(1, Math.round(num / 3)) : num, t, gap: p.e === 'imp' ? 0.25 : 0.6, side: U.pick([-1, 1]), elite });
      budget -= num * p.cost; t += U.rand(1.2, 2.4);
    }
    if (n % 4 === 2) groups.push({ e: 'golden', f: 'rain', n: 1, t: 1 });
    return groups;
  }

  function nextWave() {
    const d = G.dir;
    d.wave++; G.stats.wave = d.mode === 'endless' ? d.wave : Math.max(G.stats.wave, d.wave);
    if (d.mode === 'voyage') {
      const st = D.STAGES[d.stage];
      if (d.wave > st.waves.length) { startWarning(st.boss, 1); return; }
      enqueue(st.waves[d.wave - 1]);
      d.sub = '波次 ' + d.wave + ' / ' + st.waves.length;
    } else {
      if (d.wave >= 15) G.unlock('endless15');
      d.hpMul = 1 + (d.wave - 1) * 0.14; d.spd = 1 + Math.min(0.45, d.wave * 0.02); d.tier = Math.min(2, Math.floor(d.wave / 6));
      if (d.wave % 6 === 0) { startWarning(BOSSES[(d.wave / 6 - 1) % 3], 0.75 + d.loop * 0.75 + Math.floor((d.wave / 6 - 1) / 3) * 0.9); return; }
      enqueue(genWave(d.wave));
      d.sub = '第 ' + d.wave + ' 波';
    }
    d.state = 'wave'; d.waveT = 0; d.timeout = 27;
    if (TS.UI) TS.UI.caption(d.sub, 1.6, true);
    // 第一次远征：在第一夜逐步提示操作
    if (TS.UI && d.mode === 'voyage' && d.stage === 0 && !TS.Save.data.seenHints) {
      const k = TS.UI.keys(), touch = TS.Input.device === 'touch';
      const tips = {
        1: touch ? '在屏幕上拖动来移动 · 自动开火' : '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 或方向键移动 · 自动开火',
        2: '按 <kbd>' + k.dash + '</kbd> 穿梭：冲刺时无敌，<b>穿过敌人</b>会造成伤害并返还冷却',
        3: touch ? '贴着子弹飞过去是“擦弹”：加分，还能给爱心充能' : '按住 <kbd>' + k.focus + '</kbd> 专注：慢速移动，并显示真正的判定点',
        4: '左下角的爱心变红后，按 <kbd>' + k.burst + '</kbd> 释放心爆，清空全屏弹幕',
        5: '爆爆刺（紫色刺球）放着不管会炸成弹幕——先打爆它',
      };
      if (tips[d.wave]) TS.UI.hint(tips[d.wave], 7);
      if (d.wave >= 5) { TS.Save.data.seenHints = true; TS.Save.commit(); }
    }
    A.sfx('wave');
  }

  function startWarning(boss, hpMul) {
    const d = G.dir;
    d.state = 'warning'; d.t = 0; d.bossType = boss; d.bossHp = hpMul; d.sub = 'BOSS';
    A.music('boss'); A.sfx('warning');
    banner('WARNING', D.ENEMIES[boss].name + ' 正在接近', 'warn', 2.8);
  }

  G.dirUpdate = function (dt, rdt) {
    const d = this.dir, p = this.player;
    if (p.dead) return;
    d.t += dt;
    switch (d.state) {
      case 'intro': if (d.t > 2.7) nextWave(); break;
      case 'wave': {
        d.waveT += dt;
        const q = d.queue;
        while (q.length && q[0].t <= d.waveT) { const it = q.shift(); this.spawn(it.type, it.x, it.y, it.o); }
        if (!q.length && d.waveT > 1) {
          let req = 0;
          for (const e of this.enemies) if (!e.dead && e.req) req++;
          if (req === 0) { d.state = 'gap'; d.t = 0; this.magnetAll(); }
          else if (d.waveT > d.timeout) nextWave();
        }
        break;
      }
      case 'gap': if (d.t > 0.9) nextWave(); break;
      case 'warning':
        if (((d.t * 2) | 0) % 2 === 0 && d.t < 2.4) Fx.flash('#ff1744', 0.12, 0.3);
        if (d.t > 3) {
          const e = this.spawn(d.bossType, W / 2, d.bossType === 'bigred' ? -30 : -50, { hpMul: d.bossHp });
          this.boss = e; this.bossHits = 0; d.state = 'boss';
        }
        break;
      case 'boss': if (!this.boss) { d.state = 'clear'; d.t = 0; stageClear(); } break;
      case 'clear': if (d.t > 3.4) afterClear(); break;
      case 'victory':
        // 破晓：烟花
        if (((d.t * 60) | 0) % 14 === 0) {
          const x = U.rand(40, W - 40), y = U.rand(30, 130), col = U.pick(['#ff5252', '#ffe082', '#80deea', '#b388ff', '#ffffff']);
          Fx.burst(x, y, 26, [col, '#ffffff'], 110, 0.9, { glow: 1, grav: 40, drag: 1.4 }); Fx.glow(x, y, 80, col, 0.9);
          if (!A.limit('fw', 200)) A.sfx('kill');
        }
        p.face = 'Grin'; p.faceT = 1;
        if (d.t > 5.5 && !d.ending) {
          // 结尾字幕；看完（或跳过）后进入结算
          d.ending = true;
          if (TS.UI) { TS.UI.showHud(false); TS.UI.open('ending', { done: () => { this.endT = 0.01; } }); } else this.endT = 0.01;
        }
        break;
      case 'classic': classicUpdate(d, dt); break;
      case 'timeup': p.face = 'Grin'; p.faceT = 1; break;
    }
  };

  function stageClear() {
    const d = G.dir, st = D.STAGES[d.stage];
    G.magnetAll();
    const noHit = !G.bossHits, bonus = (d.mode === 'voyage' ? 5000 * (d.stage + 1) : 3000) + (noHit ? 5000 : 0);
    G.score += bonus;
    G.heal(70);
    A.sfx('clear');
    if (d.mode === 'voyage') {
      if (d.stage === D.STAGES.length - 1) { banner('大红 · 击破', '被注释掉五年的 Boss，正式谢幕', 'clear', 3.2); }
      else banner(st.night + ' · 守住了', '奖励 +' + U.fmt(bonus) + (noHit ? ' · 无伤头目' : '') + ' · 护盾 +70', 'clear', 3.2);
    } else banner('头目击破', '奖励 +' + U.fmt(bonus) + ' · 护盾 +70', 'clear', 3);
  }

  function afterClear() {
    const d = G.dir;
    if (d.mode === 'voyage' && d.stage === D.STAGES.length - 1) {
      d.state = 'victory'; d.t = 0; G.phase = 'victory'; G.safe = true; G.stats.cleared = true; d.label = '破晓'; d.sub = '';
      TS.Bg.set('dawn', false, 4.5);
      A.music('stage'); A.sfx('victory');
      banner('破 晓', '海之心变红了。夜晚结束了。', 'victory', 6);
      G.magnetAll();
      return;
    }
    const go = () => {
      if (d.mode === 'voyage') startStage(d.stage + 1, false);
      else {
        if (d.bossType === 'bigred') d.loop++;
        TS.Bg.set(ENDLESS_THEMES[(d.wave / 6) % 3 | 0], false, 3);
        A.music('stage'); G.safe = false; d.state = 'gap'; d.t = 0;
      }
    };
    d.state = 'reward';
    G.afterReward = go;
    if (!G.openLevelUp(true)) { G.afterReward = null; go(); }
  }

  function classicUpdate(d, dt) {
    const el = 120 - G.timeLeft, k = U.clamp(el / 120, 0, 1);
    G.timeLeft -= dt;
    d.spd = U.lerp(1, 1.85, k); d.hpMul = U.lerp(1, 2.6, k); d.classicShoot = el > 25; d.tier = 0;
    G.stats.wave = Math.floor(el);
    // 原版固定 30 只怪；这里从 8 只逐渐加到 30 只
    const target = Math.round(U.lerp(8, 30, Math.min(1, k * 1.25)));
    let n = 0;
    for (const e of G.enemies) if (!e.dead && (e.type === 'ogre' || e.type === 'cyclops')) n++;
    d.spawnCd -= dt;
    if (n < target && d.spawnCd <= 0 && el > 1.2) {
      d.spawnCd = 0.2;
      // 原版：randint(400,900) 的 x、屏幕上方之外的 y
      const x = U.rand(22, W - 22);
      if (U.chance(0.5)) G.spawn('ogre', x, U.rand(-34, -14)); else G.spawn('cyclops', x, U.rand(-34, -14), { bouncer: true });
    }
    d.goldT -= dt;
    if (d.goldT <= 0) { d.goldT = 34; G.spawn('golden', U.rand(60, W - 60), -14); }
    if (G.timeLeft <= d.tickN && G.timeLeft > 0) {
      Fx.text(W / 2, 96, String(d.tickN), { col: '#ff5252', size: 26, dur: 0.8, vy: 0 });
      A.sfx('tick'); d.tickN--;
    }
    if (G.timeLeft <= 0) {
      G.timeLeft = 0; d.state = 'timeup'; G.safe = true; G.phase = 'victory'; G.stats.cleared = true;
      G.clearBullets(true);
      for (const e of G.enemies) if (!e.dead) { e.dead = true; Fx.shatter(Spr.s[e.def.spr[0]], e.x, e.y, 80); }
      Fx.flash('#ffffff', 0.7, 0.6); Fx.shake(0.6);
      A.sfx('victory');
      G.unlock('classic120');
      banner('TIME UP', '120 秒，守住了', 'victory', 3.4);
      G.magnetAll();
      G.endT = 3.6;
    }
  }

  // 调试 / 测试钩子
  G.debug = {
    skipToBoss() { const d = G.dir; if (d.mode === 'voyage') { d.queue.length = 0; for (const e of G.enemies) e.dead = true; d.wave = D.STAGES[d.stage].waves.length; d.state = 'gap'; d.t = 0; } },
    killBoss() { if (G.boss) { G.boss.inv = 0; G.damage(G.boss, 1e9, G.boss.x, G.boss.y); } },
    god(on) { G.player.inv = on ? 1e9 : 0; },
    give(id, n) { for (let i = 0; i < (n || 1); i++) if ((G.player.up[id] || 0) < D.UP[id].max) G.applyUpgrade(id); },
  };
})();
