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

const brands = { improvement: improvement.brand_name, interior: interior.brand_name, baby: baby.brand_name, bazaar: bazaar.brand_name, pets: pets.brand_name };
const base = () => (site.url || process.env.URL || '').replace(/\/$/, '');
export const brandOf = (business) => brands[business] || settings.company_name || 'Maayin';
export const mailReady = () => /^re_\w+/.test(process.env.RESEND_API_KEY?.trim() ?? '');
export const trackLink = (ticket) => `${base()}/track/#${ticket.key}`;

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
/** Names come from a public form, so anything that could pass for a link or an advert is taken out. */
const firstLine = (name) => {
  const clean = String(name ?? '').replace(/[^\p{L}\p{M}' .-]/gu, '').replace(/\.(?=\S)/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  return clean ? `Hello ${clean},` : 'Hello,';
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
    subject: `We received your request (${t.id})`,
    lines: [firstLine(t.customer.name), `Thank you. We received your request. Your ticket number is ${t.id}.${known(t) ? `\nServices: ${known(t)}` : ''}`, stageOf(t.business, 'received').text, 'You can check the progress at any time with the button below. Keep this email, because the link is only for you.'],
    link: trackLink(t),
    button: 'See my request',
    key: `${t.id}-received`,
  });

/** Everything an admin changed in one go, in one email. */
export function mailUpdate(t, { stage, appointment, message }) {
  const now = stageOf(t.business, t.stage);
  const a = t.appointment;
  const lines = [firstLine(t.customer.name)];
  if (stage) lines.push(`Your request ${t.id} is now at this stage: ${now.name}.`, now.text);
  if (appointment && a) lines.push(`${a.state === 'confirmed' ? 'Your appointment is confirmed' : 'We suggest this appointment'}: ${when(a)}. ${WHERE[a.where]}.${a.note ? `\n${a.note}` : ''}`);
  if (appointment && !a) lines.push('Your appointment was cancelled. We will contact you about a new time.');
  if (message) lines.push(message);
  const ask = appointment && a?.state === 'proposed';
  return send({
    to: t.customer.email,
    from: brandOf(t.business),
    subject: ask ? `Please confirm your appointment (${t.id})` : appointment && a ? `Your appointment is confirmed (${t.id})` : stage ? `${now.name}: your request ${t.id}` : `About your request ${t.id}`,
    lines,
    link: trackLink(t),
    button: ask ? 'Confirm or change the time' : 'See my request',
    key: `${t.id}-${t.rev}`,
  });
}

/** Tells the company what a customer answered. */
export const mailCompany = (t, text) =>
  settings.email
    ? send({ to: settings.email, from: brandOf(t.business), subject: `${t.id}: ${text}`, lines: [`${t.customer.name}: ${text}`, t.appointment ? `Appointment: ${when(t.appointment)}` : '', t.appointment?.ask ? `They wrote: ${t.appointment.ask}` : ''].filter(Boolean), link: `${base()}/admin/#tickets/${t.id}`, button: 'Open the ticket', key: `${t.id}-${t.rev}-company` })
    : 'off';

/* ---------- shop orders ---------- */
const usd = (n) => `$${Number(n).toFixed(2)}`;
const items = (o) => o.lines.map((l) => `${l.qty} x ${l.name}${l.chosen ? ` (${l.chosen})` : ''}: ${usd(l.price * l.qty)}`).join('\n');

export const mailOrder = (o) =>
  send({
    to: o.customer.email,
    from: brandOf(o.shop),
    subject: `We received your order (${o.id})`,
    lines: [
      firstLine(o.customer.name),
      `Thank you for your order. Your order number is ${o.id}.${o.test ? ' This is a practice order: nothing was charged and nothing will be sent.' : ''}`,
      items(o),
      o.paidAt ? `${o.delivery ? `Delivery: ${usd(o.delivery)}\n` : ''}${o.tax ? `Sales tax: ${usd(o.tax)}\n` : ''}Total paid: ${usd(o.total)}` : `Subtotal: ${usd(o.subtotal)}\nYou have not paid yet. We will contact you to confirm delivery, any sales tax and the total.`,
    ],
    key: `${o.id}-received`,
  });

/** On its way, or cancelled. Buyers get their review links with the first. */
export const mailOrderUpdate = (o, message, reviews) =>
  send({
    to: o.customer.email,
    from: brandOf(o.shop),
    subject: o.status === 'sent' ? `Your order is on its way (${o.id})` : o.status === 'cancelled' ? `Your order was cancelled (${o.id})` : `About your order ${o.id}`,
    lines: [firstLine(o.customer.name), o.status === 'sent' ? `Your order ${o.id} is on its way.` : o.status === 'cancelled' ? `Your order ${o.id} was cancelled.` : '', message, reviews.length ? 'Once you have tried them, tell other customers what you think, good or bad. Select a product to rate it:' : ''].filter(Boolean),
    links: reviews.map((r) => ({ name: `Rate ${r.name}`, url: `${base()}${r.url}#review=${o.key}` })),
    key: `${o.id}-${o.rev}`,
  });

/* ---------- customer accounts ---------- */
export const mailCode = (email, name, code, forgot = false) =>
  send({
    to: email,
    from: company(),
    subject: `Your code is ${code}`,
    lines: [firstLine(name), forgot ? 'Use this code to choose a new password:' : 'Use this code to finish your account:', code, 'It works for 20 minutes. If you did not ask for it, ignore this email. Never give the code to anyone.'],
    key: `code-${idOf(email)}-${Date.now()}`,
  });
/** Someone tried to sign up with an address that already has an account. */
export const mailKnown = (c) =>
  send({ to: c.email, from: company(), subject: 'You already have an account', lines: [firstLine(c.name), 'Someone, most likely you, tried to open an account with this address. You already have one, so just sign in. If you forgot your password, you can choose a new one there.'], link: `${base()}/account/`, button: 'Sign in', key: `known-${c.id}-${Date.now()}` });

/** Tells the company that an order came in, so nobody has to keep looking at the admin page. */
export const mailNewOrder = (o) =>
  settings.email
    ? send({
        to: settings.email,
        from: brandOf(o.shop),
        subject: `${o.test ? 'Practice order' : 'New order'} ${o.id}: ${usd(o.total)}`,
        lines: [`${o.customer.name || 'A customer'} placed an order.`, items(o), o.test ? 'Paid in Stripe test mode. No real money was paid.' : o.paidAt ? `Paid online: ${usd(o.total)}` : 'Not paid yet. Contact the customer to arrange payment.', o.note && `Their note: ${o.note}`].filter(Boolean),
        link: `${base()}/admin/#orders/${o.id}`,
        button: 'Open the order',
        key: `${o.id}-company`,
      })
    : 'off';

/** Once a day at most: customers cannot pay until sales tax is set up. */
export const mailTax = (shop) =>
  settings.email
    ? send({
        to: settings.email,
        from: company(),
        subject: 'Customers cannot pay: sales tax is not set up in Stripe',
        lines: [`Someone just tried to pay in ${shop}, but Stripe could not work out the sales tax.`, 'In Stripe, open Settings, then Tax. Add your business address and the states where you are registered.', 'Or turn off sales tax on the admin page, under Settings, shop front, Online payment with Stripe.'],
        link: `${base()}/admin/#settings`,
        button: 'Open settings',
        key: `tax-${new Date().toISOString().slice(0, 10)}`,
      })
    : 'off';

export const mailLow = (shopId, low) =>
  settings.email
    ? send({
        to: settings.email,
        from: brandOf(shopId),
        subject: low.length === 1 ? `Low stock: ${low[0].name}` : `Low stock: ${low.length} products`,
        lines: ['These products are running low:', low.map((l) => `${l.name}: ${l.total > 0 ? `${l.total} left` : 'none left'}`).join('\n')],
        link: `${base()}/admin/#inventory/${shopId}`,
        button: 'Open inventory',
        key: `low-${shopId}-${Date.now()}`,
      })
    : 'off';

/** The private link to choose a password for the admin page. */
export const mailLink = (user, link, forgot = false) =>
  send({
    to: user.email,
    from: settings.company_name || 'Maayin',
    subject: forgot ? 'Choose a new password' : 'Your access to the Maayin admin',
    lines: [firstLine(user.name), forgot ? 'Someone, most likely you, asked for a new password for the admin page.' : 'You have been given access to the admin page. Choose your own password to get started.', 'The link works once and for 7 days. If you did not expect this email, you can ignore it.'],
    link: `${base()}/admin/#welcome=${link}`,
    button: 'Choose a password',
    key: `link-${user.id}-${Date.now()}`,
  });

/* ---------- vendors ---------- */
const company = () => settings.company_name || 'Maayin';
const area = () => `${base()}/vendors/area/`;
const nice = (date) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const toUs = (mail) => (settings.email ? send({ to: settings.email, from: company(), ...mail }) : 'off');

export const mailVendorReceived = (v) =>
  send({ to: v.email, from: company(), subject: 'We received your vendor registration', lines: [firstLine(v.name), 'Thank you for registering as a vendor. We look at every registration ourselves. When yours is approved, you get an email with a link to choose a password.', 'If you did not register with us, you can ignore this email.'], key: `vendor-${v.id}-received` });
export const mailVendorNew = (v) => toUs({ subject: 'New vendor registration', lines: [`${v.company} would like to work with you as a ${KINDS[v.kinds[0]].name.toLowerCase()}.`, v.trades.join(', ')], link: `${base()}/admin/#vendors/${v.id}`, button: 'Look at the registration', key: `vendor-${v.id}-new` });
export const mailVendorLink = (v, link, forgot = false) =>
  send({ to: v.email, from: company(), subject: forgot ? 'Choose a new password' : 'You are approved as a vendor', lines: [firstLine(v.name), forgot ? 'Someone, most likely you, asked for a new password for the vendor area.' : 'Welcome. Choose a password to open the vendor area. There you see requests that fit what you do, send your quotes, and keep your insurance papers up to date.', 'The link works once and for 7 days.'], link: `${area()}#welcome=${link}`, button: 'Choose a password', key: `vendor-link-${v.id}-${Date.now()}` });

/** A new or changed job, to every vendor it is meant for. */
export const mailJob = (j, vendors, changed) =>
  sendMany(
    vendors.map((v) => ({ to: v.email, from: company(), subject: changed ? `Job details changed: ${j.title}` : `New job: ${j.title}`, lines: [firstLine(v.name), changed ? `The details of ${j.id}, ${j.title}, have changed. Check whether your quote still fits.` : `There is a new job for ${j.trades.join(', ')}.`, [j.title, j.area].filter(Boolean).join('\n'), `Send your quote by ${nice(j.deadline)}. Only we see it. Other vendors do not.`], link: `${area()}#${j.id}`, button: 'See the job' })),
    `${j.id}-${j.rev}-${changed ? 'changed' : 'new'}`,
  );
// The price stays out of the email, so it can only be read in the admin page.
export const mailQuote = (j, v, again) => toUs({ subject: `${again ? 'Changed quote' : 'New quote'} for ${j.id}`, lines: [`${v.company} ${again ? 'changed their quote' : 'sent a quote'} for ${j.title}.`, 'Sign in to see it.'], link: `${base()}/admin/#vendors/${j.id}`, button: 'See the quotes', key: `${j.id}-${v.id}-${Date.now()}` });
export const mailAnswer = (j, v, accepted) => toUs({ subject: `${v.company} ${accepted ? 'accepted' : 'declined'} ${j.id}`, lines: [`${v.company} ${accepted ? 'accepted' : 'declined'} the job ${j.title}.${accepted ? '' : ' You can choose another vendor.'}`], link: `${base()}/admin/#vendors/${j.id}`, button: 'Open the job', key: `${j.id}-${j.rev}-answer` });
export const mailChosen = (j, v) => send({ to: v.email, from: company(), subject: `You were chosen for ${j.title} (${j.id})`, lines: [firstLine(v.name), `We would like you to do this job: ${j.title}.`, 'Open the vendor area to see the address, and tell us whether you accept.'], link: `${area()}#${j.id}`, button: 'Accept or decline', key: `${j.id}-${j.rev}-chosen` });
export const mailNotChosen = (j, vendors) => sendMany(vendors.map((v) => ({ to: v.email, from: company(), subject: `About your quote for ${j.title} (${j.id})`, lines: [firstLine(v.name), `Thank you for your quote for ${j.title}. We chose another vendor this time. New jobs for your trade will keep coming to you.`], link: area(), button: 'See open jobs' })), `${j.id}-${j.rev}-others`);
export const mailJobOff = (j, vendors) => sendMany(vendors.map((v) => ({ to: v.email, from: company(), subject: `Cancelled: ${j.title} (${j.id})`, lines: [firstLine(v.name), `The job ${j.title} will not go ahead. Thank you for the time you put into your quote.`], link: area(), button: 'See open jobs' })), `${j.id}-${j.rev}-off`);
