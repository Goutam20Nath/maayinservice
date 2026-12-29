// Starts a Stripe payment for the bag of one of the shops.
// The browser only says what is in the bag. Names and prices come from the product files in content/.
import baby from '../../content/baby.json' with { type: 'json' };
import babyProducts from '../../content/baby-products.json' with { type: 'json' };
import bazaar from '../../content/bazaar.json' with { type: 'json' };
import bazaarProducts from '../../content/bazaar-products.json' with { type: 'json' };
import pets from '../../content/pets.json' with { type: 'json' };
import petsProducts from '../../content/pets-products.json' with { type: 'json' };
import { shopCategories, canPay, cents, deliveryCents } from '../../catalogue.mjs';

const shops = new Map([
  ['baby', { shop: baby, catalogue: babyProducts }],
  ['bazaar', { shop: bazaar, catalogue: bazaarProducts }],
  ['pets', { shop: pets, catalogue: petsProducts }],
]);

const reply = (status, body) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const wrong = (message) => reply(400, { message });

export default async (request) => {
  if (request.method !== 'POST') return reply(405, { message: 'Use the Pay now button.' });
  let order;
  try {
    order = await request.json();
  } catch {
    return wrong('We could not read your bag. Reload the page and try again.');
  }
  const id = order?.shop;
  if (!shops.has(id)) return wrong('We could not read your bag. Reload the page and try again.');
  const { shop, catalogue } = shops.get(id);
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!canPay(shop, key)) return reply(503, { message: 'Online payment is not open yet.' });

  const lines = order.lines;
  if (!Array.isArray(lines) || !lines.length || lines.length > 50) return wrong('Your bag is empty or has too many different items.');

  const products = new Map(shopCategories(catalogue, id).flatMap((c) => c.products.map((p) => [p.id, p])));
  const { origin } = new URL(request.url);
  const form = new URLSearchParams({
    mode: 'payment',
    submit_type: 'pay',
    success_url: `${origin}/${id}/bag/?paid=1`,
    cancel_url: `${origin}/${id}/bag/`,
    'shipping_address_collection[allowed_countries][0]': 'US',
    'phone_number_collection[enabled]': 'true',
  });
  const summary = [];
  let subtotal = 0;
  for (const [i, line] of lines.entries()) {
    const p = products.get(line?.id);
    if (!p || !p.stock || !cents(p.price)) return wrong('Something in your bag is no longer available. Reload the page to update your bag.');
    if (!Number.isInteger(line.qty) || line.qty < 1 || line.qty > 20) return wrong(`Choose between 1 and 20 of ${p.name}.`);
    const picks = Array.isArray(line.picks) ? line.picks : [];
    if (picks.length !== p.options.length || p.options.some((o, n) => !o.choices.includes(picks[n]))) {
      return wrong(`The choices for ${p.name} have changed. Remove it and add it again.`);
    }
    const chosen = p.options.map((o, n) => `${o.name}: ${picks[n]}`).join(', ');
    const amount = cents(p.price);
    subtotal += amount * line.qty;
    summary.push(`${line.qty} x ${p.name}${chosen ? ` (${chosen})` : ''}`);
    const item = `line_items[${i}]`;
    form.set(`${item}[quantity]`, line.qty);
    form.set(`${item}[price_data][currency]`, 'usd');
    form.set(`${item}[price_data][unit_amount]`, amount);
    form.set(`${item}[price_data][product_data][name]`, p.name);
    if (chosen) form.set(`${item}[price_data][product_data][description]`, chosen);
    if (p.photo) form.set(`${item}[price_data][product_data][images][0]`, new URL(p.photo, origin).href);
  }

  const delivery = deliveryCents(shop, subtotal);
  const ways = [[delivery ? 'Delivery' : 'Free delivery', delivery]];
  if (shop.payment?.pickup === true) ways.push([shop.payment.pickup_label || 'Pickup', 0]);
  ways.forEach(([name, amount], n) => {
    const way = `shipping_options[${n}][shipping_rate_data]`;
    form.set(`${way}[type]`, 'fixed_amount');
    form.set(`${way}[display_name]`, name);
    form.set(`${way}[fixed_amount][amount]`, amount);
    form.set(`${way}[fixed_amount][currency]`, 'usd');
  });

  // Shown with the payment in Stripe, so the order can be packed from there.
  const text = `${shop.brand_name}: ${summary.join('; ')}`;
  form.set('payment_intent_data[description]', text.slice(0, 900));
  form.set('payment_intent_data[metadata][order]', text.slice(0, 500));
  const notes = typeof order.notes === 'string' ? order.notes.trim().slice(0, 490) : '';
  if (notes) form.set('payment_intent_data[metadata][customer_note]', notes);

  try {
    const response = await fetch('https://api.stripe.com/v1/checkout/sessions', { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: form });
    const session = await response.json();
    if (response.ok && session.url) return reply(200, { url: session.url });
    // The reason is in Netlify under Logs, Functions.
    console.error('Stripe refused the payment:', response.status, session.error?.type, session.error?.message);
  } catch (error) {
    console.error('Stripe could not be reached:', error.message);
  }
  return reply(502, { message: 'The payment page did not open. Try again in a minute.' });
};

export const config = { path: '/api/checkout' };
