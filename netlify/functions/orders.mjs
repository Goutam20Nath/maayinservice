// Orders for admins.
import { notAllowed, signedOut, who } from '../lib/team.mjs';
import { all } from '../lib/blobs.mjs';
import { ID, confirm, create, noteMail, orders, settleAll } from '../lib/orders.mjs';
import { price, shops } from '../lib/shops.mjs';
import { move } from '../lib/stock.mjs';
import { stripeMode, taxOn } from '../../catalogue.mjs';
import { mailOrderUpdate, mailReady } from '../lib/mail.mjs';

const reply = (status, body) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const STATUS = ['new', 'packed', 'sent', 'cancelled'];
const text = (v, most) => (typeof v === 'string' ? v.trim().slice(0, most) : '');
const amount = (v) => Math.min(1e6, Math.max(0, Math.round((Number(v) || 0) * 100) / 100));

/** Whether Stripe is ready to add sales tax, and in which states. */
async function taxState() {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  const wanted = [...shops.values()].some(({ shop }) => shop.visible !== false && taxOn(shop));
  if (!stripeMode(key) || !wanted) return { state: 'off' };
  const ask = async (path) => {
    const response = await fetch(`https://api.stripe.com/v1/tax/${path}`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(6000) });
    if (!response.ok) throw new Error(String(response.status));
    return response.json();
  };
  try {
    const [set, places] = await Promise.all([ask('settings'), ask('registrations?status=active&limit=100')]);
    const states = [...new Set((places.data ?? []).filter((r) => r.country === 'US').map((r) => r.country_options?.us?.state).filter(Boolean))].sort();
    return { state: set.status !== 'active' ? 'setup' : states.length ? 'on' : 'nowhere', states, test: stripeMode(key) === 'test' };
  } catch (error) {
    console.error('Stripe tax settings could not be read:', error.message);
    return { state: 'unknown' };
  }
}

export default async (request) => {
  const user = await who(request);
  if (!user) return signedOut();
  if (!user.any('orders')) return notAllowed();
  const query = new URL(request.url).searchParams;
  const id = query.get('id') ?? '';
  if (id && !ID.test(id)) return reply(400, { message: 'That order number is not valid.' });

  if (request.method === 'GET') {
    if (query.has('tax')) return reply(200, await taxState());
    await settleAll(10).catch(() => {});
    return reply(200, { orders: (await all(orders(), 'O-')).filter((o) => user.can('orders', o.shop)), email: mailReady() });
  }

  const body = request.method === 'DELETE' ? {} : await request.json().catch(() => null);
  if (!body) return reply(400, { message: 'The order could not be read. Try again.' });

  if (request.method === 'POST') {
    if (!shops.has(body.shop)) return reply(400, { message: 'Choose a shop.' });
    if (!user.can('orders', body.shop)) return notAllowed();
    const { lines, problem } = price(body.shop, body.lines);
    if (problem) return reply(400, { message: problem === 'Your bag is empty or has too many different items.' ? 'Add at least one product.' : problem });
    const order = await create({ shop: body.shop, source: 'manual', paid: body.paid === true, lines, delivery: amount(body.delivery), tax: amount(body.tax), customer: body.customer, note: body.note });
    return reply(200, { order });
  }

  const old = id && (await orders().getWithMetadata(id, { type: 'json' }));
  if (!old) return reply(404, { message: 'That order no longer exists.' });
  if (!user.can('orders', old.data.shop)) return notAllowed();

  if (request.method === 'PUT') {
    const o = old.data;
    if (Number(query.get('rev')) !== o.rev) return reply(409, { message: 'Someone else changed this order. Open it again to see the latest.' });
    const status = STATUS.includes(body.status) ? body.status : o.status;
    const next = {
      ...o,
      rev: o.rev + 1,
      status,
      paidAt: body.paid === true ? o.paidAt || new Date().toISOString() : body.paid === false && o.source !== 'stripe' ? '' : o.paidAt,
      notes: text(body.notes, 2000),
      updatedAt: new Date().toISOString(),
    };
    // The buyer sees these in their account.
    const message = text(body.message, 1500);
    if (status !== o.status || (message && body.notify === true)) next.updates = [...(o.updates ?? []), { at: next.updatedAt, status, text: body.notify === true ? message : '' }].slice(-50);
    if (o.source !== 'stripe') {
      next.delivery = amount(body.delivery ?? o.delivery);
      next.tax = amount(body.tax ?? o.tax);
      next.total = Math.round((o.subtotal + next.delivery + next.tax) * 100) / 100;
    }
    if (!(await orders().setJSON(id, next, { onlyIfMatch: old.etag })).modified) return reply(409, { message: 'Someone else changed this order. Open it again to see the latest.' });
    if (!o.test && (status === 'cancelled') !== (o.status === 'cancelled')) await move(o.shop, o.lines, status === 'cancelled' ? 1 : -1);
    let mail = '';
    if (body.notify === true && (message || (status !== o.status && (status === 'sent' || status === 'cancelled')))) {
      const { products } = shops.get(o.shop);
      const seen = new Set();
      const rate = status === 'sent' && o.status !== 'sent' && !o.test ? o.lines.filter((l) => !seen.has(l.ref) && seen.add(l.ref)).map((l) => products.find((p) => p.ref === l.ref)).filter(Boolean) : [];
      mail = /^\S+@\S+\.\S+$/.test(o.customer.email) ? await mailOrderUpdate(next, message, rate) : 'failed';
      await noteMail(id, mail);
    }
    return reply(200, { order: { ...next, mail: mail || next.mail }, mail });
  }
  if (request.method === 'DELETE') {
    if (!old.data.test && old.data.status !== 'cancelled') return reply(400, { message: 'Cancel this order first. That also puts the products back in stock.' });
    await orders().delete(id);
    return reply(200, {});
  }
  return reply(405, { message: 'Not supported.' });
};
export const config = { path: '/api/orders' };
