// Keeps the buying calculations in Netlify Blobs, which is private. They hold purchase prices and margins,
// so only owners can open them, and nothing of it goes to GitHub or onto the website.
import { randomBytes } from 'node:crypto';
import { all, open } from '../lib/blobs.mjs';
import { AREAS, fromUs, notAllowed, reply, signedOut, text, who } from '../lib/team.mjs';

const number = (v, most = 1e9) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(most, Math.max(0, n)) : 0;
};
const maybe = (v, most) => (v === null || v === undefined || v === '' ? null : number(v, most));
const one = (v, from) => (from.includes(v) ? v : from[0]);

const AMOUNTS = ['price', 'rate', 'setup', 'freight', 'insurance', 'broker', 'delivery', 'testing', 'storage', 'fixed', 'packing', 'shipping', 'ads', 'feeFixed', 'sell', 'others', 'clearance'];
const clean = (v) => ({
  name: text(v?.name, 120),
  supplier: text(v?.supplier, 120),
  business: AREAS.includes(v?.business) ? v.business : '',
  origin: one(v?.origin, ['us', 'abroad']),
  currency: text(v?.currency, 3).toUpperCase().replace(/[^A-Z]/g, '') || 'USD',
  travel: one(v?.travel, ['sea', 'air', 'land']),
  quantity: Math.floor(number(v?.quantity, 1e8)),
  ...Object.fromEntries(AMOUNTS.map((k) => [k, number(v?.[k])])),
  ...Object.fromEntries(['bankFee', 'duty', 'tariff', 'bad', 'feeRate', 'returns', 'sold'].map((k) => [k, number(v?.[k], k === 'duty' || k === 'tariff' ? 1000 : 100)])),
  processing: maybe(v?.processing),
  goal: maybe(v?.goal, 10000),
  perOrder: Math.max(1, number(v?.perOrder, 1000)),
  months: number(v?.months, 600),
  how: one(v?.how, ['margin', 'markup', 'price']),
  margin: number(v?.margin, 99),
  markup: number(v?.markup, 100000),
  round: one(v?.round, ['none', '99', '50', '1']),
  other: (Array.isArray(v?.other) ? v.other : []).slice(0, 20).map((o) => ({ name: text(o?.name, 80), amount: number(o?.amount) })).filter((o) => o.name || o.amount),
  note: text(v?.note, 2000),
});

export default async (request) => {
  const user = await who(request);
  if (!user) return signedOut();
  if (!user.owner) return notAllowed();
  const store = open('costs');
  if (request.method === 'GET') return reply(200, { costs: await all(store) });
  if (!fromUs(request)) return reply(405, { message: 'Not supported.' });

  const query = new URL(request.url).searchParams;
  const id = query.get('id') ?? '';
  if (id && !/^[0-9a-f]{12}$/.test(id)) return reply(400, { message: 'That calculation is not valid.' });
  const gone = () => reply(404, { message: 'That calculation no longer exists.' });

  if (request.method === 'POST' || request.method === 'PUT') {
    const v = clean(await request.json().then((b) => b?.cost, () => null));
    if (!v.name) return reply(400, { message: 'Add the name of the product.' });
    const now = { updatedAt: new Date().toISOString(), updatedBy: user.name };
    if (request.method === 'POST') {
      const next = { id: randomBytes(6).toString('hex'), rev: 1, ...v, createdAt: now.updatedAt, ...now };
      const saved = await store.setJSON(next.id, next, { onlyIfNew: true });
      return saved.modified ? reply(200, { cost: next }) : reply(503, { message: 'The calculation was not saved. Try again.' });
    }
    const old = id && (await store.getWithMetadata(id, { type: 'json' }));
    if (!old) return gone();
    const next = { ...old.data, ...v, rev: old.data.rev + 1, ...now };
    const saved = Number(query.get('rev')) === old.data.rev && (await store.setJSON(id, next, { onlyIfMatch: old.etag }));
    return saved?.modified ? reply(200, { cost: next }) : reply(409, { message: 'Someone else changed this calculation. Close it and open it again.' });
  }
  if (request.method === 'DELETE') {
    if (!id || !(await store.get(id, { type: 'json' }))) return gone();
    await store.delete(id);
    return reply(200, {});
  }
  return reply(405, { message: 'Not supported.' });
};
export const config = { path: '/api/costs' };
