// Customers of the three shops. One account works in all of them.
import { randomBytes, randomInt } from 'node:crypto';
import { STATES, stripeMode } from '../../catalogue.mjs';
import { accounts, hash, idOf, text } from './accounts.mjs';
import { open, revise } from './blobs.mjs';
import { words } from '../../words.js';

const tx = words('messages');

export const { get, insert, change, drop, setPassword, check, begin, end, who } = accounts('customers', '__Host-customer', 30);

const NOWHERE = { line1: '', line2: '', city: '', state: '', zip: '' };
export const own = (c) => ({ name: c.name, email: c.email, phone: c.phone, address: { ...NOWHERE, ...c.address } });
/** Checks the details someone saves. An address is complete or empty. */
export function details(body) {
  const a = body?.address ?? {};
  const address = { line1: text(a.line1, 120), line2: text(a.line2, 120), city: text(a.city, 80), state: Object.hasOwn(STATES, a.state ?? '') ? a.state : '', zip: text(a.zip, 10) };
  const d = { name: text(body?.name, 120), phone: text(body?.phone, 40), address };
  if (!d.name) return { problem: tx('Add your name.') };
  if (d.phone && !/^\+?1?\d{10}$/.test(d.phone.replace(/[^\d+]/g, ''))) return { problem: tx('Enter a 10-digit US phone number.') };
  if (address.line1 || address.city || address.zip || address.state || address.line2) {
    if (!address.line1 || !address.city || !address.state || !/^\d{5}(-\d{4})?$/.test(address.zip)) return { problem: tx('Fill in your street address, city, state and 5-digit ZIP code, or leave them all empty.') };
  }
  return { d };
}

/* ---------- codes sent by email ---------- */
// A code only works together with the ticket the same browser got, so a code asked for by someone else is useless.
const codes = () => open('customer-codes');
const LIFE = 20 * 60 * 1000;
const TRIES = 5;
const TICKET = /^[\w-]{32}$/;
export const newTicket = () => randomBytes(24).toString('base64url');
export async function newCode(ticket, waiting) {
  const code = String(randomInt(0, 1e6)).padStart(6, '0');
  await codes().setJSON(hash(ticket), { ...waiting, code: hash(`${ticket}${code}`), tries: 0, until: Date.now() + LIFE });
  return code;
}
/** Gives what was waiting for this code, once. */
export async function useCode(ticket, code, kind) {
  if (!TICKET.test(ticket ?? '')) return null;
  let right = false;
  const key = hash(ticket);
  if (!(await codes().get(key))) return null;
  const waiting = await revise(codes(), key, {}, (w) => {
    right = false;
    if (w.kind !== kind || !(w.until > Date.now()) || w.tries >= TRIES) return false;
    w.tries++;
    if (hash(`${ticket}${text(code, 12).replace(/\D/g, '')}`) !== w.code) return;
    right = true;
    w.tries = TRIES; // a code works once
  });
  if (!right) return null;
  await codes().delete(key);
  return waiting;
}

/* ---------- which orders and requests belong to an address ---------- */
export const mark = (store, email, id) => (/\S@\S/.test(email ?? '') ? store.set(`who/${idOf(email.trim().toLowerCase())}/${id}`, '1') : null);
export async function marked(store, customer) {
  const prefix = `who/${customer.id}/`;
  const ids = (await store.list({ prefix })).blobs.map((b) => b.key.slice(prefix.length));
  const found = [];
  for (let n = 0; n < ids.length; n += 25) found.push(...(await Promise.all(ids.slice(n, n + 25).map((id) => store.get(id, { type: 'json' })))));
  return found.filter((x) => x && x.customer.email.trim().toLowerCase() === customer.email).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/* ---------- on Stripe's payment page ---------- */
// A returning customer does not type everything again. Cards are kept by Stripe, never by us.
/** Gives the fields for the payment page. If Stripe has a problem, the email address alone is enough. */
export async function payer(c, key) {
  const mode = stripeMode(key);
  const ask = async (path, body) => {
    const response = await fetch(`https://api.stripe.com/v1/customers${path}`, { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body, signal: AbortSignal.timeout(6000) });
    const answer = await response.json();
    if (!response.ok) throw Object.assign(new Error(answer.error?.message ?? 'Stripe refused'), { status: response.status });
    return answer.id;
  };
  const about = new URLSearchParams({ email: c.email, name: c.name });
  if (c.phone) about.set('phone', c.phone);
  if (c.address?.line1) {
    const a = c.address;
    about.set('shipping[name]', c.name);
    if (c.phone) about.set('shipping[phone]', c.phone);
    for (const [name, value] of Object.entries({ line1: a.line1, line2: a.line2, city: a.city, state: a.state, postal_code: a.zip, country: 'US' })) if (value) about.set(`shipping[address][${name}]`, value);
  }
  try {
    let id = c.stripe?.[mode];
    if (id) id = await ask(`/${id}`, about).catch((e) => (e.status === 404 || e.status === 400 ? '' : Promise.reject(e)));
    if (!id) {
      id = await ask('', about);
      await change(c.id, (x) => void (x.stripe = { ...x.stripe, [mode]: id }));
    }
    return { customer: id, 'customer_update[shipping]': 'auto', 'customer_update[address]': 'auto', 'customer_update[name]': 'auto', 'saved_payment_method_options[payment_method_save]': 'enabled' };
  } catch (error) {
    console.error('Stripe customer:', error.message);
    return { customer_email: c.email };
  }
}
