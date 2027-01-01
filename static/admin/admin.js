// The admin page: sign in, then the dashboard and a page for each kind of work.
import { h, say, confirmBox } from './dom.js';
import { Problem, api } from './api.js';
import * as content from './content.js';
import { signIn, signOut, welcome } from './sign-in.js';
import { account, team } from './team.js';
import { closed, closedBar } from './closed.js';
import { settings } from './settings.js';
import { vendors } from './vendors.js';
import { products } from './products.js';
import { invoices } from './invoices.js';
import { tickets } from './tickets.js';
import { dashboard } from './dashboard.js';
import { orders } from './orders.js';
import { inventory } from './inventory.js';
import { reviews } from './reviews.js';
import { buying } from './buying.js';
import { AREAS, me, mine } from './areas.js';
import { keepRefs } from '/catalogue.js';
import { site as own } from '/words.js';
import { wording } from './wording.js';

export { AREAS };

const site = await fetch('/admin/site.json').then((r) => r.json(), () => ({}));
const app = document.querySelector('#app');
const state = { docs: {}, shas: {}, saved: {}, pictures: new Map(), past: [], ready: true };
const copy = (v) => JSON.parse(JSON.stringify(v));
const text = (v) => JSON.stringify(v);

/* ---------- unpublished changes ---------- */
export const changed = () => Object.keys(state.docs).filter((p) => text(state.docs[p]) !== text(state.saved[p]));
/** Makes a change that can be undone. */
export function edit(change) {
  const before = text(state.docs);
  change();
  if (text(state.docs) !== before) {
    state.past.push(before);
    if (state.past.length > 60) state.past.shift();
  }
  bar();
}
const uses = (docs) => new Set(text(docs).match(/\/uploads\/[\w.-]+/g) ?? []);
addEventListener('beforeunload', (e) => {
  if (changed().length || state.unsaved) e.preventDefault();
});

// The bar stays in place while you type, so its buttons never move from under the pointer.
const strip = h(
  'div',
  { class: 'bar', hidden: true },
  h('p', { role: 'status' }, 'Your changes are not on the website yet.'),
  h('button', { type: 'button', onclick: () => undo() }, 'Undo'),
  h('button', { type: 'button', onclick: () => discard() }, 'Discard all'),
  h('button', { class: 'main', type: 'button', onclick: (e) => publish(e) }, 'Publish'),
);
document.body.append(strip);
function bar() {
  strip.hidden = !changed().length;
  strip.lastChild.disabled = false;
  strip.lastChild.textContent = 'Publish';
  document.body.classList.toggle('has-bar', !strip.hidden);
}
/** Shows the bar while someone is still typing. */
export const typing = () => {
  strip.hidden = false;
  document.body.classList.add('has-bar');
};
function undo() {
  const before = state.past.pop();
  if (before) state.docs = JSON.parse(before);
  show();
}
async function discard() {
  if (!(await confirmBox('Discard all your changes?', 'Discard', 'The website stays as it is now.'))) return;
  state.docs = copy(state.saved);
  state.past = [];
  state.pictures.clear();
  show();
}
const keys = (docs) => Object.keys(AREAS).forEach((id) => docs[`content/${id}-products.json`] && keepRefs(docs[`content/${id}-products.json`], id));
/** Everything that would break the website if it went out like this. */
function missing() {
  const problems = [];
  for (const [id, area] of Object.entries(AREAS)) {
    if (area.kind === 'shop') {
      for (const c of state.docs[`content/${id}-products.json`]?.categories ?? []) {
        if (!c.name?.trim()) problems.push([id, `A ${area.name} category has no name.`]);
        for (const p of c.products ?? []) {
          if (!p.name?.trim()) problems.push([id, `A product under ${area.name}, ${c.name || 'new category'}, has no name.`]);
          else if (!(Number(p.price) > 0)) problems.push([id, `${p.name} has no price.`]);
        }
      }
    }
  }
  for (const s of state.docs['content/services.json']?.services ?? []) if (!s.name?.trim()) problems.push([s.kind === 'interior' ? 'interior' : 'improvement', 'A service has no name.']);
  return problems;
}
async function publish(e) {
  if (!changed().length) return bar();
  if (!state.ready) return say(state.why, true);
  const [problem] = missing();
  if (problem) {
    location.hash = `#products/${problem[0]}`;
    return say(problem[1], true);
  }
  e.target.disabled = true;
  e.target.textContent = 'Publishing';
  document.body.inert = true;
  try {
    keys(state.docs);
    const paths = changed();
    const inUse = uses(state.docs);
    const before = uses(state.saved);
    await content.save({
      docs: Object.fromEntries(paths.map((p) => [p, state.docs[p]])),
      shas: state.shas,
      pictures: [...state.pictures].filter(([path]) => inUse.has(path) && !before.has(path)).map(([path, p]) => [`static${path}`, p.blob]),
      remove: [...before].filter((path) => !inUse.has(path)).map((path) => `static${path}`),
    });
    state.saved = copy(state.docs);
    state.past = [];
    say('Published. The website updates in about a minute.');
  } catch (error) {
    failed(error);
  } finally {
    document.body.inert = false;
    bar();
  }
}
export function failed(error) {
  if (!(error instanceof Problem)) console.error(error);
  if (!me.user) return;
  say(error instanceof Problem ? error.message : 'Something went wrong. Reload the page and try again.', true);
}

/* ---------- pages ---------- */
/** Shows a picture, including one that has not been published yet. */
export function picture(src) {
  if (!src) return h('span', { class: 'no-picture' }, 'No picture');
  const waiting = state.pictures.get(src);
  const url = waiting?.url ?? (src.includes('images.unsplash.com') ? `${src}&w=480` : src);
  const img = h('img', { src: url, alt: '', loading: 'lazy' });
  // Just published pictures are on GitHub a minute before they are on the website.
  img.addEventListener('error', () => src.startsWith('/uploads/') && (img.src = `https://raw.githubusercontent.com/${site.repo}/${site.branch}/static${src}`), { once: true });
  return img;
}
export function addPicture(blob, name) {
  const base = (name || 'picture').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'picture';
  const path = `/uploads/${base}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}.${blob.type === 'image/png' ? 'png' : 'jpg'}`;
  state.pictures.set(path, { blob, url: URL.createObjectURL(blob) });
  return path;
}

let last = '';
const PAGES = {
  orders: { name: 'Orders', draw: orders, open: () => mine('orders').length },
  tickets: { name: 'Tickets', draw: tickets, open: () => mine('tickets').length },
  invoices: { name: 'Invoices', draw: invoices, open: () => mine('invoices').length },
  inventory: { name: 'Inventory', draw: inventory, open: () => mine('orders').length },
  buying: { name: 'Buying', draw: buying, open: () => me.user.owner },
  products: { name: 'Products', draw: products, open: () => mine('products').length },
  reviews: { name: 'Reviews', draw: reviews, open: () => mine('orders').length },
  vendors: { name: 'Vendors', draw: vendors, open: () => me.user.owner },
  settings: { name: 'Settings', draw: settings, open: () => me.user.owner },
  words: { name: 'Words', draw: wording, open: () => me.user.owner },
  closed: { name: 'Open or closed', draw: closed, open: () => me.user.owner },
  team: { name: 'Team', draw: team, open: () => me.user.owner },
};
/** How tall the menu is, so that nothing hides behind it. */
const measure = new ResizeObserver(([x]) => document.documentElement.style.setProperty('--top', `${x.target.offsetHeight}px`));
const money = () => mine('orders').length || mine('invoices').length;
export function show() {
  if (!me.user) return;
  let [page, id, extra] = location.hash.slice(1).split('/');
  const allowed = Object.keys(PAGES).filter((p) => PAGES[p].open());
  if (page !== 'account' && !allowed.includes(page)) {
    // The dashboard is for people who may see orders or invoices. Others start on their first page.
    page = money() ? '' : allowed[0];
    id = extra = undefined;
  }
  const nav = (href, label, on) => h('a', { href, 'aria-current': on && 'page' }, label);
  const context = { docs: state.docs, id: id || undefined, extra, state };
  const body = page === 'account' ? account() : page ? PAGES[page].draw(context) : money() ? dashboard(context) : h('main', { class: 'wrap' }, h('h1', {}, 'No access yet'), h('p', {}, 'Your tasks and businesses do not match. Ask the owner to change your access under Team.'));
  app.replaceChildren(
    ...[h(
      'header',
      { class: 'top many' },
      h('a', { class: 'logo', href: '#' }, own.logo && h('img', { src: own.logo, alt: '' }), 'Admin'),
      h('nav', { 'aria-label': 'Admin' }, money() && nav('#', 'Dashboard', !page), allowed.map((p) => nav(`#${p}`, PAGES[p].name, p === page))),
      h('p', {}, h('a', { href: '/' }, 'Website'), h('a', { href: '#account' }, me.user.name), h('button', { class: 'plain', type: 'button', onclick: leave }, 'Sign out')),
    ),
    closedBar(),
    !state.ready && (page === 'products' || page === 'settings' || page === 'words') && h('p', { class: 'warning wide' }, state.why),
    body].filter(Boolean),
  );
  const top = app.querySelector('.top');
  measure.disconnect();
  measure.observe(top);
  // On a phone the menu slides sideways: show the page you are on.
  const at = top.querySelector('nav [aria-current]');
  if (at) at.parentNode.scrollLeft = at.offsetLeft - (top.offsetWidth - at.offsetWidth) / 2;
  bar();
  if (last !== location.hash) scrollTo(0, 0);
  last = location.hash;
}

/* ---------- signing in and out ---------- */
const forget = () => {
  Object.assign(state, { docs: {}, saved: {}, shas: {}, past: [], unsaved: false, forTicket: null, forJob: null, dash: undefined });
  state.pictures.clear();
};
async function leave() {
  if ((changed().length || state.unsaved) && !(await confirmBox('Sign out without saving?', 'Sign out', 'Your changes will be lost.'))) return;
  await signOut().catch(() => {});
  forget();
  me.user = null;
  location.hash = '';
  begin();
}
let before = ''; // who was signed in last
async function start(user) {
  // Someone who was signed out while working finds their unpublished changes again.
  if (before !== user.id) forget();
  me.user = user;
  before = user.id;
  if (location.hash.startsWith('#welcome=')) history.replaceState(null, '', '/admin/');
  app.replaceChildren(h('main', { class: 'welcome' }, h('p', { role: 'status' }, 'Opening')));
  try {
    if (!changed().length) {
      const { docs, shas, ready, why } = await content.load();
      keys(docs);
      Object.assign(state, { docs, shas, ready, why, saved: copy(docs), past: [] });
    }
    show();
  } catch (error) {
    if (!me.user) return;
    if (!(error instanceof Problem)) console.error(error);
    app.replaceChildren(h('main', { class: 'welcome' }, h('p', { class: 'error', role: 'alert' }, error instanceof Problem ? error.message : 'The website content could not be opened.'), h('button', { type: 'button', onclick: () => start(user) }, 'Try again'), h('button', { class: 'plain', type: 'button', onclick: leave }, 'Sign out')));
  }
}
async function begin(note) {
  app.replaceChildren(h('main', { class: 'welcome' }, h('p', { role: 'status' }, 'Opening')));
  strip.hidden = true;
  const invited = /^#welcome=([\w-]+)$/.exec(location.hash)?.[1];
  try {
    const answer = await api('', 'GET', undefined, '/api/sign-in');
    const ask = (words) => signIn(app, answer, start, words);
    if (invited) return welcome(app, invited, start, (words) => (history.replaceState(null, '', '/admin/'), answer.user ? start(answer.user) : ask(words)));
    if (answer.user) return start(answer.user);
    ask(note);
  } catch (error) {
    if (!(error instanceof Problem)) console.error(error);
    app.replaceChildren(h('main', { class: 'welcome' }, h('p', { class: 'error', role: 'alert' }, error instanceof Problem ? error.message : 'The admin page could not be opened.'), h('button', { type: 'button', onclick: () => begin() }, 'Try again')));
  }
}
addEventListener('signed-out', () => {
  if (!me.user) return;
  me.user = null;
  begin('You are signed out. Sign in again to go on.');
});
addEventListener('hashchange', async () => {
  if (/^#welcome=/.test(location.hash)) return begin();
  if (!me.user) return;
  if (state.unsaved) {
    const target = location.hash;
    if (target === state.unsaved) return;
    history.replaceState(null, '', state.unsaved);
    if (!(await confirmBox('Leave without saving?', 'Leave', 'What you typed will be lost.'))) return;
    state.unsaved = false;
    history.replaceState(null, '', target || '#');
  }
  show();
});
begin();
