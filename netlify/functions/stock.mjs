// Stock for admins.
import { notAllowed, signedOut, who } from '../lib/team.mjs';
import { count, readStock } from '../lib/stock.mjs';
import { mailReady } from '../lib/mail.mjs';
import { shops } from '../lib/shops.mjs';
import { variantsOf } from '../../catalogue.mjs';

const reply = (status, body) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const whole = (v) => Number.isInteger(v) && v >= -100000 && v <= 100000;

export default async (request) => {
  const user = await who(request);
  if (!user) return signedOut();
  if (!user.any('orders')) return notAllowed();
  if (request.method === 'GET') return reply(200, { email: mailReady(), stock: Object.fromEntries(await Promise.all([...shops.keys()].filter((id) => user.can('orders', id)).map(async (id) => [id, await readStock(id)]))) });
  if (request.method !== 'PUT') return reply(405, { message: 'Not supported.' });
  const body = await request.json().catch(() => null);
  if (shops.has(body?.shop) && !user.can('orders', body.shop)) return notAllowed();
  const p = shops.get(body?.shop)?.products.find((x) => x.ref === body.ref);
  if (!p) return reply(404, { message: 'This product is not on the website yet. Publish it first, wait a minute, then set its stock.' });
  if (body.stop === true) return reply(200, { items: await count(body.shop, p.ref, { stop: true }) });
  const valid = new Set(variantsOf(p));
  const counts = Object.entries(body.counts ?? {});
  if (!counts.every(([v]) => valid.has(v))) return reply(400, { message: 'The choices of this product are not on the website yet. Publish them, wait a minute, then set the stock.' });
  if (!counts.every(([, c]) => whole(c?.from) && whole(c?.to) && c.to >= 0)) return reply(400, { message: 'Type whole numbers, 0 or more.' });
  if (body.low !== undefined && !(whole(body.low) && body.low >= 0)) return reply(400, { message: 'Type a whole number for the warning.' });
  return reply(200, { items: await count(body.shop, p.ref, { counts: Object.fromEntries(counts), low: body.low }) });
};
export const config = { path: '/api/stock' };
