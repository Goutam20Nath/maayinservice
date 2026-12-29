// Tickets for admins: see them, move them along and tell the customer.
import { signedIn } from '../lib/admin.mjs';
import { ID, cleanAppointment, cleanCustomer, create, noteMail, remove, stageOf, store, text, update } from '../lib/tickets.mjs';
import { when } from '../../static/stages.js';
import { mailReady, mailReceived, mailUpdate } from '../lib/mail.mjs';

const reply = (status, body) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const canMail = (t) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t.customer.email);

export default async (request) => {
  const login = await signedIn(request).catch(() => null);
  if (!login) return reply(401, { message: 'Sign in again with an account that can edit this website.' });
  const query = new URL(request.url).searchParams;
  const id = query.get('id') ?? '';
  if (id && !ID.test(id)) return reply(400, { message: 'That ticket number is not valid.' });

  if (request.method === 'GET') {
    if (id) {
      const ticket = await store().get(id, { type: 'json' });
      return ticket ? reply(200, { ticket, email: mailReady() }) : reply(404, { message: 'That ticket no longer exists.' });
    }
    const { blobs } = await store().list({ prefix: 'T-' });
    const tickets = [];
    for (let n = 0; n < blobs.length; n += 25) tickets.push(...(await Promise.all(blobs.slice(n, n + 25).map((b) => store().get(b.key, { type: 'json' })))));
    return reply(200, { tickets: tickets.filter(Boolean), email: mailReady() });
  }

  const body = request.method === 'DELETE' ? {} : await request.json().catch(() => null);
  if (!body) return reply(400, { message: 'The ticket could not be read. Try again.' });

  if (request.method === 'POST') {
    const customer = cleanCustomer(body.customer);
    if (!customer.name) return reply(400, { message: 'Add the customer name.' });
    const ticket = await create({ business: body.business, by: 'company', customer, services: body.services, message: body.message });
    ticket.mail = body.notify === true && canMail(ticket) ? await mailReceived(ticket) : '';
    await noteMail(ticket.id, ticket.mail);
    return reply(200, { ticket });
  }

  if (request.method === 'PUT') {
    const message = text(body.message, 1500);
    const did = {};
    const result = await update(
      id,
      (t) => {
        const now = new Date().toISOString();
        t.customer = cleanCustomer(body.customer ?? t.customer);
        t.notes = text(body.notes, 5000);
        const stage = stageOf(t.business, body.stage);
        if (stage && stage.id !== t.stage) {
          t.stage = stage.id;
          t.history.push({ at: now, by: 'company', stage: stage.id, text: '' });
          did.stage = true;
        }
        if ('appointment' in body) {
          const next = cleanAppointment(body.appointment);
          const same = (a, b) => (!a && !b) || (a && b && ['date', 'time', 'where', 'note'].every((k) => a[k] === b[k]) && (a.state === b.state || (a.state === 'change' && b.state === 'proposed')));
          if (!same(t.appointment, next)) {
            t.appointment = next;
            t.history.push({ at: now, by: 'company', text: !next ? 'The appointment was cancelled.' : next.state === 'confirmed' ? `Appointment confirmed: ${when(next)}.` : `We suggested an appointment: ${when(next)}.` });
            did.appointment = true;
          }
        }
        if (message) t.history.push({ at: now, by: 'company', text: message });
        t.updatedBy = login;
      },
      { rev: Number(query.get('rev')) },
    );
    if (result.missing) return reply(404, { message: 'That ticket no longer exists.' });
    if (result.clash) return reply(409, { message: 'The customer or another admin has just changed this ticket. Open it again to see the latest.' });
    const ticket = result.ticket;
    if (body.notify === true && (did.stage || did.appointment || message)) {
      ticket.mail = canMail(ticket) ? await mailUpdate(ticket, { ...did, message }) : 'failed';
      await noteMail(ticket.id, ticket.mail);
      return reply(200, { ticket, mail: ticket.mail });
    }
    return reply(200, { ticket, mail: '' });
  }

  if (request.method === 'DELETE') {
    const ticket = id && (await store().get(id, { type: 'json' }));
    if (!ticket) return reply(404, { message: 'That ticket no longer exists.' });
    await remove(ticket);
    return reply(200, {});
  }
  return reply(405, { message: 'Not supported.' });
};

export const config = { path: '/api/tickets' };
