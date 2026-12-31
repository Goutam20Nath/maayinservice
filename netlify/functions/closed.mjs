// Puts a website under construction and opens it again. Only the owner can.
import { fromUs, notAllowed, reply, signedOut, text, who } from '../lib/team.mjs';
import { SITES, WORDS, closedNow, setClosed } from '../lib/closed.mjs';

const known = (closed) => Object.fromEntries(SITES.filter((s) => closed[s]).map((s) => [s, closed[s]]));

export default async (request) => {
  const query = new URL(request.url).searchParams;
  // Pages that are already open in a browser ask this before they send a form.
  if (request.method === 'GET' && !query.size) return reply(200, { closed: Object.keys(known(await closedNow())) });
  const user = await who(request);
  if (!user) return signedOut();
  if (request.method === 'GET') return reply(200, query.has('me') ? { staff: true } : { sites: SITES, words: WORDS, closed: known(await closedNow()) });
  if (request.method !== 'PUT' || !fromUs(request)) return reply(405, { message: 'Not supported.' });
  if (!user.owner) return notAllowed();
  const body = await request.json().catch(() => null);
  const sites = body?.site === 'all' ? SITES : SITES.filter((s) => s === body?.site);
  if (!sites.length || typeof body.closed !== 'boolean') return reply(400, { message: 'Choose which website.' });
  return reply(200, { closed: known(await setClosed(sites, body.closed, user.name, body.message === undefined ? undefined : text(body.message, 300))) });
};
export const config = { path: '/api/closed' };
