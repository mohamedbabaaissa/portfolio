import * as saved from 'virtual:snapshot';
import { API_URL } from './config';

// The backend sends image paths like /api/img/abc.png. Point them at the backend address.
// Pictures already copied into the site load from there, which is much faster.
const asset = (path) => (path ? saved.images[path] || `${API_URL}${path}` : '');
const fixProject = (p) => ({ ...p, tags: p.tags || [], image: asset(p.image) });
const fixProfile = (p) => ({ ...p, photo: asset(p.photo) });
const fixData = (d) => ({ profile: fixProfile(d.profile), projects: d.projects.map(fixProject) });

// Long enough for a 30 s answer or a sleeping server to wake up.
const TIMEOUT_MS = 60000;
// A 4 MB image on slow mobile data can take well over a minute.
const UPLOAD_TIMEOUT_MS = 180000;
// Automatic retries are for reading only. Changes are retried by the person.
const RETRY_DELAYS_MS = [1000, 3000];

const MESSAGES = {
  offline: 'You are offline. Check your connection, then try again.',
  network: 'Cannot reach the server. Check your connection. On public Wi-Fi you may need to sign in first.',
  timeout: 'The server did not answer in time. Try again.',
  blocked: 'Got a web page instead of data. If you are on hotel or public Wi-Fi, open its sign-in page, then try again.',
  server: 'Something went wrong on the server. Try again.',
};
// After a failed change we cannot know whether the server got it.
const UNSURE = ' It may or may not have saved. What you typed is still here, and trying again is safe.';

function failure(kind, status, message) {
  const err = new Error(message || MESSAGES[kind]);
  err.kind = kind;
  err.status = status;
  return err;
}

async function attempt(path, options, valid) {
  const controller = new AbortController();
  const limit = options.body instanceof FormData ? UPLOAD_TIMEOUT_MS : TIMEOUT_MS;
  const timer = setTimeout(() => controller.abort(), limit);
  let res;
  let text;
  try {
    res = await fetch(`${API_URL}${path}`, {
      credentials: 'include', // send the login cookie, also when the backend is on another address
      ...options,
      signal: controller.signal,
    });
    text = await res.text(); // the time limit also covers a download that stalls halfway
  } catch {
    if (controller.signal.aborted) throw failure('timeout');
    throw failure(navigator.onLine === false ? 'offline' : 'network');
  } finally {
    clearTimeout(timer);
  }

  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    // not JSON
  }
  if (res.ok) {
    if (!data || !valid(data)) throw failure('blocked', res.status);
    return data;
  }
  if (!data?.error) throw failure(res.status >= 500 ? 'server' : 'blocked', res.status);
  if (res.status === 401 && path.startsWith('/api/admin') && !path.endsWith('/login')) {
    window.dispatchEvent(new Event('session-expired'));
  }
  throw failure(res.status >= 500 ? 'server' : 'http', res.status, data.error);
}

const canRetry = (err) => err.kind === 'network' || [502, 503, 504].includes(err.status);

async function request(path, valid, options = {}) {
  const method = (options.method || 'GET').toUpperCase();

  // Properly merge headers so Content-Type and X-Requested-With don't overwrite each other
  const headers = {
    ...(method !== 'GET' ? { 'X-Requested-With': 'portfolio' } : {}),
    ...(options.headers || {}),
  };

  for (let i = 0; ; i += 1) {
    try {
      return await attempt(path, { ...options, method, headers }, valid);
    } catch (err) {
      if (method === 'GET' && i < RETRY_DELAYS_MS.length && canRetry(err)) {
        await new Promise((resolve) => setTimeout(resolve, RETRY_DELAYS_MS[i]));
        continue;
      }
      const unsure = method !== 'GET' && !path.endsWith('/login') && ['network', 'timeout', 'server'].includes(err.kind);
      if (unsure) err.message += UNSURE;
      throw err;
    }
  }
}

const isOk = (d) => d.ok === true;
const isData = (d) => Boolean(d.profile) && Array.isArray(d.projects);
const isProfile = (d) => typeof d.name === 'string';
const isProject = (d) => typeof d.id === 'string';

const json = (method, body) => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

// The content as it was when the site was last built, or null.
export const savedData = saved.data && isData(saved.data) ? fixData(saved.data) : null;

export const api = {
  public: () => request('/api/public', isData).then(fixData),
  me: () => request('/api/admin/me', isOk),
  login: (username, password) => request('/api/admin/login', isOk, json('POST', { username, password })),
  logout: () => request('/api/admin/logout', isOk, { method: 'POST' }),
  data: () => request('/api/admin/data', isData).then(fixData),
  saveProfile: (form) => request('/api/admin/profile', isProfile, { method: 'PUT', body: form }).then(fixProfile),
  createProject: (form) => request('/api/admin/projects', isProject, { method: 'POST', body: form }).then(fixProject),
  updateProject: (id, form) =>
    request(`/api/admin/projects/${id}`, isProject, { method: 'PUT', body: form }).then(fixProject),
  // "Already gone" means the delete worked, for example on a second try after a lost reply.
  deleteProject: (id) =>
    request(`/api/admin/projects/${id}`, isOk, { method: 'DELETE' }).catch((err) => {
      if (err.status !== 404 || err.kind !== 'http') throw err;
    }),
};

export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

// Returns an error message, or '' when the file is fine.
export function checkImage(file) {
  if (!IMAGE_TYPES.includes(file.type)) return 'Use a JPG, PNG, WebP or GIF image.';
  if (file.size > MAX_IMAGE_BYTES) return 'That image is larger than 4 MB.';
  return '';
}