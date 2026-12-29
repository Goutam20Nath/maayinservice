// Customer reviews: read, answer, and hide the ones that break the rules.
import { h, field, say } from './dom.js';
import { AREAS, failed, show } from './admin.js';
import { api, page } from './api.js';
import { mine } from './areas.js';
import { stockList } from './data.js';

const REASONS = { spam: 'Spam or advertising', abuse: 'Abusive language', private: 'Private information', wrong: 'About something else' };
const nice = (at) => new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

export function reviews(context) {
  return page('Reviews', 'Opening reviews', async () => list(context, (await api('?all', 'GET', undefined, '/api/reviews')).reviews));
}
function list({ docs }, all) {
  all.sort((a, b) => b.at.localeCompare(a.at));
  const names = new Map(stockList(docs, {}).map((p) => [`${p.shop}/${p.ref}`, p.name]));
  const shop = h('select', { onchange: draw }, h('option', { value: '' }, 'All shops'), mine('orders').map(([id, a]) => h('option', { value: id }, a.name)));
  const which = h('select', { onchange: draw }, [['', 'All'], ['wait', 'No reply yet'], ['3', '3 stars or less'], ['hidden', 'Hidden']].map(([id, name]) => h('option', { value: id }, name)));
  const place = h('ul', { class: 'review-list' });
  const none = h('p', { hidden: true }, 'No reviews match.');
  const save = async (e, r, change, words) => {
    e.target.disabled = true;
    try {
      await api('', 'PUT', { shop: r.shop, ref: r.ref, id: r.id, hidden: r.hidden, reason: r.reason, reply: r.reply, ...change }, '/api/reviews');
      Object.assign(r, change);
      say(words);
      draw();
    } catch (error) {
      failed(error);
      e.target.disabled = false;
    }
  };
  function draw() {
    const shown = all.filter((r) => (!shop.value || r.shop === shop.value) && (!which.value || (which.value === 'hidden' ? r.hidden : which.value === '3' ? r.rating <= 3 : !r.reply && !r.hidden)));
    none.hidden = shown.length > 0;
    place.replaceChildren(
      ...shown.map((r) => {
        let reply = r.reply;
        const reason = h('select', { 'aria-label': 'Reason for hiding' }, h('option', { value: '' }, 'Reason for hiding'), Object.entries(REASONS).map(([id, name]) => h('option', { value: id }, name)));
        return h(
          'li',
          { class: 'form' },
          h('p', {}, h('strong', {}, `${r.rating} out of 5 stars`), ` for ${names.get(`${r.shop}/${r.ref}`) ?? r.ref}, ${AREAS[r.shop].name}`, r.hidden && [' ', h('span', { class: 'status late' }, `Hidden: ${REASONS[r.reason]?.toLowerCase()}`)]),
          r.text && h('p', { class: 'long' }, r.text),
          h('p', { class: 'small' }, `${r.name}, ${nice(r.at)}, order `, h('a', { href: `#orders/${r.order}` }, r.order)),
          field('Your reply, shown under the review', h('textarea', { rows: 2, value: r.reply, oninput: (e) => (reply = e.target.value) })),
          h('div', { class: 'row' }, h('button', { type: 'button', onclick: (e) => save(e, r, { reply: reply.trim() }, 'Reply saved.') }, 'Save reply'), r.hidden ? h('button', { type: 'button', onclick: (e) => save(e, r, { hidden: false, reason: '' }, 'The review is on the website again.') }, 'Show again') : [reason, h('button', { class: 'danger', type: 'button', onclick: (e) => (reason.value ? save(e, r, { hidden: true, reason: reason.value }, 'The review is hidden.') : say('Choose a reason for hiding it.', true)) }, 'Hide')]),
        );
      }),
    );
  }
  draw();
  const shown = all.filter((r) => !r.hidden);
  return [
    h('div', { class: 'title' }, h('h1', {}, 'Reviews')),
    !all.length
      ? h('p', {}, 'No reviews yet. When you mark an order as sent, the customer gets an email with a link to rate each product. Only people who bought a product can review it.')
      : [
          h('p', { class: 'owed' }, shown.length ? [h('strong', {}, (shown.reduce((n, r) => n + r.rating, 0) / shown.length).toFixed(1)), ` out of 5 on average, from ${shown.length} ${shown.length === 1 ? 'review' : 'reviews'}.`] : 'No review is on the website.'),
          h('p', { class: 'small' }, 'Hide a review only for one of the listed reasons, never because the rating is low. Answer a bad review with a reply instead.'),
          h('div', { class: 'filters two-same' }, field('Shop', shop), field('Show', which)),
          place,
          none,
        ],
  ].flat();
}
