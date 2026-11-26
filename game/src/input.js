// Ridge Runner — keyboard and mouse. Arrows or WASD fly the plane, the
// mouse steers like a stick (position relative to screen centre), Shift/Ctrl
// work the throttle, Space confirms, P pauses, M mutes, R restarts a run.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  // Mouse stick: -1..1 on each axis, 0 at screen centre. 0 means no mouse
  // steering (the pointer has never moved, or it sits at the centre).
  const mouse = { x: 0, y: 0, active: false };

  function keyName(event) {
    return event.key.length === 1 ? event.key.toLowerCase() : event.key;
  }

  window.addEventListener('keydown', (event) => {
    const key = keyName(event);
    if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
      event.preventDefault();
    }
    if (event.repeat) return;
    keys.add(key);
    if (key === ' ' || key === 'Enter') actions |= ACTION_CONFIRM;
    if (key === 'p' || key === 'Escape') actions |= ACTION_PAUSE;
    if (key === 'r') actions |= ACTION_RESTART;
    if (key === 'm') actions |= ACTION_MUTE;
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(keyName(event));
  });
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    mouse.active = true;
  });
  canvas.addEventListener('mouseleave', () => {
    mouse.active = false;
  });
  canvas.addEventListener('mousedown', () => {
    actions |= ACTION_CONFIRM;
  });

  function has(...names) {
    return names.some((name) => keys.has(name));
  }

  return {
    mouse,
    /** -1 (left) .. 1 (right) bank command, keys win over the mouse. */
    roll() {
      if (has('ArrowLeft', 'a')) return -1;
      if (has('ArrowRight', 'd')) return 1;
      if (mouse.active && Math.abs(mouse.x) > 0.08) return mouse.x;
      return 0;
    },
    /** -1 (down) .. 1 (up) pitch command, keys win over the mouse. */
    pitch() {
      if (has('ArrowUp', 'w')) return 1;
      if (has('ArrowDown', 's')) return -1;
      if (mouse.active && Math.abs(mouse.y) > 0.08) return -mouse.y;
      return 0;
    },
    /** -1 .. 1 throttle change per second while the key is held. */
    throttleDelta() {
      if (has('Shift')) return 1;
      if (has('Control')) return -1;
      return 0;
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}

/** A scripted pilot for screenshots and demos: steers toward a target. */
export function createAutopilot() {
  return {
    mouse: { x: 0, y: 0, active: false },
    rollValue: 0,
    pitchValue: 0,
    throttleValue: 0.72,
    roll() {
      return this.rollValue;
    },
    pitch() {
      return this.pitchValue;
    },
    throttleDelta() {
      return 0;
    },
    takeActions() {
      return 0;
    },
  };
}
