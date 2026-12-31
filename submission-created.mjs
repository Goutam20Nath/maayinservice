// Netlify runs this by itself for every form it accepts as genuine. It cannot be called from outside.
// An enquiry becomes a ticket and a shop order becomes an order. The customer gets an acknowledgement.
import { create, noteMail, text } from '../lib/tickets.mjs';
import { mailReceived } from '../lib/mail.mjs';
import { mayMail } from '../lib/limit.mjs';
import { price, shops } from '../lib/shops.mjs';
import * as orders from '../lib/orders.mjs';

const FORMS = { enquiry: 'improvement', 'interior-enquiry': 'interior' };
const KNOWN = new Set(['name', 'email', 'phone', 'services', 'message', 'tracking', 'subject', 'form-name', 'company-website', 'ip', 'user_agent', 'referrer']);

/** The order form has no payment. Prices are worked out again here, never taken from the browser. */
async function order(shop, data) {
  let wanted = null;
  try {
    wanted = JSON.parse(data.lines);
  } catch {
    /* falls through */
  }
  const { lines, problem } = price(shop, wanted);
  if (problem) {
    // The full message is still under Forms in Netlify.
    console.error('An order could not be read:', problem);
    return new Response('Not readable');
  }
  const made = await orders.create({ shop, source: 'form', lines, customer: { name: data.name, email: data.email, phone: data.phone, address: [data.address, data.apartment, [data.city, data.state, data.zip].filter(Boolean).join(' ')].filter(Boolean).join('\n') }, note: data.notes });
  await orders.confirm(made);
  return new Response(`Made ${made.id}`);
}

export default async (request) => {
  const { payload } = await request.json();
  const data = payload?.data ?? {};
  const form = payload?.form_name ?? data['form-name'] ?? '';
  const shop = /^(\w+)-order$/.exec(form)?.[1];
  if (shops.has(shop)) return order(shop, data);
  const business = FORMS[form];
  if (!business) return new Response('Not an enquiry');
  const ticket = await create({
    business,
    by: 'customer',
    key: data.tracking,
    customer: { name: data.name, email: data.email, phone: data.phone },
    services: data.services,
    message: data.message,
    answers: Object.entries(data).filter(([label, value]) => !KNOWN.has(label) && typeof value === 'string' && text(value, 1)).map(([label, value]) => ({ label, value })),
  });
  if (!ticket) return new Response('Already has a ticket');
  const email = ticket.customer.email;
  const result = (await mayMail(email)) ? await mailReceived(ticket) : 'failed';
  await noteMail(ticket.id, result);
  return new Response(`Made ${ticket.id}`);
};
