// Putting a website under construction and opening it again. It works at once, without publishing.
import { h, confirmBox, field, say } from './dom.js';
import { failed, show } from './admin.js';
import { api, page } from './api.js';
import { AREAS, me } from './areas.js';

const NAMES = { maayin: 'Main page', ...Object.fromEntries(Object.entries(AREAS).map(([id, a]) => [id, a.name])) };
const link = (id) => (id === 'maayin' ? '/' : AREAS[id].url);
const nice = (at) => new Date(at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
let now; // what is closed, as far as this page knows

/** Reminds everyone in the admin area, on every page, that customers cannot use a website. */
export function closedBar() {
  if (!now) {
    now = {};
    api('', 'GET', undefined, '/api/closed?all').then((a) => {
      now = a.closed;
      if (Object.keys(now).length) document.querySelector('[data-closed-bar]')?.replaceWith(closedBar());
    }).catch(() => (now = undefined));
  }
  const names = Object.keys(now).map((id) => NAMES[id]);
  return h('p', { class: 'warning wide', hidden: !names.length, 'data-closed-bar': '' }, `Under construction now: ${names.join(', ')}. Customers cannot use ${names.length === 1 ? 'it' : 'them'}. `, me.user?.owner && h('a', { href: '#closed' }, 'Change this'));
}

export function closed() {
  return page('Open or closed', 'Looking at your websites', async () => {
    const answer = await api('', 'GET', undefined, '/api/closed?all');
    now = answer.closed;
    return draw(answer);
  });
}
function draw({ sites, words }) {
  const change = async (e, body, done) => {
    e.target.disabled = true;
    try {
      now = (await api('', 'PUT', body, '/api/closed')).closed;
      say(done);
      show();
    } catch (error) {
      failed(error);
      e.target.disabled = false;
    }
  };
  const row = (id) => {
    const off = now[id];
    let message = off?.message ?? '';
    return h(
      'li',
      { class: 'form', 'data-site': id },
      h('p', {}, h('strong', {}, NAMES[id]), ' ', h('span', { class: `status ${off ? 'late' : 'paid'}` }, off ? 'Under construction' : 'Open')),
      off && h('p', { class: 'small' }, `Since ${nice(off.at)}, by ${off.by}. `, h('a', { href: `${link(id)}?view=customer`, target: '_blank' }, 'See what customers see')),
      field('Message to customers (optional)', h('textarea', { rows: 2, maxlength: 300, placeholder: words, value: message, oninput: (e) => (message = e.target.value) })),
      h(
        'div',
        { class: 'row' },
        off
          ? [h('button', { class: 'main', type: 'button', onclick: (e) => change(e, { site: id, closed: false }, `${NAMES[id]} is open again.`) }, 'Open again'), h('button', { type: 'button', onclick: (e) => change(e, { site: id, closed: true, message }, 'Message saved.') }, 'Save message')]
          : h('button', { class: 'main', type: 'button', onclick: (e) => change(e, { site: id, closed: true, message }, `${NAMES[id]} is under construction.`) }, 'Put under construction'),
      ),
    );
  };
  const some = Object.keys(now).length;
  return [
    h('div', { class: 'title' }, h('h1', {}, 'Open or closed')),
    h('p', {}, 'Working on a website? Put it under construction, and customers see a notice instead of its pages. They cannot look around, order, pay or send a form there. It works within a few seconds.'),
    h('p', { class: 'small' }, 'While you are signed in here, you still see the pages yourself, with a red bar on top. Customer accounts, order tracking and the policies stay open, so earlier customers can still reach their orders.'),
    h('ul', { class: 'review-list' }, sites.map(row)),
    h(
      'div',
      { class: 'row' },
      some < sites.length && h('button', { type: 'button', onclick: async (e) => (await confirmBox('Put every website under construction?', 'Put all under construction', 'Customers will not be able to use any of them.')) && change(e, { site: 'all', closed: true }, 'Every website is under construction.') }, 'Put all under construction'),
      some > 0 && h('button', { type: 'button', onclick: (e) => change(e, { site: 'all', closed: false }, 'Every website is open.') }, 'Open all'),
    ),
  ];
}
