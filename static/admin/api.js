// Talks to the private part of the website: orders, stock, invoices, tickets and reviews.
import { h } from './dom.js';
import { show } from './admin.js';
import { Problem } from './github.js';

export async function api(token, query = '', method = 'GET', body, path = '/api/invoices') {
  let response;
  try {
    response = await fetch(`${path}${query}`, { method, cache: 'no-store', headers: { Authorization: `Bearer ${token}`, ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body) });
  } catch {
    throw new Problem('The website could not be reached. Check your internet connection and try again.');
  }
  const answer = await response.json().catch(() => null);
  if (!response.ok || !answer) throw new Problem(answer?.message ?? 'The website did not answer. Try again in a minute.');
  return answer;
}

/** A page that opens once its data has arrived. */
export function page(title, waiting, build, back) {
  const main = h('main', { class: 'wrap' }, h('p', { role: 'status' }, waiting));
  (async () => {
    try {
      main.replaceChildren(...(await build()).flat().filter(Boolean));
      main.dispatchEvent(new Event('ready'));
    } catch (error) {
      main.replaceChildren(h('h1', {}, title), h('p', { class: 'error' }, error instanceof Problem ? error.message : 'Something went wrong. Reload the page and try again.'), h('div', { class: 'row' }, h('button', { type: 'button', onclick: show }, 'Try again'), back));
      if (!(error instanceof Problem)) console.error(error);
    }
  })();
  return main;
}
export const mailOff = (words) => h('p', { class: 'warning' }, `Emails are not switched on yet, so ${words} Add RESEND_API_KEY in Netlify. The README explains how.`);
