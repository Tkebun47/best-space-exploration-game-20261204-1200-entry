// Keyboard + mouse input. Keys are tracked as a held set plus a just-pressed set
// that the main loop clears once a frame; the pointer reports canvas-relative
// coordinates that the caller converts into playfield coordinates. Clicking is
// both a "confirm" press (title / end screens) and a nav-target order in flight.

export const ACTION_THRUST = 'thrust';
export const ACTION_BRAKE = 'brake';
export const ACTION_LEFT = 'left';
export const ACTION_RIGHT = 'right';
export const ACTION_CONFIRM = 'confirm';
export const ACTION_SCAN = 'scan';
export const ACTION_PAUSE = 'pause';
export const ACTION_RESTART = 'restart';
export const ACTION_MUTE = 'mute';

const KEY_TO_ACTION = {
  ArrowUp: ACTION_THRUST,
  KeyW: ACTION_THRUST,
  ArrowDown: ACTION_BRAKE,
  KeyS: ACTION_BRAKE,
  ArrowLeft: ACTION_LEFT,
  KeyA: ACTION_LEFT,
  ArrowRight: ACTION_RIGHT,
  KeyD: ACTION_RIGHT,
  Enter: ACTION_CONFIRM,
  NumpadEnter: ACTION_CONFIRM,
  Space: ACTION_CONFIRM,
  KeyE: ACTION_SCAN,
  KeyP: ACTION_PAUSE,
  KeyR: ACTION_RESTART,
  KeyM: ACTION_MUTE,
};

export function createInput(canvas) {
  const held = new Set();
  const justPressed = new Set();
  const pointer = { x: 0, y: 0, down: false, clicked: false, inside: false };

  function trackPointer(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = event.clientX - rect.left;
    pointer.y = event.clientY - rect.top;
    pointer.inside = true;
  }

  function onKeyDown(event) {
    const action = KEY_TO_ACTION[event.code];
    if (!action) return;
    event.preventDefault();
    if (!event.repeat) justPressed.add(action);
    held.add(action);
  }
  function onKeyUp(event) {
    const action = KEY_TO_ACTION[event.code];
    if (action) held.delete(action);
  }
  function onPointerMove(event) {
    trackPointer(event);
  }
  function onPointerDown(event) {
    trackPointer(event);
    pointer.down = true;
    pointer.clicked = true;
    justPressed.add(ACTION_CONFIRM);
  }
  function onPointerUp() {
    pointer.down = false;
  }
  function onPointerLeave() {
    pointer.inside = false;
    pointer.down = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointerleave', onPointerLeave);

  return {
    pointer,
    /** True while the action's key is held down. */
    isHeld(action) {
      return held.has(action);
    },
    /** True only on the frame the action was pressed; cleared by endFrame(). */
    wasPressed(action) {
      return justPressed.has(action);
    },
    /** True only on the frame the pointer was clicked; cleared by endFrame(). */
    wasClicked() {
      return pointer.clicked;
    },
    /** Clear the just-pressed and just-clicked sets at the end of each frame. */
    endFrame() {
      justPressed.clear();
      pointer.clicked = false;
    },
  };
}
