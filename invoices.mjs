// Keeps invoices in Netlify Blobs, which is private. They never go to GitHub or onto the website.
// Everyone sees only the invoices of the businesses they were given.
import { getStore } from '@netlify/blobs';
import { notAllowed, signedOut, who } from '../lib/team.mjs';

const PREFIX = { improvement: 'IMP', interior: 'INT', baby: 'BABY', bazaar: 'BAZ', pets: 'PET' };
const STATUS = ['draft', 'sent', 'paid', 'void'];
const reply = (status, body) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

/* ---------- what an invoice may contain ---------- */
const text = (v, most) => (typeof v === 'string' ? v.trim().slice(0, most) : '');
const number = (v, least, most) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(most, Math.max(least, n)) : 0;
};
const date = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v ?? '') ? v : '');
function clean(v) {
  return {
    business: Object.hasOwn(PREFIX, v?.business) ? v.business : 'improvement',
    status: STATUS.includes(v?.status) ? v.status : 'draft',
    customer: { name: text(v?.customer?.name, 120), email: text(v?.customer?.email, 254), phone: text(v?.customer?.phone, 40), address: text(v?.customer?.address, 400) },
    date: date(v?.date),
    due: date(v?.due),
    lines: (Array.isArray(v?.lines) ? v.lines : []).slice(0, 100).map((l) => ({
      description: text(l?.description, 400),
      item: text(l?.item, 200),
      quantity: number(l?.quantity, 0, 100000),
      price: Math.round(number(l?.price, 0, 10000000) * 100) / 100,
      taxable: l?.taxable === true,
    })),
    discount: Math.round(number(v?.discount, 0, 10000000) * 100) / 100,
    taxRate: number(v?.taxRate, 0, 30),
    paid: Math.round(number(v?.paid, 0, 10000000) * 100) / 100,
    payLink: /^https:\/\/\S+$/.test(v?.payLink ?? '') ? v.payLink.slice(0, 500) : '',
    paidOn: date(v?.paidOn),
    notes: text(v?.notes, 2000),
    order: /^O-\d{4}-\d{3,6}$/.test(v?.order ?? '') ? v.order : '',
    ticket: /^T-\d{4}-\d{3,6}$/.test(v?.ticket ?? '') ? v.ticket : '',
  };
}

export default async (request) => {
  const user = await who(request);
  if (!user) return signedOut();
  if (!user.any('invoices')) return notAllowed();
  const store = getStore({ name: 'invoices', consistency: 'strong' });
  const id = new URL(request.url).searchParams.get('id') ?? '';
  if (id && !/^[A-Z]+-\d{4}-\d{3,6}$/.test(id)) return reply(400, { message: 'That invoice number is not valid.' });

  if (request.method === 'GET') {
    const { blobs } = await store.list();
    const invoices = [];
    for (let n = 0; n < blobs.length; n += 25) {
      invoices.push(...(await Promise.all(blobs.slice(n, n + 25).map((b) => store.get(b.key, { type: 'json' })))));
    }
    return reply(200, { invoices: invoices.filter((v) => v && user.can('invoices', v.business)) });
  }

  if (request.method === 'POST' || request.method === 'PUT') {
    const invoice = clean(await request.json().then((b) => b?.invoice, () => null));
    if (!invoice.customer.name || !invoice.date || !invoice.lines.length) return reply(400, { message: 'Add a customer name, a date and at least one line.' });
    const now = { updatedAt: new Date().toISOString(), updatedBy: user.name };

    if (request.method === 'PUT') {
      const old = id && (await store.getWithMetadata(id, { type: 'json' }));
      if (!old) return reply(404, { message: 'That invoice no longer exists.' });
      if (!user.can('invoices', old.data.business)) return notAllowed();
      const rev = Number(new URL(request.url).searchParams.get('rev'));
      const next = { ...old.data, ...invoice, business: old.data.business, rev: old.data.rev + 1, ...now };
      const saved = rev === old.data.rev && (await store.setJSON(id, next, { onlyIfMatch: old.etag }));
      return saved?.modified ? reply(200, { invoice: next }) : reply(409, { message: 'Someone else changed this invoice. Close it and open it again.' });
    }

    if (!user.can('invoices', invoice.business)) return notAllowed();
    // Numbers count up within each business and year: IMP-2026-001, IMP-2026-002.
    const start = `${PREFIX[invoice.business]}-${invoice.date.slice(0, 4)}-`;
    const { blobs } = await store.list({ prefix: start });
    let n = Math.max(0, ...blobs.map((b) => Number(b.key.slice(start.length)) || 0));
    for (let tries = 0; tries < 20; tries++) {
      const next = { id: `${start}${String(++n).padStart(3, '0')}`, rev: 1, ...invoice, createdAt: now.updatedAt, ...now };
      if ((await store.setJSON(next.id, next, { onlyIfNew: true })).modified) return reply(200, { invoice: next });
    }
    return reply(503, { message: 'The invoice was not saved. Try again.' });
  }

  if (request.method === 'DELETE') {
    const old = id && (await store.get(id, { type: 'json' }));
    if (!old) return reply(404, { message: 'That invoice no longer exists.' });
    if (!user.can('invoices', old.business)) return notAllowed();
    if (old.status !== 'draft') return reply(400, { message: 'Only drafts can be deleted. Mark this one as void to cancel it.' });
    await store.delete(id);
    return reply(200, {});
  }
  return reply(405, { message: 'Not supported.' });
};

export const config = { path: '/api/invoices' };
