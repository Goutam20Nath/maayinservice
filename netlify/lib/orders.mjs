// Shop orders: paid online, sent with the order form, or typed in by an admin.
import { createHash, randomBytes } from 'node:crypto';
import { open } from './blobs.mjs';
import { STATES } from '../../catalogue.mjs';
import { move } from './stock.mjs';
import { mailNewOrder, mailOrder } from './mail.mjs';
import { mayMail } from './limit.mjs';
import { change, mark } from './customers.mjs';

export const orders = () => open('orders');
const pending = () => open('pending-payments');
export const ID = /^O-\d{4}-\d{3,6}$/;
const text = (v, most) => (typeof v === 'string' ? v.trim().slice(0, most) : '');
const hash = (v) => createHash('sha256').update(v).digest('hex');
const round = (n) => Math.round((Number(n) || 0) * 100) / 100;

export async function create({ shop, source, test = false, paid = false, lines, delivery = 0, tax = 0, customer, note, session = '', untaxed = false, at = new Date().toISOString() }) {
  const store = orders();
  const start = `O-${at.slice(0, 4)}-`;
  const taken = (await store.list({ prefix: start })).blobs;
  let n = Math.max(0, ...taken.map((b) => Number(b.key.slice(start.length)) || 0));
  const subtotal = round(lines.reduce((sum, l) => sum + l.price * l.qty, 0));
  for (let tries = 0; tries < 25; tries++) {
    const order = {
      id: `${start}${String(++n).padStart(3, '0')}`,
      rev: 1,
      key: randomBytes(18).toString('base64url'),
      shop,
      source,
      test,
      status: source === 'manual' && paid ? 'sent' : 'new',
      paidAt: paid ? at : '',
      lines: lines.map(({ ref, name, category, picks, chosen, variant, qty, price }) => ({ ref, name, category, picks, chosen, variant, qty, price })),
      subtotal,
      delivery: round(delivery),
      tax: round(tax),
      total: round(subtotal + round(delivery) + round(tax)),
      customer: { name: text(customer?.name, 120), email: text(customer?.email, 254), phone: text(customer?.phone, 40), address: text(customer?.address, 400) },
      note: text(note, 500),
      notes: '',
      session,
      ...(untaxed && { untaxed }),
      mail: '',
      createdAt: at,
      updatedAt: at,
    };
    if ((await store.setJSON(order.id, order, { onlyIfNew: true })).modified) {
      await store.set(`key/${hash(order.key)}`, order.id);
      await mark(store, order.customer.email, order.id);
      if (!test) await move(shop, order.lines, -1);
      return order;
    }
  }
  throw new Error('No free order number');
}
export async function byKey(key) {
  const id = /^[\w-]{22,64}$/.test(key ?? '') && (await orders().get(`key/${hash(key)}`));
  return id ? orders().get(id, { type: 'json' }) : null;
}
export async function noteMail(id, mail) {
  const old = await orders().getWithMetadata(id, { type: 'json' });
  if (old) await orders().setJSON(id, { ...old.data, mail }, { onlyIfMatch: old.etag });
}
export async function confirm(order) {
  const mail = (await mayMail(order.customer.email)) ? await mailOrder(order) : 'failed';
  await noteMail(order.id, mail);
  if (order.source !== 'manual') await mailNewOrder(order);
  return mail;
}

/* ---------- payments that were started with Stripe ---------- */
const SESSION = /^cs_(test|live)_\w{10,200}$/;
export const remember = (session, data) => pending().setJSON(session, { ...data, at: Date.now() });

/** Asks Stripe whether a payment went through. If so, makes the order, once. Gives the order number or ''. */
export async function settle(session) {
  if (!SESSION.test(session ?? '')) return '';
  const store = orders();
  const done = await store.get(`session/${session}`, { type: 'json' });
  if (done?.id) return done.id;
  const waiting = await pending().get(session, { type: 'json' });
  if (!waiting) return '';
  const response = await fetch(`https://api.stripe.com/v1/checkout/sessions/${session}`, { headers: { Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY?.trim()}` } });
  if (!response.ok) {
    // Sessions made with a test key are unknown to the live key, and the other way round.
    if (response.status === 404 && Date.now() - waiting.at > 3 * 864e5) await pending().delete(session);
    return '';
  }
  const paid = await response.json();
  if (paid.payment_status !== 'paid') {
    if (paid.status === 'expired') await pending().delete(session);
    return '';
  }
  // The first to write this makes the order. A lock left behind by a crash is taken over after two minutes.
  const lock = await store.getWithMetadata(`session/${session}`, { type: 'json' });
  if (lock?.data.id) return lock.data.id;
  if (lock && Date.now() - lock.data.at < 120000) return '';
  if (!(await store.setJSON(`session/${session}`, { at: Date.now() }, lock ? { onlyIfMatch: lock.etag } : { onlyIfNew: true })).modified) return '';
  const who = paid.customer_details ?? {};
  const place = paid.collected_information?.shipping_details ?? paid.shipping_details ?? {};
  const a = place.address ?? who.address ?? {};
  const order = await create({
    shop: waiting.shop,
    source: 'stripe',
    test: paid.livemode === false,
    paid: true,
    lines: waiting.lines,
    delivery: (paid.total_details?.amount_shipping ?? 0) / 100,
    tax: (paid.total_details?.amount_tax ?? 0) / 100,
    customer: { name: place.name || who.name, email: who.email, phone: who.phone, address: [a.line1, a.line2, [a.city, a.state, a.postal_code].filter(Boolean).join(' ')].filter(Boolean).join('\n') },
    note: waiting.note,
    untaxed: waiting.untaxed === true,
    session,
  });
  // Someone with an account and no address yet finds this one filled in next time.
  if (waiting.customer && a.line1 && Object.hasOwn(STATES, a.state ?? '')) {
    await change(waiting.customer, (c) => {
      if (c.address?.line1) return false;
      Object.assign(c, { address: { line1: a.line1, line2: a.line2 ?? '', city: a.city ?? '', state: a.state, zip: a.postal_code ?? '' }, phone: c.phone || who.phone || '' });
    }).catch((e) => console.error('Address not saved:', e.message));
  }
  await store.setJSON(`session/${session}`, { at: Date.now(), id: order.id });
  await pending().delete(session);
  await confirm(order);
  return order.id;
}
/** Catches customers who paid but closed the page before coming back. */
export async function settleAll(most = 300) {
  if (!process.env.STRIPE_SECRET_KEY) return;
  const { blobs } = await pending().list();
  // Ten at a time, so many unfinished payments cannot hold up a paid one.
  for (let n = 0; n < Math.min(blobs.length, most); n += 10) await Promise.all(blobs.slice(n, Math.min(n + 10, most)).map((b) => settle(b.key).catch((e) => console.error('Payment check:', e.message))));
}
