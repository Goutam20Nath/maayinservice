// Ratings. Anyone can read them; only someone who bought the product can write one.
import { randomBytes } from 'node:crypto';
import { notAllowed, signedOut, who } from '../lib/team.mjs';
import { all, open, revise } from '../lib/blobs.mjs';
import { ID, byKey, orders } from '../lib/orders.mjs';
import { shops } from '../lib/shops.mjs';
import { isClosed } from '../lib/closed.mjs';
import { words } from '../../words.js';

const tx = words('messages');

const reply = (status, body, cache = 'no-store') => Response.json(body, { status, headers: { 'Cache-Control': cache } });
const text = (v, most) => (typeof v === 'string' ? v.trim().slice(0, most) : '');
const store = () => open('reviews');
const find = (shop, ref) => shops.get(shop)?.products.find((p) => p.ref === ref);

async function save(shop, ref, change) {
  const doc = await revise(store(), `list/${shop}/${ref}`, { shop, ref, list: [] }, change);
  const shown = doc.list.filter((r) => !r.hidden);
  await revise(store(), `summary/${shop}`, {}, (s) => {
    if (shown.length) s[ref] = { count: shown.length, average: Math.round((shown.reduce((n, r) => n + r.rating, 0) / shown.length) * 10) / 10 };
    else delete s[ref];
  });
  return doc;
}

export default async (request) => {
  const query = new URL(request.url).searchParams;
  if (request.method === 'GET' && !query.has('all')) {
    const [shop, ref] = [query.get('shop'), query.get('product')];
    if (!find(shop, ref)) return reply(404, { message: tx('No such product.') });
    const doc = await store().get(`list/${shop}/${ref}`, { type: 'json' });
    const reviews = (doc?.list ?? []).filter((r) => !r.hidden).sort((a, b) => b.at.localeCompare(a.at));
    return reply(200, { reviews: reviews.slice(0, 100).map(({ rating, text: words, name, at, reply: answer }) => ({ rating, text: words, name, at, reply: answer })) }, 'public, max-age=15');
  }

  if (request.method === 'POST') {
    const body = await request.json().catch(() => null);
    const product = find(body?.shop, body?.product);
    if (!product) return reply(400, { message: tx('This product could not be found.') });
    if (await isClosed(body.shop)) return reply(503, { message: tx('This shop is under construction. Please send your review later.') });
    if (!Number.isInteger(body.rating) || body.rating < 1 || body.rating > 5) return reply(400, { message: tx('Choose from 1 to 5 stars.') });
    const number = text(body.order, 20).toUpperCase();
    const order = body.key ? await byKey(body.key) : ID.test(number) ? await orders().get(number, { type: 'json' }) : null;
    const theirs = order && (body.key || (order.customer.email && order.customer.email.toLowerCase() === text(body.email, 254).toLowerCase()));
    const bought = theirs && order.shop === body.shop && order.status !== 'cancelled' && !order.test && (order.paidAt || order.status === 'sent') && order.lines.some((l) => l.ref === product.ref);
    if (!bought) return reply(403, { message: tx('We could not match this to a finished order with this product. Check the order number and the email address you ordered with.') });
    const review = { id: randomBytes(6).toString('hex'), order: order.id, rating: body.rating, text: text(body.text, 1500), name: text(body.name, 40) || tx('Maayin customer'), at: new Date().toISOString(), hidden: false, reason: '', reply: '' };
    // One review for each order and product. Sending again replaces the first.
    let kept = false;
    await save(body.shop, product.ref, (d) => {
      const at = d.list.findIndex((r) => r.order === order.id);
      kept = at >= 0 && d.list[at].hidden;
      if (kept) return false;
      if (at >= 0) d.list[at] = { ...review, id: d.list[at].id, reply: d.list[at].reply };
      else d.list.push(review);
      return true;
    });
    return kept ? reply(403, { message: tx('This review can no longer be changed. Contact us if you have a question.') }) : reply(200, {});
  }

  const user = await who(request);
  if (!user) return signedOut();
  if (!user.any('orders')) return notAllowed();
  if (request.method === 'GET') return reply(200, { reviews: (await all(store(), 'list/')).filter((d) => user.can('orders', d.shop)).flatMap((d) => d.list.map((r) => ({ ...r, shop: d.shop, ref: d.ref }))) });
  if (request.method === 'PUT') {
    const body = await request.json().catch(() => null);
    if (!shops.has(body?.shop) || !/^[\p{L}\p{N}-]{1,200}$/u.test(body.ref ?? '')) return reply(400, { message: tx('This review could not be found.') });
    if (!user.can('orders', body.shop)) return notAllowed();
    if (body.hidden === true && !['spam', 'abuse', 'private', 'wrong'].includes(body.reason)) return reply(400, { message: tx('Choose a reason for hiding it.') });
    let found = false;
    await save(body.shop, body.ref, (d) => {
      const r = d.list.find((x) => x.id === body.id);
      if (!r) return false;
      found = true;
      r.hidden = body.hidden === true;
      r.reason = r.hidden ? body.reason : '';
      r.reply = text(body.reply, 1000);
      return true;
    });
    return found ? reply(200, {}) : reply(404, { message: tx('This review could not be found.') });
  }
  return reply(405, { message: tx('Not supported.') });
};
export const config = { path: '/api/reviews', rateLimit: { windowLimit: 60, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
