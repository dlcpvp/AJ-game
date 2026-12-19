/* TRANSOCKS 重制版 —— 数据表：强化、敌人、关卡波次、成就、文案 */
(function () {
  'use strict';
  const TS = window.TS;
  const D = (TS.Data = {});

  D.DIFFS = [
    { id: 0, name: '轻松', dmg: 0.6, bullet: 0.85, hp: 0.85, tip: '受到伤害 -40%，弹幕更慢' },
    { id: 1, name: '标准', dmg: 1, bullet: 1, hp: 1, tip: '推荐的体验' },
    { id: 2, name: '硬核', dmg: 1.4, bullet: 1.18, hp: 1.25, tip: '受到伤害 +40%，弹幕更快更密' },
  ];

  // ---------- 强化 ----------
  D.UPGRADES = [
    { id: 'rapid', name: '连射', icon: 'rapid', max: 5, cat: 'atk', desc: '射速 +16%' },
    { id: 'power', name: '重弹', icon: 'power', max: 5, cat: 'atk', desc: '子弹伤害 +22%' },
    { id: 'multi', name: '散射', icon: 'multi', max: 3, cat: 'atk', desc: ['两侧炮管同时开火', '追加两道斜向弹道', '再追加两道外侧弹道'] },
    { id: 'pierce', name: '穿透', icon: 'pierce', max: 3, cat: 'atk', desc: '子弹可多穿透 1 个敌人' },
    { id: 'ricochet', name: '弹跳弹', icon: 'ricochet', max: 2, cat: 'atk', desc: ['子弹碰到屏幕边缘会反弹 1 次', '反弹次数 +1，反弹后伤害 +40%'], note: '2021 年没写完的“特殊子弹”' },
    { id: 'arrow', name: '追踪箭', icon: 'arrow', max: 4, cat: 'atk', desc: ['每 1.8 秒射出 1 支追踪箭', '每次射出 2 支追踪箭', '追踪箭冷却 -30%', '每次射出 3 支，伤害提高'], note: '原版 bullet.png 里那支没用上的箭' },
    { id: 'buddy', name: '小小红', icon: 'buddy', max: 2, cat: 'atk', desc: ['一只小小红跟着你开火', '再来一只小小红'] },
    { id: 'crit', name: '会心', icon: 'crit', max: 3, cat: 'atk', desc: '暴击率 +12%（暴击伤害 ×2.2）' },
    { id: 'nova', name: '余震', icon: 'nova', max: 3, cat: 'atk', desc: ['击杀时 25% 几率引发爆炸', '爆炸几率提高到 40%', '爆炸几率 55%，范围更大'] },
    { id: 'shield', name: '厚盾', icon: 'shield', max: 3, cat: 'def', desc: '护盾上限 +40，并立即回复 60' },
    { id: 'regen', name: '潮汐回复', icon: 'regen', max: 3, cat: 'def', desc: ['每 5 秒回复 4 点护盾', '每 5 秒回复 8 点护盾', '每 5 秒回复 12 点护盾'] },
    { id: 'magnet', name: '引力', icon: 'magnet', max: 3, cat: 'util', desc: '拾取范围 +50%' },
    { id: 'dashcd', name: '轻盈', icon: 'dashcd', max: 3, cat: 'util', desc: '穿梭冷却 -18%' },
    { id: 'dashblade', name: '穿梭之刃', icon: 'dashblade', max: 3, cat: 'util', desc: ['穿梭伤害 ×2', '穿梭命中后 3 秒内伤害 +25%', '穿梭伤害再 ×2，命中必定返还冷却'] },
    { id: 'heart', name: '心跳加速', icon: 'heart', max: 3, cat: 'util', desc: '心能获取 +30%' },
    { id: 'graze', name: '险中求胜', icon: 'graze', max: 2, cat: 'util', desc: ['擦弹范围 +40%，擦弹缩短穿梭冷却', '擦弹得分与心能翻倍'] },
  ];
  D.UP = {};
  D.UPGRADES.forEach((u) => (D.UP[u.id] = u));
  D.upDesc = (u, lv) => (Array.isArray(u.desc) ? u.desc[Math.min(lv, u.desc.length) - 1] : u.desc);

  // ---------- 敌人 ----------
  D.ENEMIES = {
    imp: { name: '褐袍小鬼', spr: ['impA', 'impB'], hp: 10, r: 4.5, score: 50, xp: 1, contact: 40, anim: 0.18,
      desc: '食人魔的小跟班，成群结队地扑下来。一发就倒，是连击的好燃料。', isNew: true },
    ogre: { name: '褐袍食人魔', spr: ['ogre'], hp: 55, r: 8, score: 150, xp: 3, contact: 80,
      desc: '2021 年的 mob1。沿用原版行为：斜着下落，撞到屏幕边缘就反弹，掉出底部会从顶上再来。撞一下 80 点——也和原版一样。' },
    cyclops: { name: '沼泽独眼', spr: ['cyclopsA', 'cyclopsB'], hp: 42, r: 7.5, score: 200, xp: 3, contact: 60, anim: 0.4,
      desc: '2021 年的 mob2（两帧动画终于用上了）。悬停在半空，眼睛亮起后朝你吐出弹丸。' },
    jelly: { name: '潮水母', spr: ['jellyA', 'jellyB'], hp: 30, r: 5.5, score: 150, xp: 2, contact: 40, anim: 0.45,
      desc: '从海里一顿一顿地浮上来，在你脚下放冷枪。别只盯着天上。', isNew: true },
    mine: { name: '爆爆刺', spr: ['mineA', 'mineB'], hp: 14, r: 5, score: 100, xp: 1, contact: 50, anim: 0.25,
      desc: '缓缓飘落的刺球。放着不管会炸成一圈弹幕；主动打爆它，冲击波反而会伤到周围的怪。', isNew: true },
    frost: { name: '霜袍冲锋者', spr: ['frost'], hp: 70, r: 8, score: 300, xp: 5, contact: 80,
      desc: '食人魔的换色亲戚。锁定你的位置，抖两下，然后笔直地砸下来。', isNew: true },
    ember: { name: '烬眼织弹者', spr: ['emberA', 'emberB'], hp: 78, r: 7.5, score: 350, xp: 5, contact: 60, anim: 0.4,
      desc: '独眼的换色亲戚。画着 8 字飞行，周期性地放出一整圈弹幕。', isNew: true },
    golden: { name: '金袍财神', spr: ['golden'], hp: 130, r: 8, score: 1500, xp: 0, contact: 0,
      desc: '不会伤人，只想逃跑。在它溜走前打掉，会掉出一大堆星屑和一颗爱心。', isNew: true },
    chief: { name: '褐袍酋长', boss: true, spr: ['chief'], hp: 4300, r: 24, score: 12000, xp: 0, contact: 60,
      desc: '第一夜的头目。放大版的 mob1，戴上了王冠，保留了“满屏乱弹”的老脾气。' },
    matriarch: { name: '沼眼之母', boss: true, spr: ['matriarchA', 'matriarchB'], hp: 9800, r: 23, score: 25000, xp: 0, contact: 60, anim: 0.5,
      desc: '第二夜的头目。那只眼睛现在会射出光束了。' },
    bigred: { name: '大红', boss: true, spr: ['bigred'], hp: 29000, r: 0, hw: 80, hh: 19, score: 60000, xp: 0, contact: 70,
      desc: '2021 年画好了却始终被注释掉的 Boss（boss.png）。五年后，它终于登场——带着同样被注释掉的“特殊子弹”。' },
  };

  // ---------- 关卡 ----------
  // 一个波次由若干编队组成：{ e: 敌人, f: 编队, n: 数量, t: 延迟出现, gap: 间隔, elite, ... }
  const g = (e, f, n, o) => Object.assign({ e, f, n }, o || {});
  D.STAGES = [
    {
      id: 'dusk', theme: 'dusk', name: '暮色海湾', night: '第一夜', hp: 1, boss: 'chief', spd: 1,
      intro: '洞顶裂开了。海之心还是灰色的——守住它。',
      waves: [
        [g('imp', 'rain', 6, { gap: 0.35 })],
        [g('ogre', 'rain', 3, { gap: 0.9 }), g('imp', 'vee', 5, { t: 2.5 })],
        [g('cyclops', 'row', 2), g('imp', 'snake', 6, { t: 1.5, side: -1 })],
        [g('ogre', 'rain', 4, { gap: 0.7 }), g('cyclops', 'row', 2, { t: 3 })],
        [g('imp', 'snake', 7, { side: -1 }), g('imp', 'snake', 7, { side: 1, t: 1.2 }), g('mine', 'rain', 3, { t: 2, gap: 0.8 })],
        [g('ogre', 'rain', 1, { elite: true }), g('cyclops', 'row', 3, { t: 1.5 }), g('imp', 'rain', 6, { t: 4, gap: 0.3 })],
        [g('golden', 'rain', 1), g('ogre', 'rain', 5, { t: 0.8, gap: 0.6 }), g('imp', 'vee', 7, { t: 4 })],
      ],
    },
    {
      id: 'night', theme: 'night', name: '星夜深海', night: '第二夜', hp: 1.8, boss: 'matriarch', spd: 1.12,
      intro: '2021 年的那片海。星星还是白色和紫色的小方块。',
      waves: [
        [g('jelly', 'rise', 4, { gap: 0.8 }), g('imp', 'snake', 8, { t: 1, side: 1 })],
        [g('frost', 'row', 2), g('ogre', 'rain', 3, { t: 1.5, gap: 0.7 })],
        [g('cyclops', 'row', 4), g('jelly', 'rise', 3, { t: 3, gap: 0.9 })],
        [g('mine', 'rain', 5, { gap: 0.5 }), g('imp', 'snake', 8, { side: -1, t: 1 }), g('imp', 'snake', 8, { side: 1, t: 2.2 })],
        [g('frost', 'row', 3), g('cyclops', 'row', 2, { t: 2 }), g('ogre', 'rain', 3, { t: 3.5, gap: 0.6 })],
        [g('ember', 'row', 1), g('jelly', 'rise', 4, { t: 1.5, gap: 0.7 }), g('imp', 'vee', 9, { t: 3 })],
        [g('frost', 'row', 1, { elite: true }), g('cyclops', 'row', 1, { elite: true, t: 1 }), g('ogre', 'rain', 4, { t: 2.5, gap: 0.6 })],
        [g('golden', 'rain', 1), g('imp', 'rain', 16, { gap: 0.22, t: 0.5 }), g('ember', 'row', 1, { t: 3 })],
      ],
    },
    {
      id: 'crimson', theme: 'crimson', name: '赤潮', night: '第三夜', hp: 2.9, boss: 'bigred', spd: 1.24,
      intro: '洞顶变红了。和五年前标题画面里的一模一样。',
      waves: [
        [g('ember', 'row', 2), g('imp', 'snake', 10, { t: 1.2, side: -1 })],
        [g('frost', 'row', 3), g('jelly', 'rise', 4, { t: 1.5, gap: 0.6 }), g('mine', 'rain', 3, { t: 3, gap: 0.6 })],
        [g('ogre', 'rain', 6, { gap: 0.5 }), g('cyclops', 'row', 3, { t: 2.5 })],
        [g('ember', 'row', 2), g('frost', 'row', 2, { t: 2 }), g('imp', 'vee', 9, { t: 3.5 })],
        [g('ember', 'row', 1, { elite: true }), g('cyclops', 'row', 4, { t: 1.5 }), g('jelly', 'rise', 4, { t: 3.5, gap: 0.6 })],
        [g('mine', 'rain', 6, { gap: 0.4 }), g('ogre', 'rain', 5, { t: 1.5, gap: 0.5 }), g('frost', 'row', 2, { t: 4 })],
        [g('ogre', 'rain', 2, { elite: true, gap: 1.2 }), g('ember', 'row', 2, { t: 2 }), g('imp', 'rain', 14, { t: 3.5, gap: 0.22 })],
      ],
    },
  ];
  // 无尽模式：按“威胁预算”随机拼装波次
  D.ENDLESS_POOL = [
    { e: 'imp', f: 'rain', cost: 1, min: 5, max: 14, from: 1 },
    { e: 'imp', f: 'snake', cost: 1, min: 6, max: 12, from: 1 },
    { e: 'imp', f: 'vee', cost: 1, min: 5, max: 9, from: 2 },
    { e: 'ogre', f: 'rain', cost: 3, min: 2, max: 7, from: 1 },
    { e: 'cyclops', f: 'row', cost: 4, min: 2, max: 5, from: 2 },
    { e: 'jelly', f: 'rise', cost: 3, min: 2, max: 5, from: 3 },
    { e: 'mine', f: 'rain', cost: 2, min: 3, max: 6, from: 4 },
    { e: 'frost', f: 'row', cost: 5, min: 1, max: 4, from: 5 },
    { e: 'ember', f: 'row', cost: 7, min: 1, max: 3, from: 7 },
  ];

  // ---------- 成就 ----------
  D.ACH = [
    { id: 'weave1', name: '初次穿梭', desc: '用穿梭冲刺穿过一个敌人' },
    { id: 'beat2021', name: '超越 2021', desc: '在「经典 120 秒」里击杀超过 33 只——那是原版排行榜的第一名' },
    { id: 'classic120', name: '守夜人', desc: '在「经典 120 秒」里撑满全程' },
    { id: 'chief', name: '酋长陨落', desc: '击败褐袍酋长' },
    { id: 'matriarch', name: '闭上的眼', desc: '击败沼眼之母' },
    { id: 'dawn', name: '破晓', desc: '通关远征，让被注释掉五年的大红正式谢幕' },
    { id: 'nohit', name: '毫发无伤', desc: '无伤击败任意一个头目' },
    { id: 'combo100', name: '一口气', desc: '达成 100 连击' },
    { id: 'graze200', name: '擦肩而过', desc: '单局擦弹 200 次' },
    { id: 'maxed', name: '满配', desc: '单局把任意一项强化升到满级' },
    { id: 'burst40', name: '心爆', desc: '一次心爆抹掉 40 发以上的子弹' },
    { id: 'endless15', name: '长夜未央', desc: '在无尽模式里撑到第 15 波' },
  ];

  D.MODES = {
    voyage: { name: '远征', en: 'VOYAGE', desc: '三个夜晚，三个头目。一路拾取星屑、搭配强化，守到破晓。' },
    classic: { name: '经典 120 秒', en: 'CLASSIC 120', desc: '2021 年原版规则：倒计时 120 秒，239 点护盾，怪物满屏反弹。能杀多少算多少。' },
    endless: { name: '无尽长夜', en: 'ENDLESS', desc: '没有终点的波次，每 6 波一个头目。看看你的构筑能走多远。' },
  };

  D.TIPS = [
    '穿梭（冲刺）期间完全无敌，而且穿过敌人会造成伤害、返还冷却。',
    '贴着子弹飞过去叫“擦弹”，会加分并给爱心充能。',
    '爱心由灰变红后，按心爆键清空全屏弹幕。',
    '按住 Shift 进入专注：移动变慢、判定点可见、火力集中。',
    '褐袍食人魔撞一下是 80 点护盾——和 2021 年的原版完全一样。',
    '爆爆刺可以当炸弹用：在怪堆里打爆它。',
    '连击越高，得分倍率越高；被击中会清零。',
    '「弹跳弹」是原版代码里被注释掉的特殊子弹，现在它是一项强化。',
  ];
})();
