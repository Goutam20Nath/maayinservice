// Turns orders, invoices and tickets into the numbers on the dashboard. All sums are in cents.
import { AREAS } from './areas.js';
import { totals } from './totals.js';
import { LOW, shopCategories, variantsOf } from '/catalogue.js';
import { isOpen } from '/stages.js';

export const OTHER = 'Other';
const cents = (n) => Math.round((Number(n) || 0) * 100);
export const day = (d) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
const dayOf = (at) => day(new Date(at));
export const shopIds = Object.keys(AREAS).filter((id) => AREAS[id].kind === 'shop');

/** Every product in the shops, with its stock. */
export function stockList(docs, stock) {
  return shopIds.flatMap((shop) =>
    shopCategories(docs[`content/${shop}-products.json`] ?? {}, shop).flatMap((c) =>
      c.products.map((p) => {
        const item = stock[shop]?.[p.ref];
        const variants = variantsOf(p);
        const total = item ? variants.reduce((n, v) => n + (item.counts[v] ?? 0), 0) : null;
        const limit = item?.low ?? LOW;
        const empty = item ? variants.filter((v) => !((item.counts[v] ?? 0) > 0)) : [];
        const state = !item ? 'none' : total <= 0 ? 'out' : total < limit ? 'low' : 'ok';
        return { shop, ref: p.ref, name: p.name, category: c.name, price: p.price, photo: p.photo, variants, counts: item?.counts ?? {}, total, limit, empty, state, source: p.source };
      }),
    ),
  );
}

/** The categories of one business: shop categories, or the services on its page. */
export function categoriesOf(docs, business) {
  if (AREAS[business].kind === 'shop') return (docs[`content/${business}-products.json`]?.categories ?? []).map((c) => c.name).filter(Boolean);
  return [...(docs['content/services.json']?.services ?? []).filter((s) => s.kind === business).map((s) => s.name), 'Consultations'];
}

export function ledger(docs, { orders, invoices, tickets }) {
  const products = {};
  for (const shop of shopIds) products[shop] = shopCategories(docs[`content/${shop}-products.json`] ?? {}, shop).flatMap((c) => c.products);
  const services = Object.fromEntries(Object.keys(AREAS).map((id) => [id, AREAS[id].kind === 'shop' ? [] : categoriesOf(docs, id).slice(0, -1).sort((a, b) => b.length - a.length)]));
  /** Where an invoice line belongs, from what was picked, or else from its words. */
  const place = (business, line) => {
    const words = `${line.item ?? ''}\n${line.description}`.toLowerCase();
    if (AREAS[business].kind === 'shop') {
      const p = products[business].find((x) => x.name === line.item) ?? products[business].find((x) => words.includes(x.name.toLowerCase()));
      return p ? { category: p.category, name: p.name, ref: p.ref } : { category: OTHER, name: line.item || line.description };
    }
    if (/^consultation/i.test(line.item || line.description)) return { category: 'Consultations', name: 'Consultations' };
    const s = services[business].find((x) => x === line.item) ?? services[business].find((x) => words.includes(x.toLowerCase()));
    return { category: s ?? OTHER, name: s ?? OTHER };
  };
  const sales = [];
  const received = [];
  const owed = [];
  const split = (lines) => {
    const sum = lines.reduce((n, l) => n + l.amount, 0);
    const parts = {};
    for (const l of lines) parts[l.category] = (parts[l.category] ?? 0) + (sum ? l.amount / sum : 1 / lines.length);
    return parts;
  };
  const billed = new Map();
  for (const v of invoices) if (v.order && v.status !== 'void' && v.status !== 'draft') billed.set(v.order, [...(billed.get(v.order) ?? []), v]);
  const today = day(new Date());

  for (const o of orders) {
    if (o.test || o.status === 'cancelled') continue;
    const date = dayOf(o.createdAt);
    const lines = o.lines.map((l) => ({ id: o.id, date, business: o.shop, category: products[o.shop]?.find((p) => p.ref === l.ref)?.category ?? l.category, name: products[o.shop]?.find((p) => p.ref === l.ref)?.name ?? l.name, ref: l.ref, chosen: l.chosen, qty: l.qty, amount: cents(l.price) * l.qty }));
    sales.push(...lines);
    const parts = split(lines);
    if (o.paidAt) received.push({ id: o.id, date: dayOf(o.paidAt), business: o.shop, parts, amount: cents(o.total) });
    else {
      // Unpaid orders can be paid through an invoice made for them.
      const bills = billed.get(o.id) ?? [];
      let paid = 0;
      for (const v of bills) {
        if (!cents(v.paid)) continue;
        paid += cents(v.paid);
        received.push({ id: v.id, date: v.paidOn || v.date, business: o.shop, parts, amount: cents(v.paid) });
      }
      const total = bills.length ? bills.reduce((n, v) => n + cents(totals(v).total), 0) : cents(o.total);
      if (total > paid) owed.push({ id: o.id, business: o.shop, parts, amount: total - paid, late: false });
    }
  }
  const known = new Set(orders.map((o) => o.id));
  for (const v of invoices) {
    if (v.status === 'void' || v.status === 'draft' || (v.order && known.has(v.order))) continue;
    const t = totals(v);
    const keep = t.subtotal ? 1 - t.discount / t.subtotal : 1;
    const lines = v.lines.map((l, n) => ({ id: v.id, date: v.date, business: v.business, ...place(v.business, l), chosen: '', qty: Number(l.quantity) || 0, amount: Math.round(t.lines[n] * 100 * keep) }));
    sales.push(...lines);
    const parts = split(lines);
    if (cents(v.paid)) received.push({ id: v.id, date: v.paidOn || v.date, business: v.business, parts, amount: cents(v.paid) });
    if (t.due > 0) owed.push({ id: v.id, business: v.business, parts, amount: cents(t.due), late: !!v.due && v.due < today });
  }
  const jobs = [
    ...orders.filter((o) => !o.test && (o.status === 'new' || o.status === 'packed')).map((o) => ({ business: o.shop, isNew: o.status === 'new', categories: o.lines.map((l) => l.category) })),
    ...tickets.filter(isOpen).map((t) => ({ business: t.business, isNew: t.stage === 'received', categories: services[t.business].filter((s) => t.services.includes(s)) })),
  ];
  return { sales, received, owed, jobs };
}

/* ---------- periods ---------- */
export const PERIODS = { 30: 'Last 30 days', 90: 'Last 90 days', month: 'This month', year: 'This year', 365: 'Last 12 months', all: 'All time' };
const shift = (d, by) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + by);
export function range(period, first) {
  const now = new Date();
  const to = day(now);
  if (period === 'month') return { from: day(new Date(now.getFullYear(), now.getMonth(), 1)), to, step: 'day', before: [day(new Date(now.getFullYear(), now.getMonth() - 1, 1)), day(new Date(now.getFullYear(), now.getMonth(), 0))], beforeName: 'last month' };
  if (period === 'year') return { from: `${now.getFullYear()}-01-01`, to, step: 'month', before: [`${now.getFullYear() - 1}-01-01`, `${now.getFullYear() - 1}-12-31`], beforeName: 'all of last year' };
  if (period === 'all') return { from: first && first < to ? first : to, to, step: 'month' };
  if (period === '365') return { from: day(new Date(now.getFullYear(), now.getMonth() - 11, 1)), to, step: 'month' };
  const n = Number(period);
  return { from: day(shift(now, 1 - n)), to, step: n > 31 ? 'week' : 'day', before: [day(shift(now, 1 - 2 * n)), day(shift(now, -n))], beforeName: `the ${n} days before` };
}
export const within = (list, from, to) => list.filter((x) => x.date >= from && x.date <= to);

/** One bar for each day, week or month, empty ones included. */
export function buckets({ from, to, step }, list) {
  const [y, m, d] = from.split('-').map(Number);
  const bars = [];
  let at = step === 'month' ? new Date(y, m - 1, 1) : new Date(y, m - 1, d);
  while (day(at) <= to) {
    const next = step === 'month' ? new Date(at.getFullYear(), at.getMonth() + 1, 1) : shift(at, step === 'week' ? 7 : 1);
    const end = day(shift(next, -1));
    const short = at.toLocaleDateString('en-US', step === 'month' ? { month: 'short' } : { month: 'short', day: 'numeric' });
    const name = step === 'month' ? at.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) : step === 'week' ? `${short} to ${new Date(`${end > to ? to : end}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}` : at.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
    bars.push({ from: day(at), to: end, short, name, value: 0 });
    at = next;
  }
  for (const x of list) {
    const bar = bars.find((b) => x.date >= b.from && x.date <= b.to);
    if (bar) bar.value += x.amount;
  }
  return bars;
}
export const sum = (list) => list.reduce((n, x) => n + x.amount, 0);
/** Payments cover whole orders, so a category gets its share. */
export const only = (list, business, category) => list.filter((x) => !business || x.business === business).map((x) => (category && x.parts ? { ...x, amount: Math.round(x.amount * (x.parts[category] ?? 0)) } : x)).filter((x) => !category || (x.parts ? x.amount : x.category === category));

export function best(sales) {
  const found = new Map();
  for (const s of sales) {
    const key = `${s.business}/${s.ref ?? s.name}`;
    const one = found.get(key) ?? { business: s.business, category: s.category, name: s.name, ref: s.ref, qty: 0, amount: 0 };
    one.qty += s.qty;
    one.amount += s.amount;
    found.set(key, one);
  }
  return [...found.values()].sort((a, b) => b.amount - a.amount || b.qty - a.qty);
}
