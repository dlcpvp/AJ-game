'use strict';
const SECTORS = ['暮光外环', '碎星地带', '核心要塞'];
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
class Flight {
  constructor(canvas, events) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d', { alpha: false });
    this.events = events;
    this.h = 300;
    this.w = 580;
    this.mode = 'idle';
    this.keys = new Set();
    this.pointer = null;
    this.pad = { x: 0, y: 0, fire: false };
    this.stars = Array.from({ length: 65 }, () => ({
      x: Math.random(),
      y: Math.random(),
      v: 0.5 + Math.random() * 1.5,
    }));
    this.layout();
    this.last = 0;
    this.acc = 0;
    Art.ready.then(() => {
      this.bg = Art.background(this.w, this.h, this.sector || 0);
      if (this.player) this.draw();
    });
    new ResizeObserver(() => this.layout()).observe(canvas);
    requestAnimationFrame((t) => this.frame(t));
  }
  layout() {
    const r = this.canvas.getBoundingClientRect();
    if (!r.height) return;
    const w = Math.max(140, Math.round((this.h * r.width) / r.height));
    if (this.bg && w === this.w) return;
    const scale = w / this.w;
    this.w = w;
    this.canvas.width = w;
    this.canvas.height = this.h;
    if (this.player) {
      this.player.x *= scale;
      for (const list of [this.enemies, this.shots, this.hostile, this.drops, this.fx, this.labels])
        for (const a of list) {
          a.x *= scale;
          if (a.home !== undefined) a.home *= scale;
        }
      if (this.beam) this.beam.x *= scale;
    }
    this.bg = Art.background(w, this.h, this.sector || 0);
    this.pointer = null;
    if (this.player) this.draw();
  }
  start() {
    this.mode = 'playing';
    this.elapsed = 0;
    this.sector = 0;
    this.score = 0;
    this.kills = 0;
    this.chain = 0;
    this.chainTime = 0;
    this.peak = 1;
    this.kit = null;
    this.volley = 0;
    this.finale = null;
    this.wave = 0;
    this.nextWave = 0.55;
    this.shootWait = 0;
    this.pulseWait = 0;
    this.shake = 0;
    this.burst = 0;
    this.waveRing = null;
    this.beam = null;
    this.bossSpawned = false;
    this.enemies = [];
    this.hostile = [];
    this.shots = [];
    this.drops = [];
    this.fx = [];
    this.labels = [];
    this.hudTime = 0;
    this.player = { x: this.w / 2, y: this.h * 0.81, hp: 100, inv: 1.4, boost: 0 };
    this.clearInput();
    this.acc = 0;
    this.bg = Art.background(this.w, this.h, 0);
    this.events.mode('playing');
    this.events.sector(0);
    this.events.hud(this);
    this.draw();
  }
  clearInput() {
    this.keys.clear();
    this.pointer = null;
    this.pad = { x: 0, y: 0, fire: false };
  }
  pause() {
    if (this.mode !== 'playing') return;
    this.mode = 'paused';
    this.clearInput();
    this.acc = 0;
    this.events.mode('paused');
  }
  resume() {
    if (this.mode !== 'paused') return;
    this.clearInput();
    this.mode = 'playing';
    this.acc = 0;
    this.events.mode('playing');
  }
  home() {
    this.mode = 'idle';
    this.clearInput();
    this.player = null;
    this.acc = 0;
    this.events.mode('idle');
  }
  refit(kit) {
    if (this.mode !== 'refit' || !['wings', 'armor', 'coil'].includes(kit)) return;
    this.kit = kit;
    if (kit === 'armor') this.player.hp = Math.min(100, this.player.hp + 40);
    if (kit === 'coil') this.pulseWait = 0;
    this.player.inv = 2;
    this.clearInput();
    this.mode = 'playing';
    this.events.mode('playing');
    this.events.sector(1);
    this.events.hud(this);
    this.events.sound('collect');
  }
  finish(win, reason, immediate = false) {
    if (this.mode !== 'playing' && !(immediate && this.mode === 'paused')) return;
    this.clearInput();
    const bonus = win ? 1500 + Math.ceil(120 - this.elapsed) * 20 : 0;
    this.score += bonus;
    const result = {
      won: win,
      reason,
      bonus,
      score: this.score,
      kills: this.kills,
      seconds: Math.min(120, Math.round(this.elapsed)),
      sector: this.sector,
      peak: this.peak,
      date: Date.now(),
    };
    this.mode = 'outro';
    this.finale = { t: 0, result };
    this.hostile = [];
    this.beam = null;
    this.shots = [];
    this.events.commit(result);
    this.events.mode('outro');
    this.events.hud(this);
    if (immediate) this.settle();
  }
  settle() {
    if (this.mode !== 'outro') return;
    this.mode = 'ended';
    this.events.mode('ended');
    this.events.end(this.finale.result);
  }
  animateFinale(dt) {
    const f = this.finale;
    f.t += dt;
    const win = f.result.won;
    if (win) {
      this.player.y -= dt * (20 + f.t * f.t * 240);
      this.sparks(this.player.x, this.player.y + 7, '#bff4ff', 1);
    }
    this.fx.forEach((p) => {
      p.x += dt * p.vx;
      p.y += dt * p.vy;
      p.life -= dt;
    });
    this.fx = this.fx.filter((p) => p.life > 0);
    this.labels.forEach((p) => {
      p.t -= dt;
      p.y -= dt * 9;
    });
    this.shake -= dt;
    this.burst -= dt;
    this.draw();
    if (f.t > (win ? 1.55 : 0.65)) this.settle();
  }
  frame(time) {
    const dt = Math.min(0.08, Math.max(0, (time - (this.last || time)) / 1000));
    this.last = time;
    this.events.poll();
    if (this.mode === 'playing') {
      this.acc += dt;
      while (this.acc >= 1 / 120 && this.mode === 'playing') {
        this.step(1 / 120);
        this.acc -= 1 / 120;
      }
      this.draw();
    } else if (this.mode === 'outro') {
      this.animateFinale(dt);
    }
    requestAnimationFrame((t) => this.frame(t));
  }
  enemy(kind, x, y, style = 'drift', phase = 0) {
    const specs = {
      grunt: [2, 7, 34, 100],
      weaver: [3, 7, 30, 160],
      elite: [6, 9, 20, 280],
      boss: [116, 27, 10, 2500],
      rock: [4, 10, 43, 75],
    };
    const [hp, r, speed, points] = specs[kind];
    const e = {
      kind,
      x,
      y,
      home: x,
      hp,
      max: hp,
      r,
      speed,
      points,
      style,
      phase,
      age: 0,
      shot: 1.65 + Math.random() * 1.7,
      flash: 0,
      beat: 0,
    };
    this.enemies.push(e);
    return e;
  }
  fleet() {
    const s = this.sector,
      n = this.wave++;
    if (s === 2 && !this.bossSpawned) {
      this.bossSpawned = true;
      this.enemy('boss', this.w / 2, -26);
      this.nextWave = 8;
      this.events.sound('alarm');
      return;
    }
    if (s === 2) {
      this.enemy('weaver', this.w * 0.18, -12, 'sine', 0);
      this.enemy('weaver', this.w * 0.82, -12, 'sine', Math.PI);
      this.nextWave = 7;
      return;
    }
    const count = 3 + Number(s > 0) + Number(n % 3 === 2);
    const middle = n === 0 ? this.w * 0.5 : this.w * (0.22 + Math.random() * 0.56),
      gap = Math.min(34, (this.w - 46) / (count + 1));
    const center = clamp(middle, (gap * (count - 1)) / 2 + 18, this.w - (gap * (count - 1)) / 2 - 18);
    for (let i = 0; i < count; i++) {
      const diagonal = n % 3 === 1,
        kind =
          s === 1 && i === Math.floor(count / 2) && n % 2 === 0
            ? 'elite'
            : (n + i) % 4 === 3
              ? 'weaver'
              : 'grunt';
      this.enemy(
        kind,
        center + (i - (count - 1) / 2) * gap,
        -12 - (diagonal ? i * 10 : Math.abs((count - 1) / 2 - i) * 10),
        diagonal ? 'sweep' : n % 3 === 2 ? 'sine' : 'drift',
        diagonal ? n * 0.6 : i * 0.62 + n,
      );
    }
    if (s === 1 && n % 2 === 1) {
      const left = n % 4 === 1;
      this.enemy('rock', left ? 0 : this.w, -12, 'fall', left ? 1 : -1);
    }
    this.nextWave = s === 0 ? 3.1 : 2.95;
  }
  shoot() {
    const p = this.player,
      boost = p.boost > 0;
    for (const dx of [-5, 5]) this.shots.push({ x: p.x + dx, y: p.y - 8, vx: 0, vy: -245, boost });
    this.volley++;
    if (boost || (this.kit === 'wings' && this.volley % 2 === 0))
      for (const dir of [-1, 1])
        this.shots.push({ x: p.x + dir * 7, y: p.y - 3, vx: dir * 54, vy: -225, boost });
    this.shootWait = boost ? 0.135 : 0.17;
    this.events.sound('fire');
  }
  enemyShot(x, y, angle, speed, color) {
    this.hostile.push({ x, y, vx: Math.sin(angle) * speed, vy: Math.cos(angle) * speed, col: color });
  }
  attack(e) {
    const aimed = Math.atan2(this.player.x - e.x, this.player.y - e.y);
    if (e.kind === 'boss') {
      e.beat++;
      if (e.beat % 4 === 0) {
        this.beam = { x: this.player.x, t: 1.35, hit: false };
        this.events.sound('warning');
      } else if (e.beat % 2 === 1) {
        const num = e.hp < e.max * 0.5 ? 11 : 8;
        for (let i = 0; i < num; i++)
          this.enemyShot(
            e.x + (i < num / 2 ? -40 : 40),
            e.y + 11,
            -1.05 + (i * 2.1) / (num - 1),
            67,
            '#ff9f99',
          );
      } else for (const a of [-0.22, 0, 0.22]) this.enemyShot(e.x, e.y + 24, aimed + a, 93, '#ffc379');
      e.shot = e.hp < e.max * 0.5 ? 1.18 : 1.55;
    } else {
      const spread = e.kind === 'elite' ? [-0.32, 0, 0.32] : [0];
      for (const a of spread)
        this.enemyShot(
          e.x,
          e.y + 7,
          clamp(aimed, -1.14, 1.14) + a,
          e.kind === 'weaver' ? 73 : 63,
          this.sector ? '#ffae88' : '#ffabad',
        );
      e.shot = e.kind === 'elite' ? 2.7 : 4.3;
    }
  }
  pulse() {
    if (this.mode !== 'playing' || this.pulseWait > 0) return;
    const p = this.player;
    this.pulseWait = this.kit === 'coil' ? 5.5 : 9;
    this.waveRing = { x: p.x, y: p.y, r: 2 };
    this.shake = 0.14;
    for (const b of this.hostile) this.sparks(b.x, b.y, '#c4fa91', 3);
    this.hostile = [];
    p.inv = Math.max(p.inv, 0.55);
    for (const e of this.enemies) {
      if (e.hp > 0 && e.y >= -5) this.hitEnemy(e, e.kind === 'boss' ? 8 : 6);
    }
    this.events.sound('pulse');
    this.events.hud(this);
  }
  sparks(x, y, col, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2,
        s = 11 + Math.random() * 58;
      this.fx.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: 0.14 + Math.random() * 0.38,
        col,
        size: Math.random() > 0.78 ? 2 : 1,
      });
    }
  }
  label(x, y, txt, col) {
    this.labels.push({ x, y, txt, col, t: 0.8 });
  }
  hitEnemy(e, damage) {
    if (this.mode !== 'playing' || e.hp <= 0) return;
    e.hp -= damage;
    e.flash = 0.09;
    if (e.hp > 0) {
      this.sparks(e.x + (Math.random() - 0.5) * e.r, e.y + 4, '#ffe9bb', 3);
      return;
    }
    this.chain = this.chainTime > 0 ? this.chain + 1 : 1;
    this.chainTime = 2.8;
    const mult = Math.min(4, 1 + Math.floor((this.chain - 1) / 3));
    this.peak = Math.max(this.peak, mult);
    const pts = e.points * mult;
    this.score += pts;
    this.kills++;
    this.label(e.x, e.y - 7, '+' + pts + (mult > 1 ? ' x' + mult : ''), '#e4ffba');
    this.sparks(e.x, e.y, '#ffac7c', e.kind === 'boss' ? 80 : 18);
    this.sparks(e.x, e.y, '#f76a8a', 12);
    this.events.sound(e.kind === 'boss' ? 'boom' : 'hit');
    if (e.kind === 'boss') {
      this.finish(true, '核心守卫已击破');
      return;
    }
    if (this.kills % 6 === 0 || (e.kind === 'elite' && this.kills % 3 === 0)) {
      const type = this.kills % 12 === 0 || this.player.hp <= 65 ? 'shield' : 'boost';
      this.drops.push({ x: e.x, y: e.y, type, t: 0 });
    }
  }
  hurt(amount) {
    const p = this.player;
    if (p.inv > 0 || this.mode !== 'playing') return;
    if (this.kit === 'armor') amount = Math.ceil(amount * 0.75);
    p.hp = Math.max(0, p.hp - amount);
    p.inv = 1.35;
    this.shake = 0.32;
    this.burst = 0.23;
    this.chainTime = 0;
    this.events.sound('hurt');
    this.sparks(p.x, p.y, '#9bdaff', 22);
    this.label(p.x, p.y - 11, '-' + amount, '#ffa6a9');
    if (p.hp === 0) {
      this.sparks(p.x, p.y, '#ffbc75', 70);
      this.finish(false, '飞船护盾耗尽');
    }
    this.events.hud(this);
  }
  step(dt) {
    if (this.mode !== 'playing') return;
    this.elapsed += dt;
    if (this.elapsed >= 120) {
      this.elapsed = 120;
      this.finish(false, '跃迁窗口已关闭');
      return;
    }
    const sector = Math.min(2, Math.floor(this.elapsed / 40));
    if (sector !== this.sector) {
      this.sector = sector;
      this.bg = Art.background(this.w, this.h, sector);
      this.nextWave = sector === 2 ? 1.4 : 1;
      this.enemies = [];
      this.hostile = [];
      this.shots = [];
      this.drops = [];
      this.labels = [];
      this.player.inv = 2;
      this.events.sound('sector');
      if (sector === 1) {
        this.mode = 'refit';
        this.clearInput();
        this.events.hud(this);
        this.events.mode('refit');
        return;
      }
      this.events.sector(sector);
    }
    const p = this.player;
    let dx =
      Number(this.keys.has('ArrowRight') || this.keys.has('KeyD')) -
      Number(this.keys.has('ArrowLeft') || this.keys.has('KeyA')) +
      this.pad.x;
    let dy =
      Number(this.keys.has('ArrowDown') || this.keys.has('KeyS')) -
      Number(this.keys.has('ArrowUp') || this.keys.has('KeyW')) +
      this.pad.y;
    if (this.pointer) {
      dx = (this.pointer.x - p.x) / 13;
      dy = (this.pointer.y - p.y) / 13;
    }
    const mag = Math.max(1, Math.hypot(dx, dy));
    p.x = clamp(p.x + (dx / mag) * dt * 184, 12, this.w - 12);
    p.y = clamp(p.y + (dy / mag) * dt * 184, 15, this.h - 14);
    p.inv = Math.max(0, p.inv - dt);
    p.boost = Math.max(0, p.boost - dt);
    this.pulseWait = Math.max(0, this.pulseWait - dt);
    this.shootWait -= dt;
    this.nextWave -= dt;
    this.chainTime -= dt;
    this.shake -= dt;
    this.burst -= dt;
    if (this.nextWave <= 0) this.fleet();
    if (
      this.shootWait <= 0 &&
      (this.keys.has('KeyZ') ||
        this.keys.has('Space') ||
        this.pointer ||
        this.pad.fire ||
        this.events.auto())
    )
      this.shoot();
    for (const e of this.enemies) {
      if (e.hp <= 0) continue;
      e.age += dt;
      e.flash -= dt;
      if (e.kind === 'boss') {
        e.y = Math.min(47, e.y + dt * 30);
        e.x = this.w / 2 + Math.sin(Math.max(0, e.age - 1.8) * 0.65) * this.w * 0.27;
      } else if (e.kind === 'rock') {
        e.y += dt * e.speed;
        e.x += dt * e.phase * 48;
      } else {
        const amp = e.style === 'sweep' ? 37 : e.style === 'sine' ? 25 : 13;
        e.y += dt * e.speed * (this.sector === 1 ? 1.15 : 1);
        e.x = clamp(
          e.home + amp * Math.sin(e.age * (e.style === 'drift' ? 0.8 : 1.35) + e.phase),
          9,
          this.w - 9,
        );
      }
      if (
        e.y > 15 &&
        e.y < this.h * 0.72 &&
        e.kind !== 'rock' &&
        (e.kind === 'boss' || e.kind === 'elite' || e.kind === 'weaver' || this.sector > 0)
      ) {
        e.shot -= dt;
        if (e.shot <= 0) this.attack(e);
      }
      const collides =
        e.kind === 'boss'
          ? (Math.abs(e.x - p.x) < 54 && Math.abs(e.y - p.y) < 15) ||
            Math.hypot(e.x - p.x, e.y - p.y) < 25
          : Math.hypot(e.x - p.x, e.y - p.y) < e.r + 4;
      if (collides) {
        this.hurt(24);
        if (this.mode !== 'playing') return;
        if (e.kind !== 'boss') e.hp = 0;
      }
    }
    for (const s of this.shots) {
      s.x += dt * s.vx;
      s.y += dt * s.vy;
      for (const e of this.enemies) {
        if (e.hp <= 0 || e.y < 0) continue;
        const hit =
          e.kind === 'boss'
            ? (Math.abs(s.x - e.x) < 50 && Math.abs(s.y - e.y) < 12) ||
              (Math.abs(s.x - e.x) < 21 && Math.abs(s.y - e.y) < 22)
            : Math.hypot(s.x - e.x, s.y - e.y) < e.r + 2;
        if (hit) {
          s.dead = true;
          this.hitEnemy(e, 1);
          break;
        }
      }
      if (this.mode !== 'playing') return;
    }
    for (const b of this.hostile) {
      b.x += dt * b.vx;
      b.y += dt * b.vy;
      if (p.inv <= 0 && Math.hypot(b.x - p.x, b.y - p.y) < 5) {
        b.dead = true;
        this.hurt(18);
        if (this.mode !== 'playing') return;
      }
    }
    if (this.beam) {
      this.beam.t -= dt;
      if (
        this.beam.t <= 0.34 &&
        this.beam.t > 0 &&
        !this.beam.hit &&
        Math.abs(p.x - this.beam.x) < 9 &&
        p.inv <= 0
      ) {
        this.hurt(32);
        if (this.mode !== 'playing') return;
        this.beam.hit = true;
      }
      if (this.beam.t <= 0) this.beam = null;
    }
    for (const d of this.drops) {
      d.t += dt;
      d.y += dt * 36;
      const dist = Math.hypot(d.x - p.x, d.y - p.y);
      if (dist < 35) {
        d.x += (p.x - d.x) * dt * 3;
        d.y += (p.y - d.y) * dt * 3;
      }
      if (dist < 13) {
        d.dead = true;
        if (d.type === 'shield') {
          p.hp = Math.min(100, p.hp + 32);
          this.label(p.x, p.y - 15, 'SHIELD +', '#bfff9c');
        } else {
          p.boost = 7;
          this.label(p.x, p.y - 15, 'OVERDRIVE', '#9cefff');
        }
        this.score += 50;
        this.sparks(p.x, p.y, '#baffad', 12);
        this.events.sound('collect');
      }
    }
    this.fx.forEach((f) => {
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.life -= dt;
      f.vy += dt * 30;
    });
    this.labels.forEach((l) => {
      l.t -= dt;
      l.y -= dt * 15;
    });
    this.enemies = this.enemies.filter((e) => e.hp > 0 && e.y < this.h + 18);
    this.shots = this.shots.filter((s) => !s.dead && s.y > -10 && s.x > -6 && s.x < this.w + 6);
    this.hostile = this.hostile.filter(
      (b) => !b.dead && b.y < this.h + 5 && b.y > -6 && b.x >= -5 && b.x < this.w + 5,
    );
    this.drops = this.drops.filter((d) => !d.dead && d.y < this.h + 10);
    this.fx = this.fx.filter((f) => f.life > 0);
    this.labels = this.labels.filter((l) => l.t > 0);
    if (this.waveRing) {
      this.waveRing.r += dt * 1150;
      if (this.waveRing.r > Math.hypot(this.w, this.h)) this.waveRing = null;
    }
    this.hudTime -= dt;
    if (this.hudTime <= 0) {
      this.events.hud(this);
      this.hudTime = 0.08;
    }
  }
  draw() {
    const g = this.g,
      p = this.player;
    if (!p) return;
    const pix = (x, y, w, h, col) => {
      g.fillStyle = col;
      g.fillRect(Math.round(x), Math.round(y), w, h);
    };
    g.imageSmoothingEnabled = false;
    g.save();
    if (this.shake > 0 && this.events.motion()) {
      const s = this.shake * 9;
      g.translate(Math.round((Math.random() - 0.5) * s), Math.round((Math.random() - 0.5) * s));
    }
    g.drawImage(this.bg, 0, 0);
    for (const s of this.stars) {
      const y = (s.y * this.h + this.elapsed * s.v * 13) % this.h;
      pix(s.x * this.w, y, 1, s.v > 1.6 ? 2 : 1, s.v > 1.7 ? '#a89cb7' : '#776c8b');
    }
    const sprite = (key, x, y, scale = 1) => {
      const im = Art.sprites[key];
      g.drawImage(
        im,
        Math.round(x - (im.width * scale) / 2),
        Math.round(y - (im.height * scale) / 2),
        im.width * scale,
        im.height * scale,
      );
    };
    for (const e of this.enemies) {
      if (e.hp <= 0) continue;
      const scale = e.kind === 'boss' ? 1.55 : 1;
      if (e.flash > 0) g.filter = 'brightness(1.9)';
      sprite(e.kind, e.x, e.y, scale);
      g.filter = 'none';
      if (e.kind !== 'rock' && e.shot < 0.34 && e.y > 10) {
        pix(e.x - 2, e.y + 5, 5, 2, '#ffca95');
        pix(e.x, e.y + 3, 1, 6, '#fff6ca');
      }
    }
    for (const d of this.drops) {
      const x = Math.round(d.x),
        y = Math.round(d.y + Math.sin(d.t * 5) * 2),
        col = d.type === 'shield' ? '#bcf684' : '#94e3ef';
      pix(x - 5, y - 6, 11, 13, '#202b31');
      g.strokeStyle = col;
      g.strokeRect(x - 5.5, y - 6.5, 11, 13);
      if (d.type === 'shield') {
        pix(x - 3, y - 1, 7, 2, col);
        pix(x - 1, y - 3, 2, 7, col);
      } else {
        pix(x - 2, y - 3, 2, 7, col);
        pix(x + 1, y - 5, 2, 7, col);
      }
    }
    for (const s of this.shots) {
      pix(s.x - 1, s.y - 4, 3, 8, s.boost ? '#4f8fb7' : '#598c85');
      pix(s.x, s.y - 4, 1, 6, s.boost ? '#c1f8ff' : '#ddffb2');
    }
    for (const b of this.hostile) {
      pix(b.x - 2, b.y - 2, 5, 5, '#7c3f57');
      pix(b.x - 1, b.y - 2, 3, 5, b.col);
      pix(b.x - 2, b.y - 1, 5, 3, b.col);
      pix(b.x, b.y - 1, 1, 2, '#fff4cd');
    }
    if (this.beam) {
      const b = this.beam;
      g.save();
      if (b.t > 0.34) {
        g.globalAlpha = 0.13;
        pix(b.x - 9, 0, 18, this.h, '#ff6691');
        g.globalAlpha = 0.8;
        g.setLineDash([3, 4]);
        g.strokeStyle = '#ffb0aa';
        g.beginPath();
        g.moveTo(Math.round(b.x) + 0.5, 0);
        g.lineTo(Math.round(b.x) + 0.5, this.h);
        g.stroke();
        g.setLineDash([]);
        g.fillStyle = '#ffbeab';
        g.font = 'bold 7px monospace';
        g.textAlign = 'center';
        g.fillText('!', b.x, this.h - 9);
      } else {
        pix(b.x - 9, 0, 18, this.h, '#d55381');
        pix(b.x - 5, 0, 10, this.h, '#ffb594');
        pix(b.x - 2, 0, 4, this.h, '#fff3c2');
      }
      g.restore();
    }
    if (p.hp > 0) {
      if (p.inv > 0) {
        g.strokeStyle = 'rgba(155,220,255,.65)';
        g.beginPath();
        g.arc(Math.round(p.x), Math.round(p.y), 17, 0, Math.PI * 2);
        g.stroke();
      }
      if (p.inv <= 0 || Math.floor(this.elapsed * 14) % 3 !== 0) {
        const flame = Math.floor(this.elapsed * 18) % 4;
        for (const side of [-1, 1]) {
          const x = p.x + side * 4;
          pix(x - 1, p.y + 7, 3, 6 + flame, p.boost ? '#56bbdf' : '#f18866');
          pix(x, p.y + 7, 1, 4 + flame, p.boost ? '#dcffff' : '#fff2a8');
        }
        sprite('player', p.x, p.y);
      }
      pix(p.x - 1, p.y, 2, 2, '#b7f9f5');
    }
    for (const f of this.fx) {
      g.globalAlpha = clamp(f.life * 5, 0, 1);
      pix(f.x, f.y, f.size, f.size, f.col);
    }
    g.globalAlpha = 1;
    if (this.waveRing) {
      const r = this.waveRing;
      g.strokeStyle = '#c6ffb5';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(r.x, r.y, r.r, 0, 2 * Math.PI);
      g.stroke();
      g.lineWidth = 1;
      g.strokeStyle = '#949ddf';
      g.beginPath();
      g.arc(r.x, r.y, Math.max(1, r.r - 5), 0, 2 * Math.PI);
      g.stroke();
    }
    g.font = 'bold 7px monospace';
    g.textAlign = 'center';
    for (const l of this.labels) {
      g.globalAlpha = clamp(l.t * 3, 0, 1);
      g.fillStyle = '#251c35';
      g.fillText(l.txt, Math.round(l.x) + 1, Math.round(l.y) + 1);
      g.fillStyle = l.col;
      g.fillText(l.txt, Math.round(l.x), Math.round(l.y));
    }
    g.globalAlpha = 1;
    const boss = this.enemies.find((e) => e.kind === 'boss' && e.hp > 0);
    if (boss) {
      const w = Math.min(170, this.w * 0.38),
        x = (this.w - w) / 2;
      pix(x - 3, 5, w + 6, 14, '#191321');
      g.fillStyle = '#ffd4d5';
      g.textAlign = 'center';
      g.font = 'bold 7px monospace';
      g.fillText('CORE GUARDIAN', this.w / 2, 12);
      pix(x, 14, w, 2, '#504052');
      pix(x, 14, Math.ceil((w * boss.hp) / boss.max), 2, '#ff8992');
    }
    g.textAlign = 'left';
    g.fillStyle = '#ddc9e7';
    g.font = 'bold 7px monospace';
    g.fillText('S0' + (this.sector + 1) + ' / ' + ['TWILIGHT', 'DEBRIS', 'CITADEL'][this.sector], 8, 12);
    if (p.boost > 0 || this.kit) {
      g.fillStyle = p.boost > 0 ? '#a9efff' : '#cebedc';
      g.fillText(
        p.boost > 0
          ? 'OVERDRIVE ' + Math.ceil(p.boost) + 's'
          : { armor: 'ARMOR +', coil: 'FAST PULSE', wings: 'WING CANNON' }[this.kit],
        8,
        22,
      );
    }
    if (this.chain >= 4 && this.chainTime > 0) {
      g.textAlign = 'right';
      g.fillStyle = '#deff98';
      g.fillText('CHAIN x' + Math.min(4, 1 + Math.floor((this.chain - 1) / 3)), this.w - 8, 12);
    }
    if (this.burst > 0 && this.events.motion()) {
      g.fillStyle = 'rgba(229,89,130,' + this.burst * 0.32 + ')';
      g.fillRect(0, 0, this.w, this.h);
    }
    g.restore();
  }
}
