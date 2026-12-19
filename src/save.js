/* TRANSOCKS 重制版 —— 存档（localStorage）
 * 原版把排行榜写进 Transocks.py_log1.txt，只留前十名；这里沿用“前十名”的规则。
 */
(function () {
  'use strict';
  const TS = window.TS;
  const KEY = 'transocks-remaster-v1';
  const DEF = () => ({
    settings: { music: 0.6, sfx: 0.8, shake: 1, bloom: true, crt: false, autofire: true, difficulty: 1, hitbox: false },
    name: '',
    boards: { voyage: [], classic: [], endless: [] },
    stats: { runs: 0, kills: 0, weaves: 0, bestCombo: 0, playTime: 0, classicBestKills: 0, voyageClears: 0, endlessBestWave: 0 },
    ach: {},
    codex: {},
    seenIntro: false,
    seenHow: false,
    seenHints: false,
  });
  // 2021 年原版留下的排行榜（Transocks.py_log1.txt 原文）
  TS.LEGACY_BOARD = [
    { score: 33, retry: 3, time: 7.74 }, { score: 20, retry: 0, time: 5.84 }, { score: 18, retry: 0, time: 3.7 }, { score: 12, retry: 2, time: 3.75 },
    { score: 11, retry: 0, time: 4.29 }, { score: 7, retry: 0, time: 6.32 }, { score: 7, retry: 3, time: 2.47 }, { score: 7, retry: 1, time: 2.08 },
    { score: 6, retry: 0, time: 5.66 }, { score: 6, retry: 0, time: 4.34 },
  ];
  const S = (TS.Save = {
    data: DEF(),
    load() {
      try {
        const raw = localStorage.getItem(KEY);
        if (raw) {
          const d = JSON.parse(raw), def = DEF();
          for (const k in def) {
            if (d[k] === undefined) d[k] = def[k];
            else if (def[k] && typeof def[k] === 'object' && !Array.isArray(def[k])) for (const j in def[k]) if (d[k][j] === undefined) d[k][j] = def[k][j];
          }
          this.data = d;
        }
      } catch (e) { this.data = DEF(); }
      return this.data;
    },
    commit() { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) {} },
    reset() { this.data = DEF(); this.commit(); },
    // 排序规则沿用原版：分数优先，其次时间，再次重试次数
    addScore(mode, entry) {
      const b = this.data.boards[mode];
      entry.id = Date.now() + Math.random();
      b.push(entry);
      b.sort((x, y) => y.score - x.score || y.time - x.time || x.retry - y.retry);
      if (b.length > 10) b.length = 10; // “排序后不在前十删除”
      const rank = b.findIndex((e) => e.id === entry.id);
      this.commit();
      return rank; // -1 表示没进前十
    },
    wouldRank(mode, score) {
      const b = this.data.boards[mode];
      return b.length < 10 || score > b[b.length - 1].score;
    },
  });
})();
