// GitOrbit · two projections, one physics model. All textures are generated locally.
const TAU = Math.PI * 2;
const $ = (s) => document.querySelector(s);
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
function random(seed) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}
const rng = random(765);
const field = Float32Array.from({ length: 65536 }, rng);
function noise(x, y) {
  const i = Math.floor(x),
    j = Math.floor(y),
    a = (i & 255) + ((j & 255) << 8),
    b = ((i + 1) & 255) + ((j & 255) << 8);
  let u = x - i,
    v = y - j;
  u *= u * (3 - 2 * u);
  v *= v * (3 - 2 * v);
  return (
    (field[a] * (1 - u) + field[b] * u) * (1 - v) +
    (field[(a + 256) & 65535] * (1 - u) + field[(b + 256) & 65535] * u) * v
  );
}
function clouds(x, y, octaves = 6) {
  let n = 0,
    weight = 0.48;
  for (let i = 0; i < octaves; i++) {
    n += noise(x, y) * weight;
    [x, y] = [1.7 * x - 1.23 * y, 1.23 * x + 1.7 * y];
    weight *= 0.53;
  }
  return n;
}
function surface(w, h = w) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w);
  canvas.height = Math.ceil(h);
  return canvas.getContext('2d');
}
function dot(c, x, y, r, fill, stroke, width = 1) {
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke();
  }
}
function line(c, x, y, X, Y, color, width = 1) {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(X, Y);
  c.lineWidth = width;
  c.strokeStyle = color;
  c.stroke();
}
function halo(c, x, y, r, stops) {
  const grad = c.createRadialGradient(x, y, 0, x, y, r);
  for (const [pos, col] of stops) grad.addColorStop(pos, col);
  c.fillStyle = grad;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}
function flare(c, x, y, size, col) {
  c.fillStyle = col;
  for (let i = 0; i < 2; i++) {
    c.save();
    c.translate(x, y);
    c.rotate((Math.PI * i) / 2);
    c.scale(size, size * (i ? 0.62 : 1));
    c.beginPath();
    c.moveTo(0, -1);
    c.lineTo(0.12, 0);
    c.lineTo(0, 1);
    c.lineTo(-0.12, 0);
    c.fill();
    c.restore();
  }
}

// Multiscale dust and gas, rendered into a single screen-sized background.
function nebula(w, h, home) {
  const cols = clamp(Math.round(w * 0.55), 240, 1100),
    rows = clamp(Math.round((cols * h) / w), 1, 1100);
  const c = surface(cols, rows),
    image = c.createImageData(cols, rows),
    data = image.data;
  for (let j = 0, k = 0; j < rows; j++)
    for (let i = 0; i < cols; i++, k += 4) {
      const x = i / cols,
        y = j / rows;
      const X = (i / rows) * 4 + 22,
        Y = y * 4 + 3;
      const v = clouds(X, Y, 4),
        q = clouds(X * 1.1 + v * 2, Y + v * 1.8);
      const d = y + x * 0.93 - 0.99 + (v - 0.5) * 0.87 + (q - 0.5) * 0.48;
      const ridge = Math.exp(-Math.abs(d) * 4.3);
      const mask = home && w > 760 ? clamp((x - 0.22) * 2.1, 0.04, 1) : 1;
      const dust = mask * (0.24 + ridge * 2.2) * Math.pow(q, 3) * (0.65 + v);
      const edge = mask * (0.3 + ridge) * Math.pow(v, 2);
      const pink = clamp(Math.sin(x * 6 + y * 4 + 1.4) * 0.65 + 0.55, 0, 1);
      data[k] = 5 + dust * (44 + 54 * pink) + edge * 18;
      data[k + 1] = 6 + dust * (40 - 11 * pink) + edge * 27;
      data[k + 2] = 16 + dust * 119 + edge * 70;
      data[k + 3] = 255;
    }
  c.putImageData(image, 0, 0);
  return c.canvas;
}
function skyMap(w, h, dpr, atlas, home) {
  const c = surface(w * dpr, h * dpr),
    rand = random(77),
    stars = [];
  c.scale(dpr, dpr);
  if (atlas) {
    c.fillStyle = '#08131f';
    c.fillRect(0, 0, w, h);
    halo(c, w * 0.65, h * 0.45, w * 0.7, [
      [0, '#14456166'],
      [1, '#0a223000'],
    ]);
    for (let i = -Math.ceil(w / 96); i <= w / 96; i++) {
      const x = Math.round(w / 2 + i * 48) + 0.5;
      line(c, x, 0, x, h, '#8ddcfc10');
      for (let j = -Math.ceil(h / 96); j <= h / 96; j++) {
        const y = Math.round(h / 2 + j * 48) + 0.5;
        if (!i) line(c, 0, y, w, y, '#8ddcfc10');
        if (!(i % 2 || j % 2)) {
          line(c, x - 3, y, x + 3, y, '#a0dbf833');
          line(c, x, y - 3, x, y + 3, '#a0dbf833');
        }
      }
    }
  } else {
    c.drawImage(nebula(w, h, home), 0, 0, w, h);
    for (let i = 0; i < Math.min(16000, (w * h) / 225); i++) {
      const x = rand() * w,
        y = rand() * h,
        brightness = rand() ** 5;
      const alpha = (0.12 + 0.85 * rand()) * (home && w > 760 && x < w * 0.46 ? 0.37 : 1);
      c.globalAlpha = alpha;
      const color = ['#bbc8ff', '#fff3d9', '#fff', '#c8b4ff'][i % 4];
      if (brightness > 0.95) {
        halo(c, x, y, rand() * 8 + 3, [
          [0, '#b8ccff85'],
          [1, '#616afa00'],
        ]);
        if (i % 3 === 0) stars.push({ x, y, phase: rand() * TAU });
      }
      dot(c, x, y, 0.26 + brightness * 0.85, color);
    }
  }
  return { canvas: c.canvas, stars };
}
// A sky takes over 100 ms to paint. Keep one per view and mode, and while the window is
// being resized stretch the old one until the size settles.
const RESIZE_SETTLE = 180;
const skies = new Map();
let sky, skySize, nextSize, nextSizeAt;
function currentSky(w, h, dpr, atlas, home) {
  const size = [w, h, dpr].join('/');
  if (size !== skySize) {
    const now = performance.now();
    if (size !== nextSize) {
      nextSize = size;
      nextSizeAt = now;
    }
    if (sky && now - nextSizeAt < RESIZE_SETTLE) return sky;
    skies.clear();
    skySize = size;
  }
  nextSize = null;
  const key = [atlas, home].join('/');
  if (!skies.has(key)) skies.set(key, skyMap(w, h, dpr, atlas, home));
  return (sky = skies.get(key));
}

// Cached surface maps. Lighting rotates with the direction of the parent star.
const textures = new Map();
function sphere(color, seed, bands, large, sun = false) {
  const key = [color, seed, bands, large, sun].join('/');
  if (textures.has(key)) return textures.get(key);
  const size = large ? 320 : 96,
    c = surface(size),
    image = c.createImageData(size, size);
  const data = image.data,
    rgb = color.match(/[\da-f]{2}/gi).map((x) => parseInt(x, 16));
  const rnd = random(29851);
  for (let j = 0, k = 0; j < size; j++)
    for (let i = 0; i < size; i++, k += 4) {
      const x = ((i + 0.5) * 2) / size - 1,
        y = ((j + 0.5) * 2) / size - 1,
        d = x * x + y * y;
      if (d > 1) continue;
      const z = Math.sqrt(1 - d);
      const u = Math.atan2(x, z) * 3 + seed * 100,
        v = Math.asin(y) * 3;
      const n = clouds(u, v, 5),
        m = clouds(u + n * 3, v + n, 5);
      const grain = (rnd() - 0.5) * 0.09;
      if (sun) {
        const fire = clouds(u * 7 + m, v * 7 + n, 4);
        const s = clamp((0.9 - z) * 0.7 + (n - 0.5) * 0.6 + (m - 0.45) * 0.64 + fire * 0.72 + grain, 0, 1);
        data[k] = 255;
        data[k + 1] = 255 - 120 * s ** 2;
        data[k + 2] = 225 - 204 * s;
      } else {
        const stripe = v * 6 + x * x * 1.5 + n * 2 + noise(u, v) * 0.3;
        const texture = bands
          ? 0.5 +
            (0.6 * noise(stripe, seed * 50) +
              0.26 * noise(stripe * 4, 2) +
              0.14 * Math.sin(stripe * 13) -
              0.39) *
              0.85
          : n * 0.38 + m * 0.62;
        const light = clamp(0.49 * z - 0.83 * x - 0.31 * y, 0, 1);
        const sunlit = Math.pow(light, 0.55);
        const haze = (1 - z) ** 2;
        const albedo = clamp(1 + (texture - 0.5) * 1.45 + grain, 0.34, 1.7);
        for (let a = 0; a < 3; a++) {
          const r = rgb[a];
          data[k + a] =
            [5, 5, 15][a] +
            r * (0.105 + 0.9 * sunlit) * albedo +
            sunlit ** 3 * (255 - r) * (0.45 + texture - 0.4) +
            haze * (0.22 + light * 0.78) * (140 + 0.44 * r);
        }
      }
      data[k + 3] = Math.min(255, (1 - d) * size * 90);
    }
  c.putImageData(image, 0, 0);
  if (textures.size >= 64) textures.delete(textures.keys().next().value);
  textures.set(key, c.canvas);
  return c.canvas;
}
const halos = new Map();
function glow(c, x, y, r, col) {
  if (!halos.has(col)) {
    const s = surface(160);
    halo(s, 80, 80, 80, [
      [0, col + 'bb'],
      [0.26, col + '5b'],
      [0.5, col + '1b'],
      [1, col + '00'],
    ]);
    halos.set(col, s.canvas);
  }
  c.drawImage(halos.get(col), x - r, y - r, r * 2, r * 2);
}
let corona;
function sunBody(c, x, y, r, time) {
  if (!corona) {
    const s = surface(1100),
      rand = random(71);
    halo(s, 550, 550, 550, [
      [0, '#fffbdc'],
      [0.13, '#ffcd75'],
      [0.16, '#ff963acf'],
      [0.28, '#ff7a304e'],
      [0.5, '#ff581d16'],
      [1, '#ff480000'],
    ]);
    s.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 2600; i++) {
      const a = rand() * TAU,
        rad = 80 + rand() ** 5 * 120;
      s.globalAlpha = 0.025 + rand() * 0.14;
      line(
        s,
        550 + Math.cos(a) * 76,
        550 + Math.sin(a) * 76,
        550 + Math.cos(a) * rad,
        550 + Math.sin(a) * rad,
        '#ff8f37',
        rand() * 1.6,
      );
    }
    s.globalAlpha = 1;
    halo(s, 550, 550, 115, [
      [0, '#ffee83'],
      [0.64, '#ffbd52bf'],
      [1, '#ff610300'],
    ]);
    corona = s.canvas;
  }
  const size = r * (7.2 + 0.12 * Math.sin(time * 1.4));
  c.save();
  c.translate(x, y);
  c.globalCompositeOperation = 'lighter';
  c.drawImage(corona, -size, -size, 2 * size, 2 * size);
  c.globalCompositeOperation = 'source-over';
  c.drawImage(sphere('#ffcc55', 0.1, false, true, true), -r, -r, r * 2, r * 2);
  dot(c, 0, 0, r, null, '#fffbd9aa', r * 0.025);
  c.restore();
}
function rings(c, r, back) {
  c.save();
  c.rotate(-0.37);
  c.scale(1, 0.244);
  const rand = random(199);
  for (let i = 0; i < 50; i++) {
    const radius = (1.27 + i * 0.015) * r;
    if (i > 33 && i < 38) continue;
    c.beginPath();
    c.arc(0, 0, radius, back ? Math.PI : 0, back ? TAU : Math.PI);
    c.strokeStyle = 'rgba(201,204,255,' + (0.13 + 0.49 * rand()) + ')';
    c.lineWidth = 0.018 * r;
    c.stroke();
  }
  c.restore();
}
function globe(c, x, y, r, color, seed, bands, ringed, angle, large) {
  c.save();
  c.translate(x, y);
  glow(c, 0, 0, r * 2.3, color);
  if (ringed) rings(c, r, true);
  c.rotate(angle);
  c.drawImage(sphere(color, seed, bands, large), -r, -r, r * 2, r * 2);
  c.rotate(-angle);
  if (ringed) rings(c, r, false);
  c.restore();
}
function atlasBody(c, x, y, r, color, unit, star = false) {
  dot(c, x, y, r, '#0a1a29', color, unit * 1.5);
  if (star) {
    dot(c, x, y, r * 0.66, color);
    for (let i = 0; i < 16; i++) {
      const a = (TAU * i) / 16,
        e = r + (i % 4 ? 4 : 9) * unit;
      line(
        c,
        x + Math.cos(a) * (r + 2 * unit),
        y + Math.sin(a) * (r + 2 * unit),
        x + Math.cos(a) * e,
        y + Math.sin(a) * e,
        color,
        unit,
      );
    }
  } else {
    c.save();
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.clip();
    c.globalAlpha *= 0.88;
    for (let t = -2 * r; t < 2 * r; t += unit * 3.5)
      line(c, x + t - r, y + r, x + t + r, y - r, color, unit * 1.45);
    c.restore();
  }
}

// The landing illustration is independent of the live camera, with no hidden hit targets.
const orbitTilt = -0.38;
const projects = [
  [125, 0.85, 14, '#fc8e4c', 'first-steps'],
  [192, 3.48, 23, '#58ced9', 'pulsar'],
  [276, 5.64, 44, '#a58aec', 'nebula-ui'],
  [323, 2.56, 57, '#538eff', 'kepler-py'],
  [375, 1.22, 31, '#ffa780', 'starforge'],
  [446, 4.23, 19, '#e7a47c', 'moonbase'],
  [514, 1.67, 15, '#b7bbef', 'regex-zoo'],
];
function annotation(c, x, y, r, text, dir, above, unit) {
  const h = above ? -1 : 1;
  c.save();
  c.translate(x, y);
  c.scale(unit, unit);
  const d = (r * 0.78) / unit + 4;
  const a = dir * (d + 19),
    b = h * (d + 19);
  line(c, dir * d, h * d, a, b, '#d6dcff90');
  line(c, a, b, a + dir * 17, b, '#d6dcff90');
  dot(c, a + dir * 17, b, 2, '#dddfff');
  c.fillStyle = '#e2e4ff';
  c.font = '12px monospace';
  c.textAlign = dir === 1 ? 'left' : 'right';
  c.textBaseline = 'middle';
  c.fillText(text, a + dir * 26, b);
  c.restore();
}
// Regenerate the elliptical dust belt only on resize or theme changes.
let pathCache, pathKey;
function drawPaths(ctx, s, dpr, atlas) {
  const key = [s, dpr, atlas].join('/');
  if (pathKey !== key) {
    const scale = Math.min(s * dpr, 2);
    const c = surface(1050 * scale, 730 * scale),
      rand = random(570);
    c.scale(scale, scale);
    c.translate(525, 365);
    c.save();
    c.rotate(orbitTilt);
    for (const [a] of projects) {
      c.beginPath();
      c.ellipse(0, 0, a, a * 0.56, 0, 0, TAU);
      c.lineWidth = 0.9 / s;
      c.strokeStyle = atlas ? '#88d8f569' : '#bbc3ed61';
      c.stroke();
      if (atlas) {
        for (let n = 0; n < 120; n++) {
          const angle = (n * TAU) / 120;
          const X = a * Math.cos(angle),
            Y = a * 0.56 * Math.sin(angle);
          line(
            c,
            X,
            Y,
            X + Math.cos(angle) * (n % 5 ? 2 : 5),
            Y + Math.sin(angle) * (n % 5 ? 2 : 5),
            '#9fd7ec5c',
            0.8 / s,
          );
        }
      }
    }
    for (let i = 0; i < 2100; i++) {
      const a = rand() * TAU,
        r = 396 + (rand() + rand() - 1) * 34;
      c.globalAlpha = 0.12 + rand() * 0.56;
      dot(c, r * Math.cos(a), r * 0.56 * Math.sin(a), 0.3 + rand() ** 4 * 1.3, '#c5bdd6');
    }
    c.restore();
    pathCache = c.canvas;
    pathKey = key;
  }
  ctx.drawImage(pathCache, -525, -365, 1050, 730);
}
function hero(c, t, v, atlas) {
  const { width: w, height: h } = v;
  if (w <= 660 && h < 580) return;
  const small = w <= 760 && h >= 580;
  const s = small ? Math.min(w / 670, (h * 0.42) / 600) : Math.min(w / 1420, h / 850);
  c.save();
  c.translate(small ? w * 0.51 : w * 0.732, small ? h * 0.296 : h * 0.505);
  c.scale(s, s);
  drawPaths(c, s, v.dpr, atlas);
  if (atlas) atlasBody(c, 0, 0, 64, '#c8f4ff', 1 / s, true);
  else sunBody(c, 0, 0, 64, t);
  projects.forEach(([r, phase, size, color, name], i) => {
    const a = phase + 0.08 * Math.sin(t * 0.12 + i * 0.7);
    const x = r * (Math.cos(a) * Math.cos(orbitTilt) - Math.sin(a) * 0.56 * Math.sin(orbitTilt));
    const y = r * (Math.cos(a) * Math.sin(orbitTilt) + Math.sin(a) * 0.56 * Math.cos(orbitTilt));
    if (atlas) atlasBody(c, x, y, size, color, 1 / s);
    else globe(c, x, y, size, color, i * 0.14, i === 2 || i === 4, i === 2, Math.atan2(y, x) + 0.17, true);
    if ([2, 3, 4].includes(i)) {
      const m = t * 0.09 + i * 2.4;
      dot(c, x + Math.cos(m) * size * 1.65, y + Math.sin(m) * size * 1.5, 4.6, '#c4c4e0');
    }
    if (!small && s > 0.65 && ([2, 3, 4].includes(i) || (atlas && [5, 6].includes(i))))
      annotation(
        c,
        x,
        y,
        size,
        name,
        i === 4 || i === 1 || (i === 2 && w < 1350) ? -1 : 1,
        i === 2 || i === 5 || i === 1,
        1 / s,
      );
  });
  c.restore();
}

let lastScene,
  home,
  playback,
  obstacles = [];
const range = $('.timeline__range'),
  play = $('.timeline__play');
function syncUI(scene, view) {
  const landing = document.body.dataset.view !== 'system';
  if (landing !== home) {
    home = landing;
    $('.stage').inert = home;
  }
  if (lastScene !== scene) {
    lastScene = scene;
    const user = scene.user;
    $('#source').textContent = scene.isDemo ? 'Demo system' : '@' + user.login;
    $('#system').textContent = user.name;
    $('#stats').textContent =
      scene.planets.length +
      (scene.planets.length === 1 ? ' planet · ' : ' planets · ') +
      user.followers.toLocaleString('en') +
      (user.followers === 1 ? ' follower' : ' followers');
    $('#since').textContent = new Date(
      Math.min(scene.createdAt, ...scene.planets.map((p) => p.createdAt)),
    ).getFullYear();
    const key = $('#key'),
      langs = new Map();
    for (const p of scene.planets) {
      const name = p.language || 'Other';
      if (!langs.has(name)) langs.set(name, { color: p.color, n: 0 });
      langs.get(name).n++;
    }
    key.replaceChildren();
    const sorted = [...langs].sort((a, b) => b[1].n - a[1].n);
    for (const [name, { color }] of sorted.slice(0, 6)) {
      const row = document.createElement('li');
      row.style.setProperty('--language', color);
      row.textContent = name;
      key.append(row);
    }
    if (sorted.length > 6) {
      const row = document.createElement('li'),
        sub = document.createElement('small');
      sub.textContent = '+' + (sorted.length - 6) + ' more';
      row.append(sub);
      key.append(row);
    }
  }
  if (playback !== view.date) {
    playback = view.date;
    range.style.setProperty('--progress', range.value / 10 + '%');
  }
  const playing = play.textContent === 'Stop';
  if (playing !== play.parentElement.classList.contains('playing'))
    play.parentElement.classList.toggle('playing', playing);
}

export function drawBackground(c, scene, time, v) {
  syncUI(scene, v);
  const { width: w, height: h, dpr, zoom } = v;
  const atlas = v.mode === 'atlas';
  const t = v.reducedMotion ? 0 : time;
  const { canvas, stars } = currentSky(w, h, dpr, atlas, home);
  c.drawImage(canvas, 0, 0, w, h);
  for (const star of stars) {
    c.globalAlpha = 0.51 + 0.33 * Math.cos(t * 1.2 + star.phase);
    flare(c, star.x, star.y, 3 + star.phase * 0.5, '#eef0ff');
  }
  c.globalAlpha = 1;
  if (home) {
    hero(c, t, v, atlas);
    return;
  }
  // Give small objects a legible silhouette without eclipsing their neighbours.
  const visible = scene.planets.filter((p) => p.appear > 0);
  const starR = Math.max(scene.star.radius * zoom, Math.min(15, Math.min(w, h) * 0.019));
  scene.star.drawn = starR / zoom;
  obstacles = [[-starR, -starR, starR * 2, starR * 2]];
  for (const p of visible) {
    const x = p.x * zoom,
      y = p.y * zoom;
    let space = Math.hypot(x, y) - starR - 2;
    for (const q of visible)
      if (p !== q) space = Math.min(space, 0.46 * Math.hypot(x - q.x * zoom, y - q.y * zoom));
    const minR = Math.min(1.1, Math.min(w, h) * 0.0012);
    const r = Math.max(p.radius * zoom, Math.min(Math.max(3.2, space), 2.5 + minR * (2.5 + p.radius * 0.33)));
    p.drawn = r / zoom;
    obstacles.push([x - r - 3, y - r - 3, 2 * r + 6, 2 * r + 6]);
  }
  if (atlas) {
    const X = w / 2 - v.x * zoom,
      Y = h / 2 - v.y * zoom;
    line(c, 0, Y, w, Y, '#94dfee40');
    line(c, X, 0, X, h, '#94dfee40');
    c.font = '10px monospace';
    c.fillStyle = '#84bfd4';
    for (let i = 0; i < 12 && w > 760; i++) {
      const a = (TAU * i) / 12,
        r = scene.extent * zoom + 13;
      c.textAlign = 'center';
      c.fillText(i * 30 + '°', X + r * Math.sin(a), Y - r * Math.cos(a) + 4);
    }
  }
}
const active = (p) => p.hovered || p.selected;
function target(c, p, r, z) {
  if (!active(p)) return;
  c.save();
  c.translate(p.x, p.y);
  c.scale(1 / z, 1 / z);
  c.strokeStyle = '#ffffff';
  c.lineWidth = 1.5;
  for (let i = 0; i < 4; i++) {
    c.rotate(Math.PI / 2);
    c.beginPath();
    c.arc(0, 0, r * z + 7, -0.42, 0.42);
    c.stroke();
  }
  c.restore();
}
export function drawOrbit(c, p, time, v) {
  if (home) return;
  const { cx, cy, a, b, rotation } = p.orbit;
  c.globalAlpha = p.appear;
  c.beginPath();
  c.ellipse(cx, cy, a, b, rotation, 0, TAU);
  c.lineWidth = (active(p) ? 1.4 : 0.9) / v.zoom;
  c.strokeStyle = active(p) ? '#e6e8ff' : v.mode === 'atlas' ? '#97def859' : '#c2c9ff49';
  if (p.isArchived) c.setLineDash([4 / v.zoom, 5 / v.zoom]);
  c.stroke();
}
export function drawBelt(c, b, time, v) {
  if (home) return;
  c.fillStyle = v.mode === 'atlas' ? '#98cfec' : '#d6cafa';
  for (const a of b.rocks) {
    c.globalAlpha = 0.25 + 0.18 * a.radius;
    const r = Math.max((0.38 * a.radius) / v.zoom, a.radius);
    c.fillRect(a.x - r, a.y - r, r * 2, r * 2);
  }
}
export function drawStar(c, p, time, v) {
  if (home) return;
  const r = Math.max(p.radius, Math.min(15, Math.min(v.width, v.height) * 0.019) / v.zoom);
  if (v.mode === 'atlas') atlasBody(c, 0, 0, r, '#bdeeff', 1 / v.zoom, true);
  else sunBody(c, 0, 0, r, v.reducedMotion ? 0 : time);
  target(c, p, r, v.zoom);
}
function visibleRadius(p) {
  return p.drawn ?? p.radius;
}
function label(c, p, v, r, primary) {
  const z = v.zoom;
  c.save();
  c.scale(1 / z, 1 / z);
  const x = p.x * z,
    y = p.y * z;
  const limit = primary ? Math.min(32, Math.floor(v.width / 14)) : 16;
  const name = p.name.length > limit ? p.name.slice(0, limit - 1) + '…' : p.name;
  c.font = primary ? 'bold 13px monospace' : '12px monospace';
  const w = c.measureText(name).width + 16,
    h = primary ? 26 : 20;
  const X = (p.x - v.x) * z + v.width * 0.5,
    Y = (p.y - v.y) * z + v.height * 0.5;
  const dx = primary ? clamp(-w / 2, 6 - X, v.width - 6 - w - X) : x > 0 ? r * z + 6 : -w - r * z - 6;
  const dy = primary ? (Y < 130 ? r * z + 14 : -r * z - 14 - h) : -h / 2;
  if (!primary) {
    if (
      (X + dx < v.width * 0.23 && Y < v.height * 0.58) ||
      X + dx < 8 ||
      X + dx + w > v.width - 8 ||
      Y < 95 ||
      Y > v.height - 95 ||
      obstacles.some(([a, b, W, H]) => x + dx < a + W && x + dx + w > a && y + dy < b + H && y + dy + h > b)
    ) {
      c.restore();
      return;
    }
    obstacles.push([x + dx, y + dy, w, h]);
  }
  c.translate(x + dx, y + dy);
  if (primary) {
    c.fillStyle = '#101226f5';
    c.strokeStyle = '#ffffff57';
    c.lineWidth = 1;
    c.beginPath();
    c.roundRect(0, 0, w, h, 7);
    c.fill();
    c.stroke();
  } else {
    c.strokeStyle = '#070d1c';
    c.lineWidth = 3;
    c.strokeText(name, 8, h / 2 + 4);
  }
  c.fillStyle = primary ? '#fff' : v.mode === 'atlas' ? '#c3eaff' : '#e3dffc';
  c.fillText(name, 8, h / 2 + 4);
  c.restore();
}
export function drawPlanet(c, p, time, v) {
  if (home) return;
  const r = visibleRadius(p),
    atlas = v.mode === 'atlas';
  c.globalAlpha = p.appear;
  if (atlas) atlasBody(c, p.x, p.y, r, p.color === '#000080' ? '#6577ee' : p.color, 1 / v.zoom);
  else
    globe(
      c,
      p.x,
      p.y,
      r,
      p.color,
      p.seed,
      p.index % 3 === 0,
      p.index % 6 === 1,
      p.angle,
      r * v.zoom * v.dpr > 48,
    );
  target(c, p, r, v.zoom);
  if (!active(p) && v.width > 620 && (atlas || p.stars >= 1500 || r * v.zoom > 23)) label(c, p, v, r, false);
}
export function drawMoon(c, m, time, v) {
  if (home) return;
  const p = m.planet,
    z = v.zoom;
  const d = (visibleRadius(p) + Math.max(2 / z, 6) + m.index * Math.max(2 / z, 4)) / m.distance;
  const x = p.x + (m.x - p.x) * d,
    y = p.y + (m.y - p.y) * d;
  c.globalAlpha = p.appear * 0.86;
  dot(c, x, y, Math.max((0.52 * m.radius) / z, m.radius), '#d9dbf6');
}
export function drawLabel(c, p, time, v) {
  if (!home && !p.selected) label(c, p, v, visibleRadius(p), true);
}
export function drawComet(c, comet, time, v) {
  if (home) return;
  const { trail, x, y, life } = comet,
    z = v.zoom;
  for (let i = 1; i < trail.length; i++) {
    const a = trail[i - 1],
      b = trail[i],
      q = i / trail.length;
    c.globalAlpha = life * q * q;
    line(c, a.x, a.y, b.x, b.y, '#8cb6ff', (q * 4) / z);
  }
  c.globalAlpha = life;
  glow(c, x, y, 21 / z, '#77baff');
  dot(c, x, y, 3 / z, '#fff');
}
export function drawAim(c, aim, time, v) {
  if (home) return;
  const u = 1 / v.zoom;
  dot(c, aim.x, aim.y, 5 * u, '#fff');
  c.strokeStyle = '#cbe9ff';
  c.lineWidth = 1.5 * u;
  c.setLineDash([4 * u, 5 * u]);
  c.beginPath();
  for (const p of aim.path) c.lineTo(p.x, p.y);
  c.stroke();
}
