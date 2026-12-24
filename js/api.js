// Public GitHub API without a key: 60 requests per hour per IP address, so answers are cached.
const API = 'https://api.github.com';
const CACHE_TTL = 60 * 60 * 1000;
const PER_PAGE = 100;
const MAX_PAGES = 3;

/** Accepts "name", "@name" and "https://github.com/name". Returns null if it cannot be a username. */
export function parseUsername(text) {
  const name = text.trim().replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '').replace(/^@/, '').replace(/[/?#].*$/, '');
  return /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i.test(name) ? name : null;
}

export async function loadProfile(login, signal) {
  const key = `gitorbit:v1:${login.toLowerCase()}`;
  const cached = readCache(key);
  if (cached && Date.now() - cached.savedAt < CACHE_TTL) return cached.profile;
  try {
    const user = await request(`/users/${login}`, signal);
    const repos = [];
    for (let page = 1; page <= MAX_PAGES; page++) {
      const batch = await request(`/users/${login}/repos?per_page=${PER_PAGE}&sort=pushed&page=${page}`, signal);
      repos.push(...batch);
      if (batch.length < PER_PAGE) break;
    }
    const profile = { isDemo: false, user: toUser(user), repos: repos.map(toRepo) };
    writeCache(key, profile);
    return profile;
  } catch (error) {
    // An old copy is better than an error, except when the user is really gone.
    if (cached && error.name !== 'AbortError' && error.code !== 'not-found') return { ...cached.profile, isStale: true };
    throw error;
  }
}

async function request(path, signal) {
  let response;
  try {
    response = await fetch(API + path, { signal, headers: { Accept: 'application/vnd.github+json' } });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw failure('network', 'Could not reach GitHub. Check your connection and try again.');
  }
  if (response.ok) return response.json();
  if (response.status === 404) throw failure('not-found', 'GitHub has no user with this name.');
  if (response.status === 403 || response.status === 429) {
    const reset = Number(response.headers.get('x-ratelimit-reset')) * 1000;
    const minutes = Math.max(1, Math.ceil((reset - Date.now()) / 60000));
    throw failure('rate-limit', `GitHub request limit reached. Try again ${reset ? `in ${minutes} min` : 'later'}, or explore the demo.`);
  }
  throw failure('server', `GitHub answered with an error (${response.status}). Try again later.`);
}

const failure = (code, message) => Object.assign(new Error(message), { code });
const githubUrl = (url) => (typeof url === 'string' && url.startsWith('https://github.com/') ? url : null);

const toUser = (u) => ({
  login: u.login, name: u.name || u.login, bio: u.bio, avatar: u.avatar_url, url: githubUrl(u.html_url),
  followers: u.followers, publicRepos: u.public_repos, createdAt: Date.parse(u.created_at),
});

const toRepo = (r) => ({
  id: r.id, name: r.name, description: r.description, url: githubUrl(r.html_url), language: r.language,
  stars: r.stargazers_count, forks: r.forks_count, isFork: r.fork, isArchived: r.archived,
  createdAt: Date.parse(r.created_at), pushedAt: Date.parse(r.pushed_at || r.created_at),
});

function readCache(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

function writeCache(key, profile) {
  try {
    localStorage.setItem(key, JSON.stringify({ savedAt: Date.now(), profile }));
  } catch {
    // Storage is full or blocked: the site works without the cache.
  }
}
