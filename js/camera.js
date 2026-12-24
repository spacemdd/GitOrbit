// Camera: world point (x, y) is shown at the centre of the screen. zoom = screen pixels per world unit.
const MIN_ZOOM = 0.08;
const MAX_ZOOM = 8;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function createCamera() {
  const camera = {
    x: 0, y: 0, zoom: 1, width: 1, height: 1, follow: null, goal: null, fitted: false,

    toWorld: (sx, sy) => ({
      x: camera.x + (sx - camera.width / 2) / camera.zoom,
      y: camera.y + (sy - camera.height / 2) / camera.zoom,
    }),
    toScreen: (x, y) => ({
      x: (x - camera.x) * camera.zoom + camera.width / 2,
      y: (y - camera.y) * camera.zoom + camera.height / 2,
    }),

    pan(dx, dy) {
      camera.follow = camera.goal = null;
      camera.fitted = false;
      camera.x -= dx / camera.zoom;
      camera.y -= dy / camera.zoom;
    },
    /** Zoom around a screen point, which stays in place. */
    zoomAt(sx, sy, factor) {
      camera.goal = null;
      camera.fitted = false;
      const before = camera.toWorld(sx, sy);
      camera.zoom = clamp(camera.zoom * factor, MIN_ZOOM, MAX_ZOOM);
      if (camera.follow) return;
      const after = camera.toWorld(sx, sy);
      camera.x += before.x - after.x;
      camera.y += before.y - after.y;
    },
    /** Show the whole system between the panels. top and bottom are covered screen pixels. */
    fit(extent, instant, { top = 0, bottom = 0 } = {}) {
      camera.follow = null;
      camera.fitted = true;
      const free = Math.max(camera.height - top - bottom, camera.height * 0.4);
      const zoom = clamp((Math.min(camera.width, free) * 0.47) / extent, MIN_ZOOM, 1.6);
      camera.goal = { x: 0, y: (bottom - top) / 2 / zoom, zoom };
      if (instant) camera.finish();
    },
    finish() {
      if (camera.goal) Object.assign(camera, camera.goal, { goal: null });
      if (camera.follow) Object.assign(camera, { x: camera.follow.x, y: camera.follow.y });
    },
    update(dt, instant) {
      if (instant) return camera.finish();
      const k = 1 - Math.exp(-dt * 6);
      const target = camera.follow ?? camera.goal;
      if (!target) return;
      camera.x += (target.x - camera.x) * k;
      camera.y += (target.y - camera.y) * k;
      if (camera.goal) {
        camera.zoom += (camera.goal.zoom - camera.zoom) * k;
        if (!camera.follow && Math.abs(camera.goal.zoom / camera.zoom - 1) < 0.001 && Math.hypot(camera.x - target.x, camera.y - target.y) * camera.zoom < 0.5) camera.finish();
      }
    },
  };
  return camera;
}
