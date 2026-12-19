/* TRANSOCKS 重制版 —— 声音
 * - 主题曲：沿用 2021 年原版的 sound/bgm.mp3
 * - 音效：全部用 WebAudio 实时合成（原版没有任何音效）
 * - Boss 战：一段合成的芯片音乐，用小型音序器播放
 */
(function () {
  'use strict';
  const TS = window.TS, U = TS.U;
  const A = (TS.Audio = {
    ctx: null, ok: false, vol: { music: 0.6, sfx: 0.8 },
    bgm: null, bgmOk: false, bgmLevel: 0, bgmTarget: 0, bgmRate: 1, bgmRateTarget: 1,
    track: 'none', seq: null, last: {},
    init() {
      // 原版 BGM：用 <audio> 直接播放（file:// 下也能工作）
      const el = (this.bgm = new Audio());
      el.loop = true; el.preload = 'auto'; el.volume = 0;
      this.bgmOk = true; // 默认认为 mp3 可用；加载失败时切换到合成的备用曲
      el.addEventListener('error', () => {
        this.bgmOk = false;
        if (this.track === 'menu' || this.track === 'stage' || this.track === 'quiet') this.startSeq('calm');
      });
      el.src = 'sound/bgm.mp3';
      try { el.preservesPitch = false; el.mozPreservesPitch = false; el.webkitPreservesPitch = false; } catch (e) {}
    },
    unlock() {
      if (this.ok) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        const c = (this.ctx = new AC());
        this.master = c.createGain();
        this.comp = c.createDynamicsCompressor();
        this.comp.threshold.value = -14; this.comp.ratio.value = 6; this.comp.attack.value = 0.003; this.comp.release.value = 0.18;
        this.master.connect(this.comp); this.comp.connect(c.destination);
        this.sfxG = c.createGain(); this.sfxG.connect(this.master);
        this.musG = c.createGain(); this.musG.connect(this.master); this.musG.gain.value = 0;
        const len = c.sampleRate, b = (this.noiseBuf = c.createBuffer(1, len, c.sampleRate)), d = b.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        this.ok = true;
        this.applyVol();
      } catch (e) { this.ok = false; }
    },
    applyVol() {
      if (this.ok) this.sfxG.gain.value = this.vol.sfx * 0.9;
    },
    setVol(music, sfx) { this.vol.music = music; this.vol.sfx = sfx; this.applyVol(); },

    // ---------- 合成基础件 ----------
    tone(type, f0, f1, dur, vol, delay, o) {
      if (!this.ok) return;
      const c = this.ctx, t = c.currentTime + (delay || 0), osc = c.createOscillator(), g = c.createGain();
      o = o || {};
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, f0), t);
      if (f1) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      const at = o.attack || 0.004;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + at);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      let node = osc;
      if (o.lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; node.connect(f); node = f; }
      node.connect(g); g.connect(o.dest || this.sfxG);
      osc.start(t); osc.stop(t + dur + 0.03);
    },
    noise(dur, vol, delay, o) {
      if (!this.ok) return;
      const c = this.ctx, t = c.currentTime + (delay || 0), src = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter();
      o = o || {};
      src.buffer = this.noiseBuf; src.loop = true;
      f.type = o.type || 'lowpass'; f.Q.value = o.q || 0.8;
      f.frequency.setValueAtTime(o.f0 || 2000, t);
      if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + (o.attack || 0.004));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f); f.connect(g); g.connect(o.dest || this.sfxG);
      src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.03);
    },
    limit(name, ms) {
      const now = performance.now();
      if (this.last[name] && now - this.last[name] < ms) return true;
      this.last[name] = now;
      return false;
    },

    // ---------- 音效表 ----------
    sfx(name, p) {
      if (!this.ok || this.vol.sfx <= 0) return;
      const r = 1 + (Math.random() - 0.5) * 0.08;
      switch (name) {
        case 'shoot': if (this.limit('shoot', 55)) return; this.tone('square', 920 * r, 420, 0.07, 0.035, 0, { lp: 3800 }); break;
        case 'arrow': this.tone('triangle', 500, 1300, 0.12, 0.07); this.noise(0.1, 0.03, 0, { type: 'highpass', f0: 3000 }); break;
        case 'hit': if (this.limit('hit', 38)) return; this.noise(0.04, 0.06, 0, { type: 'highpass', f0: 2500 }); this.tone('triangle', 320 * r, 170, 0.05, 0.05); break;
        case 'crit': if (this.limit('crit', 60)) return; this.tone('square', 1500, 900, 0.09, 0.05); this.noise(0.06, 0.07, 0, { type: 'highpass', f0: 3500 }); break;
        case 'kill': if (this.limit('kill', 45)) return; this.noise(0.16, 0.16, 0, { f0: 2600, f1: 260 }); this.tone('square', 260 * r, 55, 0.15, 0.09, 0, { lp: 1800 }); break;
        case 'killBig': this.noise(0.38, 0.26, 0, { f0: 2200, f1: 120 }); this.tone('sine', 150, 38, 0.36, 0.3); this.tone('square', 220, 50, 0.22, 0.09, 0, { lp: 1500 }); break;
        case 'explode': this.noise(1.1, 0.4, 0, { f0: 1600, f1: 70 }); this.tone('sine', 110, 28, 0.9, 0.45); this.noise(0.3, 0.2, 0.05, { type: 'bandpass', f0: 900, f1: 200, q: 2 }); break;
        case 'gem': { if (this.limit('gem', 28)) return; const n = Math.min(12, (p || 0)); this.tone('sine', 1150 * Math.pow(1.05946, n), 1700 * Math.pow(1.05946, n), 0.06, 0.05); break; }
        case 'heart': this.tone('sine', 660, 0, 0.12, 0.12); this.tone('sine', 990, 0, 0.2, 0.12, 0.09); this.tone('sine', 1320, 0, 0.25, 0.08, 0.18); break;
        case 'dash': this.noise(0.2, 0.16, 0, { type: 'bandpass', f0: 500, f1: 4200, q: 1.4 }); this.tone('sawtooth', 220, 900, 0.14, 0.05, 0, { lp: 2400 }); break;
        case 'weave': { const n = Math.min(10, p || 0), k = Math.pow(1.05946, n * 2); this.tone('triangle', 1250 * k, 620 * k, 0.16, 0.12); this.tone('square', 2500 * k, 1900 * k, 0.05, 0.03); this.noise(0.07, 0.07, 0, { type: 'highpass', f0: 4000 }); break; }
        case 'graze': if (this.limit('graze', 45)) return; this.tone('sine', 2300 * r, 2900, 0.035, 0.035); break;
        case 'hurt': this.tone('sawtooth', 420, 70, 0.34, 0.22, 0, { lp: 1600 }); this.noise(0.25, 0.22, 0, { f0: 1800, f1: 200 }); break;
        case 'low': this.tone('square', 196, 0, 0.09, 0.06, 0, { lp: 900 }); this.tone('square', 196, 0, 0.09, 0.05, 0.16, { lp: 900 }); break;
        case 'levelup': [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone('square', f, 0, 0.16, 0.07, i * 0.065, { lp: 4200 })); this.tone('triangle', 262, 0, 0.5, 0.1); break;
        case 'pick': this.tone('square', 784, 0, 0.09, 0.07, 0, { lp: 4000 }); this.tone('square', 1175, 0, 0.16, 0.07, 0.07, { lp: 4000 }); this.tone('triangle', 392, 784, 0.25, 0.08); break;
        case 'select': if (this.limit('select', 30)) return; this.tone('square', 700, 0, 0.045, 0.045, 0, { lp: 3000 }); break;
        case 'confirm': this.tone('square', 660, 0, 0.07, 0.06, 0, { lp: 3500 }); this.tone('square', 990, 0, 0.12, 0.06, 0.06, { lp: 3500 }); break;
        case 'back': this.tone('square', 520, 330, 0.11, 0.055, 0, { lp: 2500 }); break;
        case 'warning': for (let i = 0; i < 6; i++) this.tone('sawtooth', i % 2 ? 392 : 523, 0, 0.26, 0.11, i * 0.3, { lp: 1900, attack: 0.02 }); break;
        case 'charge': this.tone('sine', 180, 1500, p || 0.8, 0.09, 0, { attack: 0.2 }); this.tone('sawtooth', 90, 750, p || 0.8, 0.03, 0, { attack: 0.3, lp: 2000 }); break;
        case 'laser': this.tone('sawtooth', 130, 95, p || 0.9, 0.16, 0, { lp: 2600 }); this.noise(p || 0.9, 0.14, 0, { type: 'bandpass', f0: 2400, f1: 900, q: 1.5 }); this.tone('square', 1040, 780, 0.2, 0.06); break;
        case 'eshoot': if (this.limit('eshoot', 70)) return; this.tone('triangle', 520 * r, 240, 0.09, 0.05); break;
        case 'ering': if (this.limit('ering', 90)) return; this.tone('sawtooth', 330, 110, 0.18, 0.07, 0, { lp: 1500 }); this.noise(0.1, 0.05, 0, { f0: 1500, f1: 400 }); break;
        case 'slam': this.tone('sine', 140, 30, 0.5, 0.45); this.noise(0.45, 0.3, 0, { f0: 900, f1: 80 }); break;
        case 'bounce': if (this.limit('bounce', 60)) return; this.tone('square', 180 * r, 90, 0.07, 0.06, 0, { lp: 1200 }); break;
        case 'burst':
          this.noise(1.0, 0.36, 0, { f0: 300, f1: 6000, attack: 0.05 }); this.tone('sine', 90, 30, 0.9, 0.42);
          [392, 494, 587, 784, 988].forEach((f, i) => this.tone('sawtooth', f, f * 2, 0.7, 0.045, 0.02 * i, { lp: 3600 }));
          break;
        case 'burstReady': this.tone('sine', 880, 0, 0.12, 0.09); this.tone('sine', 1320, 0, 0.3, 0.09, 0.1); break;
        case 'combo': { const k = Math.pow(1.05946, (p || 1) * 3); this.tone('square', 620 * k, 0, 0.07, 0.06, 0, { lp: 3800 }); this.tone('square', 930 * k, 0, 0.13, 0.06, 0.06, { lp: 3800 }); break; }
        case 'tick': this.tone('square', 1000, 0, 0.04, 0.07, 0, { lp: 3000 }); break;
        case 'wave': this.tone('triangle', 392, 0, 0.1, 0.08); this.tone('triangle', 587, 0, 0.18, 0.08, 0.09); break;
        case 'clear': [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => this.tone('square', f, 0, 0.2, 0.07, i * 0.1, { lp: 4200 })); [131, 196, 262].forEach((f, i) => this.tone('triangle', f, 0, 0.9, 0.1, i * 0.02)); break;
        case 'gameover': [440, 349, 294, 220].forEach((f, i) => this.tone('triangle', f, f * 0.97, 0.55, 0.14, i * 0.36)); this.tone('sine', 110, 55, 1.6, 0.16, 0.2); break;
        case 'victory':
          [[523, 0], [523, 0.14], [523, 0.28], [659, 0.42], [784, 0.62], [1047, 0.86], [988, 1.2], [1047, 1.36]].forEach(([f, d]) => this.tone('square', f, 0, 0.3, 0.08, d, { lp: 4500 }));
          [[262, 0], [330, 0.42], [392, 0.62], [523, 0.86], [392, 1.2], [523, 1.36]].forEach(([f, d]) => this.tone('triangle', f, 0, 0.6, 0.11, d));
          break;
        case 'phase': this.noise(0.8, 0.3, 0, { f0: 4000, f1: 150 }); this.tone('sawtooth', 660, 82, 0.8, 0.14, 0, { lp: 2400 }); break;
        case 'toast': this.tone('sine', 1047, 0, 0.1, 0.08); this.tone('sine', 1568, 0, 0.25, 0.08, 0.09); break;
        case 'boot': this.tone('square', 330, 0, 0.09, 0.06, 0, { lp: 3000 }); this.tone('square', 494, 0, 0.09, 0.06, 0.09, { lp: 3000 }); this.tone('square', 659, 0, 0.22, 0.06, 0.18, { lp: 3000 }); break;
        case 'glitch': for (let i = 0; i < 7; i++) this.tone('square', 120 + Math.random() * 1800, 0, 0.04, 0.05, i * 0.045, { lp: 3000 }); this.noise(0.35, 0.12, 0, { type: 'bandpass', f0: 800, f1: 5000, q: 3 }); break;
      }
    },

    // ---------- 音乐 ----------
    // track: 'menu' | 'stage' | 'boss' | 'quiet' | 'none'
    music(track) {
      if (track === this.track) return;
      this.track = track;
      const useMp3 = this.bgmOk;
      if (track === 'boss') { this.bgmTarget = 0; this.startSeq('boss'); }
      else if (track === 'none') { this.bgmTarget = 0; this.stopSeq(); }
      else {
        this.bgmTarget = track === 'menu' ? 0.55 : track === 'quiet' ? 0.22 : 0.85;
        if (useMp3) { this.stopSeq(); if (this.bgm.paused) this.bgm.play().catch(() => {}); }
        else this.startSeq('calm'); // 找不到 mp3 时的合成替代曲
      }
    },
    duck(on) { this.ducked = on; },
    pitchDrop() { this.bgmRateTarget = 0.5; },
    pitchReset() { this.bgmRateTarget = 1; this.bgmRate = 1; try { this.bgm.playbackRate = 1; } catch (e) {} },
    update(dt) {
      const target = this.bgmTarget * (this.ducked ? 0.35 : 1);
      this.bgmLevel = U.approach(this.bgmLevel, target, dt * 0.9);
      const v = U.clamp(this.bgmLevel * this.vol.music, 0, 1);
      if (Math.abs(this.bgm.volume - v) > 0.004) this.bgm.volume = v;
      if (this.bgmLevel <= 0.001 && target === 0 && !this.bgm.paused) this.bgm.pause();
      else if (target > 0 && this.bgm.paused && this.bgmOk && this.unlockedOnce) this.bgm.play().catch(() => {});
      if (this.bgmRate !== this.bgmRateTarget) {
        this.bgmRate = U.approach(this.bgmRate, this.bgmRateTarget, dt * 0.45);
        try { this.bgm.playbackRate = this.bgmRate; } catch (e) {}
      }
      if (this.ok) {
        const mv = this.seq ? this.vol.music * 0.5 * (this.ducked ? 0.35 : 1) : 0;
        this.musG.gain.value = U.approach(this.musG.gain.value, mv, dt * 1.2);
        this.tickSeq();
      }
    },
    gesture() { this.unlockedOnce = true; this.unlock(); if (this.bgmTarget > 0 && this.bgm.paused && this.bgmOk) this.bgm.play().catch(() => {}); },

    // ---------- 小型音序器 ----------
    startSeq(name) {
      if (!this.ok) return;
      if (this.seq && this.seq.name === name) return;
      this.seq = { name, song: SONGS[name], step: 0, next: this.ctx.currentTime + 0.08 };
    },
    stopSeq() { this.seq = null; },
    tickSeq() {
      const s = this.seq;
      if (!s) return;
      const c = this.ctx, song = s.song, stepDur = 60 / song.bpm / 4;
      if (s.next < c.currentTime - 0.3) s.next = c.currentTime + 0.05; // 标签页切走后追上
      while (s.next < c.currentTime + 0.14) {
        this.playStep(song, s.step, s.next, stepDur);
        s.step = (s.step + 1) % song.len;
        s.next += stepDur;
      }
    },
    voice(type, f, t, dur, vol, lp) {
      const c = this.ctx, o = c.createOscillator(), g = c.createGain(), fl = c.createBiquadFilter();
      o.type = type; o.frequency.setValueAtTime(f, t);
      fl.type = 'lowpass'; fl.frequency.value = lp || 2600;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
      g.gain.exponentialRampToValueAtTime(vol * 0.55, t + dur * 0.5);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(fl); fl.connect(g); g.connect(this.musG);
      o.start(t); o.stop(t + dur + 0.02);
    },
    drum(kind, t) {
      const c = this.ctx;
      if (kind === 'k') {
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.11);
        g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
        o.connect(g); g.connect(this.musG); o.start(t); o.stop(t + 0.18);
      } else {
        const src = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter();
        src.buffer = this.noiseBuf;
        f.type = kind === 's' ? 'bandpass' : 'highpass'; f.frequency.value = kind === 's' ? 1900 : 7000; f.Q.value = 0.7;
        const v = kind === 's' ? 0.26 : 0.07, d = kind === 's' ? 0.13 : 0.035;
        g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        src.connect(f); f.connect(g); g.connect(this.musG);
        src.start(t, Math.random() * 0.4); src.stop(t + d + 0.02);
      }
    },
    playStep(song, step, t, sd) {
      const bar = Math.floor(step / 16) % song.chords.length, st = step % 16, ch = song.chords[bar];
      // 鼓
      const dk = song.drums[st];
      if (dk && dk !== '.') { for (const k of dk) this.drum(k, t); }
      // 贝斯：八分音符，根音与高八度交替
      if (st % 2 === 0) {
        const pat = song.bass[(st / 2) | 0];
        if (pat) this.voice('sawtooth', NOTE(ch[0]) * (pat === 2 ? 1 : 0.5), t, sd * 1.8, 0.2, 520);
      }
      // 琶音：十六分音符
      if (song.arp) {
        const idx = song.arp[st];
        if (idx >= 0) this.voice('square', NOTE(ch[1 + (idx % 3)]) * (idx >= 3 ? 2 : 1), t, sd * 0.9, 0.045, 2300);
      }
      // 主旋律：按八分音符写谱
      if (st % 2 === 0) {
        const n = song.lead[(Math.floor(step / 16) % song.lead.length)][(st / 2) | 0];
        if (n && n !== '-') {
          let len = 1;
          const row = song.lead[Math.floor(step / 16) % song.lead.length];
          for (let i = (st / 2) + 1; i < 8 && row[i] === '-'; i++) len++;
          this.voice(song.leadType || 'square', NOTE(n), t, sd * 2 * len * 0.95, song.leadVol || 0.085, song.leadLp || 3200);
          if (song.leadType !== 'triangle') this.voice('triangle', NOTE(n) * 0.5, t, sd * 2 * len * 0.9, 0.05, 1800);
        }
      }
    },
  });

  const NAMES = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
  const cache = {};
  function NOTE(n) {
    if (cache[n]) return cache[n];
    const m = /^([A-G]#?)(\d)$/.exec(n);
    const semis = NAMES[m[1]] + (parseInt(m[2], 10) - 4) * 12 - 9;
    return (cache[n] = 440 * Math.pow(2, semis / 12));
  }
  const SONGS = {
    // Boss 战：A 小调，150 BPM，8 小节循环
    boss: {
      bpm: 152, len: 128,
      chords: [['A2', 'A3', 'C4', 'E4'], ['A2', 'A3', 'C4', 'E4'], ['F2', 'F3', 'A3', 'C4'], ['G2', 'G3', 'B3', 'D4'], ['A2', 'A3', 'C4', 'E4'], ['C3', 'G3', 'C4', 'E4'], ['F2', 'F3', 'A3', 'C4'], ['E2', 'G#3', 'B3', 'E4']],
      drums: ['kh', '.', 'h', '.', 'sh', '.', 'h', 'k', 'kh', '.', 'h', 'k', 'sh', '.', 'h', 'h'],
      bass: [1, 1, 2, 1, 1, 2, 1, 2],
      arp: [0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 4, 3, 2, 1, 2, 1],
      lead: [
        ['E5', '-', 'E5', 'D5', 'C5', '-', 'A4', '-'],
        ['C5', '-', 'D5', '-', 'E5', '-', '-', '-'],
        ['F5', '-', 'F5', 'E5', 'D5', '-', 'C5', '-'],
        ['D5', '-', 'E5', '-', 'D5', '-', 'B4', '-'],
        ['E5', '-', 'E5', 'D5', 'C5', '-', 'A4', '-'],
        ['G5', '-', 'E5', '-', 'G5', '-', 'A5', '-'],
        ['A5', '-', 'G5', 'F5', 'E5', '-', 'D5', '-'],
        ['E5', '-', 'G#5', '-', 'B5', '-', '-', '-'],
      ],
    },
    // 备用主题（仅在 bgm.mp3 无法加载时使用）
    calm: {
      bpm: 104, len: 128, leadType: 'triangle', leadVol: 0.11, leadLp: 2400,
      chords: [['F2', 'F3', 'A3', 'C4'], ['C3', 'E3', 'G3', 'C4'], ['D2', 'D3', 'F3', 'A3'], ['A#2', 'D3', 'F3', 'A#3'], ['F2', 'F3', 'A3', 'C4'], ['C3', 'E3', 'G3', 'C4'], ['A#2', 'D3', 'F3', 'A#3'], ['C3', 'E3', 'G3', 'C4']],
      drums: ['k', '.', 'h', '.', 'h', '.', 'h', '.', 'k', '.', 'h', '.', 's', '.', 'h', '.'],
      bass: [1, 0, 0, 1, 0, 2, 0, 0],
      arp: [0, -1, 1, -1, 2, -1, 3, -1, 2, -1, 1, -1, 2, -1, 4, -1],
      lead: [
        ['A4', '-', 'C5', '-', 'F5', '-', '-', 'E5'],
        ['E5', '-', 'D5', 'C5', 'G4', '-', '-', '-'],
        ['F4', '-', 'A4', '-', 'D5', '-', 'C5', '-'],
        ['D5', '-', '-', 'C5', 'A#4', '-', '-', '-'],
        ['A4', '-', 'C5', '-', 'F5', '-', 'G5', '-'],
        ['G5', '-', 'E5', '-', 'C5', '-', '-', '-'],
        ['D5', '-', 'F5', '-', 'A#4', '-', 'D5', '-'],
        ['C5', '-', '-', '-', 'E5', '-', 'G5', '-'],
      ],
    },
  };
})();
