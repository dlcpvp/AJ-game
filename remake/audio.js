"use strict";

(() => {
  const midi = note => 440 * 2 ** ((note - 69) / 12);
  const patterns = [
    [[45,45,48,45,43,43,40,43], [69,72,76,74,67,71,74,72,65,69,72,76,64,67,71,67]],
    [[42,42,45,42,40,40,47,40], [66,69,73,76,64,68,71,76,62,66,69,73,64,68,71,69]],
    [[40,40,47,40,41,41,48,41], [64,67,71,76,65,69,72,76,67,71,74,79,65,68,71,77]]
  ];

  class AudioDeck {
    constructor(settings) {
      this.settings = settings;
      this.context = null;
      this.musicInterval = 0;
      this.mode = null;
      this.retro = new Audio("sound/bgm.mp3");
      this.retro.loop = true;
      this.retro.preload = "none";
      this.lastSound = new Map();
      this.apply(settings);
    }

    unlock() {
      if (!this.context) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return;
        this.context = new AudioContext();
        this.musicGain = this.context.createGain();
        this.effectsGain = this.context.createGain();
        this.musicGain.connect(this.context.destination);
        this.effectsGain.connect(this.context.destination);
        this.apply(this.settings);
      }
      if (this.context.state !== "running") this.context.resume().catch(() => {});
    }

    apply(settings) {
      this.settings = settings;
      const volume = settings.mute ? 0 : settings.music / 100;
      this.retro.volume = volume * .7;
      if (this.context) {
        const time = this.context.currentTime;
        this.musicGain.gain.setTargetAtTime(volume * (this.musicInterval ? .36 : 0), time, .018);
        this.effectsGain.gain.setTargetAtTime(settings.mute ? 0 : settings.effects / 100 * .42, time, .02);
      }
    }

    start(mode, restart = false) {
      if (this.mode !== mode || restart) {
        this.stop();
        this.mode = mode;
        this.beat = 0;
        this.sector = 0;
        this.inCombat = false;
        if (restart && this.retro.readyState) this.retro.currentTime = 0;
      }
      if (mode === "arcade") {
        this.retro.play().catch(() => {});
        return;
      }
      if (!this.context || this.musicInterval) return;
      this.nextNote = this.context.currentTime + .045;
      this.musicInterval = window.setInterval(() => this.scheduleMusic(), 45);
      this.apply(this.settings);
      this.scheduleMusic();
    }

    stop() {
      this.retro.pause();
      if (this.musicInterval) {
        window.clearInterval(this.musicInterval);
        this.musicInterval = 0;
      }
      this.apply(this.settings);
    }

    update(sector, inCombat) {
      this.sector = sector;
      this.inCombat = inCombat;
    }

    scheduleMusic() {
      const ctx = this.context;
      if (this.nextNote < ctx.currentTime - .25) this.nextNote = ctx.currentTime + .02;
      const [bass, lead] = patterns[Math.min(2, this.sector)];
      const duration = this.inCombat ? .104 : .129;
      while (this.nextNote <= ctx.currentTime + .115) {
        const step = this.beat++ % 32;
        const bassNote = bass[Math.floor(step / 4)];
        const time = this.nextNote;
        this.nextNote += duration;
        if (step % 2 === 0) this.tone(this.musicGain, "triangle", midi(bassNote - 12), midi(bassNote - 12), time, duration * 1.8, .25);
        if (step % 2 === 0 || this.inCombat && step % 4 === 3) {
          const note = midi(lead[Math.floor(step / 2)] + (step % 2 ? 12 : 0));
          this.tone(this.musicGain, "triangle", note, note, time, duration * 1.7, .115);
        }
        if (step % 4 === 0) this.tone(this.musicGain, "sine", 98, 39, time, .12, .31);
        if (step % 4 === 2) this.tone(this.musicGain, "square", 920, 460, time, .035, .028);
        if (step % 8 === 0) {
          for (const interval of [0, 3, 7]) {
            const note = midi(bassNote + interval);
            this.tone(this.musicGain, "sine", note, note, time, duration * 7.8, .06, .06);
          }
        }
      }
    }

    tone(output, type, from, to, start, duration, volume, attack = .008) {
      const osc = this.context.createOscillator();
      const envelope = this.context.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(from, start);
      if (from !== to) osc.frequency.exponentialRampToValueAtTime(to, start + duration);
      envelope.gain.setValueAtTime(.0001, start);
      envelope.gain.exponentialRampToValueAtTime(volume, start + Math.min(attack, duration / 3));
      envelope.gain.exponentialRampToValueAtTime(.0001, start + duration);
      osc.connect(envelope).connect(output);
      osc.start(start);
      osc.stop(start + duration + .01);
    }

    effect(name) {
      const ctx = this.context;
      if (!ctx || this.settings.mute || !this.settings.effects) return;
      const now = ctx.currentTime;
      const interval = name === "fire" ? .17 : name === "graze" ? .09 : .045;
      if (now - (this.lastSound.get(name) ?? -Infinity) < interval) return;
      this.lastSound.set(name, now);
      const play = (shape, from, to, duration, volume, delay = 0) =>
        this.tone(this.effectsGain, shape, from, to, now + delay, duration, volume);
      switch (name) {
        case "fire": play("triangle", 585, 245, .087, .12); break;
        case "graze": play("sine", 1080, 1490, .09, .085); break;
        case "destroy": play("triangle", 194, 42, .16, .25); break;
        case "hit": play("sawtooth", 150, 34, .24, .22); break;
        case "enemyFire": play("sine", 288, 125, .14, .17); break;
        case "beam": play("triangle", 180, 340, .65, .095); break;
        case "warning":
          play("triangle", 210, 345, .21, .19);
          play("triangle", 210, 375, .22, .19, .31);
          break;
        case "pulse":
          play("triangle", 220, 38, .58, .4);
          play("sine", 411, 1080, .34, .17, .025);
          break;
        case "pickup":
          play("sine", 500, 710, .16, .18);
          play("triangle", 840, 1120, .22, .13, .09);
          break;
        case "arrive":
          [52,57,64].forEach((note, i) => play("sine", midi(note), midi(note), .5, .19, i * .08));
          break;
        case "clear":
          play("triangle", 110, 39, .71, .35);
          [57,60,64].forEach((note, i) => play("triangle", midi(note), midi(note), .54, .18, .16 + i * .09));
          break;
        case "victory":
          [57,60,64,69].forEach((note, i) => play("triangle", midi(note), midi(note), .68, .19, i * .11));
          break;
        case "lost":
          [52,48,40].forEach((note, i) => play("triangle", midi(note), midi(note) * .9, .4, .17, i * .12));
          break;
      }
    }
  }

  Transocks.AudioDeck = AudioDeck;
})();
