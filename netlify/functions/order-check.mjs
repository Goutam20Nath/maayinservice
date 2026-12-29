// Called when a customer comes back from Stripe, so their order appears straight away.
import { settle } from '../lib/orders.mjs';

export default async (request) => {
  if (request.method !== 'POST') return Response.json({}, { status: 405 });
  const body = await request.json().catch(() => null);
  const id = await settle(body?.session).catch((e) => (console.error('Payment check:', e.message), ''));
  return Response.json({ id }, { headers: { 'Cache-Control': 'no-store' } });
};
export const config = { path: '/api/order-check', rateLimit: { windowLimit: 20, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
