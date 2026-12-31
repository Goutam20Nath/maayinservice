// How many of each product are left. Products nobody has counted yet can be sold without a limit.
import { LOW, variantsOf } from '../../catalogue.mjs';
import { open, revise } from './blobs.mjs';
import { shops } from './shops.mjs';
import { mailLow } from './mail.mjs';
import { words } from '../../words.js';

const tx = words('messages');

const store = () => open('stock');
export const readStock = async (shopId) => (await store().get(shopId, { type: 'json' }))?.items ?? {};
const totalOf = (shopId, ref, item) => {
  const p = shops.get(shopId).products.find((x) => x.ref === ref);
  return p ? variantsOf(p).reduce((sum, v) => sum + (item.counts[v] ?? 0), 0) : null;
};

/** Saves a change and emails the company once for each product that has just become low. */
async function change(shopId, make) {
  let low = [];
  const doc = await revise(store(), shopId, { items: {} }, (d) => {
    low = [];
    if (make(d.items) === false) return false;
    for (const [ref, item] of Object.entries(d.items)) {
      const total = totalOf(shopId, ref, item);
      if (total === null) continue;
      const isLow = total < (item.low ?? LOW);
      if (isLow && !item.told) low.push({ name: shops.get(shopId).products.find((p) => p.ref === ref).name, total });
      item.told = isLow;
    }
  });
  if (low.length) await mailLow(shopId, low);
  return doc.items;
}

/** by = -1 when sold, 1 when an order is cancelled. */
export const move = (shopId, lines, by) =>
  change(shopId, (items) => {
    let any = false;
    for (const l of lines) {
      const item = items[l.ref];
      if (!item) continue;
      item.counts[l.variant] = (item.counts[l.variant] ?? 0) + by * l.qty;
      any = true;
    }
    return any;
  });

/** An admin counted something. Only the difference is added, so a sale made in the meantime is not lost. */
export const count = (shopId, ref, { counts, low, stop }) =>
  change(shopId, (items) => {
    if (stop) {
      delete items[ref];
      return true;
    }
    const isNew = !items[ref];
    const item = (items[ref] ??= { counts: {}, told: false });
    for (const [variant, c] of Object.entries(counts)) item.counts[variant] = isNew ? c.to : (item.counts[variant] ?? 0) + (c.to - c.from);
    if (low !== undefined) item.low = low;
    return true;
  });

/** The first line there is not enough of, or nothing. */
export async function short(shopId, lines) {
  const items = await readStock(shopId);
  const need = new Map();
  for (const l of lines) {
    if (!items[l.ref]) continue;
    const key = `${l.ref}\n${l.variant}`;
    need.set(key, (need.get(key) ?? 0) + l.qty);
    const left = Math.max(0, items[l.ref].counts[l.variant] ?? 0);
    if (need.get(key) > left) return left ? tx('Only {n} left of {name}. Change the number in your bag.', { n: left, name: `${l.name}${l.chosen ? ` (${l.chosen})` : ''}` }) : tx('{name} has just sold out. Remove it from your bag.', { name: `${l.name}${l.chosen ? ` (${l.chosen})` : ''}` });
  }
  return '';
}
