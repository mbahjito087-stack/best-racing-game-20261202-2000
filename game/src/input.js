// Keyboard and pointer input. Held keys give steering and pedals; one-shot
// presses (confirm, pause, restart, mute, track/car selection) are queued as
// bit flags and taken once by the loop, so a press between two frames is never
// lost and never counted twice. Pointer position is reported in canvas pixels
// for the title screen's clickable cards and buttons.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;
export const ACTION_LEFT = 16;
export const ACTION_RIGHT = 32;

const STEER_LEFT = new Set(['ArrowLeft', 'KeyA']);
const STEER_RIGHT = new Set(['ArrowRight', 'KeyD']);
const GAS = new Set(['ArrowUp', 'KeyW']);
const BRAKE = new Set(['ArrowDown', 'KeyS']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const RESTART = new Set(['KeyR']);
const MUTE = new Set(['KeyM']);

export function createInput(canvas) {
  let left = false;
  let right = false;
  let gas = false;
  let brake = false;
  let actions = 0;
  let pointer = null;
  let pointerClicked = false;

  window.addEventListener('keydown', (event) => {
    if (STEER_LEFT.has(event.code)) left = true;
    else if (STEER_RIGHT.has(event.code)) right = true;
    else if (GAS.has(event.code)) gas = true;
    else if (BRAKE.has(event.code)) brake = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (RESTART.has(event.code)) {
      if (!event.repeat) actions |= ACTION_RESTART;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else if (event.code === 'Digit1') {
      if (!event.repeat) actions |= ACTION_LEFT;
    } else if (event.code === 'Digit2') {
      if (!event.repeat) actions |= ACTION_RIGHT;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (STEER_LEFT.has(event.code)) left = false;
    else if (STEER_RIGHT.has(event.code)) right = false;
    else if (GAS.has(event.code)) gas = false;
    else if (BRAKE.has(event.code)) brake = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    left = false;
    right = false;
    gas = false;
    brake = false;
  });
  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    pointer = { x: event.clientX - rect.left, y: event.clientY - rect.top };
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    pointer = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    pointerClicked = true;
    actions |= ACTION_CONFIRM;
  });

  return {
    /** -1 left, 1 right, 0 neither or both. */
    steer() {
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
    pedals() {
      return { gas, brake };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** Last pointer position in canvas pixels, or null before any move. */
    pointer() {
      return pointer;
    },
    /** True once after a pointerdown; consumed on read. */
    takeClick() {
      const clicked = pointerClicked;
      pointerClicked = false;
      return clicked;
    },
  };
}
