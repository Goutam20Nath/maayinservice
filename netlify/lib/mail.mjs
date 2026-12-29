// Writes and sends emails through Resend. Without RESEND_API_KEY in Netlify, nothing is sent and tickets still work.
import settings from '../../content/settings.json' with { type: 'json' };
import improvement from '../../content/improvement.json' with { type: 'json' };
import interior from '../../content/interior.json' with { type: 'json' };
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

/** Returns 'sent', 'failed' or 'off'. A failed email never undoes the change it is about. */
async function send({ to, from, subject, lines, links = [], link, button, key }) {
  if (!mailReady()) return 'off';
  const contact = [settings.phone, settings.email].filter(Boolean);
  const text = [...lines, ...links.map((l) => `${l.name}: ${l.url}`), link && `${button}: ${link}`, [from, ...contact].join('\n')].filter(Boolean).join('\n\n');
  const html = `<!DOCTYPE html><html lang="en"><body style="margin:0;padding:24px;background:#EEF3F5;font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#20272B"><div style="max-width:560px;margin:0 auto;padding:28px;background:#ffffff"><p style="margin:0 0 20px;font-size:20px;font-weight:bold">${esc(from)}</p>${lines.map((l) => `<p style="margin:0 0 16px">${esc(l).replace(/\n/g, '<br>')}</p>`).join('')}${links.map((l) => `<p style="margin:0 0 10px"><a href="${esc(l.url)}" style="color:#174E96;font-weight:bold">${esc(l.name)}</a></p>`).join('')}${link ? `<p style="margin:24px 0"><a href="${esc(link)}" style="display:inline-block;padding:12px 22px;background:#174E96;color:#ffffff;font-weight:bold;text-decoration:none">${esc(button)}</a></p>` : ''}<p style="margin:24px 0 0;padding-top:16px;border-top:1px solid #CFD8DC;color:#56626A">${contact.map(esc).join('<br>')}</p></div></body></html>`;
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      signal: AbortSignal.timeout(8000),
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY.trim()}`, 'Content-Type': 'application/json', 'Idempotency-Key': key },
      body: JSON.stringify({ from: `${from.replace(/["<>\r\n]/g, '')} <${process.env.EMAIL_FROM?.trim() || settings.email}>`, to: [to], reply_to: settings.email || undefined, subject, text, html }),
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
      o.paidAt ? `${o.delivery ? `Delivery: ${usd(o.delivery)}\n` : ''}Total paid: ${usd(o.total)}` : `Subtotal: ${usd(o.subtotal)}\nYou have not paid yet. We will contact you to confirm delivery, any sales tax and the total.`,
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
