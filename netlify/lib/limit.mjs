import { createHash } from 'node:crypto';
import { open } from './blobs.mjs';

/** At most three automatic emails a day to one address, so our forms cannot be used to flood someone. */
export async function mayMail(email) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return false;
  const limits = open('mail-limits');
  const key = `${new Date().toISOString().slice(0, 10)}/${createHash('sha256').update(email.toLowerCase()).digest('hex')}`;
  const sent = Number(await limits.get(key)) || 0;
  await limits.set(key, String(sent + 1));
  return sent < 3;
}
