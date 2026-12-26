// Plug-and-Play Gamepad API Support — Twin-Stick Roguelite & Menu Navigation (Milestone 5B / v1.0.0).
// Scans slots 0..3 seamlessly via navigator.getGamepads().
// Auto-switches activeInputMode between 'kbm' and 'gamepad' based on last active input.
// Headless-safe for Node.js unit testing (handles missing navigator, null, or empty arrays).

export const LEFT_DEADZONE = 0.22;
export const RIGHT_DEADZONE = 0.25;
const TRIGGER_THRESHOLD = 0.45;
const MENU_AXIS_THRESHOLD = 0.52;

// Standard Gamepad Mapping (W3C)
export const GP_BTN = {
  A: 0,
  B: 1,
  X: 2,
  Y: 3,
  LB: 4,
  RB: 5,
  LT: 6,
  RT: 7,
  SELECT: 8,
  START: 9,
  L3: 10,
  R3: 11,
  DPAD_UP: 12,
  DPAD_DOWN: 13,
  DPAD_LEFT: 14,
  DPAD_RIGHT: 15,
};

function applyRadialDeadzone(rawX, rawY, deadzone) {
  const x = Number.isFinite(rawX) ? rawX : 0;
  const y = Number.isFinite(rawY) ? rawY : 0;
  const mag = Math.hypot(x, y);
  if (mag <= deadzone) {
    return { x: 0, y: 0, mag: 0 };
  }
  const norm = Math.min(1, (mag - deadzone) / (1 - deadzone));
  return {
    x: (x / mag) * norm,
    y: (y / mag) * norm,
    mag: norm,
  };
}

function readBtn(pad, idx) {
  if (!pad || !pad.buttons || idx < 0 || idx >= pad.buttons.length) {
    return { pressed: false, value: 0 };
  }
  const b = pad.buttons[idx];
  if (!b) return { pressed: false, value: 0 };
  if (typeof b === 'number') {
    return { pressed: b > TRIGGER_THRESHOLD, value: b };
  }
  const val = Number.isFinite(b.value) ? b.value : (b.pressed ? 1 : 0);
  return {
    pressed: Boolean(b.pressed) || val > TRIGGER_THRESHOLD,
    value: val,
  };
}

function emptyState() {
  return {
    connected: false,
    padIndex: -1,
    moveX: 0,
    moveY: 0,
    aimX: 0,
    aimY: 0,
    aimActive: false,
    fireHeld: false,
    dashPressed: false,
    activePressed: false,
    interactPressed: false,
    pausePressed: false,
    selectPressed: false,
    confirmPressed: false,
    backPressed: false,
    rerollPressed: false,
    banPressed: false,
    anyButtonPressed: false,
    navUpPressed: false,
    navDownPressed: false,
    navLeftPressed: false,
    navRightPressed: false,
    navLeftHeld: false,
    navRightHeld: false,
    navUpHeld: false,
    navDownHeld: false,
    hasActivity: false,
  };
}

// Pure sampling helper — directly testable in Node.js with mock gamepad arrays!
export function sampleGamepadSnapshot(rawPads, prevButtons = null) {
  const out = emptyState();
  const prev = prevButtons || {
    a: false, b: false, x: false, y: false,
    lb: false, rb: false, lt: false, rt: false,
    select: false, start: false, up: false, down: false, left: false, right: false,
    any: false,
  };

  if (!rawPads || typeof rawPads.length !== 'number') {
    return { state: out, buttons: { ...prev, any: false } };
  }

  // Pick first connected valid gamepad in slots 0..3
  let pad = null;
  let padIndex = -1;
  const maxSlots = Math.min(4, rawPads.length);
  for (let i = 0; i < maxSlots; i++) {
    const candidate = rawPads[i];
    if (candidate && candidate.connected !== false && (candidate.axes || candidate.buttons)) {
      pad = candidate;
      padIndex = i;
      break;
    }
  }

  if (!pad) {
    return {
      state: out,
      buttons: {
        a: false, b: false, x: false, y: false,
        lb: false, rb: false, lt: false, rt: false,
        select: false, start: false, up: false, down: false, left: false, right: false,
        any: false,
      },
    };
  }

  out.connected = true;
  out.padIndex = padIndex;

  const axes = pad.axes || [];
  const ls = applyRadialDeadzone(axes[0] || 0, axes[1] || 0, LEFT_DEADZONE);
  const rs = applyRadialDeadzone(axes[2] || 0, axes[3] || 0, RIGHT_DEADZONE);

  const btnA = readBtn(pad, GP_BTN.A).pressed;
  const btnB = readBtn(pad, GP_BTN.B).pressed;
  const btnX = readBtn(pad, GP_BTN.X).pressed;
  const btnY = readBtn(pad, GP_BTN.Y).pressed;
  const btnLB = readBtn(pad, GP_BTN.LB).pressed;
  const btnRB = readBtn(pad, GP_BTN.RB).pressed;
  const btnLT = readBtn(pad, GP_BTN.LT).pressed;
  const btnRT = readBtn(pad, GP_BTN.RT).pressed;
  const btnSelect = readBtn(pad, GP_BTN.SELECT).pressed;
  const btnStart = readBtn(pad, GP_BTN.START).pressed;
  const dUp = readBtn(pad, GP_BTN.DPAD_UP).pressed;
  const dDown = readBtn(pad, GP_BTN.DPAD_DOWN).pressed;
  const dLeft = readBtn(pad, GP_BTN.DPAD_LEFT).pressed;
  const dRight = readBtn(pad, GP_BTN.DPAD_RIGHT).pressed;

  // Movement: Left Stick OR D-Pad
  let mx = ls.x;
  let my = ls.y;
  if (dLeft) mx -= 1;
  if (dRight) mx += 1;
  if (dUp) my -= 1;
  if (dDown) my += 1;
  const mMag = Math.hypot(mx, my);
  if (mMag > 1) {
    mx /= mMag;
    my /= mMag;
  }
  out.moveX = mx;
  out.moveY = my;

  // Aim: Right Stick (deadzone 0.25)
  if (rs.mag > 0) {
    out.aimX = rs.x / rs.mag;
    out.aimY = rs.y / rs.mag;
    out.aimActive = true;
  }

  // Menu direction holds combine D-Pad & Left Stick
  const navUp = dUp || (axes[1] || 0) < -MENU_AXIS_THRESHOLD;
  const navDown = dDown || (axes[1] || 0) > MENU_AXIS_THRESHOLD;
  const navLeft = dLeft || (axes[0] || 0) < -MENU_AXIS_THRESHOLD;
  const navRight = dRight || (axes[0] || 0) > MENU_AXIS_THRESHOLD;

  out.navUpHeld = navUp;
  out.navDownHeld = navDown;
  out.navLeftHeld = navLeft;
  out.navRightHeld = navRight;

  out.navUpPressed = navUp && !prev.up;
  out.navDownPressed = navDown && !prev.down;
  out.navLeftPressed = navLeft && !prev.left;
  out.navRightPressed = navRight && !prev.right;

  // Combat mappings (Twin-Stick Roguelite Standard)
  out.fireHeld = btnRT || btnA || btnRB;
  const dashNow = btnLT || btnB || btnLB;
  const dashPrev = prev.lt || prev.b || prev.lb;
  out.dashPressed = dashNow && !dashPrev;

  const activeNow = btnX || btnY;
  const activePrev = prev.x || prev.y;
  out.activePressed = activeNow && !activePrev;

  out.interactPressed = (btnA && !prev.a) || (btnX && !prev.x);
  out.selectPressed = btnSelect && !prev.select;
  out.pausePressed = btnStart && !prev.start;

  // Menu & modal buttons
  out.confirmPressed = btnA && !prev.a;
  out.backPressed = btnB && !prev.b;
  out.rerollPressed = btnY && !prev.y;
  out.banPressed = btnX && !prev.x;

  const anyNow = btnA || btnB || btnX || btnY || btnLB || btnRB || btnLT || btnRT || btnSelect || btnStart || dUp || dDown || dLeft || dRight;
  out.anyButtonPressed = anyNow && !prev.any;

  out.hasActivity = anyNow || ls.mag > 0 || rs.mag > 0;

  return {
    state: out,
    buttons: {
      a: btnA,
      b: btnB,
      x: btnX,
      y: btnY,
      lb: btnLB,
      rb: btnRB,
      lt: btnLT,
      rt: btnRT,
      select: btnSelect,
      start: btnStart,
      up: navUp,
      down: navDown,
      left: navLeft,
      right: navRight,
      any: anyNow,
    },
  };
}

class GamepadManagerImpl {
  constructor() {
    this.activeInputMode = 'kbm'; // 'kbm' | 'gamepad'
    this.connected = false;
    this.state = emptyState();
    this._prevButtons = null;
    this.lastAimAngle = -Math.PI / 2;
    this.navRepeatTimer = 0;
  }

  markKeyboardMouse() {
    this.activeInputMode = 'kbm';
  }

  poll(dt = 0) {
    let rawPads = null;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function') {
        rawPads = navigator.getGamepads();
      }
    } catch {
      rawPads = null;
    }

    const { state, buttons } = sampleGamepadSnapshot(rawPads, this._prevButtons);
    this._prevButtons = buttons;
    this.state = state;
    this.connected = state.connected;

    if (state.aimActive) {
      this.lastAimAngle = Math.atan2(state.aimY, state.aimX);
    }

    if (state.hasActivity) {
      this.activeInputMode = 'gamepad';
    }

    // Subtle stick repeat timer for scrolling Credits or adjusting Mixer sliders smoothly
    if (this.navRepeatTimer > 0) this.navRepeatTimer = Math.max(0, this.navRepeatTimer - dt);

    return this.state;
  }

  getInputMode() {
    return this.activeInputMode;
  }

  // Computes virtual aim world position around the wizard (~135 logical px, extended cleanly for Mortar!)
  getVirtualAimPoint(playerX, playerY, isMortar = false) {
    const dist = isMortar ? 210 : 135;
    return {
      x: playerX + Math.cos(this.lastAimAngle) * dist,
      y: playerY + Math.sin(this.lastAimAngle) * dist,
    };
  }
}

export const GamepadInput = new GamepadManagerImpl();
