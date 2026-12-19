"use strict";

(() => {
  const { stages, enemies, difficulties, clamp } = Transocks;
  const TAU = Math.PI * 2;
  const DOWN = Math.PI / 2;
  const DEGREES = Math.PI / 180;
  const intersects = (a, b, radius) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 <= radius ** 2;

  class Flight {
    constructor({ mode, difficulty, width, height, onSound = () => {} }) {
      this.mode = mode;
      this.difficulty = difficulty;
      this.rules = difficulties[difficulty];
      this.width = width;
      this.height = height;
      this.onSound = onSound;
      this.player = { x: width / 2, y: height * .82, r: 7, shield: 100, charge: 45, weapon: 1, invulnerable: 0, bank: 0, fire: 0 };
      this.score = 0;
      this.kills = 0;
      this.grazes = 0;
      this.streak = 0;
      this.maxStreak = 0;
      this.combo = 0;
      this.total = 0;
      this.travel = 0;
      this.sector = 0;
      this.arcadeWave = 0;
      this.hostiles = [];
      this.shots = [];
      this.projectiles = [];
      this.pickups = [];
      this.particles = [];
      this.rings = [];
      this.beams = [];
      this.labels = [];
      this.boss = null;
      this.result = null;
      this.shake = 0;
      this.flash = 0;
      this.beginSector();
    }

    get stage() { return stages[this.sector]; }
    get multiplier() {
      return 1 + Number(this.streak >= 4) + Number(this.streak >= 9) + Number(this.streak >= 15) + Number(this.streak >= 23);
    }

    announce(kind, label, title, body, time) {
      this.callout = { kind, label, title, body, time };
    }

    beginSector() {
      this.phase = "arrival";
      this.phaseTime = 0;
      this.sectorTime = 0;
      this.waveIndex = 0;
      this.player.invulnerable = 1;
      this.player.x = this.width / 2;
      this.player.y = this.height * .82;
      if (this.mode === "arcade") {
        this.announce("arrival", "120 秒挑战", "经典限时", "长按 Z 射击，守住护盾，累积连击。", 2.15);
      } else {
        this.announce("arrival", "航区 0" + (this.sector + 1), this.stage.name, this.stage.subtitle, 2.35);
      }
      this.onSound("arrive");
    }

    step(dt, input) {
      if (this.result) return;
      this.travel += dt;
      this.phaseTime += dt;
      if (this.phase !== "arrival" && this.phase !== "transit") this.total += dt;
      if (this.callout) {
        this.callout.time -= dt;
        if (this.callout.time <= 0) this.callout = null;
      }
      this.shake = Math.max(0, this.shake - dt * 24);
      this.flash = Math.max(0, this.flash - dt * 1.7);
      this.updateEffects(dt);

      if (this.phase === "arrival" && this.phaseTime >= 2.4) {
        this.phase = "waves";
        this.phaseTime = 0;
      }
      if (this.phase === "transit" && this.phaseTime >= 3) {
        if (this.sector === stages.length - 1) {
          this.finish("clear");
          return;
        }
        this.sector += 1;
        this.beginSector();
      }

      this.movePlayer(dt, input);
      if (this.phase === "arrival" || this.phase === "transit") return;

      this.combo = Math.max(0, this.combo - dt);
      if (this.combo === 0) this.streak = 0;
      if (input.pulse) this.pulse();
      if (this.phase === "transit") return;
      this.player.charge = Math.min(100, this.player.charge + dt * this.rules.charge);

      if (this.phase === "waves") this.updateWaves(dt);
      this.updateHostiles(dt);
      if (this.boss) this.updateBoss(dt);
      this.updateShots(dt);
      if (this.phase === "transit") return;
      this.updateHazards(dt);
      this.updatePickups(dt);
      if (this.player.shield <= 0) {
        this.burst(this.player.x, this.player.y, "#ff896c", 44, 275);
        this.finish("lost");
      } else if (this.mode === "arcade" && this.total >= 120) {
        this.total = 120;
        this.finish("clear");
      }
    }

    movePlayer(dt, input) {
      const p = this.player;
      const speed = input.focus ? 205 : 390;
      p.focus = input.focus;
      p.invulnerable = Math.max(0, p.invulnerable - dt);
      const fromX = p.x;
      if (input.target) {
        const x = input.target.x - p.x;
        const y = input.target.y - p.y;
        const distance = Math.hypot(x, y);
        const reach = Math.min(1, dt * (input.focus ? 310 : 970) / Math.max(1, distance));
        p.x += x * reach;
        p.y += y * reach;
      } else {
        p.x += input.x * dt * speed;
        p.y += input.y * dt * speed;
      }
      p.x = clamp(p.x, 22, this.width - 22);
      p.y = clamp(p.y, 28, this.height - 23);
      p.bank += (clamp((p.x - fromX) / (dt * speed), -1, 1) - p.bank) * Math.min(1, dt * 13);
      p.fire -= dt;
      if (this.phase === "transit" || !input.fire || p.fire > 0) return;
      p.fire = input.focus ? .099 : .123;
      this.shots.push({ x: p.x, y: p.y - 18, vx: 0, vy: -820, damage: input.focus ? 2.8 : 2.4, heavy: true });
      if (p.weapon >= 2) {
        const side = input.focus ? 30 : 94;
        for (const sign of [-1, 1]) {
          this.shots.push({ x: p.x + sign * 11, y: p.y - 9, vx: sign * side, vy: -760, damage: 1.25 });
        }
      }
      if (p.weapon === 3) {
        const side = input.focus ? 62 : 180;
        for (const sign of [-1, 1]) {
          this.shots.push({ x: p.x + sign * 19, y: p.y - 3, vx: sign * side, vy: -715, damage: 1.05 });
        }
      }
      this.onSound("fire");
    }

    updateWaves(dt) {
      this.sectorTime += dt;
      if (this.mode === "arcade") {
        const interval = Math.max(1.85, 3.55 - this.total / 75);
        if (this.phaseTime >= (this.arcadeWave === 0 ? 0 : interval)) {
          this.phaseTime = 0;
          this.spawnArcadeWave();
        }
        const section = Math.min(4, Math.floor(this.total / 24));
        if (section > this.sector) {
          this.sector = section;
          this.announce("arrival", "剩余 " + (120 - 24 * section) + " 秒", "敌袭升级", "优先击落重型机，接住补给。", 1.55);
        }
        return;
      }
      const wave = this.stage.waves[this.waveIndex];
      if (wave && this.sectorTime >= wave[0]) {
        const [, type, positions, reward] = wave;
        positions.forEach((x, index) => {
          this.spawn(type, x, index, index === Math.floor(positions.length / 2) ? reward : null);
        });
        this.waveIndex++;
      }
      if (this.sectorTime >= this.stage.contact) this.engageBoss();
    }

    spawnArcadeWave() {
      const index = this.arcadeWave++;
      const count = Math.min(11, (index === 0 ? 7 : 5) + Math.floor(this.total / 22));
      for (let i = 0; i < count; i++) {
        const type = i === 2 && index > 1 && index % 3 === 1 ? "gunner" : (i + index) % 3 === 0 ? "dart" : "scout";
        const fraction = clamp((i + .5) / count + (Math.random() - .5) * .13, .06, .94);
        this.spawn(type, fraction, i, i === 2 && index % 3 === 1 ? (index % 2 === 0 ? "repair" : "power") : null);
      }
    }

    spawn(type, fraction, index, reward) {
      const model = enemies[type];
      const x = fraction * this.width;
      const sign = fraction <= .5 ? 1 : -1;
      const y = -35 - (type === "dart" ? index % 4 * 29 : Math.abs(.5 - fraction) * 150);
      this.hostiles.push({
        type, model, x, y, origin: x, r: model.radius, hp: model.hp, maxHp: model.hp,
        age: 0, sign, vx: sign * (type === "dart" ? 140 : 60 + Math.random() * 50),
        cooldown: 1.25 + (index % 4) * .32, seed: index * .43, reward, hit: 0
      });
    }

    updateHostiles(dt) {
      const classic = this.mode === "arcade";
      for (const e of this.hostiles) {
        e.age += dt;
        e.hit = Math.max(0, e.hit - dt);
        const parked = e.type === "gunner" || e.type === "carrier";
        if (parked && e.y >= 126 && e.age < 6.2) {
          e.x = clamp(e.origin + 44 * Math.sin(e.age * 1.25 + e.seed), 32, this.width - 32);
        } else {
          e.y += e.model.speed * dt * (classic ? 1 + this.sector * .095 : 1);
          if (e.type === "dart" || classic) {
            e.x += e.vx * dt;
            if (e.x < 22 || e.x > this.width - 22) {
              e.x = clamp(e.x, 22, this.width - 22);
              e.vx *= -1;
            }
          } else {
            const amplitude = e.type === "weaver" ? 83 : 25;
            e.x = clamp(e.origin + Math.sin(e.age * (e.type === "weaver" ? 3.3 : 2) + e.seed) * amplitude, 20, this.width - 20);
          }
        }

        if (e.y > 30 && e.y < this.height * .65) {
          e.cooldown -= dt * this.rules.fire;
          if (e.cooldown <= 0) this.fireHostile(e);
        }
        if (intersects(e, this.player, e.r + this.player.r)) {
          this.damage(parked ? 28 : 22);
          e.dead = true;
          this.burst(e.x, e.y, e.model.color, 11, 112);
        }
        if (e.y > this.height + 55) e.dead = true;
      }
      this.hostiles = this.hostiles.filter(e => !e.dead);
    }

    fireHostile(e) {
      if (this.mode === "arcade" && this.sector === 0 && (e.type === "dart" || e.seed % 2 > .65)) {
        e.cooldown = 99;
        return;
      }
      if (e.type === "gunner") {
        this.fan(e.x, e.y + 13, this.aim(e), 5, 12, 165, "amber");
        e.cooldown = 2.3;
      } else if (e.type === "carrier") {
        this.fan(e.x, e.y + 15, DOWN, 7, 17, 142, "violet");
        e.cooldown = 1.95;
      } else if (e.type === "weaver") {
        this.fan(e.x, e.y + 10, this.aim(e), 2, 13, 213, "pink");
        e.cooldown = 1.8;
      } else {
        this.fan(e.x, e.y + 8, this.aim(e), 1, 0, e.type === "dart" ? 227 : 190, "amber");
        e.cooldown = 3.45;
      }
    }

    engageBoss() {
      this.phase = "boss";
      this.phaseTime = 0;
      this.sweepHostiles();
      const hull = Math.round(this.stage.hull * this.rules.hull);
      this.boss = {
        x: this.width / 2, y: -75, r: this.sector === 2 ? 61 : 54, hp: hull, maxHp: hull,
        age: 0, cooldown: 2.9, beamClock: 5, attack: 0, phase: 1, hit: 0, entry: true
      };
      this.announce("warning", "主舰接近", this.stage.boss, this.stage.bossTip, 2.55);
      this.onSound("warning");
    }

    updateBoss(dt) {
      const b = this.boss;
      b.age += dt;
      b.hit = Math.max(0, b.hit - dt);
      const width = this.width;
      const entering = clamp(b.age / 2.25, 0, 1);
      b.entry = entering < 1;
      b.y = -75 + 214 * (1 - (1 - entering) ** 3) + (b.entry ? 0 : Math.sin((b.age - 2.25) * 1.4) * 13);
      const sway = [ .21, .27, .2 ][this.sector];
      b.x = width * (.5 + Math.sin(Math.max(0, b.age - 2.25) * (.84 + this.sector * .14) * (b.phase === 1 ? 1 : 1.16)) * sway);
      if (b.entry) return;

      if (b.phase === 1 && b.hp <= b.maxHp * .47) {
        b.phase = 2;
        b.cooldown = Math.max(.75, b.cooldown);
        b.beamClock = Math.max(1, b.beamClock);
        this.projectiles = [];
        this.beams = [];
        this.ring(b.x, b.y, "#ffa1b7", 240, .55);
        this.announce("warning", "主舰过载", "第二阶段", "火力增强，保持移动。", 1.4);
        this.onSound("warning");
      }

      b.cooldown -= dt * this.rules.fire;
      b.beamClock -= dt * this.rules.fire;
      if (b.cooldown <= 0) this.fireBoss(b);
      if (this.sector > 0 && b.beamClock <= 0) {
        const x = clamp(this.player.x, 47, width - 47);
        this.beams.push({ x, half: this.sector === 2 ? 27 : 23, age: 0, warn: .98, active: .65 });
        if (this.sector === 2 && b.phase === 2) {
          this.beams.push({ x: clamp(x + (x > width / 2 ? -1 : 1) * width * .28, 34, width - 34), half: 21, age: 0, warn: 1.18, active: .55 });
        }
        b.beamClock = b.phase === 1 ? 6.1 : 4.3;
        this.onSound("beam");
      }
      if (intersects(b, this.player, b.r + this.player.r)) this.damage(30);
    }

    fireBoss(b) {
      const phase = b.phase;
      const attack = b.attack++;
      const aimed = this.aim(b);
      const x = b.x;
      const y = b.y + 21;
      if (this.sector === 0) {
        if (attack % 3 === 2) {
          this.fan(x - 31, y, aimed - .19, phase + 2, 8, 250, "pink");
          this.fan(x + 31, y, aimed + .19, phase + 2, 8, 250, "pink");
        } else {
          this.fan(x, y, DOWN + Math.sin(attack * 1.65) * .28, phase === 1 ? 7 : 11, 13, 191 + phase * 14, "amber");
        }
        b.cooldown = phase === 1 ? 1.04 : .75;
      } else if (this.sector === 1) {
        const angle = Math.sin(attack * .9) * .45;
        this.fan(x - 57, y, DOWN + angle, 5 + phase, 11, 208, "violet");
        this.fan(x + 57, y, DOWN - angle, 5 + phase, 11, 208, "amber");
        if (attack % 3 === 0) this.fan(x, y + 8, aimed, 3, 10, 265, "pink");
        b.cooldown = phase === 1 ? .91 : .67;
      } else {
        const count = phase === 1 ? 14 : 18;
        for (let i = 0; i < count; i++) {
          this.emit(x, y - 15, i / count * TAU + attack * .29, 160 + phase * 21, i % 2 ? "violet" : "pink");
        }
        if (attack % 2 === 0) {
          this.fan(x, y + 12, aimed, 3 + 2 * Number(phase === 2), 8.5, 295, "amber");
        }
        if (attack % 4 === 1) {
          this.emit(x - 23, y, DOWN + .74, 182, "seeker");
          this.emit(x + 23, y, DOWN - .74, 182, "seeker");
        }
        b.cooldown = phase === 1 ? .81 : .59;
      }
      this.onSound("enemyFire");
    }

    aim(origin) {
      return Math.atan2(this.player.y - origin.y, this.player.x - origin.x);
    }

    fan(x, y, center, count, gap, speed, style) {
      const step = gap * DEGREES;
      for (let i = 0; i < count; i++) {
        this.emit(x, y, center + (i - (count - 1) / 2) * step, speed, style);
      }
    }

    emit(x, y, angle, speed, style) {
      this.projectiles.push({
        x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, angle, speed,
        r: style === "violet" || style === "seeker" ? 5 : 4.2,
        homing: style === "seeker" ? 1.65 : 0, style, grazed: false
      });
    }

    updateShots(dt) {
      for (const s of this.shots) {
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        if (s.y < -30 || s.x < -30 || s.x > this.width + 30) {
          s.dead = true;
          continue;
        }
        const e = this.hostiles.find(e => !e.dead && intersects(s, e, e.r + 3));
        if (e) {
          e.hp -= s.damage;
          e.hit = .075;
          s.dead = true;
          if (e.hp <= 0) this.destroyEnemy(e);
        } else if (this.boss && intersects(s, this.boss, this.boss.r + 2)) {
          s.dead = true;
          if (!this.boss.entry) {
            this.boss.hp -= s.damage;
            this.boss.hit = .055;
            if (this.boss.hp <= 0) {
              this.destroyBoss();
              return;
            }
          }
        }
      }
      this.shots = this.shots.filter(s => !s.dead);
      this.hostiles = this.hostiles.filter(e => !e.dead);
    }

    updateHazards(dt) {
      const p = this.player;
      for (const s of this.projectiles) {
        if (s.homing > 0) {
          s.homing -= dt;
          const turn = this.aim(s) - s.angle;
          s.angle += clamp(Math.atan2(Math.sin(turn), Math.cos(turn)), -2.25 * dt, 2.25 * dt);
          s.vx = Math.cos(s.angle) * s.speed;
          s.vy = Math.sin(s.angle) * s.speed;
        }
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        if (intersects(s, p, p.r + s.r)) {
          if (this.damage(s.style === "amber" ? 14 : 17)) s.dead = true;
        } else if (!s.grazed && p.invulnerable === 0 && intersects(s, p, p.r + s.r + 15)) {
          s.grazed = true;
          this.grazes++;
          this.score += 25;
          p.charge = Math.min(100, p.charge + 2.6);
          this.burst(p.x, p.y, "#a8f4f2", 2, 45);
          this.onSound("graze");
        }
      }
      this.projectiles = this.projectiles.filter(s =>
        !s.dead && s.y >= -42 && s.y <= this.height + 34 && s.x >= -34 && s.x <= this.width + 34
      );
      for (const beam of this.beams) {
        beam.age += dt;
        if (beam.age >= beam.warn && beam.age < beam.warn + beam.active && Math.abs(beam.x - p.x) < beam.half + p.r) {
          this.damage(30);
        }
      }
      this.beams = this.beams.filter(b => b.age < b.warn + b.active);
    }

    damage(amount) {
      const p = this.player;
      if (p.invulnerable > 0 || p.shield <= 0) return false;
      p.shield = Math.max(0, p.shield - Math.round(amount * this.rules.damage));
      p.invulnerable = 1.12;
      this.streak = 0;
      this.combo = 0;
      this.flash = .52;
      this.shake = 6.8;
      this.burst(p.x, p.y, "#ff7b94", 15, 170);
      this.ring(p.x, p.y, "#ff8ca1", 54, .32);
      this.onSound("hit");
      return true;
    }

    pulse() {
      const p = this.player;
      if (p.charge < 100 || p.shield <= 0) return;
      p.charge = 0;
      p.invulnerable = Math.max(p.invulnerable, .7);
      this.score += this.projectiles.length * 15;
      this.projectiles = [];
      this.beams = [];
      this.ring(p.x, p.y, "#cfb3ff", Math.hypot(this.width, this.height) * 1.1, .62);
      this.ring(p.x, p.y, "#a9f7fc", 430, .4);
      this.shake = 5;
      for (const e of this.hostiles) {
        e.hp -= 13;
        e.hit = .16;
        if (e.hp <= 0) this.destroyEnemy(e);
      }
      this.hostiles = this.hostiles.filter(e => !e.dead);
      this.onSound("pulse");
      if (this.boss && !this.boss.entry) {
        this.boss.hp -= 67;
        this.boss.hit = .2;
        if (this.boss.hp <= 0) this.destroyBoss();
      }
    }

    destroyEnemy(e) {
      e.dead = true;
      this.kills++;
      this.streak++;
      this.maxStreak = Math.max(this.streak, this.maxStreak);
      this.combo = 3.25;
      const points = e.model.score * this.multiplier;
      this.score += points;
      this.player.charge = Math.min(100, this.player.charge + (e.type === "carrier" ? 11 : 3.6));
      this.burst(e.x, e.y, e.model.color, e.type === "carrier" ? 21 : 9, 145);
      if (this.labels.length < 25) this.labels.push({ x: e.x, y: e.y, text: "+" + points, color: e.model.color, life: .68 });
      const fallback = this.kills % 9 === 0 ? (this.player.shield < 70 ? "repair" : "charge") : null;
      const type = e.reward || (e.type === "carrier" ? "power" : fallback);
      if (type) this.pickups.push({ x: e.x, y: e.y, type, age: 0 });
      this.onSound("destroy");
    }

    updatePickups(dt) {
      const p = this.player;
      for (const item of this.pickups) {
        item.age += dt;
        const distance = Math.hypot(p.x - item.x, p.y - item.y);
        const attraction = distance < 120 ? Math.min(1, dt * (2.5 + (120 - distance) / 22)) : 0;
        item.x += (p.x - item.x) * attraction;
        item.y += (p.y - item.y) * attraction + (1 - attraction) * dt * 84;
        if (distance >= 24) continue;
        item.dead = true;
        const reward = {
          repair: ["护盾 +28", "#91f4db"],
          power: [p.weapon === 3 ? "+600" : "火力升级", "#ffd48a"],
          charge: ["脉冲 +36", "#d3b3ff"]
        }[item.type];
        if (item.type === "repair") p.shield = Math.min(100, p.shield + 28);
        if (item.type === "power") {
          if (p.weapon === 3) this.score += 600;
          p.weapon = Math.min(3, p.weapon + 1);
        }
        if (item.type === "charge") p.charge = Math.min(100, p.charge + 36);
        this.ring(item.x, item.y, reward[1], 40, .32);
        this.labels.push({ x: p.x, y: p.y - 22, text: reward[0], color: reward[1], life: 1.1 });
        this.onSound("pickup");
      }
      this.pickups = this.pickups.filter(item => !item.dead && item.y < this.height + 26);
    }

    sweepHostiles() {
      this.hostiles.forEach(e => this.burst(e.x, e.y, e.model.color, 5, 65));
      this.hostiles = [];
      this.projectiles = [];
      this.beams = [];
    }

    destroyBoss() {
      const { x, y } = this.boss;
      this.burst(x, y, this.stage.color, 53, 280);
      this.burst(x, y, "#ffdbab", 35, 225);
      this.ring(x, y, this.stage.color, 340, .78);
      this.sweepHostiles();
      this.boss = null;
      this.shots = [];
      this.pickups = [];
      this.shake = 10;
      this.score += 4500 + this.sector * 2500;
      this.player.shield = Math.min(100, this.player.shield + 34);
      this.player.charge = Math.min(100, this.player.charge + 20);
      this.player.weapon = Math.min(3, this.player.weapon + 1);
      this.streak = 0;
      this.combo = 0;
      this.phase = "transit";
      this.phaseTime = 0;
      const last = this.sector === stages.length - 1;
      this.announce("arrival", "主舰击破", last ? "航线已打通" : "航区肃清", last ? "封锁解除，开始返航。" : "护盾修复 · 火力补给 · 跃迁准备", 3);
      this.onSound("clear");
    }

    finish(outcome) {
      const clear = outcome === "clear";
      const p = this.player;
      if (clear) this.score += p.shield * (this.mode === "arcade" ? 20 : 40);
      const grade = clear ? (p.shield >= 65 && this.maxStreak >= 12 ? "S" : "A") :
        (this.mode === "campaign" ? ["D","C","B"][this.sector] : this.total >= 85 ? "B" : this.total >= 45 ? "C" : "D");
      this.result = {
        mode: this.mode, difficulty: this.difficulty, outcome, score: this.score, grade,
        sector: this.mode === "campaign" ? this.sector + 1 : 1, time: this.total, kills: this.kills,
        streak: this.maxStreak, grazes: this.grazes, shield: p.shield
      };
      this.onSound(clear ? "victory" : "lost");
    }

    burst(x, y, color, count, speed) {
      for (let i = 0; i < count && this.particles.length < 390; i++) {
        const angle = Math.random() * TAU;
        const velocity = speed * (.15 + Math.random() * .85);
        const life = .18 + Math.random() * .53;
        this.particles.push({ x, y, vx: Math.cos(angle) * velocity, vy: Math.sin(angle) * velocity, life, max: life, color, size: 1 + Math.random() * 4 });
      }
    }

    ring(x, y, color, radius, duration) {
      this.rings.push({ x, y, color, radius, age: 0, duration });
    }

    updateEffects(dt) {
      for (const p of this.particles) {
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 1 - dt * 2.8;
        p.vy *= 1 - dt * 2.8;
      }
      this.particles = this.particles.filter(p => p.life > 0);
      for (const r of this.rings) r.age += dt;
      this.rings = this.rings.filter(r => r.age < r.duration);
      for (const label of this.labels) {
        label.y -= dt * 42;
        label.life -= dt;
      }
      this.labels = this.labels.filter(label => label.life > 0);
    }
  }

  Transocks.Flight = Flight;
})();
