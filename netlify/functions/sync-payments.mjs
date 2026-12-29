// Runs every hour and records payments of customers who closed the page too early.
import { settleAll } from '../lib/orders.mjs';

export default async () => {
  await settleAll();
};
export const config = { schedule: '@hourly' };
