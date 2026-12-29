// Opens and publishes the website's content. The server does the saving, so nobody needs a GitHub account.
import { Problem, api, ask } from './api.js';

export const load = () => api('', 'GET', undefined, '/api/content');

/** Saves changed files, new pictures and deletions together, or nothing at all. */
export async function save({ docs, shas, pictures, remove }) {
  const sent = {};
  for (const [path, blob] of pictures) sent[path] = (await ask('/api/content', { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: blob })).sha;
  const mine = Object.fromEntries(Object.keys(docs).map((p) => [p, shas[p]]));
  const answer = await api('', 'PUT', { docs, shas: mine, pictures: sent, remove }, '/api/content');
  if (!answer.shas) throw new Problem('The website did not answer. Reload the page to see whether it was published.');
  Object.assign(shas, answer.shas);
}
