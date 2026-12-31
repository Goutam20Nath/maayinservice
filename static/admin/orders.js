// Shop orders, from every way they can come in.
import { h, field, money, readMoney, say, confirmBox } from './dom.js';
import { AREAS, failed, show } from './admin.js';
import { api, mailOff, page } from './api.js';
import { can, mine } from './areas.js';
import { shopCategories } from '/catalogue.js';

const shops = () => mine('orders').map(([id]) => id);
const STATUS = { new: 'New', packed: 'Packed', sent: 'Sent', cancelled: 'Cancelled' };
const SOURCE = { stripe: 'Paid online', form: 'Order form', manual: 'Added by you' };
const call = (query, method, body) => api(query, method, body, '/api/orders');
const stamp = (at) => new Date(at).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const units = (o) => o.lines.reduce((n, l) => n + l.qty, 0);

export function orders(context) {
  if (context.id === 'new') return h('main', { class: 'wrap' }, manual(context));
  return page('Orders', 'Opening orders', async () => {
    const answer = await call();
    if (!context.id) return list(answer);
    const o = answer.orders.find((x) => x.id === context.id);
    return o ? one(context, o, answer.email) : [h('h1', {}, 'Order not found'), h('p', {}, h('a', { href: '#orders' }, 'All orders'))];
  });
}

/** Says where sales tax is added, or what is missing in Stripe. */
async function taxNote(place) {
  const { state, states = [], test } = await call('?tax').catch(() => ({}));
  const names = new Intl.ListFormat('en-US');
  const mode = test ? ' This is your test mode. Live mode needs its own setup.' : '';
  const words = {
    on: `Sales tax is added for deliveries to ${names.format(states)}.${mode}`,
    setup: 'Sales tax is not set up yet. In Stripe, open Settings, then Tax, and add your business address.',
    nowhere: 'No sales tax is added yet, because no state is registered. In Stripe, open Tax, then Locations, and add each state where you have a sales tax license.',
  }[state];
  if (!words) return;
  place.textContent = words;
  if (state !== 'on') place.className = 'warning';
  place.hidden = false;
}

function list({ orders: all, email }) {
  all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const search = h('input', { type: 'search', oninput: draw });
  const shop = h('select', { onchange: draw }, h('option', { value: '' }, 'All shops'), shops().map((id) => h('option', { value: id }, AREAS[id].name)));
  const which = h('select', { onchange: draw }, [['open', 'To send'], ['unpaid', 'Not paid'], ['sent', 'Sent'], ['cancelled', 'Cancelled'], ['test', 'Practice orders'], ['', 'All']].map(([id, name]) => h('option', { value: id }, name)));
  const rows = h('tbody');
  const none = h('p', { hidden: true }, 'No orders match.');
  const fits = (o) => {
    const w = which.value;
    if (w === 'test') return o.test;
    if (!w) return true;
    // Practice orders are listed with the ones to send, so a test payment is easy to find.
    if (o.test && w !== 'open') return false;
    return w === 'open' ? o.status === 'new' || o.status === 'packed' : w === 'unpaid' ? !o.paidAt && o.status !== 'cancelled' : o.status === w;
  };
  function draw() {
    const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
    const shown = all.filter((o) => (!shop.value || o.shop === shop.value) && fits(o) && words.every((w) => `${o.id} ${o.customer.name} ${o.customer.email} ${o.lines.map((l) => l.name).join(' ')}`.toLowerCase().includes(w)));
    none.hidden = shown.length > 0;
    rows.replaceChildren(
      ...shown.map((o) =>
        h('tr', {}, h('th', { scope: 'row' }, h('a', { href: `#orders/${o.id}` }, o.id)), h('td', {}, o.customer.name || 'No name', h('br'), h('small', {}, `${units(o)} ${units(o) === 1 ? 'item' : 'items'}: ${o.lines.map((l) => l.name).join(', ')}`)), h('td', {}, AREAS[o.shop].name), h('td', {}, stamp(o.createdAt)), h('td', {}, h('span', { class: `status ${o.status === 'new' ? 'late' : o.status === 'cancelled' ? 'void' : o.status === 'sent' ? 'paid' : 'sent'}` }, o.test ? `Practice, ${STATUS[o.status].toLowerCase()}` : STATUS[o.status])), h('td', {}, o.paidAt ? 'Paid' : o.status === 'cancelled' ? '' : 'Not paid'), h('td', { class: 'sum' }, money(o.total))),
      ),
    );
  }
  draw();
  const add = h('a', { class: 'button main', href: '#orders/new' }, 'Add a sale');
  const waiting = all.filter((o) => !o.test && (o.status === 'new' || o.status === 'packed')).length;
  const tax = h('p', { class: 'small', hidden: true });
  taxNote(tax);
  const practice = all.filter((o) => o.test && (o.status === 'new' || o.status === 'packed')).length;
  return [
    h('div', { class: 'title' }, h('h1', {}, 'Orders'), add),
    !email && mailOff('customers get no order confirmation.'),
    tax,
    !all.length
      ? h('p', {}, 'No orders yet. Orders from the three shops appear here by themselves. For a sale in person or by phone, add it yourself so your stock stays right.')
      : [
          h('p', { class: 'owed' }, waiting ? [h('strong', {}, String(waiting)), ` ${waiting === 1 ? 'order' : 'orders'} to send.`] : practice ? 'No real orders to send.' : 'Every order has been sent.'),
          practice > 0 && h('p', { class: 'small' }, `${practice} practice ${practice === 1 ? 'order' : 'orders'} from Stripe test mode. No real money was paid, and stock and reports do not change.`),
          h('div', { class: 'filters three-wide' }, field('Search', search), field('Shop', shop), field('Show', which)),
          h('div', { class: 'scroll' }, h('table', { class: 'list' }, h('thead', {}, h('tr', {}, ['Number', 'Customer', 'Shop', 'Date', 'Status', 'Payment'].map((x) => h('th', { scope: 'col' }, x)), h('th', { scope: 'col', class: 'sum' }, 'Total'))), rows)),
          none,
        ],
  ].flat();
}

const amount = (item, key, touch) =>
  h('input', {
    type: 'text',
    inputmode: 'decimal',
    placeholder: '0.00',
    value: item[key] ? Number(item[key]).toFixed(2) : '',
    oninput: (e) => {
      const n = e.target.value.trim() ? readMoney(e.target.value) : 0;
      e.target.toggleAttribute('data-wrong', n === null);
      if (n !== null) item[key] = n;
      touch();
    },
  });

/* ---------- one order ---------- */
function one({ state }, o, email) {
  const draft = { status: o.status, paid: !!o.paidAt, delivery: o.delivery, tax: o.tax, notes: o.notes, message: '', notify: !!o.customer.email && !o.test };
  const total = h('strong', {}, money(o.total));
  const touch = () => {
    state.unsaved = location.hash;
    total.textContent = money(o.subtotal + draft.delivery + draft.tax);
    explain();
  };
  const hint = h('p', { class: 'small', role: 'status' });
  const button = h('button', { class: 'main', type: 'button', onclick: save }, 'Save');
  function explain() {
    const news = [draft.status !== o.status && draft.status === 'sent' && 'that the order is on its way, with links to rate the products', draft.status !== o.status && draft.status === 'cancelled' && 'that the order is cancelled', draft.message.trim() && 'your message'].filter(Boolean);
    const mailing = news.length && draft.notify;
    button.textContent = mailing ? 'Save and email customer' : 'Save';
    hint.textContent = [mailing && `The email tells them ${news.join(' and ')}.`, draft.status === 'cancelled' && o.status !== 'cancelled' && !o.test && `The products go back in stock.${o.source === 'stripe' ? ' To return the money, refund the payment in Stripe.' : ''}`].filter(Boolean).join(' ');
  }
  async function save() {
    if (form.querySelector('[data-wrong]')) return say('One of the amounts is not a number.', true);
    button.disabled = true;
    try {
      const { mail } = await call(`?id=${o.id}&rev=${o.rev}`, 'PUT', draft);
      state.unsaved = false;
      if (mail === 'failed') say(`Saved ${o.id}. But the email was not sent. Check the address, or call the customer.`, true);
      else if (mail === 'off') say(`Saved ${o.id}. No email was sent, because emails are not switched on yet.`, true);
      else say(mail === 'sent' ? `Saved ${o.id}. The customer was emailed.` : `Saved ${o.id}.`);
      show();
    } catch (error) {
      failed(error);
      button.disabled = false;
    }
  }
  const drop = async () => {
    if (!(await confirmBox(`Delete order ${o.id}?`, 'Delete', 'This cannot be undone.'))) return;
    try {
      await call(`?id=${o.id}`, 'DELETE');
      state.unsaved = false;
      location.hash = '#orders';
    } catch (error) {
      failed(error);
    }
  };
  const invoice = () => {
    state.forTicket = { business: o.shop, order: o.id, customer: { ...o.customer }, paid: o.paidAt ? o.total : 0, lines: [...o.lines.map((l) => ({ description: `${l.name}${l.chosen ? ` (${l.chosen})` : ''}`, item: l.name, quantity: l.qty, price: l.price, taxable: false })), ...(o.delivery ? [{ description: 'Delivery', quantity: 1, price: o.delivery, taxable: false }] : []), ...(o.tax ? [{ description: 'Sales tax', quantity: 1, price: o.tax, taxable: false }] : [])] };
    location.hash = '#invoices/new';
  };
  const fixed = o.source === 'stripe';
  const form = h(
    'div',
    { class: 'form' },
    h('fieldset', { class: 'steps' }, h('legend', {}, 'Status'), h('div', {}, Object.entries(STATUS).map(([id, name]) => h('label', {}, h('input', { type: 'radio', name: 'status', value: id, checked: id === o.status, onchange: () => ((draft.status = id), touch()) }), h('span', {}, name))))),
    h(
      'div',
      { class: 'scroll' },
      h(
        'table',
        { class: 'list' },
        h('tbody', {}, o.lines.map((l) => h('tr', {}, h('td', {}, h('strong', {}, `${l.qty} x ${l.name}`), l.chosen && [h('br'), h('small', {}, l.chosen)]), h('td', { class: 'sum' }, money(l.price * l.qty))))),
        h('tfoot', {}, h('tr', {}, h('td', {}, 'Subtotal'), h('td', { class: 'sum' }, money(o.subtotal))), fixed && [['Delivery', o.delivery], ['Sales tax', o.tax]].filter(([, n]) => n).map(([name, n]) => h('tr', {}, h('td', {}, name), h('td', { class: 'sum' }, money(n)))), h('tr', {}, h('td', {}, h('strong', {}, 'Total')), h('td', { class: 'sum' }, total))),
      ),
    ),
    !fixed && h('div', { class: 'two' }, field('Delivery, $', amount(draft, 'delivery', touch)), field('Sales tax, $', amount(draft, 'tax', touch))),
    fixed ? h('p', {}, `Paid online on ${stamp(o.paidAt)}.${o.test ? ' This was a practice payment. No money moved, and it is left out of stock and reports.' : ''}${o.untaxed ? ' No sales tax was added, because it is not set up in Stripe yet.' : ''}`) : h('label', { class: 'tick' }, h('input', { type: 'checkbox', checked: draft.paid, onchange: (e) => ((draft.paid = e.target.checked), touch()) }), 'Paid'),
    o.customer.email && [field('Message to the customer (optional)', h('textarea', { rows: 3, placeholder: 'Tracking number, delivery day or anything else', oninput: (e) => ((draft.message = e.target.value), touch()) })), h('label', { class: 'tick' }, h('input', { type: 'checkbox', checked: draft.notify, onchange: (e) => ((draft.notify = e.target.checked), explain()) }), 'Email the customer about these changes')],
    hint,
    h('div', { class: 'row' }, button),
  );
  explain();
  return [
    h('p', { class: 'back' }, h('a', { href: '#orders' }, 'All orders')),
    h('div', { class: 'title' }, h('h1', {}, o.id), h('p', {}, `${AREAS[o.shop].name}. ${SOURCE[o.source]}, ${stamp(o.createdAt)}.`)),
    !email && mailOff('the customer is not notified.'),
    o.mail === 'failed' && o.customer.email && h('p', { class: 'warning' }, 'The last email to this customer was not sent. Check the address, or call them.'),
    h(
      'div',
      { class: 'desk ticket' },
      form,
      h(
        'div',
        { class: 'side' },
        h('section', { class: 'form' }, h('h2', {}, 'Customer'), h('p', { class: 'long' }, [o.customer.name || 'No name', o.customer.address, o.customer.phone, o.customer.email].filter(Boolean).join('\n')), o.note && h('p', { class: 'long' }, h('strong', {}, 'Their note'), h('br'), o.note), h('p', { class: 'row' }, o.customer.phone && h('a', { href: `tel:${o.customer.phone.replace(/[^\d+]/g, '')}` }, 'Call'), o.customer.email && h('a', { href: `mailto:${encodeURIComponent(o.customer.email)}?subject=${encodeURIComponent(`Your order ${o.id}`)}` }, 'Write an email'))),
        !o.test && can('invoices', o.shop) && h('section', { class: 'form' }, h('h2', {}, 'Invoice'), h('p', { class: 'small' }, 'Starts an invoice with these products and this customer. The sale is counted once, not twice.'), h('div', { class: 'row' }, h('button', { type: 'button', onclick: invoice }, 'New invoice for this order'))),
        h('section', { class: 'form' }, field('Private notes', h('textarea', { rows: 4, value: o.notes, oninput: (e) => ((draft.notes = e.target.value), touch()) }), 'Only admins see these. Select Save to keep them.')),
        (o.test || o.status === 'cancelled') && h('p', {}, h('button', { class: 'plain danger', type: 'button', onclick: drop }, 'Delete order')),
      ),
    ),
  ];
}

/* ---------- a sale in person or by phone ---------- */
function manual({ docs, state }) {
  const v = { shop: shops()[0], lines: [], paid: true, delivery: 0, tax: 0, customer: { name: '', email: '', phone: '', address: '' }, note: '' };
  let goods = [];
  const place = h('div', { class: 'lines' });
  const picker = h('select', { 'aria-label': 'Add a product', onchange: add });
  const total = h('strong');
  const touch = () => {
    state.unsaved = location.hash;
    sum();
  };
  const sum = () => (total.textContent = money(v.lines.reduce((n, l) => n + (goods.find((p) => p.id === l.id)?.price ?? 0) * l.qty, 0) + v.delivery + v.tax));
  const fill = () => {
    const categories = shopCategories(docs[`content/${v.shop}-products.json`] ?? {}, v.shop);
    goods = categories.flatMap((c) => c.products);
    picker.replaceChildren(h('option', { value: '' }, 'Add a product'), ...categories.map((c) => h('optgroup', { label: c.name }, c.products.map((p) => h('option', { value: p.id }, `${p.name}, ${money(p.price)}`)))));
  };
  function add() {
    const p = goods.find((x) => x.id === picker.value);
    if (!p) return;
    v.lines.push({ id: p.id, picks: p.options.map((o) => o.choices[0]), qty: 1 });
    picker.value = '';
    draw();
    touch();
  }
  function draw() {
    place.replaceChildren(
      ...v.lines.map((l) => {
        const p = goods.find((x) => x.id === l.id);
        return h(
          'div',
          { class: 'line' },
          h('strong', {}, p.name),
          p.options.map((o, n) => field(o.name, h('select', { onchange: (e) => ((l.picks[n] = e.target.value), touch()) }, o.choices.map((c) => h('option', { selected: l.picks[n] === c }, c))))),
          field('Quantity', h('input', { type: 'number', min: 1, max: 20, value: l.qty, oninput: (e) => ((l.qty = Number(e.target.value)), touch()) })),
          h('button', { class: 'plain danger', type: 'button', 'aria-label': `Remove ${p.name}`, onclick: () => (v.lines.splice(v.lines.indexOf(l), 1), draw(), touch()) }, 'Remove'),
        );
      }),
    );
  }
  const bind = (key, props = {}) => h('input', { type: 'text', autocomplete: 'off', oninput: (e) => ((v.customer[key] = e.target.value), touch()), ...props });
  async function save(e) {
    if (!v.lines.length) return say('Add at least one product.', true);
    if (main.querySelector('[data-wrong]')) return say('One of the amounts is not a number.', true);
    e.target.disabled = true;
    try {
      const { order } = await call('', 'POST', v);
      state.unsaved = false;
      say(`Saved as ${order.id}. Your stock is updated.`);
      location.hash = `#orders/${order.id}`;
    } catch (error) {
      failed(error);
      e.target.disabled = false;
    }
  }
  fill();
  sum();
  const main = h(
    'div',
    {},
    h('p', { class: 'back' }, h('a', { href: '#orders' }, 'All orders')),
    h('div', { class: 'title' }, h('h1', {}, 'Add a sale')),
    h(
      'div',
      { class: 'form narrow' },
      field('Shop', h('select', { onchange: (e) => ((v.shop = e.target.value), (v.lines = []), fill(), draw(), touch()) }, shops().map((id) => h('option', { value: id }, AREAS[id].name)))),
      h('fieldset', {}, h('legend', {}, 'Products'), place, picker),
      h('div', { class: 'two' }, field('Delivery, $', amount(v, 'delivery', touch)), field('Sales tax, $', amount(v, 'tax', touch))),
      h('p', { class: 'owed' }, 'Total ', total),
      h('label', { class: 'tick' }, h('input', { type: 'checkbox', checked: true, onchange: (e) => (v.paid = e.target.checked) }), 'Paid and handed over'),
      h('fieldset', {}, h('legend', {}, 'Customer (optional)'), field('Name', bind('name')), h('div', { class: 'two' }, field('Email', bind('email', { type: 'email' })), field('Phone', bind('phone', { type: 'tel' }))), field('Address', h('textarea', { rows: 2, oninput: (e) => ((v.customer.address = e.target.value), touch()) }))),
      h('div', { class: 'row' }, h('button', { class: 'main', type: 'button', onclick: save }, 'Save sale')),
    ),
  );
  return main;
}
