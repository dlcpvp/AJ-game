"use strict";

(() => {
  const { clamp } = Transocks;
  const TWO_PI = Math.PI * 2;
  const bullets = {
    amber: ["#ffad63", "#fff3ba"],
    pink: ["#fd619d", "#ffdeee"],
    violet: ["#a180ff", "#eedfff"],
    seeker: ["#f768b3", "#ffdbfa"]
  };
  const supplies = {
    repair: ["#83f3d2", "+"],
    power: ["#ffd58c", "P"],
    charge: ["#c5a8ff", "ϟ"]
  };

  function load(source) {
    const image = new Image();
    image.src = source;
    return image;
  }

  function polygon(ctx, color, coordinates, outline) {
    ctx.beginPath();
    ctx.moveTo(coordinates[0], coordinates[1]);
    for (let i = 2; i < coordinates.length; i += 2) ctx.lineTo(coordinates[i], coordinates[i + 1]);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    if (outline) {
      ctx.strokeStyle = outline;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  function circle(ctx, x, y, radius, color) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, TWO_PI);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function ring(ctx, x, y, radius, color, width = 1) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, TWO_PI);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  function sprite(width, height, draw) {
    const canvas = document.createElement("canvas");
    canvas.width = width * 2;
    canvas.height = height * 2;
    const ctx = canvas.getContext("2d");
    ctx.setTransform(2, 0, 0, 2, width, height);
    draw(ctx);
    return canvas;
  }

  function drawCentered(ctx, image, x, y, width, height) {
    if (!image || ("naturalWidth" in image && !image.naturalWidth)) return;
    ctx.drawImage(image, x - width / 2, y - height / 2, width, height);
  }

  function drawFighter(ctx) {
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      polygon(ctx, "#483047", [3,-13,13,-2,23,10,24,16,14,15,9,10,4,18], "#d29a87");
      polygon(ctx, "#ebc8ac", [6,-9,13,-1,22,11,20,13,13,10,10,4]);
      polygon(ctx, "#a36b6c", [9,5,13,9,20,11,21,15,14,14,9,10]);
      polygon(ctx, "#c95751", [13,2,16,5,13,9,11,7]);
      polygon(ctx, "#ffe9c9", [18,8,22,12,20,13,17,10]);
      polygon(ctx, "#281b34", [6,8,11,11,11,17,7,20,4,16]);
      polygon(ctx, "#ffc386", [7,12,10,13,9,17,7,17]);
      ctx.restore();
    }
    polygon(ctx, "#69455a", [0,-25,6,-14,9,5,6,16,0,19,-6,16,-9,5,-6,-14], "#f2ccb6");
    polygon(ctx, "#fff0d3", [0,-23,4,-14,5,-8,0,-11,-5,-8,-4,-14]);
    polygon(ctx, "#318598", [0,-13,4,-7,5,1,0,5,-5,1,-4,-7], "#84d0c9");
    polygon(ctx, "#b4f5e7", [0,-10,2,-5,1,-2,-2,0,-2,-5]);
    polygon(ctx, "#ba6f6c", [-5,5,0,8,5,5,4,12,0,15,-4,12]);
  }

  function drawEnemy(ctx, type) {
    const color = Transocks.enemies[type].color;
    if (type === "scout") {
      polygon(ctx, "#582d42", [-18,5,-17,-6,-10,-10,-5,-3,0,-11,5,-3,10,-10,17,-6,18,5,8,3,0,13,-8,3], "#c17a74");
      polygon(ctx, color, [-15,-5,-10,-8,-6,-2,-9,2,-15,3]);
      polygon(ctx, color, [15,-5,10,-8,6,-2,9,2,15,3]);
      polygon(ctx, "#ffd4ad", [0,-4,5,0,0,8,-5,0]);
    } else if (type === "dart") {
      polygon(ctx, "#392650", [0,-14,13,-10,10,-3,5,3,0,16,-5,3,-10,-3,-13,-10], "#ad7faf");
      polygon(ctx, "#bb6a9d", [-12,-9,-6,-8,-3,2,-6,3,-10,-2]);
      polygon(ctx, "#bb6a9d", [12,-9,6,-8,3,2,6,3,10,-2]);
      polygon(ctx, color, [0,-10,4,-3,2,9,0,13,-2,9,-4,-3]);
    } else if (type === "weaver") {
      polygon(ctx, "#2f355c", [-16,-10,-9,-12,-4,-7,4,-7,9,-12,16,-10,18,-3,11,9,7,10,4,5,0,14,-4,5,-7,10,-11,9,-18,-3], "#7893da");
      polygon(ctx, color, [-14,-8,-8,-9,-6,-5,-13,5,-15,1]);
      polygon(ctx, color, [14,-8,8,-9,6,-5,13,5,15,1]);
      polygon(ctx, "#d8efff", [0,-6,5,-1,0,10,-5,-1]);
    } else {
      const heavy = type === "carrier";
      ctx.scale(heavy ? 1.17 : 1, heavy ? 1.13 : 1);
      polygon(ctx, "#4a3347", [-24,3,-21,-12,-11,-16,0,-13,11,-16,21,-12,24,3,18,12,10,10,0,18,-10,10,-18,12], color);
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(side, 1);
        polygon(ctx, "#9d7c82", [10,-12,19,-11,21,1,14,2,9,-5]);
        polygon(ctx, color, [14,-8,18,-7,19,-1,15,-1]);
        polygon(ctx, "#221a32", [10,2,16,1,16,11,12,14,9,9]);
        ctx.restore();
      }
      polygon(ctx, "#71627c", [0,-12,9,-7,8,5,0,14,-8,5,-9,-7]);
      polygon(ctx, color, [0,-6,6,0,0,8,-6,0]);
    }
  }

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d", { alpha: false });
      this.art = {
        ember: load("remake/art/ember.webp"),
        ion: load("remake/art/ion.webp"),
        rift: load("remake/art/rift.webp"),
        arcade: load("image/backgroundPic.jpg")
      };
      this.classic = {
        player: load("image/player.png"),
        scout: load("image/mob1.png"),
        dart: load("image/mob2.1.png"),
        gunner: load("image/mob2.2.png"),
        shot: load("image/bullet2.png")
      };
      this.fighter = sprite(58, 58, drawFighter);
      this.hostiles = Object.fromEntries(Object.keys(Transocks.enemies).map(type => [type, sprite(64, 56, ctx => drawEnemy(ctx, type))]));
      this.bosses = [
        { image: load("remake/art/sentinel.webp"), width: 198, height: 139 },
        { image: load("remake/art/cruiser.webp"), width: 196, height: 156 },
        { image: load("remake/art/eye.webp"), width: 165, height: 160 }
      ];
      this.stars = Array.from({ length: 130 }, (_, index) => ({
        x: ((index * 1171) % 131) / 131, y: ((index * 773) % 137) / 137,
        scale: 1 + (index % 5) * .45, speed: 22 + (index % 9) * 16,
        color: index % 11 === 0 ? "#ffc1a7" : index % 7 === 0 ? "#a4e6fa" : "#e2d7ff"
      }));
    }

    fit() {
      const ratio = Math.min(2, devicePixelRatio || 1);
      const width = Math.max(1, Math.round(this.canvas.clientWidth * ratio));
      const height = Math.max(1, Math.round(this.canvas.clientHeight * ratio));
      if (this.canvas.width !== width || this.canvas.height !== height) {
        this.canvas.width = width;
        this.canvas.height = height;
      }
    }

    render(flight, shake) {
      const ctx = this.ctx;
      const { width, height, travel, mode, player } = flight;
      const classic = mode === "arcade";
      const key = classic ? "arcade" : flight.stage.art;
      ctx.setTransform(this.canvas.width / width, 0, 0, this.canvas.height / height, 0, 0);
      ctx.imageSmoothingEnabled = true;
      this.background(ctx, key, flight);
      ctx.save();
      if (shake && flight.shake > 0) {
        ctx.translate(Math.sin(travel * 73) * flight.shake, Math.cos(travel * 61) * flight.shake * .62);
      }
      for (const beam of flight.beams) this.drawBeam(ctx, beam, height, travel);
      for (const item of flight.pickups) this.drawPickup(ctx, item);
      for (const e of flight.hostiles) this.drawHostile(ctx, e, classic);
      if (flight.boss) this.drawBoss(ctx, flight.boss, flight.sector);
      for (const s of flight.shots) this.drawShot(ctx, s, classic);
      if (flight.result?.outcome !== "lost") this.drawPlayer(ctx, player, travel, classic);
      for (const s of flight.projectiles) this.drawBullet(ctx, s);
      for (const p of flight.particles) {
        ctx.globalAlpha = p.life / p.max;
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size * .8);
      }
      for (const r of flight.rings) {
        const progress = r.age / r.duration;
        ctx.globalAlpha = (1 - progress) * .75;
        ring(ctx, r.x, r.y, Math.max(1, r.radius * (1 - (1 - progress) ** 2)), r.color, 2 + (1 - progress) * 5);
      }
      ctx.textAlign = "center";
      ctx.font = "700 15px ui-monospace, monospace";
      for (const label of flight.labels) {
        ctx.globalAlpha = clamp(label.life * 2.7, 0, 1);
        ctx.strokeStyle = "#1a1023";
        ctx.lineWidth = 4;
        ctx.strokeText(label.text, label.x, label.y);
        ctx.fillStyle = label.color;
        ctx.fillText(label.text, label.x, label.y);
      }
      ctx.restore();
      if (shake && flight.flash > 0) {
        ctx.fillStyle = "rgba(255,69,105," + flight.flash * .17 + ")";
        ctx.fillRect(0, 0, width, height);
      }
    }

    background(ctx, key, flight) {
      const { width, height, travel, phase, phaseTime } = flight;
      const classic = key === "arcade";
      ctx.fillStyle = "#0b0815";
      ctx.fillRect(0, 0, width, height);
      const art = this.art[key];
      if (art.naturalWidth) {
        const artHeight = height + 55;
        const artWidth = Math.max(width + 38, artHeight * (width < 700 ? 1.15 : 1.42));
        const align = key === "ember" || key === "rift" ? .8 : .5;
        const parallax = (width / 2 - flight.player.x) / width * 14;
        ctx.drawImage(art, (width - artWidth) * align + parallax, -38 + 26 * Math.sin(travel / 25), artWidth, artHeight + 12);
      }
      ctx.fillStyle = classic ? "#0a0714bb" : "#0907102e";
      ctx.fillRect(0, 0, width, height);
      for (const star of this.stars) {
        const transiting = phase === "transit";
        const speedup = transiting ? Math.max(0, phaseTime - .4) * 420 : 0;
        const x = Math.floor(star.x * width);
        const y = Math.floor((star.y * height + travel * star.speed + speedup) % height);
        ctx.globalAlpha = .18 + (star.scale - 1) * .16;
        ctx.fillStyle = star.color;
        ctx.fillRect(x, y, star.scale, star.scale * (transiting ? 4.5 : 1.35));
      }
      ctx.globalAlpha = 1;
      ctx.strokeStyle = "#c9a5d61a";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const x of [13, width - 13]) {
        for (let y = 20; y < height - 10; y += 32) {
          ctx.moveTo(x, y);
          ctx.lineTo(x + (x < width / 2 ? 4 : -4), y);
        }
      }
      ctx.stroke();
    }

    drawPlayer(ctx, player, travel, classic) {
      const { x, y, invulnerable, focus, bank } = player;
      ctx.save();
      ctx.translate(x, y);
      if (invulnerable > 0 && Math.floor(invulnerable * 16) % 2 === 0) ctx.globalAlpha = .48;
      ctx.rotate(bank * .17);
      const plume = (Math.sin(travel * 67) + Math.sin(travel * 137) + 2) * 4;
      for (const side of [-1, 1]) {
        const px = side * (classic ? 6 : 8);
        polygon(ctx, "#a83f68a0", [px-5,13,px+5,13,px+3,28,px,37+plume,px-3,28]);
        polygon(ctx, "#ff8b63", [px-3,14,px+3,14,px+2,25,px,30+plume*.6,px-2,25]);
        polygon(ctx, "#ffe1a1", [px-2,14,px+2,14,px,25+plume*.3]);
      }
      if (classic && this.classic.player.naturalWidth) {
        ctx.imageSmoothingEnabled = false;
        drawCentered(ctx, this.classic.player, 0, 0, 39, 26);
      } else {
        drawCentered(ctx, this.fighter, 0, 0, 58, 58);
      }
      ctx.restore();
      if (invulnerable > 0) ring(ctx, x, y, 25 + Math.sin(travel * 17) * 2, "#a1fff3a1", 1.4);
      if (focus) {
        ring(ctx, x, y, 10, "#85efefdd", 1.8);
        circle(ctx, x, y, 3.1, "#fff7e6");
      }
    }

    drawHostile(ctx, e, classic) {
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.rotate(e.type === "dart" ? -.29 * Math.sign(e.vx) : Math.sin(e.age * 2 + e.seed) * .09);
      if (classic && this.classic[e.type]?.naturalWidth) {
        ctx.imageSmoothingEnabled = false;
        const size = e.type === "gunner" ? 53 : 38;
        drawCentered(ctx, this.classic[e.type], 0, 0, size, size);
      } else {
        drawCentered(ctx, this.hostiles[e.type], 0, 0, 64, 56);
      }
      if (e.hit > 0) circle(ctx, 0, 0, 8, "#fff5cbbd");
      ctx.restore();
      if (e.maxHp > 5 && e.hp < e.maxHp) {
        ctx.fillStyle = "#382237";
        ctx.fillRect(e.x - 13, e.y - e.r - 5, 26, 2);
        ctx.fillStyle = e.model.color;
        ctx.fillRect(e.x - 13, e.y - e.r - 5, 26 * e.hp / e.maxHp, 2);
      }
    }

    drawBoss(ctx, boss, index) {
      const { x, y, age, phase, hit } = boss;
      const color = phase === 2 ? "#ff668e" : ["#ff9a62","#7aebef","#c59aff"][index];
      const hull = this.bosses[index];
      ctx.save();
      ctx.translate(x, y);
      if (index === 2) ctx.rotate(age * (phase === 2 ? .6 : .34));
      if (hull.image.naturalWidth) {
        drawCentered(ctx, hull.image, 0, 0, hull.width, hull.height);
      } else {
        polygon(ctx, "#372434", [-63,0,-37,-33,37,-33,63,0,37,33,-37,33], color);
      }
      ctx.restore();
      const beat = Math.sin(age * (phase === 2 ? 10 : 5));
      circle(ctx, x, y, 20 + beat * 3, color + "41");
      ring(ctx, x, y, 13 + beat * 1.7, color, 1.1);
      polygon(ctx, hit > 0 ? "#ffffff" : color, [x,y-11,x+9,y,x,y+12,x-9,y]);
      polygon(ctx, "#fff3e7", [x,y-6,x+4,y,x,y+7,x-4,y]);
    }

    drawShot(ctx, s, classic) {
      if (classic && s.heavy && this.classic.shot.naturalWidth) {
        ctx.imageSmoothingEnabled = false;
        ctx.fillStyle = "#ff935543";
        ctx.fillRect(s.x - 2, s.y - 5, 4, 19);
        ctx.fillStyle = "#ffe2af";
        ctx.fillRect(s.x - 1.5, s.y - 6, 3, 12);
        drawCentered(ctx, this.classic.shot, s.x, s.y, 11, 22);
        ctx.imageSmoothingEnabled = true;
        return;
      }
      const radius = s.heavy ? 3 : 2;
      ctx.fillStyle = s.heavy ? "#78f8eb6b" : "#8cc7ff53";
      ctx.fillRect(s.x - radius - 2, s.y - 8, (radius + 2) * 2, 23);
      ctx.fillStyle = s.heavy ? "#bffef1" : "#abdefd";
      ctx.fillRect(s.x - radius, s.y - 9, radius * 2, 16);
    }

    drawBullet(ctx, s) {
      const [edge, core] = bullets[s.style];
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      if (s.style === "seeker") {
        polygon(ctx, "#f768b34e", [-23,0,-4,-4,7,0,-4,4]);
        polygon(ctx, edge, [-9,-5,6,-3,9,0,6,3,-9,5,-4,0]);
        polygon(ctx, core, [2,-2,7,0,2,2,-1,0]);
      } else if (s.style === "violet") {
        polygon(ctx, edge, [-8,0,0,-5,8,0,0,5]);
        polygon(ctx, core, [-4,0,0,-2.6,4,0,0,2.6]);
      } else {
        ctx.beginPath();
        ctx.ellipse(0, 0, s.style === "pink" ? 8 : 6, s.r, 0, 0, TWO_PI);
        ctx.fillStyle = edge;
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(1.2, 0, 3.2, 2.05, 0, 0, TWO_PI);
        ctx.fillStyle = core;
        ctx.fill();
      }
      ctx.restore();
    }

    drawBeam(ctx, beam, height, travel) {
      const { x, half, age, warn } = beam;
      const active = age >= warn;
      const pulse = .16 * Math.sin(travel * 35);
      ctx.fillStyle = active ? "rgba(255,90,151,.43)" : "rgba(255,108,152," + (.13 + .23 * age / warn + pulse * .4) + ")";
      ctx.fillRect(x - half, 0, half * 2, height);
      ctx.strokeStyle = active ? "#ffb5cc" : "#e981ad";
      ctx.lineWidth = 1;
      ctx.setLineDash(active ? [] : [7, 8]);
      ctx.strokeRect(x - half, -1, half * 2, height + 2);
      ctx.setLineDash([]);
      if (active) {
        ctx.fillStyle = "#ffc1dc90";
        ctx.fillRect(x - half * .44, 0, half * .88, height);
        ctx.fillStyle = "#ffeff6";
        ctx.fillRect(x - 2, 0, 4, height);
      } else {
        ctx.fillStyle = "#fcb5cc";
        ctx.font = "bold 20px monospace";
        ctx.textAlign = "center";
        ctx.fillText("!", x, height - 30);
      }
    }

    drawPickup(ctx, item) {
      const [color, icon] = supplies[item.type];
      const size = 12 + 1.5 * Math.sin(item.age * 7);
      const { x, y } = item;
      circle(ctx, x, y, 19, color + "21");
      polygon(ctx, "#241c32", [x,y-size,x+size,y,x,y+size,x-size,y], color);
      ctx.fillStyle = color;
      ctx.textAlign = "center";
      ctx.font = "bold 13px monospace";
      ctx.fillText(icon, x, y + 4.5);
    }
  }

  Transocks.Renderer = Renderer;
})();
