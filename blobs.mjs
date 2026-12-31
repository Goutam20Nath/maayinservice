import { getStore } from '@netlify/blobs';

export const open = (name) => getStore({ name, consistency: 'strong' });

/** Changes one saved document safely, even when two people save at once. "change" returns false to stop. */
export async function revise(store, key, empty, change) {
  for (let tries = 0; tries < 12; tries++) {
    const old = await store.getWithMetadata(key, { type: 'json' });
    const next = structuredClone(old?.data ?? empty);
    if (change(next) === false) return next;
    const saved = await store.setJSON(key, next, old ? { onlyIfMatch: old.etag } : { onlyIfNew: true });
    if (saved.modified) return next;
    await new Promise((done) => setTimeout(done, 20 + Math.random() * 60));
  }
  throw new Error(`${key} is too busy`);
}

/** Every document whose key starts with a prefix. */
export async function all(store, prefix = '') {
  const { blobs } = await store.list({ prefix });
  const found = [];
  for (let n = 0; n < blobs.length; n += 25) found.push(...(await Promise.all(blobs.slice(n, n + 25).map((b) => store.get(b.key, { type: 'json' })))));
  return found.filter(Boolean);
}
