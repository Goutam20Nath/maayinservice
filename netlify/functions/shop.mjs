// What the shop pages show live: what is left, and the average ratings. Nothing here is private.
import { open } from '../lib/blobs.mjs';
import { readStock } from '../lib/stock.mjs';
import { shops } from '../lib/shops.mjs';

export default async (request) => {
  const id = new URL(request.url).searchParams.get('shop');
  if (!shops.has(id)) return Response.json({}, { status: 404 });
  const [items, ratings] = await Promise.all([readStock(id), open('reviews').get(`summary/${id}`, { type: 'json' })]);
  // Large numbers stay private: visitors only learn that there are 20 or more.
  const left = Object.fromEntries(Object.entries(items).map(([ref, item]) => [ref, Object.fromEntries(Object.entries(item.counts).map(([v, n]) => [v, Math.max(0, Math.min(20, n))]))]));
  return Response.json({ left, ratings: ratings ?? {} }, { headers: { 'Cache-Control': 'public, max-age=15' } });
};
export const config = { path: '/api/shop' };
