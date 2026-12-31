// Starts a Stripe payment for the bag of one of the shops.
// The browser only says what is in the bag. Names and prices come from the product files in content/.
import { canPay, cents, deliveryCents, stripeMode, taxCode, taxOn } from '../../catalogue.mjs';
import { price, shops } from '../lib/shops.mjs';
import { short } from '../lib/stock.mjs';
import { remember } from '../lib/orders.mjs';
import { mailTax } from '../lib/mail.mjs';
import { payer, who } from '../lib/customers.mjs';
import { who as staff } from '../lib/team.mjs';
import { isClosed } from '../lib/closed.mjs';
import { words } from '../../words.js';

const tx = words('messages');

const reply = (status, body) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const wrong = (message) => reply(400, { message });

export default async (request) => {
  if (request.method !== 'POST') return reply(405, { message: tx('Use the Pay now button.') });
  let order;
  try {
    order = await request.json();
  } catch {
    return wrong(tx('We could not read your bag. Reload the page and try again.'));
  }
  const id = order?.shop;
  if (!shops.has(id)) return wrong(tx('We could not read your bag. Reload the page and try again.'));
  // Also for a bag that was open before. The team can still try a payment.
  if ((await isClosed(id)) && !(await staff(request))) return reply(503, { message: tx('This shop is under construction, so orders are paused. Please come back soon.') });
  const { shop } = shops.get(id);
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!canPay(shop, key)) return reply(503, { message: tx('Online payment is not open yet.') });

  const { lines, subtotal, problem } = price(id, order.lines);
  if (problem) return wrong(problem);
  const missing = await short(id, lines);
  if (missing) return wrong(missing);
  const { origin } = new URL(request.url);
  const form = new URLSearchParams({
    mode: 'payment',
    submit_type: 'pay',
    success_url: `${origin}/${id}/bag/?paid={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/${id}/bag/`,
    'shipping_address_collection[allowed_countries][0]': 'US',
    'phone_number_collection[enabled]': 'true',
  });
  // Stripe adds the sales tax of the delivery address, in the states you registered in Stripe.
  const taxed = taxOn(shop);
  if (taxed) form.set('automatic_tax[enabled]', 'true');
  const summary = [];
  for (const [i, line] of lines.entries()) {
    summary.push(`${line.qty} x ${line.name}${line.chosen ? ` (${line.chosen})` : ''}`);
    const item = `line_items[${i}]`;
    form.set(`${item}[quantity]`, line.qty);
    form.set(`${item}[price_data][currency]`, 'usd');
    form.set(`${item}[price_data][unit_amount]`, cents(line.price));
    form.set(`${item}[price_data][product_data][name]`, line.name);
    if (taxed) {
      form.set(`${item}[price_data][tax_behavior]`, 'exclusive');
      form.set(`${item}[price_data][product_data][tax_code]`, taxCode(line.tax));
    }
    if (line.chosen) form.set(`${item}[price_data][product_data][description]`, line.chosen);
    if (line.photo) form.set(`${item}[price_data][product_data][images][0]`, new URL(line.photo, origin).href);
  }

  const delivery = deliveryCents(shop, subtotal);
  const ways = [[delivery ? tx('Delivery') : tx('Free delivery'), delivery]];
  if (shop.payment?.pickup === true) ways.push([shop.payment.pickup_label || tx('Pickup'), 0]);
  ways.forEach(([name, amount], n) => {
    const way = `shipping_options[${n}][shipping_rate_data]`;
    form.set(`${way}[type]`, 'fixed_amount');
    form.set(`${way}[display_name]`, name);
    form.set(`${way}[fixed_amount][amount]`, amount);
    form.set(`${way}[fixed_amount][currency]`, 'usd');
    if (taxed) form.set(`${way}[tax_behavior]`, 'exclusive');
  });

  // Shown with the payment in Stripe, so the order can be packed from there.
  const text = `${shop.brand_name}: ${summary.join('; ')}`;
  form.set('payment_intent_data[description]', text.slice(0, 900));
  form.set('payment_intent_data[metadata][order]', text.slice(0, 500));
  const notes = typeof order.notes === 'string' ? order.notes.trim().slice(0, 490) : '';
  if (notes) form.set('payment_intent_data[metadata][customer_note]', notes);

  try {
    let response;
    let session;
    const start = async () => {
      response = await fetch('https://api.stripe.com/v1/checkout/sessions', { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: form });
      session = await response.json();
    };
    // Someone who is signed in finds their email, address and saved cards on the payment page.
    const customer = await who(request).catch(() => null);
    const known = customer ? await payer(customer, key) : {};
    for (const [name, value] of Object.entries(known)) form.set(name, value);
    await start();
    if (known.customer && !response.ok && /customer|saved_payment/i.test(`${session.error?.param} ${session.error?.message}`)) {
      console.error('Stripe did not accept the saved customer:', session.error?.message);
      for (const name of Object.keys(known)) form.delete(name);
      form.set('customer_email', customer.email);
      await start();
    }
    let untaxed = false;
    if (taxed && !response.ok && /tax|head office|origin address/i.test(`${session.error?.code} ${session.error?.param} ${session.error?.message}`)) {
      console.error('Sales tax is not set up in Stripe:', session.error?.message);
      // Real sales must not go out without tax. Practice payments may.
      if (stripeMode(key) === 'live') await mailTax(shop.brand_name);
      else {
        form.set('automatic_tax[enabled]', 'false');
        await start();
        untaxed = response.ok;
      }
    }
    if (response.ok && session.url) {
      // Kept until Stripe says it is paid. Then it becomes an order.
      await remember(session.id, { shop: id, lines, note: notes, untaxed, ...(customer && { customer: customer.id }) }).catch((e) => console.error('Order not remembered:', e.message));
      return reply(200, { url: session.url });
    }
    // The reason is in Netlify under Logs, Functions.
    console.error('Stripe refused the payment:', response.status, session.error?.type, session.error?.message);
  } catch (error) {
    console.error('Stripe could not be reached:', error.message);
  }
  return reply(502, { message: tx('The payment page did not open. Try again in a minute.') });
};

export const config = { path: '/api/checkout' };
