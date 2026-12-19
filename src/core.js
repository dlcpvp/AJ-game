/* TRANSOCKS 重制版 —— 基础工具 */
(function () {
  'use strict';
  const TS = (window.TS = window.TS || {});
  TS.W = 480; // 逻辑分辨率：原版 1400x800 的怪物是 4 倍像素，480x270 放大 4 倍后正好还原那个颗粒感
  TS.H = 270;
  TS.VERSION = '2026.1';

  const U = (TS.U = {
    TAU: Math.PI * 2,
    clamp: (v, a, b) => (v < a ? a : v > b ? b : v),
    lerp: (a, b, t) => a + (b - a) * t,
    rand: (a, b) => (b === undefined ? Math.random() * (a === undefined ? 1 : a) : a + Math.random() * (b - a)),
    randi: (a, b) => Math.floor(a + Math.random() * (b - a + 1)),
    pick: (arr) => arr[(Math.random() * arr.length) | 0],
    chance: (p) => Math.random() < p,
    sign: (v) => (v < 0 ? -1 : v > 0 ? 1 : 0),
    approach(v, target, d) {
      return v < target ? Math.min(v + d, target) : Math.max(v - d, target);
    },
    damp(v, target, rate, dt) {
      return target + (v - target) * Math.exp(-rate * dt);
    },
    easeOut: (t) => 1 - Math.pow(1 - t, 3),
    easeIn: (t) => t * t * t,
    easeInOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    easeOutBack(t) {
      const c1 = 1.70158, c3 = c1 + 1;
      return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
    },
    shuffle(arr) {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = (Math.random() * (i + 1)) | 0;
        const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
      }
      return arr;
    },
    fmt(n) {
      return Math.floor(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    },
    time(sec, cs) {
      sec = Math.max(0, sec);
      const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
      let out = (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
      if (cs) {
        const c = Math.floor((sec * 100) % 100);
        out += '.' + (c < 10 ? '0' : '') + c;
      }
      return out;
    },
    hexRgb(hex) {
      const n = parseInt(hex.slice(1), 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    },
    rgba(hex, a) {
      const c = U.hexRgb(hex);
      return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
    },
    mix(h1, h2, t) {
      const a = U.hexRgb(h1), b = U.hexRgb(h2);
      const r = Math.round(a[0] + (b[0] - a[0]) * t), g = Math.round(a[1] + (b[1] - a[1]) * t), bl = Math.round(a[2] + (b[2] - a[2]) * t);
      return '#' + ((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1);
    },
    // 可复现的伪随机（背景生成用）
    rng(seed) {
      let s = seed >>> 0 || 1;
      return function () {
        s ^= s << 13; s >>>= 0;
        s ^= s >>> 17;
        s ^= s << 5; s >>>= 0;
        return s / 4294967296;
      };
    },
    el(tag, cls, html) {
      const e = document.createElement(tag);
      if (cls) e.className = cls;
      if (html !== undefined) e.innerHTML = html;
      return e;
    },
    esc(s) {
      return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    },
  });

  TS.mkCanvas = function (w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, w | 0);
    c.height = Math.max(1, h | 0);
    return c;
  };
  TS.ctx2d = function (c, read) {
    const x = c.getContext('2d', read ? { willReadFrequently: true } : undefined);
    x.imageSmoothingEnabled = false;
    return x;
  };
})();
