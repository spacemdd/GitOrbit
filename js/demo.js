// Demo profile for testing the design. Dates are relative to today, so it never goes stale.
// [name, language, stars, forks, created days ago, pushed days ago, description, extra]
const REPOS = [
  ['starforge', 'Rust', 48200, 3100, 2900, 0.2, 'A tiny game engine for very large universes.'],
  ['nebula-ui', 'TypeScript', 12400, 860, 1900, 1, 'Interface components that glow only when they should.'],
  ['dotfiles', 'Shell', 34, 5, 3300, 2, 'My Arch Linux setup. Works on my machine.'],
  ['orbit-notes', 'JavaScript', 210, 18, 700, 4, 'Plain-text notes with links between them.'],
  ['pulsar', 'Go', 5300, 410, 1500, 9, 'Small and predictable job queue.'],
  ['kepler-py', 'Python', 1890, 240, 2300, 15, 'Orbital mechanics for people who forgot the maths.'],
  ['tiny-shader-lab', 'GLSL', 640, 37, 900, 22, 'One shader a day, until I run out of days.'],
  ['first-steps', 'HTML', 0, 0, 40, 30, null],
  ['cosmic-weather', 'Vue', 76, 9, 620, 41, 'Прогноз погоды для планет, где никто не живёт 🪐'],
  ['linux-tweaks', 'C', 3, 120, 1100, 60, 'A fork with a few experiments.', { isFork: true }],
  ['wavefront', 'C++', 2750, 330, 2700, 75, 'Audio synthesis playground.'],
  ['a-repository-with-an-extremely-long-name-to-test-how-the-card-and-labels-behave', 'Kotlin', 12, 1, 480, 95,
    'This description is long on purpose. It checks how the card wraps several lines of text, how it scrolls on a small screen, and whether anything important gets pushed out of view when a maintainer has a lot to say.'],
  ['moonbase', 'Swift', 415, 28, 1300, 130, 'Home dashboard for a tablet on the wall.'],
  ['regex-zoo', 'Haskell', 98, 4, 1700, 170, 'Strange patterns, safely behind glass.'],
  ['awesome-comets', null, 7600, 900, 2100, 210, 'A curated list without a primary language.'],
  ['pixel-garden', 'Lua', 57, 3, 1000, 260, 'Plants grow while you are away.'],
  ['paper-rockets', 'Jupyter Notebook', 130, 45, 1250, 330, 'Notebooks from a summer course.'],
  ['blog', 'Svelte', 8, 0, 1600, 400, 'Written twice a year.'],
  ['old-website', 'PHP', 2, 1, 3500, 1500, 'Kept for sentimental reasons.', { isArchived: true }],
  ['homework-2016', 'Java', 1, 0, 3650, 2100, null, { isArchived: true }],
];

const DAY = 86400000;

export function demoProfile(now = Date.now()) {
  return {
    isDemo: true,
    user: {
      login: 'demo', name: 'Demo Nebula', bio: 'Invented profile for exploring GitOrbit.', avatar: null, url: null,
      followers: 1280, publicRepos: REPOS.length, createdAt: now - 3800 * DAY,
    },
    repos: REPOS.map(([name, language, stars, forks, created, pushed, description, extra], i) => ({
      id: i + 1, name, language, stars, forks, description, url: null, isFork: false, isArchived: false,
      createdAt: now - created * DAY, pushedAt: now - pushed * DAY, ...extra,
    })),
  };
}
