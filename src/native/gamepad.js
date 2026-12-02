const DEADZONE = 0.35;

export function createGamepadPoller({ onPress, onRelease, onScrollAdvance, onLevelInput, isScrollOpen, isLevelOpen }) {
  const source = Symbol('gamepad');
  const pressed = new Set();
  const next = new Set();
  let connected = 0;
  let rafId = 0;

  function readPads() {
    next.clear();
    const pads = navigator.getGamepads?.();
    if (!pads) return;
    for (const pad of pads) {
      if (!pad || !pad.connected) continue;
      const btn = i => Boolean(pad.buttons[i]?.pressed);
      const ax = pad.axes[0] ?? 0;
      const ay = pad.axes[1] ?? 0;
      if (btn(12) || ay < -DEADZONE) next.add('up');
      if (btn(13) || ay > DEADZONE) next.add('down');
      if (btn(14) || ax < -DEADZONE) next.add('left');
      if (btn(15) || ax > DEADZONE) next.add('right');
      if (btn(0)) next.add('a');
      if (btn(1) || btn(2)) next.add('b');
      if (btn(9)) next.add('start');
      if (btn(8)) next.add('select');
      if (btn(4)) next.add('prevSpell');
      if (btn(5)) next.add('nextSpell');
    }
  }

  function step() {
    readPads();
    for (const name of next) {
      if (pressed.has(name)) continue;
      pressed.add(name);
      if (isScrollOpen()) {
        if (name === 'a' || name === 'b' || name === 'start') onScrollAdvance();
      } else if (isLevelOpen()) {
        onLevelInput(name);
      } else {
        onPress(name, source);
      }
    }
    for (const name of pressed) {
      if (!next.has(name)) {
        pressed.delete(name);
        onRelease(name, source);
      }
    }
  }

  function loop() {
    if (connected <= 0) {
      rafId = 0;
      return;
    }
    step();
    rafId = requestAnimationFrame(loop);
  }

  function syncConnected() {
    const pads = navigator.getGamepads?.() ?? [];
    connected = 0;
    for (const pad of pads) if (pad?.connected) connected++;
    if (connected > 0 && !rafId) {
      rafId = requestAnimationFrame(loop);
    } else if (connected === 0 && pressed.size) {
      for (const name of pressed) onRelease(name, source);
      pressed.clear();
    }
  }

  window.addEventListener('gamepadconnected', syncConnected);
  window.addEventListener('gamepaddisconnected', syncConnected);
  syncConnected();

  return {
    reset() {
      for (const name of pressed) onRelease(name, source);
      pressed.clear();
    },
  };
}
