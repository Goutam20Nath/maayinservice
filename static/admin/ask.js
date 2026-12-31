// Requests to our own server, used by the admin page and the vendor area.
import { words } from '/words.js';

const tx = words('messages');

/** A message that can be shown as it is. */
export class Problem extends Error {}

export async function ask(path, options) {
  let response;
  try {
    response = await fetch(path, { cache: 'no-store', ...options });
  } catch {
    throw new Problem(tx('The website could not be reached. Check your internet connection and try again.'));
  }
  const answer = await response.json().catch(() => null);
  if (response.status === 401) dispatchEvent(new Event('signed-out'));
  if (response.status === 429) throw new Problem(tx('That was too many tries in a short time. Wait a minute and try again.'));
  if (!response.ok || !answer) throw new Problem(answer?.message ?? tx('The website did not answer. Try again in a minute.'));
  return answer;
}
export const api = (query = '', method = 'GET', body, path = '/api/invoices') => ask(`${path}${query}`, { method, headers: body && { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
