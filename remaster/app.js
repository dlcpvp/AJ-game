'use strict';
(() => {
  const $ = (id) => document.getElementById(id);
  const icon = (name) => '<svg class="icon" aria-hidden="true"><use href="#i-' + name + '"></use></svg>';
  const escapeHTML = (value) =>
    String(value).replace(
      /[&<>"']/g,
      (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch],
    );
  const padded = (score) => Math.round(score).toString().padStart(6, '0');
  const formatTime = (seconds) =>
    Math.floor(seconds / 60)
      .toString()
      .padStart(2, '0') +
    ':' +
    Math.floor(seconds % 60)
      .toString()
      .padStart(2, '0');
  const dialog = $('dialog'),
    screen = $('screen'),
    surface = $('arena'),
    terminal = $('terminal'),
    overlay = $('flight-overlay'),
    music = $('music');
  const recordKey = 'pixelport.transocks.flights.1',
    prefKey = 'pixelport.transocks.options.1';
  let storageOK = true;
  function read(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }
  function save(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      storageOK = false;
      return false;
    }
  }
  const validRows = (data) =>
    Array.isArray(data)
      ? data.filter(
          (r) =>
            r &&
            Number.isFinite(r.score) &&
            Number.isFinite(r.seconds) &&
            Number.isInteger(r.sector) &&
            r.sector >= 0 &&
            r.sector < 3 &&
            Number.isFinite(r.date),
        )
      : [];
  const rank = (rows) =>
    rows
      .sort(
        (a, b) =>
          b.score - a.score || Number(b.won) - Number(a.won) || b.kills - a.kills || b.date - a.date,
      )
      .slice(0, 10);
  let rows = rank(validRows(read(recordKey, [])));
  const raw = read(prefKey, {}) || {},
    prefs = {
      pilot: typeof raw.pilot === 'string' ? raw.pilot.slice(0, 12) : '',
      muted: raw.muted === true,
      music: Number.isFinite(raw.music) ? clamp(raw.music, 0, 100) : 38,
      effects: Number.isFinite(raw.effects) ? clamp(raw.effects, 0, 100) : 65,
      motion:
        typeof raw.motion === 'boolean'
          ? raw.motion
          : !matchMedia('(prefers-reduced-motion: reduce)').matches,
      auto: raw.auto === true,
    };
  const touch = matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints > 0;
  let context = null,
    dialogName = '',
    returnToPlay = false,
    opener = null,
    bannerTimer = 0,
    pointerId = null,
    gamepadButtons = [],
    inspectedSector = 0,
    flight;
  function audioReady() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!context && AC) context = new AC();
      if (context?.state === 'suspended') context.resume().catch(() => {});
    } catch {}
  }
  function tone(f1, f2, duration, gain = 0.08, wave = 'square', delay = 0) {
    if (!context || prefs.muted || !prefs.effects || context.state !== 'running') return;
    const t = context.currentTime + delay,
      osc = context.createOscillator(),
      vol = context.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(f1, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(12, f2), t + duration);
    vol.gain.setValueAtTime(0.0001, t);
    vol.gain.exponentialRampToValueAtTime(Math.max(0.0002, (gain * prefs.effects) / 100), t + 0.007);
    vol.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(vol);
    vol.connect(context.destination);
    osc.start(t);
    osc.stop(t + duration + 0.01);
    osc.onended = () => {
      osc.disconnect();
      vol.disconnect();
    };
  }
  function sound(type) {
    switch (type) {
      case 'fire':
        tone(790, 240, 0.075, 0.035);
        break;
      case 'hit':
        tone(200, 53, 0.12, 0.072, 'sawtooth');
        break;
      case 'hurt':
        tone(270, 48, 0.29, 0.12, 'sawtooth');
        break;
      case 'pulse':
        tone(92, 740, 0.38, 0.14, 'triangle');
        tone(470, 60, 0.44, 0.065, 'sawtooth', 0.035);
        break;
      case 'collect':
        tone(540, 640, 0.09, 0.08);
        tone(810, 1080, 0.14, 0.08, 'triangle', 0.08);
        break;
      case 'warning':
      case 'alarm':
        tone(368, 380, 0.12, 0.1);
        tone(368, 380, 0.14, 0.1, 'square', 0.19);
        break;
      case 'sector':
      case 'start':
        tone(392, 392, 0.08, 0.08, 'triangle');
        tone(587, 587, 0.1, 0.12, 'triangle', 0.08);
        tone(784, 820, 0.18, 0.12, 'triangle', 0.18);
        break;
      case 'boom':
        tone(160, 26, 0.65, 0.16, 'sawtooth');
        break;
      case 'victory':
        [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.2, 0.115, 'triangle', i * 0.12));
        break;
    }
  }
  function syncAudio() {
    music.volume = (prefs.music / 100) * 0.55;
    const audible = !prefs.muted && prefs.music > 0 && flight?.mode === 'playing';
    if (audible) {
      if (music.paused) music.play().catch(() => {});
    } else music.pause();
    const b = $('sound-toggle');
    b.innerHTML = icon(prefs.muted ? 'mute' : 'volume');
    b.title = b.ariaLabel = prefs.muted ? '开启声音' : '静音';
    b.setAttribute('aria-pressed', String(prefs.muted));
  }
  function resetHUD() {
    $('score').textContent = '000000';
    $('clock').textContent = '02:00';
    setShield(100);
    setPulse(0);
    setRoute(0);
  }
  for (let i = 0; i < 9; i++) $('shield-bars').append(document.createElement('i'));
  function setShield(hp) {
    $('shield-num').textContent = Math.ceil(hp) + '%';
    [...$('shield-bars').children].forEach((bar, i) =>
      bar.classList.toggle('off', i >= Math.ceil(hp * 0.09)),
    );
  }
  function setPulse(wait) {
    const out = $('pulse-value'),
      val = wait > 0 ? Math.ceil(wait) + ' 秒' : '已就绪';
    if (out.lastChild.textContent !== val) out.lastChild.textContent = val;
    out.classList.toggle('cooldown', wait > 0);
  }
  function updateHUD(f) {
    $('score').textContent = padded(f.score);
    $('clock').textContent = formatTime(Math.ceil(120 - f.elapsed));
    setShield(f.player.hp);
    setPulse(f.pulseWait);
    const pulse = $('touch-actions').firstElementChild;
    pulse.disabled = f.pulseWait > 0;
    pulse.title = f.pulseWait ? '脉冲冷却中' : '释放脉冲';
  }
  function setRoute(index) {
    document.querySelectorAll('.stop').forEach((stop, i) => {
      stop.classList.toggle('current', i === index);
      stop.classList.toggle('cleared', i < index);
      stop.querySelector('.stop-ind').textContent = i < index ? '✓' : '◂';
      if (i === index) stop.setAttribute('aria-current', 'step');
      else stop.removeAttribute('aria-current');
    });
  }
  function sector(index) {
    setRoute(index);
    const el = $('banner');
    el.querySelector('span').textContent = 'SECTOR 0' + (index + 1) + ' / 03';
    el.querySelector('strong').textContent = SECTORS[index];
    el.hidden = false;
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => (el.hidden = true), 1900);
  }
  function actionButton(action, txt, primary = false, ico = '') {
    return (
      '<button class="' +
      (primary ? 'solid-btn' : 'secondary-btn') +
      '" data-action="' +
      action +
      '">' +
      (ico ? icon(ico) : '') +
      txt +
      '</button>'
    );
  }
  function mode(value) {
    terminal.dataset.state = value;
    screen.classList.toggle('playing', value === 'playing');
    $('attract').hidden = value !== 'idle';
    $('state-text').textContent = {
      idle: '待机中',
      playing: '飞行中',
      paused: '已暂停',
      ended: '已结算',
      refit: '整备中',
      outro: '返航中',
    }[value];
    $('pause-btn').hidden = value !== 'playing';
    $('touch-actions').hidden = !(value === 'playing' && touch);
    overlay.hidden = !['paused', 'ended', 'refit'].includes(value);
    if (value === 'refit') {
      setRoute(1);
      const option = (id, name, note, ico) =>
        '<button data-action="kit" data-kit="' +
        id +
        '">' +
        icon(ico) +
        name +
        '<small>' +
        note +
        '</small></button>';
      overlay.innerHTML =
        '<div class="result-card gear-card"><span class="en">SECTOR 01 CLEAR</span><h2>航线整备</h2><p>选择一项改装，带入接下来的两个星域。</p><div class="gear-options">' +
        option('wings', '扩散翼炮', '每两轮追加侧射', 'cross') +
        option('armor', '再生装甲', '护盾 +40，减伤 25%', 'shield') +
        option('coil', '快充线圈', '脉冲冷却缩至 5.5 秒', 'bolt') +
        '</div></div>';
      overlay.querySelector('button').focus({ preventScroll: true });
    }
    if (value === 'paused') {
      overlay.innerHTML =
        '<div class="result-card"><span class="en">FLIGHT PAUSED</span><h2>飞行暂停</h2><p>战机已待命，航线进度已保留。</p><div class="overlay-actions">' +
        actionButton('resume', '继续飞行', true, 'play') +
        actionButton('leave', '结束本局') +
        '</div></div>';
      overlay.querySelector('button').focus({ preventScroll: true });
    }
    if (value !== 'playing') {
      $('banner').hidden = true;
      pointerId = null;
    }
    if (value === 'idle') resetHUD();
    syncAudio();
  }
  function commit(result) {
    result.pilot = prefs.pilot.trim() || '无名飞行员';
    const saved = storageOK ? validRows(read(recordKey, rows)) : rows;
    const bestBefore = saved.length ? Math.max(...saved.map((r) => r.score)) : 0;
    rows = rank([...saved, result]);
    save(recordKey, rows);
    $('best-score').textContent = padded(rows[0]?.score || 0);
    result.personalBest = result.score > bestBefore;
  }
  function finish(result) {
    const win = result.won;
    overlay.innerHTML =
      '<div class="result-card"><span class="en">' +
      (win ? 'MISSION CLEAR' : 'FLIGHT REPORT') +
      '</span><h2>' +
      (win ? '防线已突破' : '任务结束') +
      '</h2><p>' +
      result.reason +
      (result.bonus ? ' · 通关奖励 +' + result.bonus : '') +
      (result.personalBest ? ' · 刷新个人纪录' : '') +
      '</p><strong class="result-score">' +
      padded(result.score) +
      '</strong><div class="result-stats"><span>击破 ' +
      result.kills +
      '</span><span>用时 ' +
      formatTime(result.seconds) +
      '</span><span>最高倍率 ×' +
      result.peak +
      '</span></div><div class="overlay-actions">' +
      actionButton('start', '再次出击', true, 'play') +
      actionButton('home', '返回大厅') +
      '</div></div>';
    overlay.querySelector('button').focus({ preventScroll: true });
    if (win) sound('victory');
  }
  function start() {
    audioReady();
    if (dialog.open) closeDialog(false);
    music.currentTime = 0;
    flight.start();
    sound('start');
    screen.focus({ preventScroll: true });
    if (touch) terminal.scrollIntoView({ block: 'start', behavior: 'instant' });
  }
  function home() {
    flight.home();
    $('attract').querySelector('button').focus({ preventScroll: true });
  }
  function closeDialog(resume = true) {
    if (!dialog.open) return;
    const play = returnToPlay && resume;
    returnToPlay = false;
    dialog.close();
    dialogName = '';
    document
      .querySelectorAll('.nav-btn')
      .forEach((b) => b.classList.toggle('active', b.dataset.action === 'deck'));
    if (play && flight.mode === 'paused' && !document.hidden) {
      flight.resume();
      screen.focus({ preventScroll: true });
    } else if (opener?.isConnected && opener.getClientRects().length)
      opener.focus({ preventScroll: true });
  }
  function guideHTML() {
    return '<div class="help-row"><span>移动飞船</span><div><kbd>↑↓←→</kbd><small>或</small><kbd>WASD</kbd></div></div><div class="help-row"><span>持续射击</span><div><kbd>Z</kbd><small>或</small><kbd>空格</kbd></div></div><div class="help-row"><span>清除弹幕 · 脉冲</span><div><kbd>X</kbd><small>或</small><kbd>Shift</kbd></div></div><div class="help-row"><span>暂停 / 继续</span><kbd>Esc</kbd></div><p class="help-note">鼠标按住或在屏幕上拖动即可移动并自动射击。鼠标右键或触屏右下角的闪电键可释放脉冲。标准手柄支持左摇杆移动、A 射击、B 脉冲、Start 暂停。</p><p class="help-note">连续击破可获得最高 <b>4 倍</b>得分。拾取 <b>＋</b> 补充护盾，拾取 <b>Ⅱ</b> 获得 7 秒扩散火力。脉冲每 9 秒充能一次，可清除弹幕并伤害敌人。经过第一星域后，可选择一次永久改装，效果持续至本局结束。</p>';
  }
  const archive = JSON.parse($('classic-records').textContent);
  function recordsHTML() {
    const list = rows.length
      ? '<table class="logs"><thead><tr><th>排名</th><th>得分</th><th>抵达 / 结果</th><th>用时</th></tr></thead><tbody>' +
        rows
          .map(
            (r, i) =>
              '<tr><td>' +
              String(i + 1).padStart(2, '0') +
              '</td><td>' +
              padded(r.score) +
              '<small class="pilot-label">' +
              escapeHTML(r.pilot || '无名飞行员') +
              '</small></td><td>' +
              (r.won ? '突破防线' : SECTORS[r.sector]) +
              '</td><td>' +
              formatTime(r.seconds) +
              '</td></tr>',
          )
          .join('') +
        '</tbody></table>'
      : '<div class="empty-records">' +
        icon('trophy') +
        '<strong>飞行记录为空</strong><p class="dialog-text">完成首次出击后，你的成绩将出现在这里。</p></div>';
    return (
      list +
      '<p class="record-foot">' +
      (storageOK
        ? '重制版保留本机得分最高的十次飞行。'
        : '此浏览器的存储不可用，成绩仅保留至关闭页面。') +
      '</p><details class="archive"><summary>查看原作街机档案</summary><p class="dialog-text">从高中版飞行日志中恢复的成绩，沿用当年的计分方式。</p><table class="logs"><thead><tr><th>原作排名</th><th>击破数</th><th>用时</th></tr></thead><tbody>' +
      archive
        .map(
          ([score, sec], i) =>
            '<tr><td>' +
            String(i + 1).padStart(2, '0') +
            '</td><td>' +
            score +
            '</td><td>' +
            sec.toFixed(2) +
            ' s</td></tr>',
        )
        .join('') +
      '</tbody></table></details>'
    );
  }
  function settingsHTML() {
    const slider = (id, name) =>
      '<div class="setting-row"><label for="opt-' +
      id +
      '">' +
      name +
      '</label><div><input type="range" min="0" max="100" id="opt-' +
      id +
      '" data-pref="' +
      id +
      '" value="' +
      prefs[id] +
      '"><output>' +
      prefs[id] +
      '%</output></div></div>';
    const toggle = (id, name, note) =>
      '<div class="setting-row"><label for="opt-' +
      id +
      '">' +
      name +
      '<small>' +
      note +
      '</small></label><input type="checkbox" role="switch" class="switch" id="opt-' +
      id +
      '" data-pref="' +
      id +
      '" ' +
      (prefs[id] ? 'checked' : '') +
      '></div>';
    return (
      '<div class="setting-row"><label for="opt-pilot">飞行呼号<small>随本局成绩写入记录</small></label><input id="opt-pilot" type="text" maxlength="12" placeholder="无名飞行员" data-pref="pilot" value="' +
      escapeHTML(prefs.pilot) +
      '"></div>' +
      slider('music', '原作音乐') +
      slider('effects', '战斗音效') +
      toggle('auto', '自动射击', '持续开火，专注于移动和释放脉冲') +
      toggle('motion', '画面震动', '受击与脉冲时启用震动和闪光')
    );
  }
  function intelHTML() {
    const intel = [
      [
        '00:00 – 00:40',
        '棕色侦察兵组成纵列与雁阵。追踪队形中的空隙，优先击破会发射瞄准弹的绿色游猎者。',
        'grunt',
        '外环侦察兵',
        '编队飞行 · 近距离碰撞',
      ],
      [
        '00:40 – 01:20',
        '碎石将从两翼斜向切入航线。击破重装舰可缓解扇形火力，危险时用脉冲清出安全区。',
        'elite',
        '碎星重装舰',
        '扇形弹幕 · 小行星掩护',
      ],
      [
        '01:20 – 02:00',
        '守卫会用扇形弹和追踪齐射压缩移动空间。出现垂直警戒线时立即横移，趁光束熄灭时反击。',
        'boss',
        '核心守卫',
        '多阶段首领 · 轨道光束',
      ],
    ][inspectedSector];
    return (
      '<div class="intel-art" data-sector="' +
      inspectedSector +
      '"></div><div class="intel-time">T + ' +
      intel[0] +
      '</div><p class="dialog-text">' +
      intel[1] +
      '</p><div class="intel-enemy"><canvas id="intel-sprite"></canvas><span>' +
      intel[3] +
      '<small>' +
      intel[4] +
      '</small></span></div>'
    );
  }
  function showDialog(name) {
    if (dialog.open) return;
    opener = document.activeElement;
    returnToPlay = flight.mode === 'playing';
    if (returnToPlay) flight.pause();
    dialogName = name;
    const data = {
      intel: ['SECTOR 0' + (inspectedSector + 1) + ' / INTEL', SECTORS[inspectedSector], intelHTML],
      records: ['FLIGHT LOG', '飞行记录', recordsHTML],
      guide: ['PILOT MANUAL', '操作指南', guideHTML],
      settings: ['SYSTEM SETTINGS', '游戏设置', settingsHTML],
      leave: [
        'END FLIGHT',
        '结束本局',
        () =>
          '<p class="dialog-text">现在返航将结束本局，并记录当前得分。</p><div class="overlay-actions">' +
          actionButton('close', '留在本局', true) +
          actionButton('abandon', '确认返航') +
          '</div>',
      ],
    }[name];
    $('dialog-kicker').textContent = data[0];
    $('dialog-title').textContent = data[1];
    $('dialog-content').innerHTML = data[2]();
    dialog.setAttribute('aria-labelledby', 'dialog-title');
    document
      .querySelectorAll('.nav-btn')
      .forEach((b) =>
        b.classList.toggle(
          'active',
          b.dataset.action === name ||
            (['settings', 'leave'].includes(name) && b.dataset.action === 'deck'),
        ),
      );
    if (name === 'intel') {
      const c = $('intel-sprite'),
        im = Art.sprites[['grunt', 'elite', 'boss'][inspectedSector]];
      c.width = im.width;
      c.height = im.height;
      c.getContext('2d').drawImage(im, 0, 0);
    }
    dialog.showModal();
  }
  function togglePause() {
    if (dialog.open) return;
    if (flight.mode === 'playing') flight.pause();
    else if (flight.mode === 'paused') {
      flight.resume();
      screen.focus({ preventScroll: true });
    }
  }
  function poll() {
    let pad;
    try {
      pad = Array.from(navigator.getGamepads?.() || []).find((device) => device?.connected);
    } catch {}
    if (!pad) {
      gamepadButtons = [];
      if (flight) flight.pad = { x: 0, y: 0, fire: false };
      return;
    }
    const pressed = pad.buttons.map((b) => b.pressed),
      down = (n) => pressed[n] && !gamepadButtons[n];
    if (!dialog.open && flight) {
      if (flight.mode === 'refit') {
        const choices = [...overlay.querySelectorAll('button')],
          i = Math.max(0, choices.indexOf(document.activeElement));
        if (down(14) || down(15)) choices[(i + (down(14) ? 2 : 1)) % 3].focus({ preventScroll: true });
        if (down(0)) choices[i].click();
      } else if (down(9)) {
        if (flight.mode === 'idle' || flight.mode === 'ended') start();
        else togglePause();
      } else if (flight.mode === 'playing') {
        const dead = (v) => (Math.abs(v || 0) > 0.18 ? v : 0);
        flight.pad = {
          x: dead(pad.axes[0]) + Number(!!pressed[15]) - Number(!!pressed[14]),
          y: dead(pad.axes[1]) + Number(!!pressed[13]) - Number(!!pressed[12]),
          fire: !!pressed[0],
        };
        if (down(1)) flight.pulse();
      }
    }
    gamepadButtons = pressed;
  }
  flight = new Flight(surface, {
    mode,
    sector,
    hud: updateHUD,
    end: finish,
    commit,
    sound,
    poll,
    auto: () => prefs.auto,
    motion: () => prefs.motion,
  });
  async function fullscreen() {
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
      return;
    }
    if (terminal.classList.contains('theater')) {
      terminal.classList.remove('theater');
      updateFull();
      return;
    }
    try {
      await terminal.requestFullscreen();
    } catch {
      terminal.classList.add('theater');
    }
    updateFull();
  }
  function updateFull() {
    const b = terminal.querySelector('[data-action=fullscreen]'),
      on = !!document.fullscreenElement || terminal.classList.contains('theater');
    b.title = b.ariaLabel = on ? '退出全屏' : '全屏游戏';
    b.setAttribute('aria-pressed', String(on));
  }
  const actions = {
    start,
    home,
    intel: (b) => {
      inspectedSector = Number(b.dataset.sector);
      showDialog('intel');
    },
    kit: (b) => {
      flight.refit(b.dataset.kit);
      screen.focus({ preventScroll: true });
    },
    resume: togglePause,
    pause: togglePause,
    fullscreen,
    pulse: () => flight.pulse(),
    records: () => showDialog('records'),
    guide: () => showDialog('guide'),
    settings: () => showDialog('settings'),
    close: () => closeDialog(),
    leave: () => showDialog('leave'),
    abandon: () => {
      closeDialog(false);
      flight.finish(false, '已主动返航', true);
    },
    deck: () => {
      if (dialog.open) closeDialog();
      $('deck').scrollIntoView({ block: 'start' });
      if (flight.mode === 'playing') screen.focus({ preventScroll: true });
    },
    sound: () => {
      audioReady();
      prefs.muted = !prefs.muted;
      save(prefKey, prefs);
      syncAudio();
    },
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-action]');
    if (b) {
      actions[b.dataset.action]?.(b);
      return;
    }
    if (e.target === dialog) closeDialog();
  });
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    closeDialog();
  });
  dialog.addEventListener('input', (e) => {
    const input = e.target,
      key = input.dataset.pref;
    if (!key) return;
    audioReady();
    prefs[key] =
      input.type === 'checkbox'
        ? input.checked
        : input.type === 'text'
          ? input.value.slice(0, 12)
          : Number(input.value);
    if (input.type === 'range') input.nextElementSibling.textContent = input.value + '%';
    save(prefKey, prefs);
    syncAudio();
    if (key === 'effects') tone(480, 520, 0.07, 0.08, 'triangle');
  });
  document.addEventListener('fullscreenchange', updateFull);
  const keys = [
    'ArrowUp',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
    'KeyW',
    'KeyA',
    'KeyS',
    'KeyD',
    'KeyZ',
    'Space',
  ];
  document.addEventListener('keydown', (e) => {
    if (dialog.open || e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (e.repeat) return;
      if (flight.mode === 'playing' || flight.mode === 'paused') {
        e.preventDefault();
        togglePause();
      } else if (terminal.classList.contains('theater')) {
        terminal.classList.remove('theater');
        updateFull();
      }
      return;
    }
    if (flight.mode === 'playing') {
      if (keys.includes(e.code)) {
        e.preventDefault();
        flight.keys.add(e.code);
        return;
      }
      if (['KeyX', 'ShiftLeft', 'ShiftRight'].includes(e.code)) {
        e.preventDefault();
        if (!e.repeat) flight.pulse();
        return;
      }
    }
    if (
      e.code === 'Enter' &&
      flight.mode === 'idle' &&
      !e.repeat &&
      !e.target.closest('button,a,input,summary')
    ) {
      e.preventDefault();
      start();
    }
  });
  document.addEventListener('keyup', (e) => flight.keys.delete(e.code));
  function movePointer(e, initial = false) {
    if (flight.mode !== 'playing') return;
    const r = surface.getBoundingClientRect(),
      x = ((e.clientX - r.left) / r.width) * flight.w,
      y = ((e.clientY - r.top) / r.height) * flight.h;
    if (e.pointerType === 'touch') {
      if (initial) {
        flight.pointer = { x: flight.player.x, y: flight.player.y, lastX: x, lastY: y };
      } else if (flight.pointer) {
        const p = flight.pointer;
        p.x = clamp(p.x + x - p.lastX, 12, flight.w - 12);
        p.y = clamp(p.y + y - p.lastY, 15, flight.h - 14);
        p.lastX = x;
        p.lastY = y;
      }
    } else flight.pointer = { x, y };
  }
  surface.addEventListener('contextmenu', (event) => {
    if (flight.mode !== 'playing') return;
    event.preventDefault();
    if (event.pointerType !== 'touch') flight.pulse();
  });
  surface.addEventListener('pointerdown', (e) => {
    if (flight.mode !== 'playing' || pointerId !== null || e.button !== 0) return;
    e.preventDefault();
    screen.focus({ preventScroll: true });
    pointerId = e.pointerId;
    surface.setPointerCapture(e.pointerId);
    movePointer(e, true);
  });
  surface.addEventListener('pointermove', (e) => {
    if (e.pointerId === pointerId) movePointer(e);
  });
  function release(e) {
    if (e.pointerId === pointerId) {
      pointerId = null;
      flight.pointer = null;
    }
  }
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((event) =>
    surface.addEventListener(event, release),
  );
  function autoPause() {
    if (flight.mode === 'playing') flight.pause();
    if (dialog.open) returnToPlay = false;
  }
  window.addEventListener('blur', autoPause);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) autoPause();
  });
  window.addEventListener('storage', (e) => {
    if (e.key === recordKey) {
      rows = rank(validRows(read(recordKey, [])));
      $('best-score').textContent = padded(rows[0]?.score || 0);
      if (dialogName === 'records') $('dialog-content').innerHTML = recordsHTML();
    }
  });
  $('best-score').textContent = padded(rows[0]?.score || 0);
  mode('idle');
})();
