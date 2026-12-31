// Talks to the private part of the website: orders, stock, invoices, tickets, reviews and the team.
import { h } from './dom.js';
import { show } from './admin.js';
import { Problem } from './ask.js';

export { Problem, api, ask } from './ask.js';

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
