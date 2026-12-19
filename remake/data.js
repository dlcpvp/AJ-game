"use strict";

window.Transocks = (() => {
  const stages = [
    {
      name: "余烬外环", subtitle: "沿着行星环突破巡逻线。", art: "ember", color: "#ffa07a",
      fieldTip: "收紧走位追击编队。接住 P 补给可拓宽火力。",
      boss: "余烬哨兵", bossTip: "从扇形弹幕的空隙切入，瞄准中央核心。", hull: 225,
      waves: [
        [0, "scout", [.32,.41,.5,.59,.68]],
        [4, "dart", [.13,.26,.39,.61,.74,.87]],
        [8, "gunner", [.32,.68], "power"],
        [11, "scout", [.2,.3,.4,.6,.7,.8]],
        [15, "dart", [.12,.2,.28,.72,.8,.88]],
        [19, "carrier", [.5], "repair"],
        [22, "scout", [.16,.28,.4,.6,.72,.84]]
      ],
      contact: 29
    },
    {
      name: "离子风暴", subtitle: "注意光束预警，穿过舰队的交叉火力。", art: "ion", color: "#82dfeb",
      fieldTip: "敌舰会停在航道上交叉射击。用精密移动穿过弹隙。",
      boss: "双极巡洋舰", bossTip: "光束出现前有标线。预警时离开标线。", hull: 345,
      waves: [
        [0, "weaver", [.23,.36,.64,.77]],
        [4, "dart", [.16,.24,.32,.5,.68,.76,.84]],
        [8, "gunner", [.22,.5,.78], "power"],
        [11, "scout", [.32,.41,.5,.59,.68]],
        [15, "weaver", [.15,.3,.45,.55,.7,.85]],
        [19, "carrier", [.33,.67], "repair"],
        [23, "dart", [.14,.22,.3,.38,.62,.7,.78,.86]],
        [27, "gunner", [.27,.73]]
      ],
      contact: 34
    },
    {
      name: "裂隙核心", subtitle: "穿过遗迹，击毁封锁航道的最后一艘主舰。", art: "rift", color: "#c4a5ff",
      fieldTip: "留下满能量的脉冲，应对密集编队和最后一艘主舰。",
      boss: "裂隙之眼", bossTip: "追踪弹与光束交替袭来。用脉冲清出弹幕。", hull: 450,
      waves: [
        [0, "scout", [.14,.24,.34,.44,.56,.66,.76,.86]],
        [3, "weaver", [.2,.33,.5,.67,.8]],
        [7, "gunner", [.18,.5,.82], "repair"],
        [10, "dart", [.12,.2,.28,.36,.64,.72,.8,.88]],
        [14, "carrier", [.38,.62], "power"],
        [18, "weaver", [.17,.29,.41,.59,.71,.83]],
        [21, "gunner", [.22,.5,.78]],
        [25, "dart", [.17,.25,.33,.41,.59,.67,.75,.83]],
        [28, "carrier", [.5], "repair"],
        [31, "scout", [.12,.23,.34,.45,.55,.66,.77,.88]]
      ],
      contact: 38
    }
  ];

  const modes = {
    campaign: { label: "裂隙战役", summary: "穿过三道战线，击破封锁航道的主舰。" },
    arcade: { label: "经典限时", summary: "驾驶原版像素机体，在 120 秒内击落尽可能多的敌机。" }
  };

  const difficulties = {
    normal: { label: "标准", hull: 1, damage: 1, fire: 1, charge: 2.1 },
    training: { label: "训练", hull: .75, damage: .56, fire: .72, charge: 3.4 }
  };

  const enemies = {
    scout:   { hp: 3, radius: 12, speed: 105, score: 120, color: "#ff9a78" },
    dart:    { hp: 2, radius: 10, speed: 181, score: 150, color: "#f3b0ec" },
    gunner:  { hp: 9, radius: 19, speed: 72, score: 310, color: "#ffbe72" },
    weaver:  { hp: 5, radius: 13, speed: 108, score: 210, color: "#9bb9ff" },
    carrier: { hp: 17, radius: 23, speed: 59, score: 480, color: "#89e7db" }
  };

  const defaults = {
    mode: "campaign", difficulty: "normal", music: 55, effects: 65,
    mute: false, shake: !matchMedia("(prefers-reduced-motion: reduce)").matches, autoFire: false
  };

  const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
  const formatScore = score => String(Math.round(score)).padStart(6, "0");
  const formatTime = seconds => {
    const whole = Math.max(0, Math.floor(seconds));
    return String(Math.floor(whole / 60)).padStart(2, "0") + ":" + String(whole % 60).padStart(2, "0");
  };

  return { stages, modes, difficulties, enemies, defaults, clamp, formatScore, formatTime };
})();
