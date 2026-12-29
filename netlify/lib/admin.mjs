// Decides who counts as an admin: people whose GitHub account may edit this website's repository.
import { createHash } from 'node:crypto';
import site from '../site.json' with { type: 'json' };

const known = new Map(); // hash of the sign-in -> { login, until }
export async function signedIn(request) {
  const token = /^Bearer ([\w.-]{10,400})$/.exec(request.headers.get('authorization') ?? '')?.[1];
  if (!token || !/^[\w.-]+\/[\w.-]+$/.test(site.repo)) return null;
  const hash = createHash('sha256').update(token).digest('hex');
  const seen = known.get(hash);
  if (seen && seen.until > Date.now()) return seen.login;
  known.delete(hash);
  const ask = (path) =>
    fetch(`https://api.github.com${path}`, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'maayin-website' } });
  const [repo, user] = await Promise.all([ask(`/repos/${site.repo}`), ask('/user')]);
  if (!repo.ok || !user.ok) return null;
  if ((await repo.json()).permissions?.push !== true) return null;
  const { login } = await user.json();
  if (known.size > 200) known.clear();
  known.set(hash, { login, until: Date.now() + 2 * 60 * 1000 });
  return login;
}
