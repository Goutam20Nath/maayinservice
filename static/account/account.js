// The customer account: signing in, orders in all three shops, and details for the next order.
import { confirmBox, field, h, money, say } from '/admin/dom.js';
import { Problem, api } from '/admin/ask.js';
import { STATES } from '/catalogue.js';

const app = document.querySelector('#app');
const send = (body) => api('', 'POST', body, '/api/account');
const SHOPS = { baby: 'Baby', bazaar: 'Bazaar', pets: 'Pets' };
const nice = (at) => new Date(at).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
// Only our own bag pages, so a link cannot send someone elsewhere after signing in.
const back = /^\/(baby|bazaar|pets)\/bag\/$/.exec(new URLSearchParams(location.search).get('back') ?? '')?.[0] ?? '';
// The shop this visit started from. The page only leads back there, or to the main page.
const from = back.split('/')[1] || new URLSearchParams(location.search).get('from');
const home = Object.hasOwn(SHOPS, from ?? '') ? { href: `/${from}/`, name: `Maayin ${SHOPS[from]}` } : { href: '/', name: 'the main page' };
let me = null;
let mailing = true;
let help = '';
let tab = 'orders';
const words = (error) => (error instanceof Problem ? error.message : (console.error(error), 'Something went wrong. Reload the page and try again.'));

function frame(...body) {
  const go = (id, name) => h('a', { href: `#${id}`, 'aria-current': tab === id && 'page' }, name);
  app.replaceChildren(
    h('header', { class: 'top' }, h('a', { class: 'logo', href: '/' }, h('img', { src: '/uploads/maayin-logo.svg', alt: '' }), 'Maayin'), me ? h('nav', { 'aria-label': 'Your account' }, go('orders', 'Orders'), go('details', 'Your details')) : h('span', { style: 'margin-right:auto' }), me && h('p', {}, h('span', {}, me.name), h('button', { class: 'plain', type: 'button', onclick: leave }, 'Sign out'))),
    h('nav', { class: 'shops', 'aria-label': 'Back' }, h('a', { href: home.href }, `Back to ${home.name}`)),
    h('main', { class: 'wrap' }, ...body.filter(Boolean)),
  );
}

/* ---------- signing in ---------- */
const input = (name, props = {}) => h('input', { name, required: true, ...props });
/** A form that shows what went wrong inside itself. */
function form(title, fields, button, send, ...after) {
  const failed = h('p', { class: 'error', role: 'alert', hidden: true });
  const press = h('button', { class: 'main', type: 'submit' }, button);
  return h('form', { class: 'form', onsubmit: async (e) => {
    e.preventDefault();
    failed.hidden = true;
    press.disabled = true;
    try {
      await send(Object.fromEntries(new FormData(e.target)));
    } catch (error) {
      failed.textContent = words(error);
      failed.hidden = false;
    }
    press.disabled = false;
  } }, h('h2', {}, title), fields, failed, h('div', { class: 'row' }, press), after.length > 0 && h('div', { class: 'links' }, after));
}
const plain = (text, onclick) => h('button', { class: 'plain', type: 'button', onclick }, text);
const EMAIL = { type: 'email', autocomplete: 'username', maxlength: 254 };
const enter = async (customer) => {
  me = customer;
  if (back) return location.assign(back);
  show();
};
let typed = '';
function outside(which = 'in') {
  const say2 = (...body) => {
    frame(h('div', { class: 'enter' }, h('div', {}, h('h1', {}, 'Your orders, all in one place'), h('p', { class: 'why' }, 'One account for everything you order from Maayin. See what you ordered, follow it to your door and order it again.'), back && h('p', { style: 'margin-top:1rem' }, h('a', { href: back }, 'Back to your bag'))), ...body));
    app.querySelector('form input:not([value])')?.focus();
  };
  const email = () => field('Email', input('email', { ...EMAIL, value: typed, oninput: (e) => (typed = e.target.value) }));
  const code = (text) => [h('p', {}, text), field('6-digit code', input('code', { class: 'code', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 9 }), 'It can take a minute. Look in your spam folder too.')];
  const fresh = (label) => field(label, input('password', { type: 'password', autocomplete: 'new-password', minlength: 10, maxlength: 200 }), 'At least 10 characters.');

  if (which === 'join') {
    if (!mailing) return say2(h('div', { class: 'form' }, h('h2', {}, 'Accounts open soon'), h('p', {}, 'You can already order without an account.')));
    return say2(form('Create an account', [field('Name', input('name', { autocomplete: 'name', maxlength: 120 })), email(), fresh('Password')], 'Continue', async (v) => {
      const { ticket } = await send({ action: 'join', ...v });
      say2(form('Check your email', code(`We sent a code to ${v.email}. Type it here to finish your account.`), 'Finish', async ({ code }) => enter((await send({ action: 'confirm', ticket, code })).customer), plain('Start again', () => outside('join'))));
    }, plain('I already have an account', () => outside('in'))));
  }
  if (which === 'forgot') {
    return say2(form('Choose a new password', [email()], 'Send me a code', async (v) => {
      const { ticket } = await send({ action: 'forgot', ...v });
      say2(form('Check your email', [...code(`If ${v.email} has an account, we sent a code there.`), fresh('New password')], 'Save and sign in', async (x) => enter((await send({ action: 'reset', ticket, email: v.email, ...x })).customer), plain('Start again', () => outside('forgot'))));
    }, plain('Back to sign-in', () => outside('in'))));
  }
  say2(form('Sign in', [email(), field('Password', input('password', { type: 'password', autocomplete: 'current-password', maxlength: 200 }))], 'Sign in', async (v) => enter((await send({ action: 'in', ...v })).customer), plain('Create an account', () => outside('join')), plain('I forgot my password', () => outside('forgot'))));
}
async function leave() {
  await send({ action: 'out' }).catch(() => {});
  me = null;
  history.replaceState(null, '', location.pathname);
  outside();
}

/* ---------- orders ---------- */
const STAGES = [['new', 'Order received'], ['packed', 'Packed'], ['sent', 'On its way']];
const STATE = { new: 'Order received', packed: 'Packed', sent: 'On its way', cancelled: 'Cancelled' };
function again(o) {
  const key = `maayin-${o.shop}-bag`;
  let bag = [];
  try {
    bag = JSON.parse(localStorage.getItem(key)) || [];
  } catch {
    /* starts empty */
  }
  if (!Array.isArray(bag)) bag = [];
  for (const l of o.lines.filter((x) => x.again)) {
    const same = bag.find((b) => b.id === l.again.id && JSON.stringify(b.picks) === JSON.stringify(l.again.picks));
    if (same) same.qty = Math.min(20, same.qty + l.qty);
    else bag.push({ ...l.again, qty: l.qty });
  }
  try {
    localStorage.setItem(key, JSON.stringify(bag));
  } catch {
    return say('Your browser does not let us fill your bag. Open the products and add them there.', true);
  }
  location.assign(`/${o.shop}/bag/`);
}
function card(o) {
  const at = STAGES.findIndex(([id]) => id === o.status);
  const some = o.lines.some((l) => l.again);
  const part = (name, n) => [h('dt', {}, name), h('dd', {}, money(n))];
  return h(
    'li',
    { class: 'form order-card' },
    h('header', {}, h('div', {}, h('h2', {}, o.id), h('p', { class: 'small' }, `${o.brand}, ${nice(o.createdAt)}`)), h('p', {}, o.test && h('span', { class: 'status sent' }, 'Practice order'), ' ', h('span', { class: `status ${o.paid ? 'paid' : ''}` }, o.status === 'cancelled' ? 'Cancelled' : o.paid ? 'Paid' : 'Not paid yet'))),
    o.status === 'cancelled' ? h('p', {}, 'This order was cancelled.') : h('ol', { class: 'stages', style: 'list-style:none;margin:0;padding:0' }, STAGES.map(([, name], n) => h('li', { class: n <= at && 'done', 'aria-current': n === at && 'step' }, name))),
    o.updates.some((u) => u.text) && h('ul', { class: 'news' }, o.updates.filter((u) => u.text).reverse().map((u) => h('li', {}, h('p', { style: 'white-space:pre-line' }, u.text), h('small', {}, nice(u.at))))),
    h('ul', { class: 'goods' }, o.lines.map((l) => h('li', {}, h('span', { class: 'pic' }, l.photo && h('img', { src: /^https:\/\/images\.unsplash\.com\//.test(l.photo) ? `${l.photo}&w=200` : l.photo, alt: '', loading: 'lazy' })), h('div', {}, l.url ? h('a', { href: l.url }, l.name) : l.name, h('small', {}, [l.chosen, `Quantity ${l.qty}`].filter(Boolean).join('. ')), o.rate && l.url && h('a', { href: `${l.url}#review=${o.rate}` }, 'Write a review')), h('strong', {}, money(l.price * l.qty))))),
    h('dl', { class: 'sumup' }, o.delivery > 0 && part('Delivery', o.delivery), o.tax > 0 && part('Sales tax', o.tax), h('dt', { class: 'all' }, 'Total'), h('dd', { class: 'all' }, money(o.total))),
    h('div', { class: 'row' }, some && h('button', { class: 'main', type: 'button', onclick: () => again(o) }, 'Order again'), help && h('a', { class: 'button', href: `mailto:${help}?subject=${encodeURIComponent(`Order ${o.id}`)}` }, 'Ask about this order')),
  );
}
async function orders() {
  frame(h('p', { role: 'status' }, 'Opening your orders'));
  let answer;
  try {
    answer = await api('?orders', 'GET', undefined, '/api/account');
  } catch (error) {
    if (!me) return;
    return frame(h('h1', {}, 'Orders'), h('p', { class: 'error' }, words(error)), h('div', { class: 'row' }, h('button', { type: 'button', onclick: orders }, 'Try again')));
  }
  if (tab !== 'orders') return;
  const active = answer.orders.filter((o) => o.status === 'new' || o.status === 'packed');
  const past = answer.orders.filter((o) => !active.includes(o));
  const group = (name, list) => list.length > 0 && h('section', { class: 'group' }, h('h2', {}, name), h('ul', { class: 'orders' }, list.map(card)));
  frame(
    h('div', { class: 'title' }, h('h1', {}, 'Orders')),
    !answer.orders.length && h('section', { class: 'group form' }, h('h2', {}, 'No orders yet'), h('p', {}, 'Your orders appear here.'), h('div', { class: 'row' }, h('a', { class: 'button', href: home.href }, `Go to ${home.name}`))),
    group('In progress', active),
    group('Sent and earlier', past),
    answer.requests.length > 0 && h('section', { class: 'group' }, h('h2', {}, 'Home service requests'), h('ul', { class: 'form asked', style: 'gap:0' }, answer.requests.map((r) => h('li', {}, h('div', {}, h('a', { href: `/track/#${r.key}` }, r.id), h('small', { style: 'display:block' }, [r.services, nice(r.createdAt)].filter(Boolean).join('. '))), h('span', { class: 'status sent' }, r.stage))))),
  );
}

/* ---------- details ---------- */
function details() {
  const a = me.address;
  const f = (name, value, props = {}) => h('input', { name, value: value ?? '', maxlength: 120, ...props });
  frame(
    h('div', { class: 'title' }, h('h1', {}, 'Your details')),
    h(
      'div',
      { class: 'mine' },
      form('Contact and delivery', [
        field('Name', f('name', me.name, { required: true, autocomplete: 'name' })),
        field('Phone', f('phone', me.phone, { type: 'tel', autocomplete: 'tel' })),
        field('Street address', f('line1', a.line1, { autocomplete: 'address-line1' })),
        field('Apartment or unit', f('line2', a.line2, { autocomplete: 'address-line2' })),
        field('City', f('city', a.city, { autocomplete: 'address-level2' })),
        h('div', { class: 'two' }, field('State', h('select', { name: 'state', autocomplete: 'address-level1' }, h('option', { value: '' }, 'Choose'), Object.entries(STATES).map(([id, name]) => h('option', { value: id, selected: id === a.state }, name)))), field('ZIP code', f('zip', a.zip, { autocomplete: 'postal-code', inputmode: 'numeric', maxlength: 10 }))),
        h('p', { class: 'small' }, 'Filled in for you the next time you pay.'),
      ], 'Save', async ({ name, phone, ...address }) => {
        me = (await send({ action: 'details', name, phone, address })).customer;
        say('Saved.');
        details();
      }),
      h(
        'div',
        { class: 'side' },
        h('section', { class: 'form' }, h('h2', {}, 'Sign-in'), h('p', {}, me.email)),
        form('Change password', [field('Current password', input('old', { type: 'password', autocomplete: 'current-password' })), field('New password', input('password', { type: 'password', autocomplete: 'new-password', minlength: 10 }), 'At least 10 characters.')], 'Change password', async (v) => {
          await send({ action: 'password', ...v });
          say('Your password is changed. Other devices are signed out.');
          details();
        }),
        h('div', { class: 'last' }, form('Delete account', [h('p', {}, 'Removes your sign-in, address and phone number. We keep the orders you placed for our records.'), field('Current password', input('old', { type: 'password', autocomplete: 'current-password' }))], 'Delete account', async (v) => {
          if (!(await confirmBox('Delete your account?', 'Delete account', 'This cannot be undone.'))) return;
          await send({ action: 'delete', ...v });
          me = null;
          outside();
          say('Your account is deleted.');
        })),
      ),
    ),
  );
}

function show() {
  if (!me) return outside();
  tab = location.hash === '#details' ? 'details' : 'orders';
  scrollTo(0, 0);
  return tab === 'details' ? details() : orders();
}
addEventListener('hashchange', () => me && show());
addEventListener('signed-out', () => {
  if (!me) return;
  me = null;
  outside();
});
try {
  const answer = await api('', 'GET', undefined, '/api/account');
  me = answer.customer;
  mailing = answer.email;
  help = answer.help;
  if (me) show();
  else outside(location.hash === '#join' ? 'join' : 'in');
} catch (error) {
  frame(h('p', { class: 'error' }, words(error)));
}
