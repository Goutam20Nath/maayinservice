// Reads and publishes the website's content. Only this function can write to GitHub, and only content and pictures.
import { isDeepStrictEqual as same } from 'node:util';
import site from '../site.json' with { type: 'json' };
import built from '../content.json' with { type: 'json' };
import { notAllowed, reply, signedOut, who } from '../lib/team.mjs';

const token = () => (process.env.PUBLISH_TOKEN ?? '').trim();
const DOC = /^content\/[\w-]+\.json$/;
const PICTURE = /^static\/uploads\/[\w-][\w.-]*\.(jpg|jpeg|png|webp)$/;
const MISSING = 'Publishing is not connected yet. Add PUBLISH_TOKEN in Netlify. The README explains how.';
class Trouble extends Error {}

async function repo(path, body, method = body ? 'POST' : 'GET') {
  let response;
  try {
    response = await fetch(`https://api.github.com/repos/${site.repo}${path}`, {
      method,
      headers: { Authorization: `Bearer ${token()}`, Accept: 'application/vnd.github+json', 'User-Agent': 'maayin-website' },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new Trouble('GitHub could not be reached. Try again in a minute.');
  }
  if (response.ok) return response.json();
  console.error('GitHub refused:', method, path, response.status);
  if ([401, 403, 404].includes(response.status)) throw new Trouble('GitHub did not accept the PUBLISH_TOKEN saved in Netlify. It may have expired. The README explains how to make a new one.');
  throw Object.assign(new Trouble('GitHub did not accept this. Try again in a minute.'), { status: response.status });
}
const head = async () => {
  const ref = await repo(`/git/ref/heads/${site.branch}`);
  const commit = await repo(`/git/commits/${ref.object.sha}`);
  const { tree } = await repo(`/git/trees/${commit.tree.sha}?recursive=1`);
  return { commit: ref.object.sha, tree: commit.tree.sha, files: new Map(tree.filter((f) => f.type === 'blob').map((f) => [f.path, f.sha])) };
};
const read = async (sha) => Buffer.from((await repo(`/git/blobs/${sha}`)).content, 'base64').toString('utf8');

/** Whether this person may save this file as it is now. */
function allowed(user, path, before, after) {
  if (user.owner) return true;
  const name = path.slice(8, -5);
  const shop = /^(baby|bazaar|pets)-products$/.exec(name)?.[1];
  if (shop) return user.can('products', shop);
  // The page texts hold the consultation prices.
  if (name === 'improvement' || name === 'interior') return user.can('products', name);
  // These two are shared, so only the parts of someone's own business may differ.
  const others = { services: (x) => x.kind, gallery: (x) => (x.page === 'both' ? '' : x.page) }[name];
  if (!others || !user.any('products')) return false;
  const mine = (x) => user.can('products', others(x)) || (user.can('products', 'improvement') && user.can('products', 'interior'));
  const list = { services: 'services', gallery: 'photos' }[name];
  const rest = (doc) => ({ ...doc, [list]: (Array.isArray(doc?.[list]) ? doc[list] : []).filter((x) => !mine(x)) });
  return same(rest(before), rest(after));
}

export default async (request) => {
  const user = await who(request);
  if (!user) return signedOut();
  try {
    if (request.method === 'GET') {
      if (!token()) return reply(200, { docs: built, shas: {}, ready: false, why: MISSING });
      const { files } = await head();
      const paths = [...files.keys()].filter((p) => DOC.test(p));
      const docs = {};
      await Promise.all(
        paths.map(async (p) => {
          try {
            docs[p] = JSON.parse(await read(files.get(p)));
          } catch (e) {
            if (e instanceof Trouble) throw e; /* a file that is not JSON is left alone */
          }
        }),
      );
      return reply(200, { docs, shas: Object.fromEntries(Object.keys(docs).map((p) => [p, files.get(p)])), ready: true });
    }
    if (!user.any('products')) return notAllowed();
    if (!token()) return reply(503, { message: MISSING });

    if (request.method === 'POST') {
      const picture = Buffer.from(await request.arrayBuffer());
      if (picture.length > 5e6 || picture.length < 100 || !(picture.readUInt16BE(0) === 0xffd8 || picture.readUInt32BE(0) === 0x89504e47)) return reply(400, { message: 'A picture could not be used. Add it again.' });
      return reply(200, { sha: (await repo('/git/blobs', { content: picture.toString('base64'), encoding: 'base64' })).sha });
    }
    if (request.method !== 'PUT') return reply(405, { message: 'Not supported.' });

    const body = (await request.json().catch(() => null)) ?? {};
    const docs = Object.entries(body.docs ?? {});
    const pictures = Object.entries(body.pictures ?? {});
    const remove = Array.isArray(body.remove) ? body.remove.filter((p) => PICTURE.test(p)) : [];
    if (!docs.length || docs.length > 40 || pictures.length > 100 || remove.length > 200) return reply(400, { message: 'There is nothing to publish.' });
    if (!docs.every(([p, d]) => DOC.test(p) && d && typeof d === 'object' && !Array.isArray(d)) || !pictures.every(([p, sha]) => /^static\/uploads\/[\w-][\w.-]*\.(jpg|png)$/.test(p) && /^[0-9a-f]{40}$/.test(sha))) return reply(400, { message: 'These changes could not be read. Reload the page and try again.' });

    const now = await head();
    if (docs.some(([p]) => !now.files.has(p) || now.files.get(p) !== body.shas?.[p])) return reply(409, { message: 'Someone else published changes to the same page after you opened it. Reload this page to get their version, then make your changes again.' });
    for (const [p, after] of docs) if (!allowed(user, p, user.owner ? null : JSON.parse(await read(now.files.get(p))), after)) return notAllowed();
    if (pictures.some(([p]) => now.files.has(p))) return reply(409, { message: 'A picture with this name exists already. Add the picture again.' });

    const tree = docs.map(([path, data]) => ({ path, mode: '100644', type: 'blob', content: `${JSON.stringify(data, null, 2)}\n` }));
    for (const [path, sha] of pictures) tree.push({ path, mode: '100644', type: 'blob', sha });
    if (remove.length) {
      // Delete a picture only when nothing on the website uses it any more.
      const fresh = new Map(docs);
      const texts = await Promise.all([...now.files].filter(([p]) => DOC.test(p)).map(([p, sha]) => (fresh.has(p) ? JSON.stringify(fresh.get(p)) : read(sha))));
      for (const path of new Set(remove)) if (now.files.has(path) && !texts.some((t) => t.includes(path.slice(6)))) tree.push({ path, mode: '100644', type: 'blob', sha: null });
    }
    const made = await repo('/git/trees', { base_tree: now.tree, tree });
    const commit = await repo('/git/commits', { message: `Update ${docs.map(([p]) => p.slice(8, -5)).join(', ')} from the admin page`, tree: made.sha, parents: [now.commit] });
    try {
      await repo(`/git/refs/heads/${site.branch}`, { sha: commit.sha, force: false }, 'PATCH');
    } catch (e) {
      if (e.status === 422) return reply(409, { message: 'Someone else published at the same moment. Select Publish again.' });
      throw e;
    }
    const after = new Map((await repo(`/git/trees/${made.sha}?recursive=1`)).tree.map((f) => [f.path, f.sha]));
    return reply(200, { shas: Object.fromEntries(docs.map(([p]) => [p, after.get(p)])) });
  } catch (e) {
    if (!(e instanceof Trouble)) console.error(e);
    // Orders, tickets and the rest go on working while GitHub does not. Only publishing has to wait.
    else if (request.method === 'GET') return reply(200, { docs: built, shas: {}, ready: false, why: e.message });
    return reply(502, { message: e instanceof Trouble ? e.message : 'Something went wrong. Try again in a minute.' });
  }
};
export const config = { path: '/api/content' };
