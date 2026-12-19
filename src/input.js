/* TRANSOCKS 重制版 —— 输入：键盘 / 手柄 / 触屏
 * 原版的 controller.py 写了手柄封装但没接进游戏，这里把它补完。
 */
(function () {
  'use strict';
  const TS = window.TS, U = TS.U;
  const MAP = {
    left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'],
    fire: ['KeyZ', 'KeyJ'], dash: ['KeyX', 'KeyK', 'Space'], burst: ['KeyC', 'KeyL'], focus: ['ShiftLeft', 'ShiftRight'],
    pause: ['Escape', 'KeyP'],
  };
  const I = (TS.Input = {
    down: {}, hit: {}, mx: 0, my: 0, fire: false, focus: false,
    dash: false, burst: false, pause: false, any: false,
    nav: { up: false, down: false, left: false, right: false, ok: false, back: false },
    device: 'kb', padPrev: {}, padAxisPrev: { x: 0, y: 0 }, tdx: 0, tdy: 0, touch: null, isTouch: false,
    touchDash: false, touchBurst: false, navRepeat: 0,
    init() {
      window.addEventListener('keydown', (e) => {
        const typing = e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA');
        if (typing) { if (e.code === 'Escape') e.target.blur(); return; }
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code)) e.preventDefault();
        if (e.repeat) {
          // 菜单里长按方向键可以连续移动
          if (e.code === 'ArrowUp' || e.code === 'KeyW') this.nav.up = true;
          if (e.code === 'ArrowDown' || e.code === 'KeyS') this.nav.down = true;
          if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.nav.left = true;
          if (e.code === 'ArrowRight' || e.code === 'KeyD') this.nav.right = true;
          return;
        }
        this.down[e.code] = true; this.hit[e.code] = true; this.any = true; this.device = 'kb';
        if (TS.Audio) TS.Audio.gesture();
      });
      window.addEventListener('keyup', (e) => { this.down[e.code] = false; });
      window.addEventListener('blur', () => { this.down = {}; if (TS.onBlur) TS.onBlur(); });
      document.addEventListener('visibilitychange', () => { if (document.hidden) { this.down = {}; if (TS.onBlur) TS.onBlur(); } });
      window.addEventListener('gamepadconnected', (e) => { if (TS.UI && TS.UI.toast) TS.UI.toast('手柄已连接', e.gamepad.id.slice(0, 28)); });
      window.addEventListener('pointerdown', (e) => { this.any = true; if (TS.Audio) TS.Audio.gesture(); if (e.pointerType === 'touch') { this.isTouch = true; this.device = 'touch'; document.body.classList.add('touch'); } }, true);
    },
    // 触屏：在画面上拖动 = 角色 1:1 跟手移动
    bindTouch(el, scaleFn) {
      el.addEventListener('pointerdown', (e) => {
        if (e.pointerType !== 'touch' || this.touch) return;
        this.touch = { id: e.pointerId, x: e.clientX, y: e.clientY };
      });
      window.addEventListener('pointermove', (e) => {
        const t = this.touch;
        if (!t || e.pointerId !== t.id) return;
        const s = scaleFn();
        this.tdx += ((e.clientX - t.x) / s) * 1.25; this.tdy += ((e.clientY - t.y) / s) * 1.25;
        t.x = e.clientX; t.y = e.clientY;
      });
      const end = (e) => { if (this.touch && e.pointerId === this.touch.id) this.touch = null; };
      window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
    },
    k(action) { const m = MAP[action]; for (let i = 0; i < m.length; i++) if (this.down[m[i]]) return true; return false; },
    h(action) { const m = MAP[action]; for (let i = 0; i < m.length; i++) if (this.hit[m[i]]) return true; return false; },
    update(dt) {
      let x = (this.k('right') ? 1 : 0) - (this.k('left') ? 1 : 0), y = (this.k('down') ? 1 : 0) - (this.k('up') ? 1 : 0);
      let fire = this.k('fire'), focus = this.k('focus');
      let dash = this.h('dash'), burst = this.h('burst'), pause = this.h('pause');
      const nav = this.nav;
      nav.up = nav.up || this.hit.ArrowUp || this.hit.KeyW; nav.down = nav.down || this.hit.ArrowDown || this.hit.KeyS;
      nav.left = nav.left || this.hit.ArrowLeft || this.hit.KeyA; nav.right = nav.right || this.hit.ArrowRight || this.hit.KeyD;
      nav.ok = this.hit.Enter || this.hit.Space || this.hit.KeyZ || this.hit.KeyJ || this.hit.NumpadEnter;
      nav.back = this.hit.Escape || this.hit.Backspace;

      // 手柄
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      let gp = null;
      for (let i = 0; i < pads.length; i++) if (pads[i] && pads[i].connected) { gp = pads[i]; break; }
      if (gp) {
        const b = (i) => !!(gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.5));
        const prev = this.padPrev, edge = (i) => b(i) && !prev[i];
        let ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
        const mag = Math.hypot(ax, ay);
        if (mag < 0.22) { ax = 0; ay = 0; } else { const k = Math.min(1, (mag - 0.22) / 0.68) / mag; ax *= k; ay *= k; }
        if (b(14)) ax = -1; if (b(15)) ax = 1; if (b(12)) ay = -1; if (b(13)) ay = 1;
        if (ax || ay || b(0) || b(1) || b(2) || b(3) || b(9)) this.device = 'pad';
        if (ax || ay) { x = ax; y = ay; }
        fire = fire || b(0) || b(7);
        focus = focus || b(4) || b(6);
        dash = dash || edge(1) || edge(2) || edge(5);
        burst = burst || edge(3);
        pause = pause || edge(9);
        // 菜单导航（摇杆带节流）
        const px = ax > 0.55 ? 1 : ax < -0.55 ? -1 : 0, py = ay > 0.55 ? 1 : ay < -0.55 ? -1 : 0, pp = this.padAxisPrev;
        this.navRepeat -= dt;
        const moved = px !== pp.x || py !== pp.y;
        if (moved || ((px || py) && this.navRepeat <= 0)) {
          if (py < 0) nav.up = true; if (py > 0) nav.down = true; if (px < 0) nav.left = true; if (px > 0) nav.right = true;
          this.navRepeat = moved ? 0.4 : 0.14;
        }
        pp.x = px; pp.y = py;
        if (edge(0)) { nav.ok = true; this.any = true; TS.Audio.gesture(); }
        if (edge(1)) nav.back = true;
        if (edge(9)) this.any = true;
        for (let i = 0; i < 16; i++) prev[i] = b(i);
      }
      const m = Math.hypot(x, y);
      if (m > 1) { x /= m; y /= m; }
      this.mx = x; this.my = y; this.fire = fire; this.focus = focus;
      this.dash = dash || this.touchDash; this.burst = burst || this.touchBurst; this.pause = pause;
      this.touchDash = this.touchBurst = false;
    },
    endFrame() {
      this.hit = {}; this.any = false; this.tdx = 0; this.tdy = 0;
      const n = this.nav; n.up = n.down = n.left = n.right = n.ok = n.back = false;
    },
    rumble(ms, strong) {
      try {
        const pads = navigator.getGamepads ? navigator.getGamepads() : [];
        for (const gp of pads) if (gp && gp.vibrationActuator && this.device === 'pad') gp.vibrationActuator.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: strong * 0.6 });
      } catch (e) {}
    },
  });
})();
