// Mouse, touch and keyboard on the canvas. Knows gestures, not their meaning.
const CLICK_SLOP = 6; // pixels a finger may move and still count as a click

export function attachInput(canvas, camera, on) {
  const pointers = new Map();
  let moved = false;
  let aiming = null;

  const point = (event) => {
    const box = canvas.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };

  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    const p = point(event);
    canvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { ...p, startX: p.x, startY: p.y });
    if (pointers.size === 1) {
      moved = false;
      if (on.isAiming(event)) aiming = p;
    } else {
      moved = true; // a second finger means pinch, never a click or a launch
      aiming = null;
      on.aimCancel();
    }
  });

  canvas.addEventListener('pointermove', (event) => {
    const p = point(event);
    const last = pointers.get(event.pointerId);
    if (!last) return on.hover(p.x, p.y);
    if (Math.hypot(p.x - last.startX, p.y - last.startY) > CLICK_SLOP) moved = true;

    if (pointers.size === 1) {
      if (aiming) {
        if (moved) on.aim(aiming, p);
      } else if (moved) {
        camera.pan(p.x - last.x, p.y - last.y);
        canvas.dataset.cursor = 'grabbing';
      }
      if (moved || aiming) Object.assign(last, p);
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const before = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) };
      Object.assign(last, p);
      const after = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) };
      camera.pan(after.x - before.x, after.y - before.y);
      if (before.d > 0 && after.d > 0) camera.zoomAt(after.x, after.y, after.d / before.d);
    }
  });

  const release = (event) => {
    if (!pointers.delete(event.pointerId)) return;
    if (pointers.size) return;
    const p = point(event);
    canvas.dataset.cursor = '';
    if (event.type === 'pointercancel') on.aimCancel();
    else if (aiming && moved) on.launch(aiming, p);
    else if (!moved) on.click(p.x, p.y);
    aiming = null;
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('pointerleave', () => pointers.size || on.hover(null));

  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    const p = point(event);
    const pixels = event.deltaY * (event.deltaMode === 1 ? 32 : event.deltaMode === 2 ? 400 : 1); // Firefox may scroll in lines
    camera.zoomAt(p.x, p.y, Math.exp(-Math.max(-300, Math.min(300, pixels)) * 0.0015));
  }, { passive: false });

  canvas.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const actions = {
      ArrowRight: () => on.cycle(1), ArrowDown: () => on.cycle(1),
      ArrowLeft: () => on.cycle(-1), ArrowUp: () => on.cycle(-1),
      Enter: on.open, ' ': on.pause, 0: on.reset,
      '+': () => on.zoom(1.25), '=': () => on.zoom(1.25), '-': () => on.zoom(0.8),
    };
    const action = actions[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  });
}
