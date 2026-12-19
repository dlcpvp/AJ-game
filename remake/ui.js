"use strict";

(() => {
  const { stages, modes, difficulties, defaults, clamp, formatScore, formatTime, Flight, Renderer, AudioDeck } = Transocks;
  const $ = id => document.getElementById(id);
  const icon = name => '<svg aria-hidden="true"><use href="#i-' + name + '"/></svg>';
  const keys = new Set();
  const movementKeys = new Set(["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","KeyW","KeyA","KeyS","KeyD","KeyZ","Space","ShiftLeft","ShiftRight","KeyX"]);
  const touchDisplay = matchMedia("(pointer: coarse)");
  const prefsKey = "transocks.settings.v1";
  const recordsKey = "transocks.records.v1";
  let storageAvailable = true;

  function read(key, fallback) {
    let raw;
    try {
      raw = localStorage.getItem(key);
    } catch {
      storageAvailable = false;
      return fallback;
    }
    try {
      return JSON.parse(raw) ?? fallback;
    } catch {
      return fallback;
    }
  }

  function save(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      storageAvailable = false;
    }
  }

  function loadSettings() {
    const saved = read(prefsKey, {});
    const settings = { ...defaults };
    if (Object.hasOwn(modes, saved.mode)) settings.mode = saved.mode;
    if (Object.hasOwn(difficulties, saved.difficulty)) settings.difficulty = saved.difficulty;
    for (const key of ["music", "effects"]) {
      if (Number.isFinite(saved[key])) settings[key] = clamp(Math.round(saved[key]), 0, 100);
    }
    for (const key of ["mute", "shake", "autoFire"]) {
      if (typeof saved[key] === "boolean") settings[key] = saved[key];
    }
    return settings;
  }

  function loadRecords() {
    const saved = read(recordsKey, []);
    if (!Array.isArray(saved)) return [];
    return saved.filter(entry => entry &&
      Object.hasOwn(modes, entry.mode) && Object.hasOwn(difficulties, entry.difficulty) &&
      Number.isFinite(entry.score) && entry.score >= 0 && Number.isFinite(entry.time) && entry.time >= 0 &&
      Number.isFinite(entry.date) && !Number.isNaN(new Date(entry.date).getTime()) &&
      ["S","A","B","C","D"].includes(entry.grade) && ["clear","lost"].includes(entry.outcome));
  }

  const settings = loadSettings();
  let records = loadRecords();
  let recordMode = settings.mode;
  let recordDifficulty = settings.difficulty;
  const deck = $("deck");
  const flightView = $("flight");
  const canvas = $("gameCanvas");
  const dialog = $("overlay");
  const dialogContent = $("dialogContent");
  const audio = new AudioDeck(settings);
  let renderer;
  let flight = null;
  let state = "deck";
  let modal = null;
  let modalReturn = null;
  let pulseRequested = false;
  let pointer = null;
  let touchActive = false;
  let padButtons = [];
  let padIndex = null;
  let resultIsRecord = false;
  let lastFrame = 0;
  let elapsed = 0;
  let hudElapsed = 0;
  let lastCallout;
  let lastSector = -1;
  const delta = 1 / 120;

  function setText(id, value) {
    const element = $(id);
    if (element.textContent !== String(value)) element.textContent = value;
  }

  function setBar(fillId, value, meterId) {
    const transform = "scaleX(" + clamp(value, 0, 1).toFixed(3) + ")";
    const fill = $(fillId);
    if (fill.style.transform !== transform) fill.style.transform = transform;
    if (meterId) {
      const meter = $(meterId);
      const percent = String(Math.floor(value * 100 + 1e-8));
      if (meter.getAttribute("aria-valuenow") !== percent) meter.setAttribute("aria-valuenow", percent);
    }
  }

  function ranked(mode, difficulty) {
    return records.filter(item => item.mode === mode && item.difficulty === difficulty)
      .sort((a, b) => b.score - a.score || b.date - a.date);
  }

  function remember(result) {
    resultIsRecord = result.score > (ranked(result.mode, result.difficulty)[0]?.score ?? 0);
    records.push({ ...result, date: Date.now() });
    records = Object.keys(modes).flatMap(mode =>
      Object.keys(difficulties).flatMap(difficulty => ranked(mode, difficulty).slice(0, 10)));
    save(recordsKey, records);
  }

  function syncDeck() {
    for (const card of document.querySelectorAll("[data-mode]")) {
      const active = card.dataset.mode === settings.mode;
      card.classList.toggle("selected", active);
      card.setAttribute("aria-pressed", active);
    }
    setText("heroSummary", modes[settings.mode].summary);
    setText("deckBest", formatScore(ranked(settings.mode, settings.difficulty)[0]?.score || 0));
    const best = $("deckBest").parentElement;
    best.title = modes[settings.mode].label + " / " + difficulties[settings.difficulty].label;
    $("launchButton").title = "难度 · " + difficulties[settings.difficulty].label;
  }

  function syncSound() {
    audio.apply(settings);
    const button = $("audioButton");
    button.innerHTML = icon(settings.mute ? "mute" : "volume");
    button.setAttribute("aria-pressed", settings.mute);
    button.title = settings.mute ? "取消静音" : "静音";
    button.setAttribute("aria-label", button.title);
  }

  function clearInput() {
    keys.clear();
    pulseRequested = false;
    if (pointer && canvas.hasPointerCapture(pointer.id)) canvas.releasePointerCapture(pointer.id);
    pointer = null;
  }

  function start() {
    if (modal && !["result", "pause", "guide"].includes(modal)) return;
    dismissDialog();
    clearInput();
    audio.unlock();
    audio.start(settings.mode, true);
    flight = new Flight({
      mode: settings.mode, difficulty: settings.difficulty,
      width: innerWidth < 700 ? 540 : 960, height: innerWidth < 700 ? 690 : 620,
      onSound: sound => audio.effect(sound)
    });
    state = "flying";
    deck.hidden = true;
    flightView.hidden = false;
    document.body.classList.add("in-flight");
    $("deckButton").removeAttribute("aria-current");
    $("deckButton").classList.remove("active");
    const ratio = flight.width / flight.height;
    flightView.style.setProperty("--arena-ratio", ratio);
    if (!renderer) renderer = new Renderer(canvas);
    elapsed = 0;
    lastFrame = performance.now();
    lastSector = -1;
    lastCallout = undefined;
    resultIsRecord = false;
    const classic = flight.mode === "arcade";
    $("routeList").hidden = classic;
    $("timeMeter").hidden = !classic;
    $("routeList").replaceChildren(...(classic ? [] : stages.map(stage => {
      const item = document.createElement("li");
      item.textContent = stage.name;
      item.dataset.art = stage.art;
      return item;
    })));
    setText("progressLabel", classic ? "剩余时间" : "航线进度");
    setText("flightMode", modes[flight.mode].label + " / " + difficulties[flight.difficulty].label);
    updateHud();
    renderer.fit();
    renderer.render(flight, settings.shake);
    scrollTo(0, 0);
    $("pauseButton").focus({ preventScroll: true });
  }

  function goHome() {
    dismissDialog();
    clearInput();
    audio.stop();
    flight = null;
    state = "deck";
    deck.hidden = false;
    flightView.hidden = true;
    document.body.classList.remove("in-flight");
    $("deckButton").setAttribute("aria-current", "page");
    $("deckButton").classList.add("active");
    syncDeck();
    $("launchButton").focus({ preventScroll: true });
    scrollTo(0, 0);
  }

  function holdFlight() {
    if (state !== "flying") return;
    state = "paused";
    clearInput();
    audio.stop();
  }

  function pause() {
    if (state !== "flying") return;
    holdFlight();
    showDialog("pause");
  }

  function resume() {
    if (state !== "paused") return;
    dismissDialog();
    clearInput();
    audio.unlock();
    audio.start(flight.mode);
    state = "flying";
    elapsed = 0;
    lastFrame = performance.now();
    $("pauseButton").focus({ preventScroll: true });
  }

  function finish() {
    state = "result";
    clearInput();
    audio.stop();
    remember(flight.result);
    showDialog("result");
  }

  function updateHud() {
    const { player, boss, callout, sector, mode } = flight;
    const classic = mode === "arcade";
    if (sector !== lastSector) {
      const stage = classic ? null : flight.stage;
      flightView.style.setProperty("--sector", stage ? stage.color : "#ff9b73");
      setText("flightName", stage ? stage.name : "经典限时");
      if (!classic) {
        setText("progressHud", "0" + (sector + 1) + " / 03");
        Array.from($("routeList").children).forEach((element, index) => {
          element.classList.toggle("current", index === sector);
          element.classList.toggle("cleared", index < sector);
          if (index === sector) element.setAttribute("aria-current", "step");
          else element.removeAttribute("aria-current");
        });
      }
      lastSector = sector;
    }
    if (classic) {
      const remaining = Math.max(0, 120 - flight.total);
      setText("progressHud", formatTime(Math.ceil(remaining - 1e-8)));
      setBar("timeFill", remaining / 120);
      $("timeMeter").classList.toggle("critical", remaining <= 15);
      setText("encounterLabel", "敌袭强度");
      setText("encounterValue", (sector + 1) + " / 5");
      setBar("encounterFill", (sector + 1) / 5);
      setText("briefingHud", sector >= 3 ? "最后一段火力最密集。护盾吃紧时，用脉冲清场。" : "每 24 秒，敌机数量和速度都会提升。");
    } else {
      const approach = Math.max(0, flight.stage.contact - flight.sectorTime);
      const isTransit = flight.phase === "transit";
      setText("encounterLabel", isTransit ? "航区肃清" : boss ? "主舰交战" : "距主舰接触");
      setText("encounterValue", isTransit ? "100%" : boss ? Math.ceil(boss.hp / boss.maxHp * 100) + "%" : formatTime(Math.ceil(approach)));
      setBar("encounterFill", isTransit ? 1 : boss ? boss.hp / boss.maxHp : 1 - approach / flight.stage.contact);
      setText("briefingHud", isTransit ? "护盾与火力已补给，准备跃迁。" : boss ? flight.stage.bossTip : flight.stage.fieldTip);
    }
    setText("scoreHud", formatScore(flight.score));
    setText("streakHud", "连击 " + flight.streak);
    setText("multiplierHud", "×" + flight.multiplier);
    setBar("comboFill", flight.combo / 3.25);
    setText("shieldHud", player.shield + "%");
    setBar("shieldFill", player.shield / 100, "shieldMeter");
    $("shieldMeter").classList.toggle("critical", player.shield <= 30);
    const charged = player.charge >= 100;
    setText("pulseHud", charged ? "READY" : Math.floor(player.charge) + "%");
    $("pulseMeter").parentElement.classList.toggle("ready", charged);
    $("touchPulse").classList.toggle("ready", charged);
    $("touchPulse").disabled = !charged;
    setBar("pulseFill", player.charge / 100, "pulseMeter");
    setText("weaponHud", ["I", "II", "III"][player.weapon - 1]);

    $("bossHud").hidden = !boss;
    if (boss) {
      setText("bossName", flight.stage.boss);
      setText("bossPhase", "阶段 0" + boss.phase);
      setBar("bossFill", boss.hp / boss.maxHp, "bossMeter");
    }
    if (lastCallout !== callout) {
      lastCallout = callout;
      $("callout").hidden = !callout;
      if (callout) {
        $("callout").dataset.kind = callout.kind;
        setText("calloutLabel", callout.label);
        setText("calloutTitle", callout.title);
        setText("calloutBody", callout.body);
      }
    }
  }

  function heading(label, title, description = "") {
    return '<div class="dialog-heading"><div class="eyebrow">' + label + '</div><h2 id="dialogTitle">' + title +
      '</h2>' + (description ? "<p>" + description + "</p>" : "") + '</div>';
  }

  function button(action, label, primary = false, symbol = "") {
    return '<button type="button" class="button ' + (primary ? 'primary' : 'secondary') +
      '" data-action="' + action + '">' + (symbol ? icon(symbol) : "") + label + '</button>';
  }

  function actions(...buttons) {
    return '<div class="dialog-actions">' + buttons.join("") + '</div>';
  }

  function guideContent() {
    const k = key => "<kbd>" + key + "</kbd>";
    const row = (label, controls) => "<div><dt>" + label + "</dt><dd>" + controls + "</dd></div>";
    return heading("飞行手册", "操作指南", "守住护盾，击落敌机，在连击计时结束前拿下下一架。") +
      '<dl class="guide-grid">' +
      row("移动", k("↑") + k("↓") + k("←") + k("→") + " / WASD") +
      row("持续射击", k("Z") + k("Space")) +
      row("精密移动 · 集中火力", k("Shift")) +
      row("满能量时清除弹幕", k("X")) +
      row("暂停 / 继续", k("Esc") + k("P")) +
      "</dl>" +
      '<p class="dialog-note">擦过敌弹能充能。拾取 <b style="color:#83f3d2">+</b> 修复护盾，<b style="color:#ffd58c">P</b> 提升火力，<b style="color:#c5a8ff">ϟ</b> 补充脉冲。</p>' +
      '<p class="dialog-note">触屏拖动机体，系统会自动射击。手柄使用方向键或左摇杆，A 射击、B 脉冲、LB 精密移动、Start 暂停。</p>' +
      actions(button("close", "返回"), ...(state === "deck" ? [button("launch", "开始出击", true, "play")] : []));
  }

  function segmented(key, options, selected, disabled = false) {
    return '<div class="segmented" role="group" aria-label="' +
      ({difficulty:"难度", recordMode:"模式", recordDifficulty:"难度"}[key]) + '">' +
      Object.entries(options).map(([value, item]) =>
        '<button type="button" data-segment="' + key + '" data-value="' + value +
        '" aria-pressed="' + (selected === value) + '"' + (disabled ? " disabled" : "") + ">" + item.label + "</button>"
      ).join("") + "</div>";
  }

  function settingsContent() {
    const range = (key, label) => '<div class="setting"><label for="setting-' + key + '">' + label +
      ' <output id="output-' + key + '">' + settings[key] + '%</output></label><input type="range" id="setting-' +
      key + '" data-setting="' + key + '" min="0" max="100" value="' + settings[key] + '"></div>';
    const check = (key, label, detail) => '<div class="setting"><label for="setting-' + key + '">' + label +
      '<small>' + detail + '</small></label><input type="checkbox" id="setting-' + key + '" data-setting="' +
      key + '"' + (settings[key] ? " checked" : "") + '></div>';
    return heading("控制台", "设置") + '<div class="settings-list">' +
      '<div class="setting"><div><strong>任务难度</strong><small>' +
      (state === "paused" ? "结束当前任务后可更改难度。" : "训练模式降低敌方伤害和射击频率。") + '</small></div>' +
      segmented("difficulty", difficulties, settings.difficulty, state === "paused") + '</div>' +
      range("music", "音乐音量") + range("effects", "音效音量") +
      check("shake", "震动与受击闪光", "关闭后保留弹幕和预警提示。") +
      check("autoFire", "自动射击", "为键盘与手柄开启持续射击。") + "</div>" +
      actions(button("close", "完成", true));
  }

  function recordsContent() {
    const entries = ranked(recordMode, recordDifficulty);
    const dateFormat = new Intl.DateTimeFormat("zh-CN", { month: "2-digit", day: "2-digit" });
    const scores = entries.length ?
      '<table class="records-table"><thead><tr><th>名次</th><th>得分</th><th>评级</th><th>用时</th><th>日期</th></tr></thead><tbody>' +
      entries.map((item, index) => "<tr><td>" + String(index + 1).padStart(2, "0") +
        "</td><td>" + formatScore(item.score) + "</td><td>" + item.grade +
        "</td><td>" + formatTime(item.time) + "</td><td>" + dateFormat.format(item.date) + "</td></tr>").join("") +
      "</tbody></table>" :
      '<div class="records-empty">这个模式还没有飞行记录。</div>';
    return heading("档案库", "飞行记录", storageAvailable ? "此浏览器保存每种模式和难度的前十次成绩。" : "此浏览器无法持久保存记录。") +
      '<div class="record-filters">' + segmented("recordMode", modes, recordMode) +
      segmented("recordDifficulty", difficulties, recordDifficulty) + "</div>" + scores +
      actions(button("close", "返回"));
  }

  function resultContent() {
    const result = flight.result;
    const cleared = result.outcome === "clear";
    const title = cleared ? (result.mode === "arcade" ? "挑战完成" : "航线已打通") : "机体失联";
    const item = (name, value) => "<div><dt>" + name + "</dt><dd>" + value + "</dd></div>";
    return heading(resultIsRecord ? "刷新本地最高分" : "任务结算", title,
      modes[result.mode].label + " / " + difficulties[result.difficulty].label) +
      '<div class="result-main"><div><span>最终得分</span><strong>' + formatScore(result.score) +
      '</strong></div><strong class="result-grade" aria-label="评级 ' + result.grade + '" data-grade="' + result.grade +
      '">' + result.grade + "</strong></div>" +
      '<dl class="result-details">' + item("击落敌机", result.kills) + item("最高连击", result.streak) +
      item("有效用时", formatTime(result.time)) + item("擦弹次数", result.grazes) + item("剩余护盾", result.shield + "%") +
      (result.mode === "campaign" ? item("抵达航区", "0" + result.sector + " / 03") : item("倒计时剩余", formatTime(Math.max(0, Math.ceil(120 - result.time))))) + "</dl>" +
      actions(button("launch", "再飞一次", true, "play"), button("home", "返回甲板"));
  }

  function showDialog(kind, returnTo = null, restoreSegment = null) {
    modal = kind;
    modalReturn = returnTo;
    const content = {
      guide: guideContent,
      records: recordsContent,
      settings: settingsContent,
      result: resultContent,
      credits: () => heading("关于游戏", "制作名单") +
        '<ul class="credit-list"><li><strong>2021 原作</strong> Jason Xiao、Alex Li</li>' +
        '<li><strong>经典限时</strong> 沿用原工程的机体、敌机、背景和配乐。</li>' +
        '<li><strong>重制版</strong> 重做飞行甲板、战役关卡、战斗与音频系统。</li></ul>' +
        actions(button("close", "返回")),
      pause: () => heading("飞行控制", "任务暂停") + actions(
        button("resume", "继续飞行", true, "play"), button("settings", "设置", false, "settings"),
        button("guide", "操作指南", false, "keys"), button("abort", "结束任务")),
      abort: () => heading("飞行控制", "结束本次飞行？", "本次任务的成绩将不会写入飞行记录。") +
        actions(button("resume", "继续飞行", true, "play"), button("home", "结束并返回")),
      fullscreen: () => heading("显示设置", "当前窗口无法全屏", "可在浏览器菜单中切换全屏。") +
        actions(button("close", "返回"))
    };
    dialogContent.innerHTML = content[kind]();
    $("closeDialog").hidden = kind === "result";
    if (!dialog.open) dialog.showModal();
    const focus = restoreSegment ? dialogContent.querySelector('[data-segment="' + restoreSegment + '"][aria-pressed="true"]') : null;
    (focus || dialogContent.querySelector(".primary, .dialog-actions button") || $("closeDialog")).focus();
  }

  function dismissDialog() {
    modal = null;
    modalReturn = null;
    if (dialog.open) dialog.close();
  }

  function closeModal() {
    if (modal === "result") return;
    if (modal === "pause") {
      resume();
    } else if (modalReturn) {
      showDialog(modalReturn);
    } else {
      dismissDialog();
    }
  }

  function auxiliary(kind) {
    if (state === "flying") holdFlight();
    if (kind === "records") {
      recordMode = flight?.mode || settings.mode;
      recordDifficulty = flight?.difficulty || settings.difficulty;
    }
    showDialog(kind, state === "paused" ? "pause" : null);
  }

  function homeRequest() {
    if (state === "flying") {
      holdFlight();
      showDialog("abort", "pause");
    } else {
      goHome();
    }
  }

  dialog.addEventListener("cancel", event => {
    event.preventDefault();
    closeModal();
  });

  dialog.addEventListener("click", event => {
    const action = event.target.closest("button")?.dataset;
    if (!action) return;
    const handlers = {
      close: closeModal, launch: start, resume, home: goHome,
      abort: () => showDialog("abort", "pause"), settings: () => auxiliary("settings"),
      guide: () => auxiliary("guide")
    };
    if (action.action) handlers[action.action]();
    if (action.segment === "difficulty") {
      settings.difficulty = action.value;
      save(prefsKey, settings);
      syncDeck();
      showDialog("settings", modalReturn, action.segment);
    }
    if (action.segment === "recordMode" || action.segment === "recordDifficulty") {
      if (action.segment === "recordMode") recordMode = action.value;
      else recordDifficulty = action.value;
      showDialog("records", modalReturn, action.segment);
    }
  });

  dialog.addEventListener("input", event => {
    const control = event.target;
    const key = control.dataset.setting;
    if (!key) return;
    settings[key] = control.type === "checkbox" ? control.checked : Number(control.value);
    if (control.type === "range") setText("output-" + key, settings[key] + "%");
    save(prefsKey, settings);
    syncSound();
  });

  $("closeDialog").addEventListener("click", closeModal);
  $("launchButton").addEventListener("click", start);
  $("guideButton").addEventListener("click", () => auxiliary("guide"));
  $("recordsButton").addEventListener("click", () => auxiliary("records"));
  $("creditsButton").addEventListener("click", () => auxiliary("credits"));
  $("settingsButton").addEventListener("click", () => auxiliary("settings"));
  $("deckButton").addEventListener("click", homeRequest);
  $("homeButton").addEventListener("click", homeRequest);
  $("pauseButton").addEventListener("click", pause);
  $("touchPulse").addEventListener("click", () => { pulseRequested = true; });
  $("audioButton").addEventListener("click", () => {
    audio.unlock();
    settings.mute = !settings.mute;
    save(prefsKey, settings);
    syncSound();
  });
  $("fullButton").addEventListener("click", async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      auxiliary("fullscreen");
    }
  });
  document.addEventListener("fullscreenchange", () => {
    const button = $("fullButton");
    button.title = document.fullscreenElement ? "退出全屏" : "全屏";
    button.setAttribute("aria-label", button.title);
    button.setAttribute("aria-pressed", !!document.fullscreenElement);
  });

  for (const card of document.querySelectorAll("[data-mode]")) {
    card.addEventListener("click", () => {
      settings.mode = card.dataset.mode;
      save(prefsKey, settings);
      syncDeck();
    });
  }

  window.addEventListener("keydown", event => {
    const { code, repeat, target } = event;
    if (modal) {
      if (!repeat && code === "KeyP" && modal === "pause") resume();
      return;
    }
    if (state === "flying" && (code === "Escape" || code === "KeyP")) {
      event.preventDefault();
      if (!repeat) pause();
    } else if (state === "flying" && movementKeys.has(code)) {
      event.preventDefault();
      keys.add(code);
      if (code === "KeyX" && !repeat) pulseRequested = true;
    } else if (state === "deck" && code === "Enter" && !repeat && (target === document.body || target.dataset.mode)) {
      event.preventDefault();
      start();
    }
  });

  window.addEventListener("keyup", event => keys.delete(event.code));
  window.addEventListener("blur", () => {
    clearInput();
    if (state === "flying") pause();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && state === "flying") pause();
  });

  canvas.addEventListener("pointerdown", event => {
    if (state !== "flying" || pointer || event.button !== 0) return;
    event.preventDefault();
    if (event.pointerType === "touch") {
      touchActive = true;
      document.body.classList.add("touch-active");
    }
    canvas.setPointerCapture(event.pointerId);
    pointer = {
      id: event.pointerId, screenX: event.clientX, screenY: event.clientY,
      x: flight.player.x, y: flight.player.y
    };
  });
  canvas.addEventListener("pointermove", event => {
    if (event.pointerId !== pointer?.id) return;
    const rect = canvas.getBoundingClientRect();
    pointer.x = clamp(pointer.x + (event.clientX - pointer.screenX) * flight.width / rect.width, 22, flight.width - 22);
    pointer.y = clamp(pointer.y + (event.clientY - pointer.screenY) * flight.height / rect.height, 28, flight.height - 23);
    pointer.screenX = event.clientX;
    pointer.screenY = event.clientY;
  });
  function releasePointer(event) {
    if (event.pointerId === pointer?.id) pointer = null;
  }
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) {
    canvas.addEventListener(event, releasePointer);
  }

  function pollGamepad() {
    let pad;
    try {
      pad = Array.from(navigator.getGamepads?.() || []).find(item => item?.connected && item.mapping === "standard");
    } catch {
      return null;
    }
    if (!pad) {
      padIndex = null;
      padButtons = [];
      return null;
    }
    if (pad.index !== padIndex) {
      padIndex = pad.index;
      padButtons = [];
    }
    const current = pad.buttons.map(button => button.pressed);
    const pressed = index => current[index] && !padButtons[index];
    if (state === "flying") {
      if (pressed(9)) pause();
      else if (pressed(1)) pulseRequested = true;
    } else if (modal === "pause" && (pressed(9) || pressed(0))) {
      resume();
    } else if (!modal && state === "deck" && pressed(0)) {
      start();
    } else if (modal === "result" && pressed(0)) {
      start();
    } else if (modal && pressed(1)) {
      if (modal === "result") goHome();
      else closeModal();
    }
    padButtons = current;
    return pad;
  }

  function getInput(pad) {
    const held = (...codes) => codes.some(code => keys.has(code));
    const pressed = index => pad?.buttons[index]?.pressed ?? false;
    const axis = index => Math.abs(pad?.axes[index] || 0) > .19 ? pad.axes[index] : 0;
    const x = Number(held("ArrowRight","KeyD") || pressed(15)) - Number(held("ArrowLeft","KeyA") || pressed(14)) + axis(0);
    const y = Number(held("ArrowDown","KeyS") || pressed(13)) - Number(held("ArrowUp","KeyW") || pressed(12)) + axis(1);
    const length = Math.max(1, Math.hypot(x, y));
    return {
      x: x / length, y: y / length, target: pointer,
      fire: settings.autoFire || touchActive || touchDisplay.matches || !!pointer || held("KeyZ","Space") || pressed(0) || pressed(7),
      focus: held("ShiftLeft","ShiftRight") || pressed(4), pulse: pulseRequested
    };
  }

  function frame(time) {
    const dt = Math.min(.075, Math.max(0, (time - lastFrame) / 1000));
    lastFrame = time;
    const pad = pollGamepad();
    if (state === "flying") {
      elapsed += dt;
      const input = getInput(pad);
      while (elapsed >= delta) {
        flight.step(delta, input);
        elapsed -= delta;
        input.pulse = false;
        pulseRequested = false;
        if (flight.result) break;
      }
      audio.update(flight.sector, flight.phase === "boss");
      renderer.fit();
      renderer.render(flight, settings.shake);
      hudElapsed += dt;
      if (hudElapsed > .035 || flight.result) {
        updateHud();
        hudElapsed = 0;
      }
      if (flight.result) finish();
    }
    requestAnimationFrame(frame);
  }

  window.addEventListener("resize", () => {
    if (flight && state !== "flying") {
      renderer.fit();
      renderer.render(flight, settings.shake);
    }
  });

  syncDeck();
  syncSound();
  requestAnimationFrame(frame);
})();
