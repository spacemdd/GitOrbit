import { loadProfile, parseUsername } from './api.js';
import { demoProfile } from './demo.js';
import { buildScene, placeBodies, applyDate, stepComets, launchComet, predictPath } from './physics.js';
import { createCamera } from './camera.js';
import { createTimeline } from './timeline.js';
import { attachInput } from './input.js';
import * as theme from './theme.js';

const MAX_DPR = 2; // sharper than this costs a lot and is hard to notice
const LAUNCH_POWER = 0.7;
const MAX_SPEED = 500;

const $ = (name) => document.querySelector(`[data-js="${name}"]`);
const body = document.body;
const canvas = $('stage');
const ctx = canvas.getContext('2d');
const card = $('card');
const camera = createCamera();
const motion = matchMedia('(prefers-reduced-motion: reduce)');

let scene = buildScene(demoProfile());
let clock = 0; // animation time in seconds, stands still on pause
let paused = false;
let hovered = null;
let selected = null;
let mouse = null; // last mouse position, because planets move under a still cursor
let request = null;

const timeline = createTimeline({
  range: $('timeline-range'), play: $('timeline-play'), output: $('timeline-date'),
  onChange(date, range) {
    applyDate(scene, date, range);
    if (selected?.appear === 0) select(null);
    if (hovered?.appear === 0) setHovered(null);
  },
});

/** Screen pixels covered by the search bar at the top and the controls at the bottom. */
function insets() {
  const top = $('search').getBoundingClientRect();
  const bottom = $('pause').getBoundingClientRect();
  if (body.dataset.view !== 'system' || !bottom.height) return {};
  return { top: top.bottom + 8, bottom: camera.height - bottom.top + 12 };
}

/* ---------- profile ---------- */

function show(profile, state) {
  select(null);
  setHovered(null);
  scene = buildScene(profile);
  clock = 0;
  timeline.reset(scene);
  body.dataset.state = state;
  body.dataset.view = state === 'idle' ? 'home' : 'system';
  camera.fit(scene.extent, true, insets());
  document.title = state === 'idle' ? 'GitOrbit' : `${profile.user.name} · GitOrbit`;
}

function cancelRequest() {
  request?.abort();
  request = null;
}

async function openUser(text, { push = true } = {}) {
  const login = parseUsername(text);
  if (!login) return toast('Enter a GitHub username, for example: torvalds');
  cancelRequest();
  const current = (request = new AbortController());
  $('search-input').value = login;
  body.dataset.state = 'loading';
  if (push) setUrl({ user: login });
  try {
    const profile = await loadProfile(login, current.signal);
    if (request !== current) return;
    show(profile, 'ready');
    $('search-input').blur(); // hides the phone keyboard
    if (profile.isStale) toast('GitHub is unavailable, showing a saved copy.');
    else if (!scene.planets.length) toast('This profile has no public repositories yet.');
  } catch (error) {
    if (request !== current) return;
    body.dataset.state = 'error';
    toast(error.code ? error.message : 'Something went wrong. Try again.', 8000);
    if (!error.code) console.error(error);
  }
}

function openDemo({ push = true } = {}) {
  cancelRequest();
  $('search-input').value = '';
  if (push) setUrl({ demo: '' });
  show(demoProfile(), 'ready');
}

function setUrl(params) {
  const url = new URL(location.href);
  url.search = new URLSearchParams(params).toString().replace(/=$/, '');
  if (url.href !== location.href) history.pushState(null, '', url);
}

function route() {
  const params = new URLSearchParams(location.search);
  if (params.get('user')) openUser(params.get('user'), { push: false });
  else if (params.has('demo')) openDemo({ push: false });
  else {
    cancelRequest();
    show(demoProfile(), 'idle');
  }
}

/* ---------- selection and card ---------- */

function bodyAt(sx, sy) {
  let best = null;
  let bestDistance = Infinity;
  for (const item of [scene.star, ...scene.planets]) {
    if (item.appear === 0) continue;
    const p = camera.toScreen(item.x, item.y);
    const distance = Math.hypot(p.x - sx, p.y - sy) - Math.max((item.drawn ?? item.radius) * camera.zoom, 8);
    if (distance < 6 && distance < bestDistance) [best, bestDistance] = [item, distance];
  }
  return best;
}

function setHovered(item) {
  if (hovered) hovered.hovered = false;
  hovered = item;
  if (hovered) hovered.hovered = true;
  canvas.dataset.cursor = hovered ? 'pointer' : '';
}

function select(item) {
  if (selected) selected.selected = false;
  selected = item;
  if (camera.follow) camera.follow = null;
  if (selected) {
    selected.selected = true;
    camera.goal = null;
    camera.fitted = false;
    if (selected.kind === 'planet') camera.follow = selected;
    fillCard(selected);
  }
  if (!selected && card.contains(document.activeElement)) canvas.focus();
  card.dataset.open = String(Boolean(selected));
  card.inert = !selected;
}

const number = new Intl.NumberFormat('en');
const day = new Intl.DateTimeFormat('en', { dateStyle: 'medium' });

function fillCard(item) {
  const isStar = item.kind === 'star';
  const field = (name) => card.querySelector(`[data-field="${name}"]`);
  const data = isStar ? item.user : item;
  card.dataset.kind = item.kind;
  field('title').textContent = data.name;
  field('description').textContent = (isStar ? data.bio : data.description) ?? '';
  const facts = isStar
    ? [['Username', data.login], ['Followers', number.format(data.followers)], ['Public repositories', number.format(data.publicRepos)], ['Joined', day.format(data.createdAt)]]
    : [['Language', data.language ?? 'Not detected'], ['Stars', number.format(data.stars)], ['Forks', number.format(data.forks)],
      ['Created', day.format(data.createdAt)], ['Last push', day.format(data.pushedAt)],
      ...(data.isFork ? [['Type', 'Fork']] : []), ...(data.isArchived ? [['Status', 'Archived']] : [])];
  field('facts').replaceChildren(...facts.flatMap(([name, value]) => {
    const dt = document.createElement('dt');
    const dd = document.createElement('dd');
    dt.textContent = name;
    dd.textContent = value;
    return [dt, dd];
  }));
  const avatar = field('avatar');
  avatar.hidden = !(isStar && data.avatar);
  if (!avatar.hidden) avatar.src = data.avatar;
  const link = field('link');
  link.hidden = !data.url;
  if (data.url) link.href = data.url;
  else link.removeAttribute('href');
}

let toastTimer;
function toast(text, ms = 4000) {
  const box = $('toast');
  box.textContent = text;
  box.dataset.open = 'true';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (box.dataset.open = 'false'), ms);
}

/* ---------- controls ---------- */

function setPaused(value) {
  paused = value;
  body.dataset.paused = String(paused);
  $('pause').setAttribute('aria-pressed', String(paused));
  $('pause').textContent = paused ? 'Resume' : 'Pause';
}

function setMode(mode) {
  body.dataset.mode = mode;
  for (const button of document.querySelectorAll('[data-js="mode"]')) {
    button.setAttribute('aria-pressed', String(button.dataset.value === mode));
  }
  try {
    localStorage.setItem('gitorbit:mode', mode);
  } catch { /* the choice just is not remembered */ }
}

function setTool(tool) {
  body.dataset.tool = tool;
  $('comet').setAttribute('aria-pressed', String(tool === 'comet'));
  if (tool === 'comet') toast('Drag on the map to launch a comet.');
}

const zoomCentre = (factor) => camera.zoomAt(camera.width / 2, camera.height / 2, factor);
const resetView = () => camera.fit(scene.extent, motion.matches, insets());

$('search').addEventListener('submit', (event) => {
  event.preventDefault();
  openUser($('search-input').value);
});
$('demo').addEventListener('click', () => openDemo());
$('card-close').addEventListener('click', () => select(null));
$('pause').addEventListener('click', () => setPaused(!paused));
$('comet').addEventListener('click', () => setTool(body.dataset.tool === 'comet' ? 'pan' : 'comet'));
$('zoom-in').addEventListener('click', () => zoomCentre(1.25));
$('zoom-out').addEventListener('click', () => zoomCentre(0.8));
$('reset').addEventListener('click', resetView);
$('share').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(location.href);
    toast('Link copied.');
  } catch {
    toast('Copy the link from the address bar.');
  }
});
for (const button of document.querySelectorAll('[data-js="mode"]')) {
  button.addEventListener('click', () => setMode(button.dataset.value));
}
addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  if (selected) select(null);
  else if (body.dataset.tool === 'comet') setTool('pan');
});
addEventListener('popstate', route);
motion.addEventListener('change', () => setPaused(motion.matches));

/** Start point and velocity of a comet from a drag on the screen. */
function throwFrom(from, to) {
  const a = camera.toWorld(from.x, from.y);
  const b = camera.toWorld(to.x, to.y);
  let vx = (b.x - a.x) * LAUNCH_POWER;
  let vy = (b.y - a.y) * LAUNCH_POWER;
  const slow = Math.min(1, MAX_SPEED / (Math.hypot(vx, vy) || 1));
  return [a.x, a.y, vx * slow, vy * slow];
}

attachInput(canvas, camera, {
  isAiming: (event) => body.dataset.tool === 'comet' || event.shiftKey,
  aim(from, to) {
    const [x, y, vx, vy] = throwFrom(from, to);
    scene.aim = { x, y, vx, vy, path: predictPath(scene, x, y, vx, vy) };
  },
  aimCancel: () => (scene.aim = null),
  launch(from, to) {
    scene.aim = null;
    launchComet(scene, ...throwFrom(from, to));
    if (paused) setPaused(false);
  },
  hover(x, y) {
    mouse = x === null ? null : { x, y };
    if (!mouse) setHovered(null);
  },
  click(x, y) {
    select(bodyAt(x, y));
  },
  cycle(step) {
    const visible = scene.planets.filter((p) => p.appear > 0);
    if (!visible.length) return;
    const index = visible.indexOf(hovered ?? selected);
    const next = visible[index < 0 ? (step > 0 ? 0 : visible.length - 1) : (index + step + visible.length) % visible.length];
    mouse = null;
    setHovered(next);
    if (selected) select(next);
    toast(next.name);
  },
  open: () => select(hovered ?? scene.star),
  pause: () => setPaused(!paused),
  reset: resetView,
  zoom: zoomCentre,
});

/* ---------- rendering ---------- */

let dpr = 1;
function resize() {
  const { width, height } = canvas.getBoundingClientRect();
  const ratio = Math.min(devicePixelRatio || 1, MAX_DPR);
  if (width === camera.width && height === camera.height && ratio === dpr) return;
  dpr = ratio;
  canvas.width = Math.max(1, Math.round(width * dpr));
  canvas.height = Math.max(1, Math.round(height * dpr));
  camera.width = width;
  camera.height = height;
  if (camera.fitted) camera.fit(scene.extent, true, insets());
}

const broken = new Set();
/** Calls a theme function. If it throws, reports it once and keeps the site alive. */
function paint(name, object, view) {
  if (broken.has(name) || !theme[name]) return;
  ctx.save();
  try {
    theme[name](ctx, object, clock, view);
  } catch (error) {
    broken.add(name);
    console.error(`theme.js: ${name} failed and is switched off`, error);
  }
  ctx.restore();
}

function draw() {
  const view = {
    width: camera.width, height: camera.height, dpr, zoom: camera.zoom, x: camera.x, y: camera.y,
    mode: body.dataset.mode, reducedMotion: motion.matches, paused, date: timeline.state.date,
  };
  const onScreen = (item, margin) => {
    const p = camera.toScreen(item.x, item.y);
    const r = margin * camera.zoom + 40;
    return p.x > -r && p.y > -r && p.x < camera.width + r && p.y < camera.height + r;
  };
  const planets = scene.planets.filter((p) => p.appear > 0);
  const visible = planets.filter((p) => onScreen(p, p.radius * 4 + 30));

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, camera.width, camera.height);
  paint('drawBackground', scene, view);
  const k = camera.zoom * dpr;
  ctx.setTransform(k, 0, 0, k, (camera.width / 2 - camera.x * camera.zoom) * dpr, (camera.height / 2 - camera.y * camera.zoom) * dpr);
  for (const p of planets) paint('drawOrbit', p, view);
  if (scene.belt.rocks.length) paint('drawBelt', scene.belt, view);
  paint('drawStar', scene.star, view);
  for (const p of visible) {
    paint('drawPlanet', p, view);
    for (const m of p.moons) paint('drawMoon', m, view);
  }
  for (const c of scene.comets) paint('drawComet', c, view);
  for (const p of visible) if (p.hovered || p.selected) paint('drawLabel', p, view);
  if (scene.aim) paint('drawAim', scene.aim, view);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); // no jump after a hidden tab
  last = now;
  resize();
  timeline.update(dt);
  if (!paused) {
    clock += dt;
    placeBodies(scene, clock);
    stepComets(scene, dt);
  }
  camera.update(dt, motion.matches);
  if (mouse && canvas.dataset.cursor !== 'grabbing') setHovered(bodyAt(mouse.x, mouse.y));
  draw();
  requestAnimationFrame(frame);
}

let savedMode = null;
try {
  savedMode = localStorage.getItem('gitorbit:mode');
} catch { /* storage is blocked */ }
setMode(savedMode === 'atlas' ? 'atlas' : 'cosmos');
setPaused(motion.matches);
resize();
route();
requestAnimationFrame(frame);
