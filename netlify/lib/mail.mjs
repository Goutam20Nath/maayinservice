// Writes and sends emails through Resend. Without RESEND_API_KEY in Netlify, nothing is sent and tickets still work.
import { idOf } from './accounts.mjs';
import settings from '../../content/settings.json' with { type: 'json' };
import improvement from '../../content/improvement.json' with { type: 'json' };
import interior from '../../content/interior.json' with { type: 'json' };
import { KINDS } from '../../vendor-fields.mjs';
import baby from '../../content/baby.json' with { type: 'json' };
import bazaar from '../../content/bazaar.json' with { type: 'json' };
import pets from '../../content/pets.json' with { type: 'json' };
import serviceList from '../../content/services.json' with { type: 'json' };
import site from '../site.json' with { type: 'json' };
import { stageOf, when, WHERE } from '../../static/stages.js';
import { words } from '../../words.js';

const tx = words('emails');

const brands = { improvement: improvement.brand_name, interior: interior.brand_name, baby: baby.brand_name, bazaar: bazaar.brand_name, pets: pets.brand_name };
const base = () => (site.url || process.env.URL || '').replace(/\/$/, '');
export const brandOf = (business) => brands[business] || settings.company_name || 'Maayin';
export const mailReady = () => /^re_\w+/.test(process.env.RESEND_API_KEY?.trim() ?? '');
export const trackLink = (ticket) => `${base()}/track/#${ticket.key}`;

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
/** Names come from a public form, so anything that could pass for a link or an advert is taken out. */
const firstLine = (name) => {
  const clean = String(name ?? '').replace(/[^\p{L}\p{M}' .-]/gu, '').replace(/\.(?=\S)/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  return clean ? tx('Hello {name},', { name: clean }) : tx('Hello,');
};

/** Only real service names are repeated in an email, because the form is public. */
const known = (t) => (serviceList.services ?? []).filter((s) => s.name && t.services.includes(s.name)).map((s) => s.name).join(', ');

/** The parts of one email, as Resend wants them. */
function compose({ to, from, subject, lines, links = [], link, button }) {
  const contact = [settings.phone, settings.email].filter(Boolean);
  const text = [...lines, ...links.map((l) => `${l.name}: ${l.url}`), link && `${button}: ${link}`, [from, ...contact].join('\n')].filter(Boolean).join('\n\n');
  const html = `<!DOCTYPE html><html lang="en"><body style="margin:0;padding:24px;background:#EEF3F5;font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#20272B"><div style="max-width:560px;margin:0 auto;padding:28px;background:#ffffff"><p style="margin:0 0 20px;font-size:20px;font-weight:bold">${esc(from)}</p>${lines.map((l) => `<p style="margin:0 0 16px">${esc(l).replace(/\n/g, '<br>')}</p>`).join('')}${links.map((l) => `<p style="margin:0 0 10px"><a href="${esc(l.url)}" style="color:#174E96;font-weight:bold">${esc(l.name)}</a></p>`).join('')}${link ? `<p style="margin:24px 0"><a href="${esc(link)}" style="display:inline-block;padding:12px 22px;background:#174E96;color:#ffffff;font-weight:bold;text-decoration:none">${esc(button)}</a></p>` : ''}<p style="margin:24px 0 0;padding-top:16px;border-top:1px solid #CFD8DC;color:#56626A">${contact.map(esc).join('<br>')}</p></div></body></html>`;
  return { from: `${from.replace(/["<>\r\n]/g, '')} <${process.env.EMAIL_FROM?.trim() || settings.email}>`, to: [to], reply_to: settings.email || undefined, subject: subject.replace(/[\r\n]+/g, ' ').slice(0, 200), text, html };
}
/** Returns 'sent', 'failed' or 'off'. A failed email never undoes the change it is about. */
const send = ({ key, ...mail }) => post('https://api.resend.com/emails', () => compose(mail), key);
/** The same kind of email to many people. Nobody sees who else got it. */
async function sendMany(mails, key) {
  let result = 'sent';
  for (let n = 0; n < mails.length; n += 100) {
    const one = await post('https://api.resend.com/emails/batch', () => mails.slice(n, n + 100).map(compose), `${key}-${n}`);
    if (one !== 'sent') result = one;
  }
  return result;
}
async function post(url, body, key) {
  if (!mailReady()) return 'off';
  try {
    const response = await fetch(url, {
      method: 'POST',
      signal: AbortSignal.timeout(8000),
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY.trim()}`, 'Content-Type': 'application/json', 'Idempotency-Key': key },
      body: JSON.stringify(body()),
    });
    if (response.ok) return 'sent';
    // The reason is in Netlify under Logs, Functions.
    console.error('Resend refused an email:', response.status, (await response.json().catch(() => ({}))).message);
  } catch (error) {
    console.error('Resend could not be reached:', error.message);
  }
  return 'failed';
}

/** The acknowledgement a customer gets right after sending a request. */
export const mailReceived = (t) =>
  send({
    to: t.customer.email,
    from: brandOf(t.business),
    subject: tx('We received your request ({id})', { id: t.id }),
    lines: [firstLine(t.customer.name), `${tx('Thank you. We received your request. Your ticket number is {id}.', { id: t.id })}${known(t) ? `\n${tx('Services: {services}', { services: known(t) })}` : ''}`, stageOf(t.business, 'received').text, tx('You can check the progress at any time with the button below. Keep this email, because the link is only for you.')],
    link: trackLink(t),
    button: tx('See my request'),
    key: `${t.id}-received`,
  });

/** Everything an admin changed in one go, in one email. */
export function mailUpdate(t, { stage, appointment, message }) {
  const now = stageOf(t.business, t.stage);
  const a = t.appointment;
  const lines = [firstLine(t.customer.name)];
  if (stage) lines.push(tx('Your request {id} is now at this stage: {name}.', { id: t.id, name: now.name }), now.text);
  if (appointment && a) lines.push(`${a.state === 'confirmed' ? tx('Your appointment is confirmed') : tx('We suggest this appointment')}: ${when(a)}. ${WHERE[a.where]}.${a.note ? `\n${a.note}` : ''}`);
  if (appointment && !a) lines.push(tx('Your appointment was cancelled. We will contact you about a new time.'));
  if (message) lines.push(message);
  const ask = appointment && a?.state === 'proposed';
  return send({
    to: t.customer.email,
    from: brandOf(t.business),
    subject: ask ? tx('Please confirm your appointment ({id})', { id: t.id }) : appointment && a ? tx('Your appointment is confirmed ({id})', { id: t.id }) : stage ? tx('{name}: your request {id}', { name: now.name, id: t.id }) : tx('About your request {id}', { id: t.id }),
    lines,
    link: trackLink(t),
    button: ask ? tx('Confirm or change the time') : tx('See my request'),
    key: `${t.id}-${t.rev}`,
  });
}

/** Tells the company what a customer answered. */
export const mailCompany = (t, text) =>
  settings.email
    ? send({ to: settings.email, from: brandOf(t.business), subject: `${t.id}: ${text}`, lines: [`${t.customer.name}: ${text}`, t.appointment ? tx('Appointment: {appointment}', { appointment: when(t.appointment) }) : '', t.appointment?.ask ? tx('They wrote: {ask}', { ask: t.appointment.ask }) : ''].filter(Boolean), link: `${base()}/admin/#tickets/${t.id}`, button: tx('Open the ticket'), key: `${t.id}-${t.rev}-company` })
    : 'off';

/* ---------- shop orders ---------- */
const usd = (n) => `$${Number(n).toFixed(2)}`;
const items = (o) => o.lines.map((l) => `${l.qty} x ${l.name}${l.chosen ? ` (${l.chosen})` : ''}: ${usd(l.price * l.qty)}`).join('\n');

export const mailOrder = (o) =>
  send({
    to: o.customer.email,
    from: brandOf(o.shop),
    subject: tx('We received your order ({id})', { id: o.id }),
    lines: [
      firstLine(o.customer.name),
      `${tx('Thank you for your order. Your order number is {id}.', { id: o.id })}${o.test ? tx(' This is a practice order: nothing was charged and nothing will be sent.') : ''}`,
      items(o),
      o.paidAt ? [o.delivery && tx('Delivery: {amount}', { amount: usd(o.delivery) }), o.tax && tx('Sales tax: {amount}', { amount: usd(o.tax) }), tx('Total paid: {amount}', { amount: usd(o.total) })].filter(Boolean).join('\n') : `${tx('Subtotal: {amount}', { amount: usd(o.subtotal) })}\n${tx('You have not paid yet. We will contact you to confirm delivery, any sales tax and the total.')}`,
    ],
    key: `${o.id}-received`,
  });

/** On its way, or cancelled. Buyers get their review links with the first. */
export const mailOrderUpdate = (o, message, reviews) =>
  send({
    to: o.customer.email,
    from: brandOf(o.shop),
    subject: o.status === 'sent' ? tx('Your order is on its way ({id})', { id: o.id }) : o.status === 'cancelled' ? tx('Your order was cancelled ({id})', { id: o.id }) : tx('About your order {id}', { id: o.id }),
    lines: [firstLine(o.customer.name), o.status === 'sent' ? tx('Your order {id} is on its way.', { id: o.id }) : o.status === 'cancelled' ? tx('Your order {id} was cancelled.', { id: o.id }) : '', message, reviews.length ? tx('Once you have tried them, tell other customers what you think, good or bad. Select a product to rate it:') : ''].filter(Boolean),
    links: reviews.map((r) => ({ name: tx('Rate {name}', { name: r.name }), url: `${base()}${r.url}#review=${o.key}` })),
    key: `${o.id}-${o.rev}`,
  });

/* ---------- customer accounts ---------- */
export const mailCode = (email, name, code, forgot = false) =>
  send({
    to: email,
    from: company(),
    subject: tx('Your code is {code}', { code }),
    lines: [firstLine(name), forgot ? tx('Use this code to choose a new password:') : tx('Use this code to finish your account:'), code, tx('It works for 20 minutes. If you did not ask for it, ignore this email. Never give the code to anyone.')],
    key: `code-${idOf(email)}-${Date.now()}`,
  });
/** Someone tried to sign up with an address that already has an account. */
export const mailKnown = (c) =>
  send({ to: c.email, from: company(), subject: tx('You already have an account'), lines: [firstLine(c.name), tx('Someone, most likely you, tried to open an account with this address. You already have one, so just sign in. If you forgot your password, you can choose a new one there.')], link: `${base()}/account/`, button: tx('Sign in'), key: `known-${c.id}-${Date.now()}` });

/** Tells the company that an order came in, so nobody has to keep looking at the admin page. */
export const mailNewOrder = (o) =>
  settings.email
    ? send({
        to: settings.email,
        from: brandOf(o.shop),
        subject: `${o.test ? tx('Practice order') : tx('New order')} ${o.id}: ${usd(o.total)}`,
        lines: [tx('{name} placed an order.', { name: o.customer.name || tx('A customer') }), items(o), o.test ? tx('Paid in Stripe test mode. No real money was paid.') : o.paidAt ? tx('Paid online: {total}', { total: usd(o.total) }) : tx('Not paid yet. Contact the customer to arrange payment.'), o.note && tx('Their note: {note}', { note: o.note })].filter(Boolean),
        link: `${base()}/admin/#orders/${o.id}`,
        button: tx('Open the order'),
        key: `${o.id}-company`,
      })
    : 'off';

/** Once a day at most: customers cannot pay until sales tax is set up. */
export const mailTax = (shop) =>
  settings.email
    ? send({
        to: settings.email,
        from: company(),
        subject: tx('Customers cannot pay: sales tax is not set up in Stripe'),
        lines: [tx('Someone just tried to pay in {shop}, but Stripe could not work out the sales tax.', { shop }), tx('In Stripe, open Settings, then Tax. Add your business address and the states where you are registered.'), tx('Or turn off sales tax on the admin page, under Settings, shop front, Online payment with Stripe.')],
        link: `${base()}/admin/#settings`,
        button: tx('Open settings'),
        key: `tax-${new Date().toISOString().slice(0, 10)}`,
      })
    : 'off';

export const mailLow = (shopId, low) =>
  settings.email
    ? send({
        to: settings.email,
        from: brandOf(shopId),
        subject: low.length === 1 ? tx('Low stock: {name}', { name: low[0].name }) : tx('Low stock: {length} products', { length: low.length }),
        lines: [tx('These products are running low:'), low.map((l) => `${l.name}: ${l.total > 0 ? tx('{total} left', { total: l.total }) : tx('none left')}`).join('\n')],
        link: `${base()}/admin/#inventory/${shopId}`,
        button: tx('Open inventory'),
        key: `low-${shopId}-${Date.now()}`,
      })
    : 'off';

/** The private link to choose a password for the admin page. */
export const mailLink = (user, link, forgot = false) =>
  send({
    to: user.email,
    from: settings.company_name || 'Maayin',
    subject: forgot ? tx('Choose a new password') : tx('Your access to the Maayin admin'),
    lines: [firstLine(user.name), forgot ? tx('Someone, most likely you, asked for a new password for the admin page.') : tx('You have been given access to the admin page. Choose your own password to get started.'), tx('The link works once and for 7 days. If you did not expect this email, you can ignore it.')],
    link: `${base()}/admin/#welcome=${link}`,
    button: tx('Choose a password'),
    key: `link-${user.id}-${Date.now()}`,
  });

/* ---------- vendors ---------- */
const company = () => settings.company_name || 'Maayin';
const area = () => `${base()}/vendors/area/`;
const nice = (date) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const toUs = (mail) => (settings.email ? send({ to: settings.email, from: company(), ...mail }) : 'off');

export const mailVendorReceived = (v) =>
  send({ to: v.email, from: company(), subject: tx('We received your vendor registration'), lines: [firstLine(v.name), tx('Thank you for registering as a vendor. We look at every registration ourselves. When yours is approved, you get an email with a link to choose a password.'), tx('If you did not register with us, you can ignore this email.')], key: `vendor-${v.id}-received` });
export const mailVendorNew = (v) => toUs({ subject: tx('New vendor registration'), lines: [tx('{company} would like to work with you as a {name}.', { company: v.company, name: KINDS[v.kinds[0]].name.toLowerCase() }), v.trades.join(', ')], link: `${base()}/admin/#vendors/${v.id}`, button: tx('Look at the registration'), key: `vendor-${v.id}-new` });
export const mailVendorLink = (v, link, forgot = false) =>
  send({ to: v.email, from: company(), subject: forgot ? tx('Choose a new password') : tx('You are approved as a vendor'), lines: [firstLine(v.name), forgot ? tx('Someone, most likely you, asked for a new password for the vendor area.') : tx('Welcome. Choose a password to open the vendor area. There you see requests that fit what you do, send your quotes, and keep your insurance papers up to date.'), tx('The link works once and for 7 days.')], link: `${area()}#welcome=${link}`, button: tx('Choose a password'), key: `vendor-link-${v.id}-${Date.now()}` });

/** A new or changed job, to every vendor it is meant for. */
export const mailJob = (j, vendors, changed) =>
  sendMany(
    vendors.map((v) => ({ to: v.email, from: company(), subject: changed ? tx('Job details changed: {title}', { title: j.title }) : tx('New job: {title}', { title: j.title }), lines: [firstLine(v.name), changed ? tx('The details of {id}, {title}, have changed. Check whether your quote still fits.', { id: j.id, title: j.title }) : tx('There is a new job for {trades}.', { trades: j.trades.join(', ') }), [j.title, j.area].filter(Boolean).join('\n'), tx('Send your quote by {deadline}. Only we see it. Other vendors do not.', { deadline: nice(j.deadline) })], link: `${area()}#${j.id}`, button: tx('See the job') })),
    `${j.id}-${j.rev}-${changed ? 'changed' : 'new'}`,
  );
// The price stays out of the email, so it can only be read in the admin page.
export const mailQuote = (j, v, again) => toUs({ subject: again ? tx('Changed quote for {id}', { id: j.id }) : tx('New quote for {id}', { id: j.id }), lines: [again ? tx('{company} changed their quote for {title}.', { company: v.company, title: j.title }) : tx('{company} sent a quote for {title}.', { company: v.company, title: j.title }), tx('Sign in to see it.')], link: `${base()}/admin/#vendors/${j.id}`, button: tx('See the quotes'), key: `${j.id}-${v.id}-${Date.now()}` });
export const mailAnswer = (j, v, accepted) => toUs({ subject: accepted ? tx('{company} accepted {id}', { company: v.company, id: j.id }) : tx('{company} declined {id}', { company: v.company, id: j.id }), lines: [accepted ? tx('{company} accepted the job {title}.', { company: v.company, title: j.title }) : tx('{company} declined the job {title}. You can choose another vendor.', { company: v.company, title: j.title })], link: `${base()}/admin/#vendors/${j.id}`, button: tx('Open the job'), key: `${j.id}-${j.rev}-answer` });
export const mailChosen = (j, v) => send({ to: v.email, from: company(), subject: tx('You were chosen for {title} ({id})', { title: j.title, id: j.id }), lines: [firstLine(v.name), tx('We would like you to do this job: {title}.', { title: j.title }), tx('Open the vendor area to see the address, and tell us whether you accept.')], link: `${area()}#${j.id}`, button: tx('Accept or decline'), key: `${j.id}-${j.rev}-chosen` });
export const mailNotChosen = (j, vendors) => sendMany(vendors.map((v) => ({ to: v.email, from: company(), subject: tx('About your quote for {title} ({id})', { title: j.title, id: j.id }), lines: [firstLine(v.name), tx('Thank you for your quote for {title}. We chose another vendor this time. New jobs for your trade will keep coming to you.', { title: j.title })], link: area(), button: tx('See open jobs') })), `${j.id}-${j.rev}-others`);
export const mailJobOff = (j, vendors) => sendMany(vendors.map((v) => ({ to: v.email, from: company(), subject: tx('Cancelled: {title} ({id})', { title: j.title, id: j.id }), lines: [firstLine(v.name), tx('The job {title} will not go ahead. Thank you for the time you put into your quote.', { title: j.title })], link: area(), button: tx('See open jobs') })), `${j.id}-${j.rev}-off`);
