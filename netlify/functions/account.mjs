// Customer accounts: signing up and in, own orders, and details for the next order.
import { cleanEmail, fromUs, idOf, lock, reply, signedOut, text, weak } from '../lib/accounts.mjs';
import * as customers from '../lib/customers.mjs';
import { all } from '../lib/blobs.mjs';
import { mayMail } from '../lib/limit.mjs';
import { mailCode, mailKnown, mailReady } from '../lib/mail.mjs';
import { orders } from '../lib/orders.mjs';
import { shops } from '../lib/shops.mjs';
import { store as tickets } from '../lib/tickets.mjs';
import settings from '../../content/settings.json' with { type: 'json' };
import { stageOf } from '../../static/stages.js';
import { words } from '../../words.js';

const tx = words('messages');

/** An order as its buyer may see it. Our private notes stay out. */
function order(o) {
  const products = new Map((shops.get(o.shop)?.products ?? []).map((p) => [p.ref, p]));
  const lines = o.lines.map((l) => {
    const p = products.get(l.ref);
    const again = p && p.stock && p.options.length === (l.picks?.length ?? 0) && p.options.every((c, n) => c.choices.includes(l.picks[n]));
    return { name: l.name, chosen: l.chosen, qty: l.qty, price: l.price, photo: p?.photo ?? '', url: p?.url ?? '', ...(again && { again: { id: p.id, picks: l.picks } }) };
  });
  return { id: o.id, shop: o.shop, brand: shops.get(o.shop)?.shop.brand_name, test: o.test, status: o.status, paid: !!o.paidAt, createdAt: o.createdAt, lines, subtotal: o.subtotal, delivery: o.delivery, tax: o.tax, total: o.total, address: o.customer.address, updates: o.updates ?? [], ...(o.status === 'sent' && !o.test && { rate: o.key }) };
}
const request = (t) => ({ id: t.id, key: t.key, business: t.business, services: t.services, stage: stageOf(t.business, t.stage)?.name ?? '', createdAt: t.createdAt });

/** Orders from before someone had an account belong to them too: a code showed that the address is theirs. */
async function claim(customer) {
  for (const [store, start] of [[orders(), 'O-'], [tickets(), 'T-']]) {
    for (const x of await all(store, start)) if (x.customer.email.trim().toLowerCase() === customer.email) await customers.mark(store, customer.email, x.id);
  }
}
const wrongCode = () => reply(400, { message: tx('That code is not right, or it is too old. Check the email, or ask for a new code.') });
const slow = (work) => Promise.all([work, new Promise((done) => setTimeout(done, 900))]).then(([x]) => x);

export default async (req) => {
  if (req.method === 'GET') {
    const me = await customers.who(req);
    if (!new URL(req.url).searchParams.has('orders')) return reply(200, { customer: me && customers.own(me), email: mailReady(), help: settings.email });
    if (!me) return signedOut();
    const [mine, asked] = await Promise.all([customers.marked(orders(), me), customers.marked(tickets(), me)]);
    return reply(200, { orders: mine.map(order), requests: asked.map(request) });
  }
  if (req.method !== 'POST' || !fromUs(req)) return reply(405, { message: tx('Open our website to do this.') });
  const body = (await req.json().catch(() => null)) ?? {};
  const inside = async (c) => reply(200, { customer: customers.own(c) }, { 'Set-Cookie': await customers.begin(c) });
  const email = cleanEmail(body.email);

  switch (body.action) {
    // The answer is the same for an address that is known, so nobody can find out who our customers are.
    case 'join': {
      if (!mailReady()) return reply(503, { message: tx('Accounts are not open yet. You can order without one.') });
      const name = text(body.name, 120);
      if (!name) return reply(400, { message: tx('Add your name.') });
      if (!email) return reply(400, { message: tx('Add your full email address.') });
      const bad = weak(body.password, email);
      if (bad) return reply(400, { message: bad });
      const ticket = customers.newTicket();
      await slow(
        (async () => {
          const password = await lock(body.password);
          const known = await customers.get(idOf(email));
          if (!(await mayMail(email, 'code', 5))) return;
          if (known) await mailKnown(known);
          else await mailCode(email, name, await customers.newCode(ticket, { kind: 'join', email, name, password }));
        })(),
      );
      return reply(200, { ticket });
    }
    case 'confirm': {
      const w = await customers.useCode(body.ticket, body.code, 'join');
      if (!w) return wrongCode();
      const made = await customers.insert(w.email, { name: w.name, password: w.password, phone: '', address: null, stripe: {} });
      if (!made) return reply(409, { message: tx('You already have an account. Sign in instead.') });
      await claim(made);
      return inside(made);
    }
    case 'in': {
      const c = await customers.check(email, body.password);
      return c ? inside(c) : reply(403, { message: tx('The email or password is not right. After several wrong tries, wait 15 minutes.') });
    }
    case 'out':
      return reply(200, {}, { 'Set-Cookie': await customers.end(req) });
    case 'forgot': {
      if (!mailReady()) return reply(503, { message: tx('We cannot send emails at the moment. Contact us for help.') });
      if (!email) return reply(400, { message: tx('Add your full email address.') });
      const ticket = customers.newTicket();
      await slow(
        (async () => {
          const c = await customers.get(idOf(email));
          if (c && (await mayMail(email, 'code', 5))) await mailCode(email, c.name, await customers.newCode(ticket, { kind: 'forgot', email }), true);
        })(),
      );
      return reply(200, { ticket });
    }
    case 'reset': {
      // The password is checked first, so a weak one does not use up the code.
      const bad = weak(body.password, email);
      if (bad) return reply(400, { message: bad });
      const w = await customers.useCode(body.ticket, body.code, 'forgot');
      const c = w && (await customers.setPassword(idOf(w.email), body.password));
      return c ? inside(c) : wrongCode();
    }
  }
  const me = await customers.who(req);
  if (!me) return signedOut();
  if (body.action === 'details') {
    const { d, problem } = customers.details(body);
    if (problem) return reply(400, { message: problem });
    return reply(200, { customer: customers.own(await customers.change(me.id, (c) => void Object.assign(c, d))) });
  }
  if (body.action === 'password' || body.action === 'delete') {
    if (!(await customers.check(me.email, body.old))) return reply(403, { message: tx('Your current password is not right.') });
    if (body.action === 'delete') {
      const cookie = await customers.end(req);
      await customers.drop(me.id);
      return reply(200, {}, { 'Set-Cookie': cookie });
    }
    const bad = weak(body.password, me.email);
    if (bad) return reply(400, { message: bad });
    return inside(await customers.setPassword(me.id, body.password));
  }
  return reply(400, { message: tx('Not supported.') });
};
export const config = { path: '/api/account', rateLimit: { windowLimit: 40, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
