// Signing in and saving. Everything is stored in the website's own GitHub repository.
const API = 'https://api.github.com';
const KEY = 'maayin-admin';

export const site = await fetch('/admin/site.json', { cache: 'no-store' }).then((r) => r.json(), () => ({ repo: '', branch: 'main' }));
export let token = '';
try {
  token = sessionStorage.getItem(KEY) || '';
} catch {
  /* storage is blocked: signed in until the page closes */
}
const keep = (value) => {
  token = value;
  try {
    value ? sessionStorage.setItem(KEY, value) : sessionStorage.removeItem(KEY);
  } catch {
    /* see above */
  }
};
export const signOut = () => keep('');

export class Problem extends Error {}

async function call(path, { method = 'GET', body } = {}) {
  let response;
  try {
    response = await fetch(`${API}${path}`, {
      method,
      cache: 'no-store',
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new Problem('GitHub could not be reached. Check your internet connection and try again.');
  }
  if (response.status === 401) throw Object.assign(new Problem('Your sign-in has ended. Sign in again.'), { signedOut: true });
  if (!response.ok) throw Object.assign(new Problem(`GitHub did not accept this (error ${response.status}). Try again in a minute.`), { status: response.status });
  return response.json();
}
const repo = (path, options) => call(`/repos/${site.repo}${path}`, options);

/* The sign-in window belongs to Netlify, which asks GitHub. This page never sees a password. */
export function signIn() {
  const origin = 'https://api.netlify.com';
  const query = new URLSearchParams({ provider: 'github', site_id: location.hostname, scope: 'repo' });
  const popup = open(`${origin}/auth?${query}`, 'maayin-sign-in', 'width=640,height=720');
  if (!popup) return Promise.reject(new Problem('Your browser blocked the sign-in window. Allow pop-ups for this page and try again.'));
  return new Promise((resolve, reject) => {
    const done = (finish, value) => {
      removeEventListener('message', listen);
      clearInterval(watch);
      popup.close();
      finish(value);
    };
    const listen = (e) => {
      if (e.origin !== origin || e.source !== popup || typeof e.data !== 'string') return;
      if (e.data === 'authorizing:github') return popup.postMessage(e.data, origin);
      const answer = /^authorization:github:(success|error):(.*)$/s.exec(e.data);
      if (!answer) return;
      try {
        const data = JSON.parse(answer[2]);
        if (answer[1] === 'success' && data.token) {
          keep(data.token);
          return done(resolve);
        }
      } catch {
        /* falls through */
      }
      done(reject, new Problem('GitHub did not sign you in. Try again.'));
    };
    addEventListener('message', listen);
    let closed = 0;
    const watch = setInterval(() => {
      if (popup.closed && ++closed > 2) done(reject, new Problem('The sign-in window was closed before you finished.'));
    }, 400);
  });
}

export async function whoAmI() {
  const [user, info] = await Promise.all([call('/user'), repo('')]);
  if (!info.permissions?.push) throw Object.assign(new Problem(`The GitHub account ${user.login} may not edit this website. Ask the owner to add it as a collaborator.`), { signedOut: true });
  return user.login;
}

const decode = (base64) => new TextDecoder().decode(Uint8Array.from(atob(base64.replace(/\s/g, '')), (c) => c.charCodeAt(0)));
const encode = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(new Problem('A picture could not be read. Add it again.'));
    reader.readAsDataURL(blob);
  });
const head = async () => {
  const ref = await repo(`/git/ref/heads/${site.branch}`);
  const commit = await repo(`/git/commits/${ref.object.sha}`);
  const { tree } = await repo(`/git/trees/${commit.tree.sha}?recursive=1`);
  return { commit: ref.object.sha, tree: commit.tree.sha, files: new Map(tree.filter((f) => f.type === 'blob').map((f) => [f.path, f.sha])) };
};

/** Reads every content file: { docs: {path: data}, shas: {path: sha} } */
export async function load() {
  const { files } = await head();
  const docs = {};
  const shas = {};
  await Promise.all(
    [...files]
      .filter(([path]) => /^content\/[\w-]+\.json$/.test(path))
      .map(async ([path, sha]) => {
        try {
          docs[path] = JSON.parse(decode((await repo(`/git/blobs/${sha}`)).content));
          shas[path] = sha;
        } catch (e) {
          if (e instanceof Problem) throw e;
          /* a file that is not JSON is left alone */
        }
      }),
  );
  return { docs, shas };
}

/** Saves changed files, new pictures and deletions together, or nothing at all. */
export async function save({ docs, shas, pictures, remove, message }) {
  const now = await head();
  const clash = Object.keys(docs).filter((path) => now.files.get(path) !== shas[path]);
  if (clash.length) throw Object.assign(new Problem('Someone else published changes to the same page after you opened it. Reload this page to get their version, then make your changes again.'), { clash: true });
  // Only delete pictures if no other content has changed since: it might use them.
  const settled = Object.keys(shas).every((path) => now.files.get(path) === shas[path]);
  const tree = Object.entries(docs).map(([path, data]) => ({ path, mode: '100644', type: 'blob', content: `${JSON.stringify(data, null, 2)}\n` }));
  for (const [path, blob] of pictures) {
    const { sha } = await repo('/git/blobs', { method: 'POST', body: { content: await encode(blob), encoding: 'base64' } });
    tree.push({ path, mode: '100644', type: 'blob', sha });
  }
  if (settled) for (const path of remove) if (now.files.has(path)) tree.push({ path, mode: '100644', type: 'blob', sha: null });
  const made = await repo('/git/trees', { method: 'POST', body: { base_tree: now.tree, tree } });
  const commit = await repo('/git/commits', { method: 'POST', body: { message, tree: made.sha, parents: [now.commit] } });
  try {
    await repo(`/git/refs/heads/${site.branch}`, { method: 'PATCH', body: { sha: commit.sha, force: false } });
  } catch (e) {
    if (e.status === 422) throw new Problem('Someone else published at the same moment. Select Publish again.');
    throw e;
  }
  const after = await repo(`/git/trees/${made.sha}?recursive=1`);
  const fresh = new Map(after.tree.map((f) => [f.path, f.sha]));
  for (const path of Object.keys(shas)) if (docs[path]) shas[path] = fresh.get(path);
}
