import { createHash } from 'node:crypto';
import { open, revise } from './blobs.mjs';

/** Only a few automatic emails a day of one kind to one address, so our forms cannot be used to flood someone. */
export async function mayMail(email, kind = 'news', most = 3) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return false;
  const key = `${new Date().toISOString().slice(0, 10)}/${kind}/${createHash('sha256').update(email.toLowerCase()).digest('hex')}`;
  let ok = false;
  await revise(open('mail-limits'), key, { sent: 0 }, (count) => {
    ok = count.sent < most;
    if (!ok) return false;
    count.sent++;
  });
  return ok;
}
