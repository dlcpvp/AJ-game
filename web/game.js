(() => {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const formatScore = (n) => Math.round(n).toString().padStart(6, "0");
  const formatTime = (n) =>
    `${Math.floor(Math.max(0, n) / 60)
      .toString()
      .padStart(2, "0")}:${Math.floor(Math.max(0, n) % 60)
      .toString()
      .padStart(2, "0")}`;
  const canvas = $("#game"),
    ctx = canvas.getContext("2d", { alpha: false });
  const data = JSON.parse($("#asset-data").textContent);
  const sprites = {};
  for (const [name, src] of Object.entries(data.images)) {
    const img = new Image();
    img.src = src;
    sprites[name] = img;
  }
  const CHAPTERS = [
    {
      name: "余晖之森",
      en: "THE AFTERGLOW WOODS",
      color: "#a1c5bb",
      sky: ["#263047", "#5d536c", "#9f7c88"],
      hills: ["#6b637e", "#555775", "#414e65", "#303e51"],
      ground: "#243a3e",
    },
    {
      name: "沉眠遗迹",
      en: "THE SILENT RUINS",
      color: "#d4b6de",
      sky: ["#242139", "#64516b", "#a0768c"],
      hills: ["#72617b", "#58516f", "#424259", "#303646"],
      ground: "#303541",
    },
    {
      name: "破晓边界",
      en: "THE LAST LIGHT",
      color: "#f2c390",
      sky: ["#28243d", "#8a5e70", "#d79c91"],
      hills: ["#9f7888", "#755d7a", "#51475f", "#35394c"],
      ground: "#343943",
    },
  ];
  const UPGRADES = [
    {
      id: "spread",
      icon: "⋔",
      name: "分岔星芒",
      tag: "MULTISHOT",
      desc: "增加两束侧向星火，覆盖更宽的天空。",
      max: 2,
    },
    {
      id: "rapid",
      icon: "ϟ",
      name: "疾速余烬",
      tag: "RAPID FIRE",
      desc: "射速提升 25%，让星火连成流光。",
      max: 2,
    },
    {
      id: "power",
      icon: "✦",
      name: "灼热核心",
      tag: "EMBER CORE",
      desc: "星火伤害提升 40%，击碎坚硬外壳。",
      max: 2,
    },
    {
      id: "shield",
      icon: "◇",
      name: "苔光护佑",
      tag: "LIVING SHIELD",
      desc: "稳定度上限 +25，并立即恢复 40 点。",
      max: 2,
    },
    {
      id: "dash",
      icon: "↗",
      name: "逐光之翼",
      tag: "LIGHT STEP",
      desc: "冲刺冷却缩短 35%，闪烁更加自由。",
      max: 1,
    },
    {
      id: "magnet",
      icon: "◎",
      name: "星辰共鸣",
      tag: "RESONANCE",
      desc: "远距离吸引光屑，星爆充能增加 50%。",
      max: 1,
    },
    {
      id: "pierce",
      icon: "⤊",
      name: "穿透之光",
      tag: "PIERCING LIGHT",
      desc: "每束星火额外穿透一个敌人。",
      max: 1,
    },
    {
      id: "heal",
      icon: "✚",
      name: "黎明馈赠",
      tag: "SECOND WIND",
      desc: "立即恢复 60 稳定度，星爆充能 +30%。",
      max: 9,
    },
  ];
  const ACHIEVEMENTS = [
    { id: "first", icon: "✦", name: "第一点光", desc: "击败第一个敌人" },
    { id: "combo", icon: "ϟ", name: "流星不息", desc: "达成 20 连击" },
    { id: "traveler", icon: "↟", name: "穿过长夜", desc: "到达第三章" },
    { id: "burst", icon: "◉", name: "星火燎原", desc: "首次释放星爆" },
    { id: "arcade", icon: "◷", name: "致 2021", desc: "完成经典 120 秒挑战" },
    { id: "victory", icon: "☼", name: "天终于亮了", desc: "击败虚空之口" },
  ];
  const defaultSettings = {
    music: 35,
    sfx: 55,
    muted: false,
    shake: true,
    particles: true,
    autoFire: true,
    difficulty: "normal",
    reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)")
      .matches,
  };
  let storageOK = true;
  const Store = {
    read(key, fallback) {
      try {
        const value = localStorage.getItem("transocks.v1." + key);
        return value ? JSON.parse(value) : fallback;
      } catch {
        storageOK = false;
        return fallback;
      }
    },
    write(key, value) {
      try {
        localStorage.setItem("transocks.v1." + key, JSON.stringify(value));
        return true;
      } catch {
        storageOK = false;
        return false;
      }
    },
    remove(key) {
      try {
        localStorage.removeItem("transocks.v1." + key);
      } catch {
        storageOK = false;
      }
    },
  };
  let settings = { ...defaultSettings, ...Store.read("settings", {}) };
  for (const k of ["music", "sfx"])
    settings[k] = Number.isFinite(Number(settings[k]))
      ? clamp(Number(settings[k]), 0, 100)
      : defaultSettings[k];
  if (!["normal", "gentle"].includes(settings.difficulty))
    settings.difficulty = "normal";
  let records = Store.read("records", []);
  if (!Array.isArray(records)) records = [];
  records = records
    .filter((r) => r && Number.isFinite(r.score) && Number.isFinite(r.time))
    .slice(0, 20);
  let achievements = Store.read("achievements", []);
  if (!Array.isArray(achievements)) achievements = [];
  let stats = Store.read("stats", { kills: 0, runs: 0, wins: 0 });
  if (
    !stats ||
    !["kills", "runs", "wins"].every((k) => Number.isFinite(stats[k]))
  )
    stats = { kills: 0, runs: 0, wins: 0 };
  let checkpoint = Store.read("checkpoint", null);
  function validCheckpoint(v) {
    return !!(
      v &&
      v.version === 1 &&
      v.run &&
      Number.isFinite(v.run.elapsed) &&
      v.run.elapsed >= 0 &&
      v.run.elapsed < 3600 &&
      ["campaign", "arcade"].includes(v.run.mode) &&
      v.player &&
      Number.isFinite(v.player.hp) &&
      v.player.hp > 0 &&
      Number.isFinite(v.player.x) &&
      Number.isFinite(v.player.y) &&
      Array.isArray(v.enemies) &&
      Array.isArray(v.bullets) &&
      Array.isArray(v.enemyBullets) &&
      Array.isArray(v.pickups) &&
      ["playing", "upgrade", "boss"].includes(v.state) &&
      v.width > 0 &&
      v.height > 0
    );
  }
  if (!validCheckpoint(checkpoint)) checkpoint = null;
  let W = 1200,
    H = 640,
    DPR = 1,
    state = "menu",
    selectedMode = "campaign",
    run = null,
    player = null;
  let enemies = [],
    bullets = [],
    enemyBullets = [],
    pickups = [],
    particles = [],
    floatingTexts = [],
    rings = [];
  let sceneLayers = [],
    sceneIndex = 0,
    sceneFade = 0,
    priorScene = null;
  let visualTime = 0,
    lastTime = 0,
    accumulator = 0,
    shake = 0,
    flash = 0,
    hitStop = 0;
  let keys = new Set(),
    pointer = { active: false, x: 0, y: 0 },
    touch = { x: 0, y: 0, id: null },
    lastMove = { x: 0, y: -1 };
  let gamepadPrevious = [],
    gamepadPauseHeld = false,
    menuPadWasPressed = false;
  let modalReturnFocus = null,
    modalPausedGame = false,
    menuShownAt = 0;
  let announcementTime = 0,
    toastTimer = 0,
    saveTimer = 0,
    HUDTimer = 0;
  let currentChoices = [],
    nextID = 1,
    qaFrozen = false;
  const isActive = () => state === "playing" || state === "boss";
  const AudioEngine = {
    context: null,
    music: null,
    started: false,
    lastShot: 0,
    init() {
      if (!this.context) {
        try {
          this.context = new (
            window.AudioContext || window.webkitAudioContext
          )();
        } catch {}
      }
      if (this.context?.state === "suspended")
        this.context.resume().catch(() => {});
      if (!this.music) {
        this.music = new Audio(data.music);
        this.music.loop = true;
        this.music.preload = "auto";
      }
      this.started = true;
      this.sync();
    },
    sync() {
      if (!this.music) return;
      this.music.volume = settings.muted ? 0 : (settings.music / 100) * 0.5;
      if (isActive() && !settings.muted && settings.music > 0)
        this.music.play().catch(() => {});
      else this.music.pause();
    },
    tone(frequency, duration, type = "sine", volume = 0.1, end = frequency) {
      const c = this.context;
      if (!c || settings.muted || settings.sfx <= 0) return;
      try {
        const osc = c.createOscillator(),
          gain = c.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(frequency, c.currentTime);
        osc.frequency.exponentialRampToValueAtTime(
          Math.max(30, end),
          c.currentTime + duration,
        );
        gain.gain.setValueAtTime((volume * settings.sfx) / 100, c.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + duration);
        osc.connect(gain);
        gain.connect(c.destination);
        osc.start();
        osc.stop(c.currentTime + duration + 0.01);
      } catch {}
    },
    play(name) {
      if (name === "shot") {
        if (visualTime - this.lastShot < 0.11) return;
        this.lastShot = visualTime;
        this.tone(850, 0.07, "triangle", 0.055, 380);
      }
      if (name === "hit") this.tone(170, 0.08, "triangle", 0.14, 70);
      if (name === "kill") {
        this.tone(230, 0.13, "square", 0.05, 65);
        this.tone(740, 0.09, "triangle", 0.08, 200);
      }
      if (name === "hurt") this.tone(140, 0.24, "sawtooth", 0.13, 45);
      if (name === "dash") this.tone(180, 0.2, "triangle", 0.15, 1000);
      if (name === "pickup") {
        this.tone(740, 0.12, "sine", 0.13, 1100);
      }
      if (name === "burst") {
        this.tone(80, 0.7, "sawtooth", 0.12, 500);
        this.tone(900, 0.8, "sine", 0.1, 60);
      }
      if (name === "select") {
        this.tone(520, 0.16, "triangle", 0.12, 1040);
      }
      if (name === "win") {
        [440, 554, 659, 880].forEach((f, i) =>
          setTimeout(() => this.tone(f, 0.55, "sine", 0.2), i * 140),
        );
      }
      if (name === "lose") {
        this.tone(220, 0.9, "triangle", 0.18, 55);
      }
    },
  };
  function rng(seed) {
    return () => {
      seed |= 0;
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function pixelPine(c, x, y, size, color, highlight) {
    c.fillStyle = color;
    c.fillRect(x - size * 0.055, y - size * 0.6, size * 0.11, size * 0.67);
    for (let tier = 0; tier < 5; tier++) {
      let top = y - size + tier * size * 0.145,
        w = size * (0.12 + tier * 0.12);
      for (let j = 0; j < 5; j++) {
        const width = (w * (j + 1)) / 5;
        c.fillRect(
          Math.round(x - width / 2),
          Math.round(top + j * size * 0.042),
          Math.ceil(width),
          Math.ceil(size * 0.045),
        );
      }
    }
    if (highlight) {
      c.fillStyle = highlight;
      c.fillRect(
        Math.floor(x - size * 0.02),
        Math.floor(y - size * 0.9),
        2,
        size * 0.06,
      );
    }
  }
  function makeLandscape(index) {
    const bw = 600,
      bh = Math.round((H / W) * bw),
      c = document.createElement("canvas");
    c.width = bw;
    c.height = bh;
    const g = c.getContext("2d"),
      p = CHAPTERS[index],
      rnd = rng(734 + index * 33);
    const sky = g.createLinearGradient(0, 0, 0, bh * 0.87);
    sky.addColorStop(0, p.sky[0]);
    sky.addColorStop(0.52, p.sky[1]);
    sky.addColorStop(1, p.sky[2]);
    g.fillStyle = sky;
    g.fillRect(0, 0, bw, bh);
    // Distant cloud bands and the chipped, luminous moon.
    for (let i = 0; i < 24; i++) {
      const y = rnd() * bh * 0.6,
        x = rnd() * bw;
      g.fillStyle = i % 2 ? "#d7a8a30c" : "#171d3b0c";
      g.fillRect(x, y, 25 + rnd() * 140, 1 + rnd() * 3);
    }
    const mx = bw * 0.735,
      my = bh * 0.265,
      mr = Math.min(32, bh * 0.095);
    for (let r = mr + 30; r > mr; r -= 5) {
      g.fillStyle = `rgba(243,206,170,${0.009 + (mr + 30 - r) * 0.0007})`;
      g.beginPath();
      g.arc(mx, my, r, 0, Math.PI * 2);
      g.fill();
    }
    for (let y = -mr; y < mr; y += 2) {
      const width = Math.sqrt(mr * mr - y * y);
      g.fillStyle = y < 0 ? "#efd9be" : "#d9b5ad";
      g.fillRect(
        Math.round(mx - width),
        Math.round(my + y),
        Math.round(width * 2),
        2,
      );
    }
    g.fillStyle = "#b293a333";
    [
      [5, -10, 11, 3],
      [-13, 2, 8, 5],
      [3, 12, 10, 2],
      [-9, -18, 5, 3],
    ].forEach((r) => g.fillRect(mx + r[0], my + r[1], r[2], r[3]));
    // Far ridgelines use stepped silhouettes, in the spirit of the original art.
    p.hills.forEach((color, layer) => {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(0, bh);
      let last = bh * (0.43 + layer * 0.105);
      g.lineTo(0, last);
      for (let x = 0; x <= bw + 6; x += 6) {
        const y =
          bh * (0.43 + layer * 0.105) +
          Math.sin(x * 0.014 + layer * 1.9) * bh * 0.06 +
          Math.sin(x * 0.043 + layer) * bh * 0.025 +
          rnd() * bh * 0.015;
        g.lineTo(x, last);
        g.lineTo(x, y);
        last = y;
      }
      g.lineTo(bw, bh);
      g.closePath();
      g.fill();
      if (layer === 1 || layer === 2) {
        for (let i = 0; i < 25; i++) {
          const x = rnd() * bw;
          const y =
            bh * (0.59 + layer * 0.075) +
            Math.sin(x * 0.014 + layer * 1.9) * bh * 0.06;
          pixelPine(g, x, y, 18 + rnd() * 45, color);
        }
      }
    });
    // Ancient arches above the treetops; one broken doorway still glows.
    const rx = bw * 0.76,
      ry = bh * 0.72;
    g.fillStyle = index === 1 ? "#8b7a9266" : "#b6adb02b";
    g.fillRect(rx - 34, ry - 64, 8, 61);
    g.fillRect(rx + 27, ry - 62, 9, 63);
    g.fillRect(rx - 28, ry - 74, 55, 8);
    g.fillRect(rx - 19, ry - 81, 37, 7);
    g.fillRect(rx - 9, ry - 84, 17, 5);
    g.fillStyle = "#e6c2a727";
    g.fillRect(rx - 24, ry - 65, 3, 52);
    g.fillRect(rx - 19, ry - 71, 37, 2);
    if (index > 0) {
      for (let i = 0; i < 7; i++) {
        const x = 25 + i * 83,
          h = 25 + rnd() * 45;
        g.fillStyle = "#48465b";
        g.fillRect(x, bh * 0.78 - h, 8, h);
        g.fillRect(x - 3, bh * 0.78 - h, 14, 5);
        g.fillStyle = "#afa2a230";
        g.fillRect(x, bh * 0.78 - h, 2, h);
      }
    }
    // Moss, roots and foreground trees frame the playable sky.
    for (let i = 0; i < 45; i++) {
      const x = rnd() * bw;
      pixelPine(
        g,
        x,
        bh * 0.96 + rnd() * 30,
        20 + rnd() * 48,
        p.ground,
        i % 3 === 0 ? "#829d7833" : null,
      );
    }
    g.fillStyle = p.ground;
    g.fillRect(0, bh * 0.96, bw, bh * 0.04);
    for (let i = 0; i < 140; i++) {
      const x = rnd() * bw,
        y = bh * (0.96 + rnd() * 0.04);
      g.fillStyle = i % 4 === 0 ? "#bac2a45a" : "#758e733a";
      g.fillRect(x, y, 2 + rnd() * 7, 1 + rnd() * 2);
    }
    pixelPine(g, bw * 0.955, bh * 1.05, bh * 0.9, "#182d32", "#536851");
    pixelPine(g, bw * 0.91, bh * 1.07, bh * 0.65, "#1b3035");
    pixelPine(g, bw * 0.035, bh * 1.02, bh * 0.79, "#1b2c34");
    // Small foreground branchwork.
    g.fillStyle = "#15292e";
    g.fillRect(0, 0, 10, bh);
    g.fillRect(5, 0, 8, bh * 0.48);
    for (let i = 0; i < 7; i++) {
      g.fillRect(10 + i * 7, bh * 0.1 + i * 3, 10, 4);
      g.fillRect(11 + i * 5, bh * 0.4 - i * 5, 8, 4);
    }
    return c;
  }
  function resize() {
    const r = canvas.getBoundingClientRect(),
      oldW = W,
      oldH = H;
    W = r.width / r.height < 1 ? 640 : 1200;
    H = Math.round((W * r.height) / r.width);
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(r.width * DPR);
    canvas.height = Math.round(r.height * DPR);
    if (player) {
      const sx = W / oldW,
        sy = H / oldH;
      [
        player,
        ...enemies,
        ...bullets,
        ...enemyBullets,
        ...pickups,
        ...particles,
        ...floatingTexts,
        ...rings,
      ].forEach((e) => {
        e.x *= sx;
        e.y *= sy;
        if (e.baseX !== undefined) e.baseX *= sx;
      });
    }
    sceneLayers = [0, 1, 2].map(makeLandscape);
    ctx.imageSmoothingEnabled = false;
  }
  function sprite(name, x, y, w, h, alpha = 1) {
    const img = sprites[name];
    if (!img?.complete || !img.naturalWidth) return;
    ctx.globalAlpha = alpha;
    ctx.drawImage(img, Math.round(x - w / 2), Math.round(y - h / 2), w, h);
    ctx.globalAlpha = 1;
  }
  function glow(x, y, r, color) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, "transparent");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function background() {
    ctx.drawImage(sceneLayers[sceneIndex], 0, 0, W, H);
    if (sceneFade > 0 && priorScene !== null) {
      ctx.globalAlpha = sceneFade;
      ctx.drawImage(sceneLayers[priorScene], 0, 0, W, H);
      ctx.globalAlpha = 1;
    }
    // Small drifting flecks keep the scene alive, even before the journey begins.
    const motion = settings.reducedMotion ? 0 : visualTime;
    for (let i = 0; i < 52; i++) {
      const x = (i * 93.73 + Math.sin(motion * 0.17 + i) * 15 + W) % W,
        y = (i * 67.37 + motion * (2 + (i % 4))) % (H * 0.87);
      ctx.globalAlpha = 0.2 + (Math.sin(motion * 1.2 + i) * 0.5 + 0.5) * 0.45;
      ctx.fillStyle = i % 7 === 0 ? "#f3c78e" : "#d2c5c9";
      ctx.fillRect(x, y, i % 5 === 0 ? 3 : 2, i % 5 === 0 ? 3 : 2);
    }
    ctx.globalAlpha = 1;
    if (state === "menu") {
      const mobile = W < 900,
        x = W * (mobile ? 0.65 : 0.74),
        y = H * (mobile ? 0.18 : 0.59),
        s = mobile ? 2.6 : 3.4,
        bob = settings.reducedMotion ? 0 : Math.sin(visualTime * 1.5) * 8;
      glow(x, y + 25, 125, "#f7814425");
      glow(x, y, 65, "#fc8b4336");
      ctx.fillStyle = "#1a2934";
      ctx.beginPath();
      ctx.ellipse(x, y + 83, 81, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#677174";
      ctx.fillRect(x - 65, y + 65, 130, 13);
      ctx.fillStyle = "#9b9b8c";
      ctx.fillRect(x - 59, y + 60, 118, 6);
      ctx.fillStyle = "#45575c";
      ctx.fillRect(x - 49, y + 78, 98, 12);
      ctx.fillRect(x - 32, y + 90, 64, 7);
      ctx.fillStyle = "#c0bd9177";
      ctx.fillRect(x - 51, y + 61, 24, 2);
      ctx.fillRect(x + 20, y + 63, 30, 2);
      for (let i = 0; i < 16; i++) {
        const a = i * 2.399 + motion * 0.12,
          r = 55 + Math.sin(i + motion) * 9;
        ctx.fillStyle = i % 3 === 0 ? "#fbc283aa" : "#ed8c6377";
        ctx.fillRect(
          x + Math.cos(a) * r,
          y + Math.sin(a) * r * 0.55 - 7,
          2 + (i % 3),
          2 + (i % 3),
        );
      }
      sprite("player", x, y + bob, 30 * s, 20 * s);
      ctx.fillStyle = "#e9b587aa";
      ctx.font = "9px ui-monospace, monospace";
      ctx.textAlign = "center";
      ctx.fillText("THE LITTLE SPARK", x, y + 126);
      ctx.textAlign = "left";
    }
  }
  function addParticles(x, y, color, count = 12, speed = 100) {
    if (!settings.particles) return;
    for (let i = 0; i < count; i++) {
      const a = rand(0, Math.PI * 2),
        s = rand(speed * 0.2, speed);
      particles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: rand(0.2, 0.65),
        max: 0.65,
        size: rand(2, 5),
        color,
      });
    }
    if (particles.length > 500) particles.splice(0, particles.length - 500);
  }
  function addText(x, y, text, color = "#f2d99f") {
    floatingTexts.push({ x, y, text, color, life: 1 });
  }
  function ring(x, y, color, radius = 140) {
    rings.push({ x, y, color, r: 8, max: radius, life: 0.5 });
  }
  function announce(small, big, duration = 2.8) {
    $("#announcement-small").textContent = small;
    $("#announcement-big").textContent = big;
    $("#announcement").classList.add("show");
    announcementTime = duration;
  }
  function toast(message) {
    $("#toast").textContent = message;
    $("#toast").classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $("#toast").classList.remove("show"), 3000);
  }
  function unlock(id) {
    if (achievements.includes(id)) return;
    achievements.push(id);
    Store.write("achievements", achievements);
    const a = ACHIEVEMENTS.find((a) => a.id === id);
    toast(`✦ 成就解锁 · ${a.name}`);
  }
  function setState(next) {
    state = next;
    $("#menu-screen").hidden = next !== "menu";
    $("#game-hud").hidden = next === "menu";
    $("#game-frame").classList.toggle("playing", next !== "menu");
    AudioEngine.sync();
  }
  function resetInput() {
    keys.clear();
    pointer.active = false;
    touch.x = touch.y = 0;
    touch.id = null;
    $("#touch-stick").style.transform = "";
  }
  function initPlayer() {
    return {
      x: W * 0.5,
      y: H * 0.78,
      hp: 100,
      maxHp: 100,
      r: 11,
      speed: 335,
      fireCooldown: 0,
      dashCooldown: 0,
      dashTime: 0,
      invincible: 1.6,
      energy: 0,
      trail: 0,
      damage: 9,
      shotInterval: 0.19,
      spread: 0,
      pierce: 0,
      dashMax: 2.8,
      magnet: 85,
      energyMult: 1,
      dx: 0,
      dy: -1,
    };
  }
  function startGame(mode = selectedMode) {
    AudioEngine.init();
    resetInput();
    Store.remove("checkpoint");
    checkpoint = null;
    run = {
      mode,
      difficulty: settings.difficulty,
      elapsed: 0,
      score: 0,
      kills: 0,
      combo: 0,
      bestCombo: 0,
      comboTimer: 0,
      chapter: 0,
      upgrades: {},
      spawnTimer: 1.1,
      upgradeDone: [],
      bossSpawned: false,
      bossElapsed: 0,
      damageTaken: 0,
      shots: 0,
      hits: 0,
      seed: Date.now(),
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    };
    if (run.difficulty === "gentle") {
      player = initPlayer();
      player.maxHp = 150;
      player.hp = 150;
    } else player = initPlayer();
    enemies = [];
    bullets = [];
    enemyBullets = [];
    pickups = [];
    particles = [];
    floatingTexts = [];
    rings = [];
    sceneIndex = 0;
    sceneFade = 0;
    shake = flash = hitStop = 0;
    saveTimer = 0;
    nextID = 1;
    $("#overlay").hidden = true;
    $("#boss-hud").hidden = true;
    setState("playing");
    updateChapterUI();
    updateHUD();
    canvas.focus({ preventScroll: true });
    announce("CHAPTER 01 / THE AFTERGLOW WOODS", "余晖之森");
    if (!Store.read("guided", false)) {
      showModal("guide");
      Store.write("guided", true);
    } else toast("自动射击已就绪 · 空格冲刺 · E 星爆");
  }
  function saveCheckpoint(silent = true) {
    if (
      !run ||
      !player ||
      player.hp <= 0 ||
      !["playing", "boss", "paused", "upgrade"].includes(state)
    )
      return;
    checkpoint = {
      version: 1,
      width: W,
      height: H,
      state:
        state === "paused" ? (run.bossSpawned ? "boss" : "playing") : state,
      run: structuredClone(run),
      player: { ...player },
      enemies: structuredClone(enemies),
      bullets: structuredClone(bullets),
      enemyBullets: structuredClone(enemyBullets),
      pickups: structuredClone(pickups),
      choices: currentChoices.map((c) => c.id),
      nextID,
      saved: Date.now(),
    };
    const ok = Store.write("checkpoint", checkpoint);
    if (!silent)
      toast(
        ok
          ? "远征已保存，星火会等你回来。"
          : "浏览器未允许本地存储，本次仅能在当前页面继续。",
      );
  }
  function continueGame() {
    if (!validCheckpoint(checkpoint)) {
      toast("没有可继续的远征。");
      return;
    }
    AudioEngine.init();
    resetInput();
    const c = structuredClone(checkpoint);
    run = c.run;
    player = c.player;
    enemies = c.enemies;
    bullets = c.bullets;
    enemyBullets = c.enemyBullets;
    pickups = c.pickups;
    nextID = c.nextID || 1000;
    const sx = W / c.width,
      sy = H / c.height;
    [player, ...enemies, ...bullets, ...enemyBullets, ...pickups].forEach(
      (e) => {
        e.x *= sx;
        e.y *= sy;
        if (e.baseX !== undefined) e.baseX *= sx;
      },
    );
    player.x = clamp(player.x, 24, W - 24);
    player.y = clamp(player.y, 110, H - 50);
    player.invincible = Math.max(player.invincible, 1.5);
    particles = [];
    floatingTexts = [];
    rings = [];
    shake = flash = 0;
    sceneIndex = run.chapter;
    sceneFade = 0;
    $("#overlay").hidden = true;
    $("#boss-hud").hidden = !run.bossSpawned;
    setState(run.bossSpawned ? "boss" : "playing");
    updateChapterUI();
    updateHUD();
    canvas.focus({ preventScroll: true });
    if (c.state === "upgrade") {
      currentChoices = c.choices
        .map((id) => UPGRADES.find((u) => u.id === id))
        .filter(Boolean);
      if (!currentChoices.length) currentChoices = chooseUpgrades();
      showUpgrade(false);
    } else announce("WELCOME BACK", "星火仍在", 1.8);
  }
  function home() {
    if (isActive() || state === "paused" || state === "upgrade")
      saveCheckpoint();
    resetInput();
    $("#overlay").hidden = true;
    $("#announcement").classList.remove("show");
    announcementTime = 0;
    $("#boss-hud").hidden = true;
    setState("menu");
    sceneIndex = 0;
    sceneFade = 0;
    particles = [];
    rings = [];
    floatingTexts = [];
    menuShownAt = visualTime;
    updateMenu();
    updateChapterUI();
  }
  function updateMenu() {
    $("#continue-button").hidden = !checkpoint;
    $("#continue-info").textContent = checkpoint
      ? `${checkpoint.run.mode === "arcade" ? "经典" : "远征"} / ${formatTime(checkpoint.run.elapsed)}`
      : "";
    $("#start-button").innerHTML =
      `<span class="launch-mark">↗</span><span>${selectedMode === "campaign" ? "开启远征" : "开始挑战"}<small>${selectedMode === "campaign" ? "BEGIN THE JOURNEY" : "CHASE YOUR HIGH SCORE"}</small></span><span class="launch-arrow">→</span>`;
    $("#launch-note").innerHTML =
      `<span class="status-dot"></span>${selectedMode === "campaign" ? "三重秘境 · 自由成长 · 最终首领" : "120 秒生存 · 连击加分 · 致敬原作"}`;
    $$(".mode").forEach((b) => {
      b.classList.toggle("selected", b.dataset.mode === selectedMode);
      b.setAttribute(
        "aria-pressed",
        b.dataset.mode === selectedMode ? "true" : "false",
      );
    });
  }
  function updateChapterUI() {
    const ch = state === "menu" ? 0 : run?.chapter || 0;
    $$(".chapter-card").forEach((el, i) =>
      el.classList.toggle("current", ch === i),
    );
    $("#journey-description").textContent =
      run?.mode === "arcade" && state !== "menu"
        ? "那些年，一遍又一遍的 120 秒。"
        : "120 秒的旅程，一个迟来的终章。";
  }
  function pause() {
    if (!isActive()) return;
    resetInput();
    setState("paused");
    saveCheckpoint();
    $("#overlay").hidden = false;
    $("#overlay").innerHTML =
      `<div class="overlay-panel"><div class="eyebrow">A MOMENT OF STILLNESS</div><h2>让星火歇一会。</h2><p>长夜还在，旅程会从这里继续。<br>${CHAPTERS[run.chapter].name} · ${formatTime(run.elapsed)} · ${Math.round(run.score).toLocaleString()} 分</p><div class="button-row"><button class="primary-button" data-action="resume">继续远征 <span class="mono">ESC</span></button><button class="secondary-button" data-action="settings">设置</button><button class="secondary-button" data-action="save-home">保存并返回</button></div></div>`;
    $("#overlay .primary-button").focus({ preventScroll: true });
  }
  function resume() {
    if (state !== "paused") return;
    $("#overlay").hidden = true;
    setState(run.bossSpawned ? "boss" : "playing");
    resetInput();
    canvas.focus({ preventScroll: true });
  }
  function chooseUpgrades() {
    const pool = UPGRADES.filter((u) => (run.upgrades[u.id] || 0) < u.max);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, 3);
  }
  function showUpgrade(generate = true) {
    if (generate) currentChoices = chooseUpgrades();
    resetInput();
    setState("upgrade");
    $("#announcement").classList.remove("show");
    announcementTime = 0;
    $("#overlay").hidden = false;
    $("#overlay").innerHTML =
      `<div class="overlay-panel"><div class="eyebrow">A GIFT FROM THE LONG NIGHT</div><h2>让这点光，更亮一些。</h2><p>选择一份馈赠，伴你走过下一段旅程。</p><div class="upgrade-grid">${currentChoices.map((u, i) => `<button class="upgrade-option" data-upgrade="${u.id}"><kbd>${i + 1}</kbd><span class="upgrade-icon">${u.icon}</span><h3>${u.name}</h3><p>${u.desc}</p><small>${u.tag} / ${String(i + 1).padStart(2, "0")}</small></button>`).join("")}</div></div>`;
    saveCheckpoint();
    $("#overlay button").focus({ preventScroll: true });
  }
  function selectUpgrade(id) {
    if (state !== "upgrade" || !currentChoices.some((c) => c.id === id)) return;
    run.upgrades[id] = (run.upgrades[id] || 0) + 1;
    if (id === "spread") player.spread++;
    if (id === "rapid") player.shotInterval /= 1.25;
    if (id === "power") player.damage *= 1.4;
    if (id === "shield") {
      player.maxHp += 25;
      player.hp = Math.min(player.hp + 40, player.maxHp);
    }
    if (id === "dash") player.dashMax *= 0.65;
    if (id === "magnet") {
      player.magnet = 230;
      player.energyMult = 1.5;
    }
    if (id === "pierce") player.pierce++;
    if (id === "heal") {
      player.hp = Math.min(player.hp + 60, player.maxHp);
      player.energy = Math.min(100, player.energy + 30);
    }
    AudioEngine.play("select");
    $("#overlay").hidden = true;
    setState(run.bossSpawned ? "boss" : "playing");
    player.invincible = 1.8;
    enemyBullets = [];
    saveCheckpoint();
    updateHUD();
    canvas.focus({ preventScroll: true });
    announce(
      `CHAPTER 0${run.chapter + 1} / ${CHAPTERS[run.chapter].en}`,
      CHAPTERS[run.chapter].name,
      2.4,
    );
  }
  function spawnEnemy(kind = null, x = null, y = null) {
    const ch = run.chapter;
    if (!kind) {
      const r = Math.random();
      kind =
        r < 0.5
          ? "crawler"
          : r < 0.77
            ? "brute"
            : r < 0.91
              ? "weaver"
              : "spitter";
      if (run.elapsed < 12) kind = "crawler";
    }
    const e = {
      id: nextID++,
      kind,
      x: x ?? rand(70, W - 70),
      y: y ?? -45,
      vx: rand(-40, 40),
      vy: rand(57, 85) + ch * 12,
      r: kind === "brute" ? 24 : kind === "weaver" ? 17 : 20,
      hp:
        kind === "brute"
          ? 42 + ch * 10
          : kind === "spitter"
            ? 27 + ch * 7
            : 18 + ch * 5,
      age: 0,
      shootTimer: rand(1.7, 3),
      hit: 0,
      phase: rand(0, Math.PI * 2),
      value: kind === "brute" ? 150 : kind === "spitter" ? 120 : 80,
    };
    if (kind === "weaver") {
      e.vy = 115 + ch * 12;
      e.vx = rand(-70, 70);
    }
    if (kind === "spitter") e.vy = 42;
    e.maxHp = e.hp;
    e.baseX = e.x;
    enemies.push(e);
  }
  function spawnBoss() {
    run.bossSpawned = true;
    run.bossElapsed = 0;
    enemyBullets = [];
    enemies = [];
    pickups = [];
    player.hp = Math.min(player.maxHp, player.hp + 35);
    player.energy = Math.min(100, player.energy + 35);
    player.invincible = 3;
    const hp = run.difficulty === "gentle" ? 1100 : 1500;
    enemies.push({
      id: nextID++,
      kind: "boss",
      x: W / 2,
      y: -80,
      baseX: W / 2,
      r: 65,
      hp,
      maxHp: hp,
      age: 0,
      shootTimer: 2.8,
      pattern: 0,
      hit: 0,
      phase: 0,
      value: 5000,
      width: Math.min(W * 0.49, 400),
      height: 100,
    });
    $("#boss-hud").hidden = false;
    setState("boss");
    announce("THE ONE LEFT UNFINISHED IN 2021", "虚空之口", 3.5);
    ring(W / 2, 130, "#ec8a92", 300);
    saveCheckpoint();
  }
  function fire() {
    const spread = player.spread;
    const angles = [0];
    for (let i = 1; i <= spread; i++) {
      angles.push(-0.14 * i, 0.14 * i);
    }
    for (const angle of angles) {
      bullets.push({
        x: player.x,
        y: player.y - 18,
        vx: Math.sin(angle) * 650,
        vy: -Math.cos(angle) * 650,
        life: 2,
        damage: player.damage,
        pierce: player.pierce,
        hitIDs: [],
      });
      run.shots++;
    }
    addParticles(player.x, player.y - 22, "#ffe3a8", 2, 30);
    AudioEngine.play("shot");
  }
  function dash() {
    if (!isActive() || player.dashCooldown > 0) return;
    player.dashTime = 0.2;
    player.dashCooldown = player.dashMax;
    player.invincible = Math.max(player.invincible, 0.45);
    player.dx = lastMove.x;
    player.dy = lastMove.y;
    ring(player.x, player.y, "#f3d3ad", 65);
    AudioEngine.play("dash");
  }
  function burst() {
    if (!isActive()) return;
    if (player.energy < 100) {
      toast("星爆尚未充满 · 收集金色光屑补充能量");
      return;
    }
    player.energy = 0;
    player.invincible = Math.max(player.invincible, 0.9);
    enemyBullets = [];
    shake = 9;
    flash = 0.17;
    ring(player.x, player.y, "#f7d8a3", Math.max(W, H));
    addParticles(player.x, player.y, "#ffe0a5", 60, 440);
    for (const e of [...enemies]) damageEnemy(e, e.kind === "boss" ? 170 : 100);
    AudioEngine.play("burst");
    unlock("burst");
    addText(player.x, player.y - 50, "星 爆", "#fff0c0");
  }
  function damagePlayer(amount) {
    if (!isActive() || player.invincible > 0 || player.dashTime > 0) return;
    const dmg = amount * (run.difficulty === "gentle" ? 0.65 : 1);
    player.hp = Math.max(0, player.hp - dmg);
    run.damageTaken += dmg;
    player.invincible = 1.3;
    run.combo = 0;
    run.comboTimer = 0;
    shake = 8;
    flash = 0.1;
    hitStop = 0.045;
    AudioEngine.play("hurt");
    addParticles(player.x, player.y, "#f29177", 18, 140);
    addText(player.x, player.y - 30, `−${Math.round(dmg)}`, "#ffac91");
    if (player.hp <= 0) endRun(false);
  }
  function damageEnemy(e, amount) {
    if (e.dead || !isActive()) return;
    e.hp -= amount;
    e.hit = 0.07;
    if (e.hp <= 0) {
      e.dead = true;
      run.kills++;
      run.combo++;
      run.bestCombo = Math.max(run.bestCombo, run.combo);
      run.comboTimer = 3.8;
      const multiplier = 1 + Math.min(3, Math.floor(run.combo / 10)) * 0.5;
      const points = Math.round(e.value * multiplier);
      run.score += points;
      run.hits++;
      addParticles(
        e.x,
        e.y,
        e.kind === "brute"
          ? "#e79c74"
          : e.kind === "boss"
            ? "#fd927a"
            : "#bbd5a1",
        e.kind === "boss" ? 100 : 18,
        e.kind === "boss" ? 320 : 120,
      );
      ring(
        e.x,
        e.y,
        e.kind === "boss" ? "#faca99" : "#c9d7ac",
        e.kind === "boss" ? 500 : 45,
      );
      addText(e.x, e.y, `+${points}`);
      AudioEngine.play("kill");
      shake = Math.max(shake, e.kind === "boss" ? 12 : 1.6);
      player.energy = Math.min(100, player.energy + 2 * player.energyMult);
      if (e.kind !== "boss") {
        pickups.push({
          x: e.x,
          y: e.y,
          type: "energy",
          r: 7,
          life: 10,
          vy: 28,
          phase: rand(0, 6),
        });
        if (run.kills % 13 === 0 || Math.random() < 0.025)
          pickups.push({
            x: e.x + 15,
            y: e.y,
            type: "heal",
            r: 8,
            life: 12,
            vy: 24,
            phase: 0,
          });
      }
      if (run.kills === 1) unlock("first");
      if (run.combo >= 20) unlock("combo");
      if (run.combo > 0 && run.combo % 10 === 0)
        addText(player.x, player.y - 55, `${run.combo} 连击`, "#f4ba79");
      if (e.kind === "boss") {
        run.score += Math.round(player.hp * 20);
        endRun(true);
      }
    }
  }
  function aimedShot(e, angleOffset = 0, speed = 160) {
    const a = Math.atan2(player.y - e.y, player.x - e.x) + angleOffset;
    enemyBullets.push({
      x: e.x,
      y: e.y + 14,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      r: 6,
      life: 8,
      color: "#f1a2aa",
    });
  }
  function bossAttack(e) {
    const phase = e.hp < e.maxHp * 0.45 ? 2 : 1;
    e.phase = phase;
    if (e.pattern % 3 === 0) {
      const n = phase === 2 ? 18 : 12;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + e.age * 0.16;
        enemyBullets.push({
          x: e.x,
          y: e.y + 25,
          vx: Math.cos(a) * (phase === 2 ? 145 : 115),
          vy: Math.sin(a) * (phase === 2 ? 145 : 115),
          r: 6,
          life: 9,
          color: "#f2ae97",
        });
      }
    } else if (e.pattern % 3 === 1) {
      for (let i = -2; i <= 2; i++)
        aimedShot(e, i * 0.17, phase === 2 ? 220 : 170);
    } else {
      for (let i = 0; i < 7; i++) {
        const x = W * (0.1 + i * 0.13);
        enemyBullets.push({
          x,
          y: e.y + 40,
          vx: Math.sin(i + e.age) * 25,
          vy: phase === 2 ? 170 : 130,
          r: 7,
          life: 8,
          color: "#c3a7ee",
          telegraph: 0.6,
        });
      }
      if (phase === 2 && enemies.length < 6) {
        spawnEnemy("crawler", 90, -30);
        spawnEnemy("crawler", W - 90, -30);
      }
    }
    e.pattern++;
    e.shootTimer = phase === 2 ? 1.2 : 1.8;
  }
  function getMovement() {
    let x =
        (keys.has("ArrowRight") || keys.has("KeyD") ? 1 : 0) -
        (keys.has("ArrowLeft") || keys.has("KeyA") ? 1 : 0),
      y =
        (keys.has("ArrowDown") || keys.has("KeyS") ? 1 : 0) -
        (keys.has("ArrowUp") || keys.has("KeyW") ? 1 : 0);
    x += touch.x;
    y += touch.y;
    const gp = getGamepad();
    if (gp) {
      x += Math.abs(gp.axes[0]) > 0.18 ? gp.axes[0] : 0;
      y += Math.abs(gp.axes[1]) > 0.18 ? gp.axes[1] : 0;
      x +=
        (gp.buttons[15]?.pressed ? 1 : 0) - (gp.buttons[14]?.pressed ? 1 : 0);
      y +=
        (gp.buttons[13]?.pressed ? 1 : 0) - (gp.buttons[12]?.pressed ? 1 : 0);
    }
    if (pointer.active && Math.abs(x) + Math.abs(y) < 0.1) {
      const dx = pointer.x - player.x,
        dy = pointer.y - player.y,
        d = Math.hypot(dx, dy);
      if (d > 5) {
        x = (dx / d) * Math.min(1, d / 25);
        y = (dy / d) * Math.min(1, d / 25);
      }
    }
    const n = Math.hypot(x, y);
    if (n > 1) {
      x /= n;
      y /= n;
    }
    if (n > 0.1)
      lastMove = {
        x: x / (Math.hypot(x, y) || 1),
        y: y / (Math.hypot(x, y) || 1),
      };
    return { x, y };
  }
  function getGamepad() {
    try {
      return [...(navigator.getGamepads?.() || [])].find((p) => p?.connected);
    } catch {
      return null;
    }
  }
  function handleGamepad() {
    const p = getGamepad();
    if (!p) {
      gamepadPrevious = [];
      return;
    }
    const pressed = (i) => p.buttons[i]?.pressed && !gamepadPrevious[i];
    if (!$("#modal-backdrop").hidden) {
      gamepadPrevious = p.buttons.map((b) => b.pressed);
      return;
    }
    if (pressed(9)) {
      if (isActive()) pause();
      else if (state === "paused") resume();
    }
    if (isActive()) {
      if (pressed(0) || pressed(4)) dash();
      if (pressed(1) || pressed(5)) burst();
    } else if (state === "menu" && pressed(0) && visualTime - menuShownAt > 0.5)
      startRequested();
    else if (state === "upgrade") {
      if (pressed(0)) selectUpgrade(currentChoices[0].id);
      else if (pressed(2)) selectUpgrade(currentChoices[1].id);
      else if (pressed(3)) selectUpgrade(currentChoices[2].id);
    }
    gamepadPrevious = p.buttons.map((b) => b.pressed);
  }
  function update(dt) {
    visualTime += dt;
    handleGamepad();
    if (announcementTime > 0 && isActive()) {
      announcementTime -= dt;
      if (announcementTime <= 0) $("#announcement").classList.remove("show");
    }
    if (!isActive()) return;
    if (hitStop > 0) {
      hitStop -= dt;
      return;
    }
    sceneFade = Math.max(0, sceneFade - dt * 0.55);
    shake = Math.max(0, shake - dt * 24);
    flash = Math.max(0, flash - dt);
    run.elapsed += dt;
    if (state === "boss") run.bossElapsed += dt;
    if (run.comboTimer > 0) {
      run.comboTimer -= dt;
      if (run.comboTimer <= 0) run.combo = 0;
    }
    player.invincible = Math.max(0, player.invincible - dt);
    player.dashCooldown = Math.max(0, player.dashCooldown - dt);
    player.fireCooldown -= dt;
    const move = getMovement();
    if (player.dashTime > 0) {
      player.dashTime -= dt;
      player.x += player.dx * 1000 * dt;
      player.y += player.dy * 1000 * dt;
      addParticles(player.x, player.y, "#e7c59c", 2, 20);
    } else {
      const slow = keys.has("ShiftLeft") || keys.has("ShiftRight");
      player.x += move.x * player.speed * (slow ? 0.48 : 1) * dt;
      player.y += move.y * player.speed * (slow ? 0.48 : 1) * dt;
    }
    player.x = clamp(player.x, 24, W - 24);
    player.y = clamp(player.y, 100, H - 45);
    const gp = getGamepad(),
      wantsFire =
        settings.autoFire ||
        keys.has("KeyZ") ||
        keys.has("KeyJ") ||
        pointer.active ||
        gp?.buttons[7]?.pressed;
    if (wantsFire && player.fireCooldown <= 0) {
      fire();
      player.fireCooldown = player.shotInterval;
    }
    player.trail -= dt;
    if (player.trail <= 0) {
      player.trail = 0.055;
      addParticles(player.x, player.y + 12, "#f0885c", 1, 25);
    }
    if (!run.bossSpawned) {
      const chapter = Math.min(2, Math.floor(run.elapsed / 40));
      if (chapter > run.chapter) {
        priorScene = sceneIndex;
        run.chapter = chapter;
        sceneIndex = chapter;
        sceneFade = 1;
        updateChapterUI();
        if (chapter === 2) unlock("traveler");
        if (run.mode === "campaign" && !run.upgradeDone.includes(chapter)) {
          run.upgradeDone.push(chapter);
          showUpgrade();
          return;
        }
        announce(
          `CHAPTER 0${chapter + 1} / ${CHAPTERS[chapter].en}`,
          CHAPTERS[chapter].name,
        );
      }
      if (run.elapsed >= 120) {
        if (run.mode === "arcade") {
          run.score += Math.round(player.hp * 15);
          unlock("arcade");
          endRun(true);
          return;
        }
        spawnBoss();
      } else {
        run.spawnTimer -= dt;
        if (run.spawnTimer <= 0) {
          const widthFactor = clamp(W / 1200, 0.65, 1);
          spawnEnemy();
          if (run.elapsed > 25 && Math.random() < 0.23 * widthFactor)
            spawnEnemy();
          run.spawnTimer =
            ((0.9 - run.chapter * 0.17) / widthFactor) *
            (run.difficulty === "gentle" ? 1.2 : 1);
        }
      }
    }
    for (const e of enemies) {
      if (e.dead) continue;
      e.age += dt;
      e.hit = Math.max(0, e.hit - dt);
      if (e.kind === "boss") {
        e.y = lerp(
          e.y,
          Math.max(160, H * (W < 900 ? 0.25 : 0.32)),
          1 - Math.exp(-dt * 1.1),
        );
        e.x = W / 2 + Math.sin(e.age * 0.55) * W * 0.23;
        e.shootTimer -= dt;
        if (e.shootTimer <= 0 && e.age > 2.5) bossAttack(e);
        if (distance(e, player) < e.width * 0.28 + player.r) damagePlayer(22);
      } else {
        e.y += e.vy * dt;
        if (e.kind === "weaver")
          e.x = e.baseX + Math.sin(e.age * 2.8 + e.phase) * 65;
        else {
          e.x += e.vx * dt;
          if (e.x < 25 || e.x > W - 25) e.vx = -e.vx;
        }
        if (e.kind === "spitter" || (e.kind === "brute" && run.chapter > 0)) {
          e.shootTimer -= dt;
          if (e.shootTimer < 0 && e.y > 30 && e.y < H * 0.68) {
            aimedShot(e, 0, 130 + run.chapter * 20);
            e.shootTimer = 2.8;
          }
        }
        if (e.y > H + 60) e.dead = true;
        if (distance(e, player) < e.r + player.r) {
          damagePlayer(e.kind === "brute" ? 22 : 16);
          if (player.dashTime <= 0) {
            e.dead = true;
            addParticles(e.x, e.y, "#b6c89a", 10, 80);
          }
        }
      }
      if (!isActive()) return;
    }
    for (const b of bullets) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.y < -30) b.life = 0;
      for (const e of enemies) {
        if (e.dead || b.hitIDs.includes(e.id) || b.life <= 0) continue;
        const hit =
          e.kind === "boss"
            ? Math.abs(b.x - e.x) < e.width * 0.47 &&
              Math.abs(b.y - e.y) < e.height * 0.42
            : distance(b, e) < e.r + 5;
        if (hit) {
          b.hitIDs.push(e.id);
          damageEnemy(e, b.damage);
          AudioEngine.play("hit");
          addParticles(b.x, b.y, "#f4d79e", 3, 45);
          if (b.pierce <= 0) b.life = 0;
          else b.pierce--;
          if (!isActive()) return;
        }
      }
    }
    for (const b of enemyBullets) {
      if (b.telegraph > 0) {
        b.telegraph -= dt;
        continue;
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.y > H + 40 || b.x < -40 || b.x > W + 40) b.life = 0;
      if (distance(b, player) < b.r + player.r) {
        damagePlayer(12);
        b.life = 0;
        if (!isActive()) return;
      }
    }
    for (const p of pickups) {
      p.life -= dt;
      p.y += p.vy * dt;
      p.phase += dt * 3;
      const d = distance(p, player);
      if (d < player.magnet || p.life < 3) {
        const pull = dt * (d < player.magnet ? 5 : 1.8);
        p.x = lerp(p.x, player.x, pull);
        p.y = lerp(p.y, player.y, pull);
      }
      if (d < 22) {
        p.life = 0;
        if (p.type === "heal") {
          const heal = Math.min(16, player.maxHp - player.hp);
          player.hp += heal;
          addText(
            player.x,
            player.y - 28,
            `+${Math.round(heal)} 稳定度`,
            "#c5e5b6",
          );
        } else {
          player.energy = Math.min(100, player.energy + 5 * player.energyMult);
          run.score += 20;
        }
        AudioEngine.play("pickup");
      }
    }
    enemies = enemies.filter((e) => !e.dead);
    bullets = bullets.filter((b) => b.life > 0);
    enemyBullets = enemyBullets.filter((b) => b.life > 0);
    pickups = pickups.filter((p) => p.life > 0 && p.y < H + 30);
    for (const p of particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 80 * dt;
      p.life -= dt;
    }
    particles = particles.filter((p) => p.life > 0);
    for (const t of floatingTexts) {
      t.life -= dt;
      t.y -= 25 * dt;
    }
    floatingTexts = floatingTexts.filter((t) => t.life > 0);
    for (const r of rings) {
      r.life -= dt;
      r.r = lerp(r.r, r.max, dt * 8);
    }
    rings = rings.filter((r) => r.life > 0);
    saveTimer += dt;
    if (saveTimer > 8) {
      saveTimer = 0;
      saveCheckpoint();
    }
    HUDTimer += dt;
    if (HUDTimer > 0.08) {
      HUDTimer = 0;
      updateHUD();
    }
  }
  function render() {
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 1;
    ctx.save();
    if (settings.shake && !settings.reducedMotion && shake > 0 && isActive())
      ctx.translate(rand(-shake, shake), rand(-shake, shake));
    background();
    if (state !== "menu" && player) {
      // A calm backdrop with bright, readable combat silhouettes.
      ctx.fillStyle = "#1019281c";
      ctx.fillRect(0, 0, W, H);
      for (const p of pickups) {
        const pulse = 1 + Math.sin(p.phase) * 0.15;
        glow(p.x, p.y, 20, p.type === "heal" ? "#b9e69a30" : "#efc87528");
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.type === "heal" ? 0 : Math.PI / 4);
        ctx.fillStyle = p.type === "heal" ? "#c3e6ac" : "#f6d197";
        if (p.type === "heal") {
          ctx.fillRect(-2, -7, 4, 14);
          ctx.fillRect(-7, -2, 14, 4);
        } else ctx.fillRect(-4 * pulse, -4 * pulse, 8 * pulse, 8 * pulse);
        ctx.restore();
      }
      for (const b of bullets) {
        ctx.fillStyle = "#e9ba7160";
        ctx.fillRect(b.x - 4, b.y - 5, 8, 21);
        ctx.fillStyle = "#ffedb2";
        ctx.fillRect(b.x - 2, b.y - 10, 4, 16);
        ctx.fillStyle = "#fffbea";
        ctx.fillRect(b.x - 1, b.y - 10, 2, 8);
      }
      for (const e of enemies) {
        if (e.dead) continue;
        if (e.kind === "boss") {
          glow(e.x, e.y, 170, "#df635c25");
          const bob = Math.sin(e.age * 2) * 3;
          ctx.save();
          ctx.translate(e.x, e.y + bob);
          ctx.strokeStyle = e.hp < e.maxHp * 0.45 ? "#f1a68866" : "#bdb2ce44";
          ctx.lineWidth = 2;
          ctx.setLineDash([5, 12]);
          ctx.beginPath();
          ctx.ellipse(
            0,
            0,
            e.width * 0.6,
            70,
            Math.sin(e.age) * 0.03,
            0,
            Math.PI * 2,
          );
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
          sprite(
            "boss",
            e.x,
            e.y + bob,
            e.width,
            e.height,
            e.hit > 0 ? 0.65 : 1,
          );
          if (e.shootTimer < 0.35) {
            ctx.fillStyle = "#ffd9aa";
            ctx.fillRect(e.x - 6, e.y + 20, 12, 4);
            glow(e.x, e.y + 23, 32, "#ffc18a99");
          }
        } else {
          const name =
              e.kind === "crawler"
                ? "crawler"
                : e.kind === "brute"
                  ? "brute"
                  : e.kind === "weaver"
                    ? "weaver"
                    : "crawler",
            size = e.kind === "brute" ? 52 : e.kind === "weaver" ? 38 : 44;
          if (e.kind === "spitter") {
            ctx.strokeStyle = "#e0add47a";
            ctx.lineWidth = 1;
            ctx.strokeRect(e.x - 28, e.y - 27, 56, 55);
          }
          sprite(name, e.x, e.y, size, size, e.hit > 0 ? 0.4 : 1);
          if (e.hp < e.maxHp) {
            ctx.fillStyle = "#202537";
            ctx.fillRect(e.x - 19, e.y - size / 2 - 8, 38, 3);
            ctx.fillStyle = "#d0d9aa";
            ctx.fillRect(
              e.x - 19,
              e.y - size / 2 - 8,
              (38 * e.hp) / e.maxHp,
              3,
            );
          }
        }
      }
      for (const b of enemyBullets) {
        if (b.telegraph > 0) {
          ctx.fillStyle = "#f5c4c6";
          ctx.globalAlpha = 0.2 + 0.2 * Math.sin(visualTime * 20);
          ctx.fillRect(b.x - 1, b.y, 2, H - b.y);
          ctx.globalAlpha = 1;
          ctx.font = "16px monospace";
          ctx.textAlign = "center";
          ctx.fillText("!", b.x, b.y + 25);
          ctx.textAlign = "left";
          continue;
        }
        ctx.fillStyle = "#171e35";
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r + 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffecdc";
        ctx.fillRect(b.x - 2, b.y - 2, 3, 3);
      }
      for (const r of rings) {
        ctx.globalAlpha = Math.max(0, r.life) * 1.5;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = r.max > 500 ? 5 : 2;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      if (player.hp > 0) {
        glow(
          player.x,
          player.y,
          42,
          player.dashTime > 0 ? "#f8d9a844" : "#ed9c5c24",
        );
        if (player.energy >= 100) {
          ctx.strokeStyle = "#f4d29388";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(
            player.x,
            player.y,
            28 + Math.sin(visualTime * 3) * 2,
            0,
            Math.PI * 2,
          );
          ctx.stroke();
        }
        const blink =
          player.invincible > 0 && Math.floor(visualTime * 14) % 2 === 0;
        sprite("player", player.x, player.y, 42, 28, blink ? 0.45 : 1);
        if (keys.has("ShiftLeft") || keys.has("ShiftRight")) {
          ctx.fillStyle = "#fff2ce";
          ctx.beginPath();
          ctx.arc(player.x, player.y, 3, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#fff2ce88";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(player.x, player.y, player.r, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      for (const p of particles) {
        ctx.globalAlpha = Math.min(1, p.life / p.max);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x, p.y, p.size, p.size);
      }
      ctx.globalAlpha = 1;
      ctx.textAlign = "center";
      ctx.font = "12px ui-monospace, monospace";
      for (const t of floatingTexts) {
        ctx.globalAlpha = Math.min(1, t.life * 2);
        ctx.fillStyle = t.color;
        ctx.fillText(t.text, t.x, t.y);
      }
      ctx.textAlign = "left";
      ctx.globalAlpha = 1;
      if (flash > 0 && !settings.reducedMotion) {
        ctx.fillStyle = `rgba(255,203,155,${flash * 0.9})`;
        ctx.fillRect(0, 0, W, H);
      }
      // Stable cue instead of a flashing warning at low health.
      if (player.hp < player.maxHp * 0.25) {
        ctx.strokeStyle = "#ee755d80";
        ctx.lineWidth = 8;
        ctx.strokeRect(0, 0, W, H);
      }
    }
    ctx.restore();
  }
  function updateHUD() {
    if (!run || !player) return;
    $("#health-label").textContent =
      `${Math.ceil(player.hp)} / ${player.maxHp}`;
    $("#health-bar").style.width = `${(player.hp / player.maxHp) * 100}%`;
    $("#health-bar").style.background =
      player.hp < player.maxHp * 0.25 ? "#e98c70" : "#b7c998";
    $("#score").textContent = formatScore(run.score);
    $("#timer").textContent = run.bossSpawned
      ? formatTime(run.bossElapsed)
      : formatTime(120 - run.elapsed);
    $("#chapter-label").textContent = run.bossSpawned
      ? "终章 / 虚空之口"
      : `0${run.chapter + 1} / ${CHAPTERS[run.chapter].name}`;
    const level = 1 + Object.values(run.upgrades).reduce((a, b) => a + b, 0);
    $("#weapon-label").textContent =
      `${run.mode === "arcade" ? "经典星火" : "觉醒星火"} · LV.${level}`;
    $("#combo-label").textContent =
      run.combo > 1
        ? `${run.combo} 连击 ×${1 + Math.min(3, Math.floor(run.combo / 10)) * 0.5}`
        : "×1";
    $("#dash-bar").style.width =
      `${(1 - player.dashCooldown / player.dashMax) * 100}%`;
    $("#burst-bar").style.width = `${player.energy}%`;
    $("#burst-number").textContent =
      player.energy >= 100 ? "就绪" : `${Math.floor(player.energy)}%`;
    $("#touch-dash").style.opacity = player.dashCooldown > 0 ? ".45" : "1";
    $("#touch-burst").style.opacity = player.energy < 100 ? ".5" : "1";
    $("#run-upgrades").innerHTML = Object.entries(run.upgrades)
      .map(([id, n]) => {
        const u = UPGRADES.find((x) => x.id === id);
        return u
          ? `<span class="upgrade-chip" title="${u.name} ×${n}">${u.icon}</span>`
          : "";
      })
      .join("");
    const boss = enemies.find((e) => e.kind === "boss" && !e.dead);
    if (boss) {
      $("#boss-bar").style.width =
        `${clamp((boss.hp / boss.maxHp) * 100, 0, 100)}%`;
      $("#boss-phase").textContent =
        boss.hp < boss.maxHp * 0.45
          ? "PHASE II / 最后的回响"
          : "PHASE I / 沉睡者苏醒";
    }
  }
  function endRun(won) {
    if (!isActive()) return;
    setState(won ? "victory" : "gameover");
    resetInput();
    Store.remove("checkpoint");
    checkpoint = null;
    $("#announcement").classList.remove("show");
    announcementTime = 0;
    $("#boss-hud").hidden = true;
    if (won && run.mode === "campaign") unlock("victory");
    const score = Math.round(run.score),
      previousBest = Math.max(
        0,
        ...records.filter((r) => r.mode === run.mode).map((r) => r.score),
      );
    const rank = won
      ? run.damageTaken < 35
        ? "S"
        : run.damageTaken < 120
          ? "A"
          : "B"
      : run.elapsed >= 80
        ? "B"
        : run.elapsed >= 40
          ? "C"
          : "D";
    if (!records.some((r) => r.id === run.id)) {
      records.unshift({
        id: run.id,
        date: Date.now(),
        score,
        time: Math.round(run.elapsed),
        mode: run.mode,
        difficulty: run.difficulty,
        won,
        rank,
        kills: run.kills,
        combo: run.bestCombo,
      });
      records = records.slice(0, 20);
      stats.kills += run.kills;
      stats.runs++;
      if (won) stats.wins++;
      Store.write("records", records);
      Store.write("stats", stats);
    }
    AudioEngine.play(won ? "win" : "lose");
    updateHUD();
    $("#overlay").hidden = false;
    $("#overlay").innerHTML =
      `<div class="overlay-panel"><div class="eyebrow">${won ? "THE LIGHT FOUND ITS WAY HOME" : "EVEN A SMALL SPARK CAN BEGIN AGAIN"}</div><h2>${won ? (run.mode === "campaign" ? "天，终于亮了。" : "120 秒，星火未熄。") : "长夜未尽，再燃一次。"}</h2><p>${won ? (run.mode === "campaign" ? "你完成了那场停在 2021 年的冒险。<br>谢谢你，让这颗小小的星火有了结局。" : "熟悉的天空，新的纪录。<br>下一次，也许还能更远。") : "每一道划过夜空的光，都不会白费。<br>调整路线、利用冲刺，再试一次。"}</p><div class="result-score"><span class="rank-badge">${rank}</span>${formatScore(score)}</div><div class="eyebrow">${score > previousBest ? "✦ NEW PERSONAL BEST / 新的个人纪录" : "JOURNEY COMPLETE / 本次航行结算"}</div><div class="result-stats"><div><strong>${run.kills}</strong>击败敌人</div><div><strong>${run.bestCombo}</strong>最高连击</div><div><strong>${formatTime(run.elapsed)}</strong>航行时间</div></div><div class="button-row"><button class="primary-button" data-action="retry">${won ? "再次启程" : "重新点燃"} ↗</button><button class="secondary-button" data-action="home">返回营地</button><button class="secondary-button" data-action="records">航行记录</button></div></div>`;
    $("#overlay .primary-button").focus({ preventScroll: true });
  }
  function guideContent() {
    return `<div class="eyebrow">FIELD NOTES / 远征手册</div><h2 id="modal-title">一点光，也能走很远。</h2><div class="guide-grid"><div><kbd>W A S D</kbd><kbd>↑ ↓ ← →</kbd> 移动<p>默认自动向上射击。按住 Shift 慢速精确移动。</p></div><div><kbd>SPACE</kbd> 闪烁冲刺<p>沿移动方向冲刺，短暂免疫伤害。静止时沿上次方向。</p></div><div><kbd>E</kbd><kbd>X</kbd> 星爆脉冲<p>收集金色光屑充能。满能后清除弹幕并重创所有敌人。</p></div><div><kbd>ESC</kbd><kbd>P</kbd> 暂停<p>暂停菜单可保存返回。切换到其他窗口会自动暂停。</p></div></div><div class="guide-note"><p>远征模式：每 40 秒进入新区域，选择一项强化。撑过 120 秒后迎战最终首领。绿色十字恢复稳定度；连续击败敌人可提高得分倍率。</p><p>经典挑战：保留原作的 120 秒生存与向上射击，没有强化与首领。存活至倒计时归零即获胜。</p></div><h3>每一种握法，都能出发</h3><p>触屏：左下虚拟摇杆移动，右侧按钮冲刺、星爆。也可拖动游戏区域引导星火。<br>手柄：左摇杆 / 十字键移动，A / LB 冲刺，B / RB 星爆，Start 暂停；升级时 A / X / Y 选卡。<br>关闭自动射击后，按住 Z / J 或手柄 RT 开火。M 静音，F 全屏。</p><button class="primary-button" data-action="close-modal">明白了，出发 ↗</button>`;
  }
  function settingsContent() {
    return `<div class="eyebrow">MAKE YOURSELF AT HOME</div><h2 id="modal-title">调整星火的频率。</h2><div class="setting-row"><div><label for="music-volume">原作配乐</label><small>保留 2021 年项目中的那段旋律</small></div><input id="music-volume" type="range" min="0" max="100" value="${settings.music}" data-setting="music" aria-label="配乐音量"></div><div class="setting-row"><div><label for="sfx-volume">战斗音效</label><small>射击、碰撞、拾取与技能反馈</small></div><input id="sfx-volume" type="range" min="0" max="100" value="${settings.sfx}" data-setting="sfx" aria-label="音效音量"></div><div class="setting-row"><div><label for="autofire">自动射击</label><small>关闭后按住 Z / J 或手柄 RT 开火</small></div><input id="autofire" type="checkbox" data-setting="autoFire" ${settings.autoFire ? "checked" : ""}></div><div class="setting-row"><div><label for="shake-setting">屏幕震动</label><small>受击与星爆时的短暂震动</small></div><input id="shake-setting" type="checkbox" data-setting="shake" ${settings.shake ? "checked" : ""}></div><div class="setting-row"><div><label for="particle-setting">粒子效果</label><small>低性能设备可以关闭</small></div><input id="particle-setting" type="checkbox" data-setting="particles" ${settings.particles ? "checked" : ""}></div><div class="setting-row"><div><label for="motion-setting">减少动态效果</label><small>减少漂浮，关闭闪光与屏幕震动</small></div><input id="motion-setting" type="checkbox" data-setting="reducedMotion" ${settings.reducedMotion ? "checked" : ""}></div><div class="setting-row"><div><label>旅程难度</label><small>下次新游戏生效，记录分别标记</small></div><div class="select-buttons"><button class="${settings.difficulty === "gentle" ? "selected" : ""}" data-difficulty="gentle">漫游</button><button class="${settings.difficulty === "normal" ? "selected" : ""}" data-difficulty="normal">标准</button></div></div><p>漫游模式提供更多稳定度、更低的受伤伤害和更舒缓的敌人节奏。${storageOK ? "所有设置自动保存在这台设备。" : "当前浏览器不允许本地存储，设置仅在本次页面有效。"}</p>`;
  }
  function recordsContent() {
    const best = Math.max(0, ...records.map((r) => r.score));
    return `<div class="eyebrow">EVERY SPARK LEAVES A TRACE</div><h2 id="modal-title">你曾照亮的夜空。</h2><div class="record-summary"><div><strong>${best.toLocaleString()}</strong>最近 20 局最高得分</div><div><strong>${stats.kills.toLocaleString()}</strong>累计击败敌人</div><div><strong>${stats.wins} / ${stats.runs}</strong>完成 / 航行次数</div></div>${
      records.length
        ? `<table class="record-list"><thead><tr><th>日期</th><th>航行</th><th>得分</th><th>评级 / 结果</th></tr></thead><tbody>${records
            .slice(0, 8)
            .map(
              (r) =>
                `<tr><td>${new Date(r.date).toLocaleDateString("zh-CN", { month: "2-digit", day: "2-digit" })}</td><td>${r.mode === "arcade" ? "经典" : "远征"} · ${r.difficulty === "gentle" ? "漫游" : "标准"}</td><td>${r.score.toLocaleString()}</td><td>${["S", "A", "B", "C", "D"].includes(r.rank) ? r.rank : "—"} / ${r.won ? "归来" : formatTime(r.time)}</td></tr>`,
            )
            .join("")}</tbody></table>`
        : '<div class="empty-state"><p>这里还没有航行记录。<br>你的第一道星光，会从下一次启程开始。</p></div>'
    }<h3>星火收藏 · ${achievements.length} / ${ACHIEVEMENTS.length}</h3><div class="achievements">${ACHIEVEMENTS.map((a) => `<div class="achievement ${achievements.includes(a.id) ? "unlocked" : ""}"><span>${a.icon}</span>${a.name}<small>${a.desc}</small></div>`).join("")}</div><p>记录仅保存在当前浏览器，不需要账号或网络。${storageOK ? "" : "当前存储受限，关闭页面后可能无法保留。"}</p>`;
  }
  function archiveContent() {
    return `<div class="eyebrow">FROM A CLASSROOM, TO A WHOLE NEW WORLD</div><h2 id="modal-title">一切开始的地方。</h2><img class="archive-visual" src="${data.images.original}" alt="2021 年原作手绘像素背景，紫色 TRANSOCK 字样，树木与岩石"><div class="archive-sprites"><img src="${data.images.player}" alt="原作红色主角"><img src="${data.images.crawler}" alt="原作绿色怪物"><img src="${data.images.brute}" alt="原作棕色怪物"><img src="${data.images.boss}" alt="原作未完成首领"><span>ORIGINAL PIXELS<br>2021.03.07</span></div><p>它最初是一个 Pygame 游戏：方向键移动，Z 键射击，30 只不断落下的怪物，还有一场 120 秒的生存挑战。简单的规则背后，是第一次亲手做出一个世界的心情。</p><p>这次重制留下了红色主角、手绘怪物、原作配乐与经典挑战，也终于让源代码中那只被注释掉的 Boss 走到了舞台中央。新的森林、成长与终章，都从这些小小的像素出发。</p><div class="guide-note"><p>“小小的像素，也曾装下整个宇宙。”</p></div><p class="mono">原作源文件署名：Jason Xiao / Alex Li<br>TRANSOCKS · MARCH 7, 2021 → REAWAKENED, 2026</p>`;
  }
  function showModal(type) {
    const wasOpen = !$("#modal-backdrop").hidden;
    if (!wasOpen) {
      modalReturnFocus = document.activeElement;
      modalPausedGame = isActive();
      if (modalPausedGame) pause();
    }
    const content =
      type === "settings"
        ? settingsContent()
        : type === "records"
          ? recordsContent()
          : type === "archive"
            ? archiveContent()
            : guideContent();
    $("#modal-content").innerHTML = content;
    $("#modal-backdrop").hidden = false;
    $("#modal").scrollTop = 0;
    $("#modal .modal-close")?.focus();
    $(".modal-close").focus({ preventScroll: true });
  }
  function closeModal() {
    if ($("#modal-backdrop").hidden) return;
    $("#modal-backdrop").hidden = true;
    if (modalPausedGame && state === "paused") resume();
    else if (modalReturnFocus?.isConnected)
      modalReturnFocus.focus({ preventScroll: true });
    modalPausedGame = false;
  }
  function applySettings() {
    Store.write("settings", settings);
    document.body.classList.toggle("motion-reduced", settings.reducedMotion);
    AudioEngine.sync();
    $("#mute-button").style.opacity = settings.muted ? ".45" : "1";
    $("#mute-button").setAttribute(
      "aria-label",
      settings.muted ? "取消静音" : "静音",
    );
    $("#mute-button").title = settings.muted ? "取消静音 (M)" : "静音 (M)";
  }
  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if ($("#game-frame").requestFullscreen)
        await $("#game-frame").requestFullscreen();
      else toast("当前浏览器不支持全屏，可旋转设备横向游玩。");
    } catch {
      toast("当前环境无法进入全屏，可用浏览器全屏功能。");
    }
  }
  function startRequested(mode = selectedMode) {
    if (checkpoint) {
      $("#overlay").hidden = false;
      $("#overlay").innerHTML =
        `<div class="overlay-panel"><div class="eyebrow">A NEW BEGINNING</div><h2>点燃新的旅程？</h2><p>新游戏会替换上次保存的进度。<br>历史得分和成就会保留。</p><div class="button-row"><button class="primary-button" data-action="confirm-start">开始新旅程</button><button class="secondary-button" data-action="cancel-start">继续留在营地</button></div></div>`;
      $("#overlay .primary-button").focus({ preventScroll: true });
    } else startGame(mode);
  }
  document.addEventListener("click", (e) => {
    const mode = e.target.closest("[data-mode]");
    if (mode && state === "menu") {
      selectedMode = mode.dataset.mode;
      updateMenu();
      AudioEngine.play("select");
      return;
    }
    const upgrade = e.target.closest("[data-upgrade]");
    if (upgrade) {
      selectUpgrade(upgrade.dataset.upgrade);
      return;
    }
    const difficulty = e.target.closest("[data-difficulty]");
    if (difficulty) {
      settings.difficulty = difficulty.dataset.difficulty;
      applySettings();
      $$("[data-difficulty]").forEach((b) =>
        b.classList.toggle(
          "selected",
          b.dataset.difficulty === settings.difficulty,
        ),
      );
      return;
    }
    const action = e.target.closest("[data-action]")?.dataset.action;
    if (!action) return;
    if (action === "start") startRequested();
    if (action === "confirm-start") startGame();
    if (action === "cancel-start") {
      $("#overlay").hidden = true;
      $("#start-button").focus();
    }
    if (action === "retry") startGame(run?.mode || selectedMode);
    if (action === "continue") continueGame();
    if (action === "pause") pause();
    if (action === "resume") resume();
    if (action === "home") {
      if (isActive()) pause();
      else if (state !== "upgrade") home();
      else toast("先选择一份馈赠，再按 Esc 保存返回。");
    }
    if (action === "save-home") {
      saveCheckpoint(false);
      home();
    }
    if (["settings", "records", "archive", "guide"].includes(action))
      showModal(action);
    if (action === "close-modal") closeModal();
    if (action === "fullscreen") fullscreen();
    if (action === "mute") {
      settings.muted = !settings.muted;
      AudioEngine.init();
      applySettings();
      toast(settings.muted ? "声音已关闭" : "声音已开启");
    }
  });
  $(".brand").addEventListener("click", (e) => {
    e.preventDefault();
    if (isActive()) pause();
    else if (state === "menu") home();
  });
  document.addEventListener("input", (e) => {
    const setting = e.target.dataset.setting;
    if (!setting) return;
    settings[setting] =
      e.target.type === "checkbox" ? e.target.checked : Number(e.target.value);
    AudioEngine.init();
    applySettings();
    if (setting === "sfx") AudioEngine.play("pickup");
  });
  $("#modal-backdrop").addEventListener("click", (e) => {
    if (e.target === $("#modal-backdrop")) closeModal();
  });
  document.addEventListener("keydown", (e) => {
    if (!$("#modal-backdrop").hidden) {
      if (e.code === "Escape") {
        e.preventDefault();
        closeModal();
        return;
      }
      if (e.code === "Tab") {
        const items = [
          ...$("#modal").querySelectorAll('button,input,a,[tabindex="0"]'),
        ].filter((n) => !n.disabled);
        const first = items[0],
          last = items.at(-1);
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
      return;
    }
    if (["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)) return;
    if (
      ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(
        e.code,
      ) &&
      (isActive() || state === "paused")
    )
      e.preventDefault();
    keys.add(e.code);
    if (e.repeat) return;
    if (e.code === "Escape" || e.code === "KeyP") {
      if (isActive()) pause();
      else if (state === "paused") resume();
      else if (state === "menu" && !$("#overlay").hidden)
        $("#overlay").hidden = true;
    }
    if (e.code === "Space" && isActive()) dash();
    if (["KeyE", "KeyX"].includes(e.code) && isActive()) burst();
    if (e.code === "KeyM") {
      settings.muted = !settings.muted;
      AudioEngine.init();
      applySettings();
      toast(settings.muted ? "声音已关闭" : "声音已开启");
    }
    if (e.code === "KeyF") fullscreen();
    if (state === "upgrade" && ["Digit1", "Digit2", "Digit3"].includes(e.code))
      selectUpgrade(currentChoices[Number(e.code.slice(-1)) - 1].id);
  });
  document.addEventListener("keyup", (e) => keys.delete(e.code));
  window.addEventListener("blur", () => {
    resetInput();
    if (isActive()) pause();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      resetInput();
      if (isActive()) pause();
    }
  });
  window.addEventListener("pagehide", () => saveCheckpoint());
  function positionFromEvent(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * W,
      y: ((e.clientY - r.top) / r.height) * H,
    };
  }
  canvas.addEventListener("pointerdown", (e) => {
    if (!isActive()) return;
    const p = positionFromEvent(e);
    pointer = { active: true, ...p };
    canvas.setPointerCapture(e.pointerId);
    canvas.focus({ preventScroll: true });
    AudioEngine.init();
  });
  canvas.addEventListener("pointermove", (e) => {
    if (pointer.active) Object.assign(pointer, positionFromEvent(e));
  });
  for (const name of ["pointerup", "pointercancel", "lostpointercapture"])
    canvas.addEventListener(name, () => (pointer.active = false));
  const touchPad = $("#touch-pad");
  function updateTouch(e) {
    const r = touchPad.getBoundingClientRect();
    const x = (e.clientX - r.left - r.width / 2) / (r.width * 0.35),
      y = (e.clientY - r.top - r.height / 2) / (r.height * 0.35),
      length = Math.max(1, Math.hypot(x, y));
    touch.x = x / length;
    touch.y = y / length;
    $("#touch-stick").style.transform =
      `translate(${touch.x * r.width * 0.25}px,${touch.y * r.height * 0.25}px)`;
  }
  touchPad.addEventListener("pointerdown", (e) => {
    if (!isActive()) return;
    touch.id = e.pointerId;
    touchPad.setPointerCapture(e.pointerId);
    updateTouch(e);
    AudioEngine.init();
  });
  touchPad.addEventListener("pointermove", (e) => {
    if (e.pointerId === touch.id) updateTouch(e);
  });
  for (const name of ["pointerup", "pointercancel", "lostpointercapture"])
    touchPad.addEventListener(name, () => {
      touch.id = null;
      touch.x = touch.y = 0;
      $("#touch-stick").style.transform = "";
    });
  $("#touch-dash").addEventListener("pointerdown", (e) => {
    e.preventDefault();
    dash();
  });
  $("#touch-burst").addEventListener("pointerdown", (e) => {
    e.preventDefault();
    burst();
  });
  window.addEventListener("gamepadconnected", () =>
    toast("手柄已连接 · A 冲刺 / B 星爆 / Start 暂停"),
  );
  new ResizeObserver(resize).observe($("#game-frame"));
  function frame(timestamp) {
    const dt = lastTime ? Math.min((timestamp - lastTime) / 1000, 0.1) : 0;
    lastTime = timestamp;
    if (!qaFrozen) accumulator += dt;
    // A fixed simulation step prevents collision tunnelling and refresh-rate dependent speed.
    let steps = 0;
    while (accumulator >= 1 / 120 && steps < 12) {
      update(1 / 120);
      accumulator -= 1 / 120;
      steps++;
    }
    render();
    requestAnimationFrame(frame);
  }
  document.body.classList.toggle("touch-mode", navigator.maxTouchPoints > 0);
  applySettings();
  resize();
  updateMenu();
  requestAnimationFrame(frame);
  // Explicit opt-in harness for local regression tests; absent from normal sessions.
  if (new URLSearchParams(location.search).get("qa") === "1") {
    window.__TRANSOCKS_QA__ = {
      freeze: () => {
        qaFrozen = true;
        accumulator = 0;
      },
      read: () =>
        structuredClone({
          state,
          W,
          H,
          run,
          player,
          enemies,
          bullets,
          enemyBullets,
          pickups,
          settings,
          records,
          stats,
          checkpoint,
          currentChoices,
          storageOK,
        }),
      start: startGame,
      step: (n) => {
        for (let i = 0; i < n; i++) update(1 / 120);
        render();
        updateHUD();
      },
      setup: (values) => {
        if (values.run) {
          Object.assign(run, values.run);
          if (values.run.chapter !== undefined) {
            sceneIndex = run.chapter;
            updateChapterUI();
          }
        }
        if (values.player) Object.assign(player, values.player);
        if (values.enemies) enemies = values.enemies;
        if (values.enemyBullets) enemyBullets = values.enemyBullets;
        if (values.pickups) pickups = values.pickups;
        updateHUD();
      },
      spawn: spawnEnemy,
      spawnBoss,
      damagePlayer,
      damageEnemy: (id, n) => {
        const e = enemies.find((e) => e.id === id);
        if (e) damageEnemy(e, n);
      },
      dash,
      burst,
      pause,
      resume,
      save: saveCheckpoint,
      home,
      continue: continueGame,
      selectUpgrade,
      resetStorage: () => {
        for (const key of [
          "records",
          "stats",
          "checkpoint",
          "achievements",
          "guided",
          "settings",
        ])
          Store.remove(key);
      },
    };
  }
})();
