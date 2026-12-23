// Keyboard and mouse driving: WASD or arrows, Shift drifts, Space fires
// the item. Holding the mouse steers toward the pointer and accelerates,
// so the whole race is playable with either hand.

export function createInput(canvas) {
  const keys = new Set();
  const state = {
    steer: 0, throttle: 0, brake: 0, drift: false,
    itemPressed: false, pausePressed: false, restartPressed: false,
    mutePressed: false, confirmPressed: false, resetPressed: false,
    mouseDown: false, mouseX: 0, mouseY: 0, clicked: null,
  };

  const prevent = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);
  window.addEventListener('keydown', (event) => {
    if (prevent.has(event.code)) event.preventDefault();
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'Space' || event.code === 'KeyE' || event.code === 'Enter') {
      state.itemPressed = true;
      state.confirmPressed = true;
    }
    if (event.code === 'KeyP' || event.code === 'Escape') state.pausePressed = true;
    if (event.code === 'KeyR') state.restartPressed = true;
    if (event.code === 'KeyM') state.mutePressed = true;
    if (event.code === 'KeyT') state.resetPressed = true;
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', () => keys.clear());

  function pointer(event) {
    const rect = canvas.getBoundingClientRect();
    state.mouseX = event.clientX - rect.left;
    state.mouseY = event.clientY - rect.top;
  }
  canvas.addEventListener('pointermove', pointer);
  canvas.addEventListener('pointerdown', (event) => {
    pointer(event);
    state.mouseDown = true;
    state.clicked = { x: state.mouseX, y: state.mouseY, button: event.button };
    if (event.button === 2) state.itemPressed = true;
    canvas.setPointerCapture?.(event.pointerId);
  });
  canvas.addEventListener('pointerup', () => { state.mouseDown = false; });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  // Fold raw keys into one driving intent each frame.
  state.poll = (viewWidth, viewHeight) => {
    const left = keys.has('KeyA') || keys.has('ArrowLeft');
    const right = keys.has('KeyD') || keys.has('ArrowRight');
    const up = keys.has('KeyW') || keys.has('ArrowUp');
    const down = keys.has('KeyS') || keys.has('ArrowDown');
    state.steer = (right ? 1 : 0) - (left ? 1 : 0);
    state.throttle = up ? 1 : 0;
    state.brake = down ? 1 : 0;
    state.drift = keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyK');
    if (state.mouseDown && state.steer === 0) {
      const offset = (state.mouseX - viewWidth / 2) / (viewWidth / 2);
      state.steer = Math.max(-1, Math.min(1, offset * 1.6));
      if (state.throttle === 0 && state.mouseY < viewHeight * 0.82) state.throttle = 1;
      if (state.mouseY > viewHeight * 0.9) { state.brake = 1; state.throttle = 0; }
    }
    return state;
  };

  // One-frame buttons are consumed by the game loop after each update.
  state.consume = () => {
    const pressed = {
      item: state.itemPressed,
      pause: state.pausePressed,
      restart: state.restartPressed,
      mute: state.mutePressed,
      confirm: state.confirmPressed,
      reset: state.resetPressed,
      clicked: state.clicked,
    };
    state.itemPressed = false;
    state.pausePressed = false;
    state.restartPressed = false;
    state.mutePressed = false;
    state.confirmPressed = false;
    state.resetPressed = false;
    state.clicked = null;
    return pressed;
  };

  return state;
}
