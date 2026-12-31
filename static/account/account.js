// The customer account: signing in, orders in all three shops, and details for the next order.
import { confirmBox, field, h, money, say } from '/admin/dom.js';
import { Problem, api } from '/admin/ask.js';
import { STATES } from '/catalogue.js';
import { site, words as wording } from '/words.js';

const tx = wording('account');

const app = document.querySelector('#app');
const send = (body) => api('', 'POST', body, '/api/account');
const SHOPS = site.names;
const nice = (at) => new Date(at).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
// Only our own bag pages, so a link cannot send someone elsewhere after signing in.
const back = /^\/(baby|bazaar|pets)\/bag\/$/.exec(new URLSearchParams(location.search).get('back') ?? '')?.[0] ?? '';
// The shop this visit started from. The page only leads back there, or to the main page.
const from = back.split('/')[1] || new URLSearchParams(location.search).get('from');
const home = ['baby', 'bazaar', 'pets'].includes(from) ? { href: `/${from}/`, name: SHOPS[from] } : { href: '/', name: 'the main page' };
let me = null;
let mailing = true;
let help = '';
let tab = 'orders';
const words = (error) => (error instanceof Problem ? error.message : (console.error(error), tx('Something went wrong. Reload the page and try again.')));

function frame(...body) {
  const go = (id, name) => h('a', { href: `#${id}`, 'aria-current': tab === id && 'page' }, name);
  app.replaceChildren(
    h('header', { class: 'top' }, h('a', { class: 'logo', href: '/' }, site.logo && h('img', { src: site.logo, alt: '' }), site.company), me ? h('nav', { 'aria-label': tx('Your account') }, go('orders', tx('Orders')), go('details', tx('Your details'))) : h('span', { style: 'margin-right:auto' }), me && h('p', {}, h('span', {}, me.name), h('button', { class: 'plain', type: 'button', onclick: leave }, tx('Sign out')))),
    h('nav', { class: 'shops', 'aria-label': tx('Back') }, h('a', { href: home.href }, tx('Back to {name}', { name: home.name }))),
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
    frame(h('div', { class: 'enter' }, h('div', {}, h('h1', {}, tx('Your orders, all in one place')), h('p', { class: 'why' }, tx('One account for everything you order from us. See what you ordered, follow it to your door and order it again.')), back && h('p', { style: 'margin-top:1rem' }, h('a', { href: back }, tx('Back to your bag')))), ...body));
    app.querySelector('form input:not([value])')?.focus();
  };
  const email = () => field(tx('Email'), input('email', { ...EMAIL, value: typed, oninput: (e) => (typed = e.target.value) }));
  const code = (text) => [h('p', {}, text), field(tx('6-digit code'), input('code', { class: 'code', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 9 }), tx('It can take a minute. Look in your spam folder too.'))];
  const fresh = (label) => field(label, input('password', { type: 'password', autocomplete: 'new-password', minlength: 10, maxlength: 200 }), tx('At least 10 characters.'));

  if (which === 'join') {
    if (!mailing) return say2(h('div', { class: 'form' }, h('h2', {}, tx('Accounts open soon')), h('p', {}, tx('You can already order without an account.'))));
    return say2(form(tx('Create an account'), [field(tx('Name'), input('name', { autocomplete: 'name', maxlength: 120 })), email(), fresh(tx('Password'))], tx('Continue'), async (v) => {
      const { ticket } = await send({ action: 'join', ...v });
      say2(form(tx('Check your email'), code(tx('We sent a code to {email}. Type it here to finish your account.', { email: v.email })), tx('Finish'), async ({ code }) => enter((await send({ action: 'confirm', ticket, code })).customer), plain(tx('Start again'), () => outside('join'))));
    }, plain(tx('I already have an account'), () => outside('in'))));
  }
  if (which === 'forgot') {
    return say2(form(tx('Choose a new password'), [email()], tx('Send me a code'), async (v) => {
      const { ticket } = await send({ action: 'forgot', ...v });
      say2(form(tx('Check your email'), [...code(tx('If {email} has an account, we sent a code there.', { email: v.email })), fresh(tx('New password'))], tx('Save and sign in'), async (x) => enter((await send({ action: 'reset', ticket, email: v.email, ...x })).customer), plain(tx('Start again'), () => outside('forgot'))));
    }, plain(tx('Back to sign-in'), () => outside('in'))));
  }
  say2(form(tx('Sign in'), [email(), field(tx('Password'), input('password', { type: 'password', autocomplete: 'current-password', maxlength: 200 }))], tx('Sign in'), async (v) => enter((await send({ action: 'in', ...v })).customer), plain(tx('Create an account'), () => outside('join')), plain(tx('I forgot my password'), () => outside('forgot'))));
}
async function leave() {
  await send({ action: 'out' }).catch(() => {});
  me = null;
  history.replaceState(null, '', location.pathname);
  outside();
}

/* ---------- orders ---------- */
const STAGES = [['new', tx('Order received')], ['packed', tx('Packed')], ['sent', tx('On its way')]];
const STATE = { new: tx('Order received'), packed: tx('Packed'), sent: tx('On its way'), cancelled: tx('Cancelled') };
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
    return say(tx('Your browser does not let us fill your bag. Open the products and add them there.'), true);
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
    h('header', {}, h('div', {}, h('h2', {}, o.id), h('p', { class: 'small' }, `${o.brand}, ${nice(o.createdAt)}`)), h('p', {}, o.test && h('span', { class: 'status sent' }, tx('Practice order')), ' ', h('span', { class: `status ${o.paid ? 'paid' : ''}` }, o.status === 'cancelled' ? tx('Cancelled') : o.paid ? tx('Paid') : tx('Not paid yet')))),
    o.status === 'cancelled' ? h('p', {}, tx('This order was cancelled.')) : h('ol', { class: 'stages', style: 'list-style:none;margin:0;padding:0' }, STAGES.map(([, name], n) => h('li', { class: n <= at && 'done', 'aria-current': n === at && 'step' }, name))),
    o.updates.some((u) => u.text) && h('ul', { class: 'news' }, o.updates.filter((u) => u.text).reverse().map((u) => h('li', {}, h('p', { style: 'white-space:pre-line' }, u.text), h('small', {}, nice(u.at))))),
    h('ul', { class: 'goods' }, o.lines.map((l) => h('li', {}, h('span', { class: 'pic' }, l.photo && h('img', { src: /^https:\/\/images\.unsplash\.com\//.test(l.photo) ? `${l.photo}&w=200` : l.photo, alt: '', loading: 'lazy' })), h('div', {}, l.url ? h('a', { href: l.url }, l.name) : l.name, h('small', {}, [l.chosen, tx('Quantity {qty}', { qty: l.qty })].filter(Boolean).join('. ')), o.rate && l.url && h('a', { href: `${l.url}#review=${o.rate}` }, tx('Write a review'))), h('strong', {}, money(l.price * l.qty))))),
    h('dl', { class: 'sumup' }, o.delivery > 0 && part(tx('Delivery'), o.delivery), o.tax > 0 && part(tx('Sales tax'), o.tax), h('dt', { class: 'all' }, tx('Total')), h('dd', { class: 'all' }, money(o.total))),
    h('div', { class: 'row' }, some && h('button', { class: 'main', type: 'button', onclick: () => again(o) }, tx('Order again')), help && h('a', { class: 'button', href: `mailto:${help}?subject=${encodeURIComponent(tx('Order {id}', { id: o.id }))}` }, tx('Ask about this order'))),
  );
}
async function orders() {
  frame(h('p', { role: 'status' }, tx('Opening your orders')));
  let answer;
  try {
    answer = await api('?orders', 'GET', undefined, '/api/account');
  } catch (error) {
    if (!me) return;
    return frame(h('h1', {}, tx('Orders')), h('p', { class: 'error' }, words(error)), h('div', { class: 'row' }, h('button', { type: 'button', onclick: orders }, tx('Try again'))));
  }
  if (tab !== 'orders') return;
  const active = answer.orders.filter((o) => o.status === 'new' || o.status === 'packed');
  const past = answer.orders.filter((o) => !active.includes(o));
  const group = (name, list) => list.length > 0 && h('section', { class: 'group' }, h('h2', {}, name), h('ul', { class: 'orders' }, list.map(card)));
  frame(
    h('div', { class: 'title' }, h('h1', {}, tx('Orders'))),
    !answer.orders.length && h('section', { class: 'group form' }, h('h2', {}, tx('No orders yet')), h('p', {}, tx('Your orders appear here.')), h('div', { class: 'row' }, h('a', { class: 'button', href: home.href }, tx('Go to {name}', { name: home.name })))),
    group(tx('In progress'), active),
    group(tx('Sent and earlier'), past),
    answer.requests.length > 0 && h('section', { class: 'group' }, h('h2', {}, tx('Home service requests')), h('ul', { class: 'form asked', style: 'gap:0' }, answer.requests.map((r) => h('li', {}, h('div', {}, h('a', { href: `/track/#${r.key}` }, r.id), h('small', { style: 'display:block' }, [r.services, nice(r.createdAt)].filter(Boolean).join('. '))), h('span', { class: 'status sent' }, r.stage))))),
  );
}

/* ---------- details ---------- */
function details() {
  const a = me.address;
  const f = (name, value, props = {}) => h('input', { name, value: value ?? '', maxlength: 120, ...props });
  frame(
    h('div', { class: 'title' }, h('h1', {}, tx('Your details'))),
    h(
      'div',
      { class: 'mine' },
      form(tx('Contact and delivery'), [
        field(tx('Name'), f('name', me.name, { required: true, autocomplete: 'name' })),
        field(tx('Phone'), f('phone', me.phone, { type: 'tel', autocomplete: 'tel' })),
        field(tx('Street address'), f('line1', a.line1, { autocomplete: 'address-line1' })),
        field(tx('Apartment or unit'), f('line2', a.line2, { autocomplete: 'address-line2' })),
        field(tx('City'), f('city', a.city, { autocomplete: 'address-level2' })),
        h('div', { class: 'two' }, field(tx('State'), h('select', { name: 'state', autocomplete: 'address-level1' }, h('option', { value: '' }, tx('Choose')), Object.entries(STATES).map(([id, name]) => h('option', { value: id, selected: id === a.state }, name)))), field(tx('ZIP code'), f('zip', a.zip, { autocomplete: 'postal-code', inputmode: 'numeric', maxlength: 10 }))),
        h('p', { class: 'small' }, tx('Filled in for you the next time you pay.')),
      ], tx('Save'), async ({ name, phone, ...address }) => {
        me = (await send({ action: 'details', name, phone, address })).customer;
        say(tx('Saved.'));
        details();
      }),
      h(
        'div',
        { class: 'side' },
        h('section', { class: 'form' }, h('h2', {}, tx('Sign-in')), h('p', {}, me.email)),
        form(tx('Change password'), [field(tx('Current password'), input('old', { type: 'password', autocomplete: 'current-password' })), field(tx('New password'), input('password', { type: 'password', autocomplete: 'new-password', minlength: 10 }), tx('At least 10 characters.'))], tx('Change password'), async (v) => {
          await send({ action: 'password', ...v });
          say(tx('Your password is changed. Other devices are signed out.'));
          details();
        }),
        h('div', { class: 'last' }, form(tx('Delete account'), [h('p', {}, tx('Removes your sign-in, address and phone number. We keep the orders you placed for our records.')), field(tx('Current password'), input('old', { type: 'password', autocomplete: 'current-password' }))], tx('Delete account'), async (v) => {
          if (!(await confirmBox(tx('Delete your account?'), tx('Delete account'), tx('This cannot be undone.')))) return;
          await send({ action: 'delete', ...v });
          me = null;
          outside();
          say(tx('Your account is deleted.'));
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
