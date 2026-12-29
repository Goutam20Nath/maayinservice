// Talks to the private part of the website: orders, stock, invoices, tickets, reviews and the team.
import { h } from './dom.js';
import { show } from './admin.js';

/** A message that can be shown as it is. */
export class Problem extends Error {}

export async function ask(path, options) {
  let response;
  try {
    response = await fetch(path, { cache: 'no-store', ...options });
  } catch {
    throw new Problem('The website could not be reached. Check your internet connection and try again.');
  }
  const answer = await response.json().catch(() => null);
  if (response.status === 401) dispatchEvent(new Event('signed-out'));
  if (response.status === 429) throw new Problem('That was too many tries in a short time. Wait a minute and try again.');
  if (!response.ok || !answer) throw new Problem(answer?.message ?? 'The website did not answer. Try again in a minute.');
  return answer;
}
export const api = (query = '', method = 'GET', body, path = '/api/invoices') => ask(`${path}${query}`, { method, headers: body && { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });

/** A page that opens once its data has arrived. */
export function page(title, waiting, build, back) {
  const main = h('main', { class: 'wrap' }, h('p', { role: 'status' }, waiting));
  (async () => {
    try {
      main.replaceChildren(...(await build()).flat().filter(Boolean));
    } catch (error) {
      main.replaceChildren(h('h1', {}, title), h('p', { class: 'error' }, error instanceof Problem ? error.message : 'Something went wrong. Reload the page and try again.'), h('div', { class: 'row' }, h('button', { type: 'button', onclick: show }, 'Try again'), back));
      if (!(error instanceof Problem)) console.error(error);
    }
  })();
  return main;
}
export const mailOff = (words) => h('p', { class: 'warning' }, `Emails are not switched on yet, so ${words} Add RESEND_API_KEY in Netlify. The README explains how.`);
