// Scene model and motion. Planets follow exact Kepler orbits, comets are integrated step by step.
import { LANGUAGE_COLORS, DEFAULT_COLOR } from './languages.js';

export const MAX_PLANETS = 40;
const MAX_ROCKS = 220;
const MAX_MOONS = 5;
const MAX_COMETS = 12;
const TRAIL_LENGTH = 90;
const COMET_LIFETIME = 60; // seconds
const COMET_FADE = 3;
const STEP = 1 / 120;
const GM = (4 * Math.PI ** 2 * 120 ** 3) / 12 ** 2; // a planet at 120 units makes one turn in 12 s
const COMET_GM = GM * 60; // comets feel stronger gravity than planets do, otherwise they fly almost straight
const SOFTENING = 36;
const TAU = Math.PI * 2;
const DAY = 86400000;

/** Stable pseudo-random 0..1 from a string, so a profile always looks the same. */
function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
}

export function buildScene({ user, repos, isDemo }, now = Date.now()) {
  const sorted = [...repos].sort((a, b) => b.pushedAt - a.pushedAt);
  const star = {
    kind: 'star', x: 0, y: 0, radius: 30 + Math.min(16, 3 * Math.log10(1 + user.followers)),
    hovered: false, selected: false, user,
  };

  let edge = star.radius + 26;
  let lastAge = 0;
  const planets = sorted.slice(0, MAX_PLANETS).map((repo, index) => {
    const seed = hash(repo.name);
    const radius = Math.min(36, 8 + 1.8 * Math.log2(1 + repo.stars));
    const moonCount = Math.min(MAX_MOONS, Math.ceil(Math.log10(1 + repo.forks) * 1.3));
    const age = Math.log2(1 + Math.max(0, now - repo.pushedAt) / DAY);
    const reach = radius + (moonCount ? 6 + moonCount * 4 : 0); // moons need room too
    const gap = 7 + Math.min(26, 7 * (age - lastAge)); // a long silence leaves a visible gap
    lastAge = age;
    const a = edge + gap + reach;
    edge = a + reach;
    const e = Math.min(0.12, (gap * 0.45) / a); // orbits never cross
    const rotation = hash(`${repo.name}/rotation`) * TAU;
    const planet = {
      ...repo, kind: 'planet', index, seed, radius, color: LANGUAGE_COLORS[repo.language] ?? DEFAULT_COLOR,
      x: 0, y: 0, angle: 0, appear: 1, hovered: false, selected: false,
      orbit: {
        a, e, b: a * Math.sqrt(1 - e * e), rotation, period: TAU * Math.sqrt(a ** 3 / GM), phase: seed * TAU,
        cx: -a * e * Math.cos(rotation), cy: -a * e * Math.sin(rotation),
      },
    };
    planet.moons = Array.from({ length: moonCount }, (_, i) => ({
      planet, index: i, x: 0, y: 0, radius: 1.4 + 0.5 * ((i * 7) % 3), distance: radius + 6 + i * 4,
      period: 3 + i * 1.7, phase: hash(`${repo.name}/${i}`) * TAU,
    }));
    return planet;
  });

  // Followers and repositories beyond the planet limit form the belt.
  const extra = sorted.length - planets.length;
  const rockCount = Math.min(MAX_ROCKS, Math.round(24 * Math.log2(1 + user.followers)) + extra);
  const inner = edge + 34;
  const belt = {
    inner, outer: inner + 46, extraRepos: extra,
    rocks: Array.from({ length: rockCount }, (_, i) => ({
      x: 0, y: 0, radius: 0.8 + 1.4 * hash(`size${i}`), distance: inner + 46 * hash(`distance${i}`), phase: hash(`phase${i}`) * TAU,
    })),
  };

  const scene = { isDemo, user, star, planets, belt, comets: [], aim: null, extent: rockCount ? belt.outer : edge, createdAt: user.createdAt };
  placeBodies(scene, 0);
  return scene;
}

/** Positions at simulation time t (seconds). */
export function placeBodies(scene, t) {
  for (const p of scene.planets) {
    const { a, b, e, rotation, period, phase, cx, cy } = p.orbit;
    const M = phase + (TAU * t) / period;
    let E = M;
    for (let i = 0; i < 4; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    const u = a * Math.cos(E);
    const v = b * Math.sin(E);
    p.x = cx + u * Math.cos(rotation) - v * Math.sin(rotation);
    p.y = cy + u * Math.sin(rotation) + v * Math.cos(rotation);
    p.angle = Math.atan2(p.y, p.x);
    for (const m of p.moons) {
      const angle = m.phase + (TAU * t) / m.period;
      m.x = p.x + m.distance * Math.cos(angle);
      m.y = p.y + m.distance * Math.sin(angle);
    }
  }
  for (const r of scene.belt.rocks) {
    const angle = r.phase + t * Math.sqrt(GM / r.distance ** 3);
    r.x = r.distance * Math.cos(angle);
    r.y = r.distance * Math.sin(angle);
  }
}

/** How far each planet has "been born" at a timeline date. */
export function applyDate(scene, date, range) {
  for (const p of scene.planets) {
    const span = (range.max - range.min) * 0.03;
    p.appear = date >= range.max ? 1 : Math.min(1, Math.max(0, (date - p.createdAt) / span));
  }
}

function acceleration(x, y, planets) {
  const d2 = x * x + y * y + SOFTENING;
  const k = -COMET_GM / (d2 * Math.sqrt(d2));
  let ax = k * x;
  let ay = k * y;
  for (const p of planets) {
    if (!p.appear) continue;
    const dx = p.x - x;
    const dy = p.y - y;
    const q2 = dx * dx + dy * dy + SOFTENING;
    const q = (COMET_GM * 2e-5 * p.radius ** 2 * p.appear) / (q2 * Math.sqrt(q2));
    ax += q * dx;
    ay += q * dy;
  }
  return [ax, ay];
}

function kick(body, planets, dt) {
  let [ax, ay] = acceleration(body.x, body.y, planets);
  const vx = body.vx + (ax * dt) / 2;
  const vy = body.vy + (ay * dt) / 2;
  body.x += vx * dt;
  body.y += vy * dt;
  [ax, ay] = acceleration(body.x, body.y, planets);
  body.vx = vx + (ax * dt) / 2;
  body.vy = vy + (ay * dt) / 2;
}

export function launchComet(scene, x, y, vx, vy) {
  if (scene.comets.length >= MAX_COMETS) scene.comets.shift();
  scene.comets.push({ kind: 'comet', x, y, vx, vy, radius: 3, age: 0, life: 1, trail: [{ x, y }], carry: 0 });
}

export function stepComets(scene, dt) {
  const limit = scene.extent * 2.5;
  for (const c of scene.comets) {
    c.carry += dt;
    while (c.carry >= STEP) {
      c.carry -= STEP;
      kick(c, scene.planets, STEP);
      if (Math.hypot(c.x, c.y) < scene.star.radius) c.age = COMET_LIFETIME;
    }
    c.age += dt;
    c.life = Math.min(1, Math.max(0, (COMET_LIFETIME - c.age) / COMET_FADE));
    if (Math.hypot(c.x, c.y) > limit) c.life = 0;
    c.trail.push({ x: c.x, y: c.y });
    if (c.trail.length > TRAIL_LENGTH) c.trail.shift();
  }
  scene.comets = scene.comets.filter((c) => c.life > 0);
}

/** Predicted path for the aiming line: star gravity only. */
export function predictPath(scene, x, y, vx, vy) {
  const body = { x, y, vx, vy };
  const path = [{ x, y }];
  for (let i = 1; i <= 720; i++) {
    kick(body, [], STEP);
    if (Math.hypot(body.x, body.y) < scene.star.radius) break;
    if (i % 6 === 0) path.push({ x: body.x, y: body.y });
  }
  return path;
}
