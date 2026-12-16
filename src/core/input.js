// Teclado + ratón con pointer lock. pressed() es verdadero solo el frame en que se pulsa.
export function createInput(canvas) {
  const held = new Set();
  const justPressed = new Set();
  const mouse = { dx: 0, dy: 0, lmb: false, rmb: false, lmbPressed: false, rmbPressed: false, wheel: 0 };
  const input = {
    mouse,
    locked: false,
    enabled: true,
    down: (c) => held.has(c),
    pressed: (c) => justPressed.has(c),
    lock() { if (!input.locked) canvas.requestPointerLock?.()?.catch?.(() => {}); },
    unlock() { if (document.pointerLockElement) document.exitPointerLock(); },
    update() {
      justPressed.clear();
      mouse.dx = 0; mouse.dy = 0; mouse.wheel = 0;
      mouse.lmbPressed = false; mouse.rmbPressed = false;
    },
  };
  addEventListener('keydown', (e) => {
    if (e.repeat) return;
    held.add(e.code); justPressed.add(e.code);
    if (['Space', 'Tab'].includes(e.code)) e.preventDefault();
  });
  addEventListener('keyup', (e) => held.delete(e.code));
  addEventListener('blur', () => held.clear());
  document.addEventListener('pointerlockchange', () => { input.locked = document.pointerLockElement === canvas; });
  addEventListener('mousemove', (e) => {
    if (!input.locked) return;
    mouse.dx += e.movementX; mouse.dy += e.movementY;
  });
  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 0) { mouse.lmb = true; mouse.lmbPressed = true; }
    if (e.button === 2) { mouse.rmb = true; mouse.rmbPressed = true; }
  });
  addEventListener('mouseup', (e) => {
    if (e.button === 0) mouse.lmb = false;
    if (e.button === 2) mouse.rmb = false;
  });
  addEventListener('wheel', (e) => { mouse.wheel += Math.sign(e.deltaY); }, { passive: true });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  return input;
}
