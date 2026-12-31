// Tickets are kept in Netlify Blobs, which is private.
import { createHash, randomBytes } from 'node:crypto';
import { getStore } from '@netlify/blobs';
import { mark } from './customers.mjs';
import { STAGES, WHERE, stageOf } from '../../static/stages.js';

export const store = () => getStore({ name: 'tickets', consistency: 'strong' });
export const ID = /^T-\d{4}-\d{3,6}$/;
export const KEY = /^[\w-]{22,64}$/;
const keyPath = (key) => `key/${createHash('sha256').update(key).digest('hex')}`;
export const text = (v, most) => (typeof v === 'string' ? v.trim().slice(0, most) : '');

export const cleanCustomer = (v) => ({ name: text(v?.name, 120), email: text(v?.email, 254), phone: text(v?.phone, 40), address: text(v?.address, 400) });
export function cleanAppointment(v) {
  if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v.date ?? '') || Number.isNaN(Date.parse(v.date))) return null;
  return { date: v.date, time: /^([01]\d|2[0-3]):[0-5]\d$/.test(v.time ?? '') ? v.time : '', where: Object.hasOwn(WHERE, v.where) ? v.where : 'home', note: text(v.note, 300), state: v.state === 'confirmed' ? 'confirmed' : 'proposed', ask: '' };
}

/** Makes a ticket. A request that already has one gives null, so a repeated delivery changes nothing. */
export async function create({ business, customer, services, message, answers, key, by }) {
  const blobs = store();
  const secret = KEY.test(key ?? '') ? key : randomBytes(18).toString('base64url');
  if (await blobs.get(keyPath(secret))) return null;
  const at = new Date().toISOString();
  const start = `T-${at.slice(0, 4)}-`;
  const taken = (await blobs.list({ prefix: start })).blobs;
  let n = Math.max(0, ...taken.map((b) => Number(b.key.slice(start.length)) || 0));
  for (let tries = 0; tries < 25; tries++) {
    const ticket = {
      id: `${start}${String(++n).padStart(3, '0')}`,
      rev: 1,
      key: secret,
      business: Object.hasOwn(STAGES, business) ? business : 'improvement',
      stage: 'received',
      customer: cleanCustomer(customer),
      services: text(services, 500),
      message: text(message, 3000),
      answers: (answers ?? []).slice(0, 20).map((a) => ({ label: text(a.label, 200), value: text(a.value, 1000) })),
      appointment: null,
      history: [{ at, by, stage: 'received', text: '' }],
      notes: '',
      mail: '',
      createdAt: at,
      updatedAt: at,
      updatedBy: by === 'company' ? 'admin' : 'customer',
    };
    if ((await blobs.setJSON(ticket.id, ticket, { onlyIfNew: true })).modified) {
      await blobs.set(keyPath(secret), ticket.id);
      await mark(blobs, ticket.customer.email, ticket.id);
      return ticket;
    }
  }
  throw new Error('No free ticket number');
}

export async function byKey(key) {
  const id = KEY.test(key ?? '') && (await store().get(keyPath(key)));
  return id ? store().getWithMetadata(id, { type: 'json' }) : null;
}

/** Changes a ticket. "change" returns false to stop. Tries again if someone else was faster. */
export async function update(id, change, { rev } = {}) {
  const blobs = store();
  for (let tries = 0; tries < 6; tries++) {
    const old = await blobs.getWithMetadata(id, { type: 'json' });
    if (!old) return { missing: true };
    if (rev !== undefined && old.data.rev !== rev) return { clash: true };
    const next = structuredClone(old.data);
    if (change(next) === false) return { ticket: old.data, unchanged: true };
    next.rev = old.data.rev + 1;
    next.updatedAt = new Date().toISOString();
    next.history = next.history.slice(-200);
    if ((await blobs.setJSON(id, next, { onlyIfMatch: old.etag })).modified) return { ticket: next };
  }
  return { clash: true };
}

/** Remembers how the last email went, without counting as a change to the ticket. */
export async function noteMail(id, mail) {
  const old = await store().getWithMetadata(id, { type: 'json' });
  if (old) await store().setJSON(id, { ...old.data, mail }, { onlyIfMatch: old.etag });
}

export async function remove(ticket) {
  await store().delete(keyPath(ticket.key));
  await store().delete(ticket.id);
}

/** What the customer may see. Private notes and other details stay out. */
export const forCustomer = (t) => ({
  id: t.id,
  business: t.business,
  stage: t.stage,
  services: t.services,
  message: t.message,
  appointment: t.appointment && { date: t.appointment.date, time: t.appointment.time, where: t.appointment.where, note: t.appointment.note, state: t.appointment.state, ask: t.appointment.ask },
  history: t.history.map((h) => ({ at: h.at, by: h.by, stage: h.stage, text: h.text })),
  createdAt: t.createdAt,
  updatedAt: t.updatedAt,
});
export { stageOf };
