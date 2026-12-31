// The customer's own view of a ticket. The secret key from their link is the only way in.
import { byKey, forCustomer, text, update } from '../lib/tickets.mjs';
import { brandOf, mailCompany } from '../lib/mail.mjs';
import { isOpen } from '../../static/stages.js';
import { words } from '../../words.js';

const tx = words('messages');

const reply = (status, body) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

export default async (request) => {
  if (request.method !== 'POST') return reply(405, { message: tx('Not supported.') });
  const body = await request.json().catch(() => null);
  const found = await byKey(body?.key);
  if (!found) return reply(404, { message: tx('We could not find this request.') });
  let ticket = found.data;

  if (body.action === 'confirm' || body.action === 'change') {
    const ask = text(body.text, 300);
    if (body.action === 'change' && !ask) return reply(400, { message: tx('Tell us which days or times suit you.') });
    const result = await update(ticket.id, (t) => {
      const a = t.appointment;
      // They can only answer the appointment they were looking at.
      if (!a || !isOpen(t) || a.date !== body.date || a.time !== (body.time ?? '')) return false;
      if (body.action === 'confirm') {
        if (a.state !== 'proposed') return false;
        t.appointment = { ...a, state: 'confirmed', ask: '' };
        t.history.push({ at: new Date().toISOString(), by: 'customer', text: tx('Confirmed the appointment.') });
      } else {
        if (a.state === 'change') return false;
        t.appointment = { ...a, state: 'change', ask };
        t.history.push({ at: new Date().toISOString(), by: 'customer', text: tx('Asked for another time: {ask}', { ask }) });
      }
      t.updatedBy = 'customer';
    });
    if (result.clash) return reply(409, { message: tx('Your answer was not saved. Try again.') });
    if (result.ticket) ticket = result.ticket;
    if (result.unchanged) return reply(409, { message: tx('The appointment has changed. Here is the latest.'), brand: brandOf(ticket.business), ticket: forCustomer(ticket) });
    if (result.ticket) await mailCompany(ticket, body.action === 'confirm' ? tx('confirmed the appointment') : tx('asked for another time'));
  }
  return reply(200, { brand: brandOf(ticket.business), ticket: forCustomer(ticket) });
};

export const config = { path: '/api/track', rateLimit: { windowLimit: 40, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
