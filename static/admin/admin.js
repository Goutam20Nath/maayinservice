// The admin page: sign in, then the dashboard and a page for each kind of work.
import { h, say, confirmBox } from './dom.js';
import * as github from './github.js';
import { products } from './products.js';
import { invoices } from './invoices.js';
import { tickets } from './tickets.js';
import { dashboard } from './dashboard.js';
import { orders } from './orders.js';
import { inventory } from './inventory.js';
import { reviews } from './reviews.js';
import { AREAS } from './areas.js';
import { keepRefs } from '/catalogue.js';

export { AREAS };

const app = document.querySelector('#app');
const state = { docs: {}, shas: {}, saved: {}, pictures: new Map(), past: [], login: '' };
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
    await github.save({
      docs: Object.fromEntries(paths.map((p) => [p, state.docs[p]])),
      shas: state.shas,
      pictures: [...state.pictures].filter(([path]) => inUse.has(path) && !before.has(path)).map(([path, p]) => [`static${path}`, p.blob]),
      remove: [...before].filter((path) => !inUse.has(path)).map((path) => `static${path}`),
      message: `Update ${paths.map((p) => p.replace(/^content\/|\.json$/g, '')).join(', ')} from the admin page`,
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
  if (!(error instanceof github.Problem)) console.error(error);
  say(error instanceof github.Problem ? error.message : 'Something went wrong. Reload the page and try again.', true);
}

/* ---------- pages ---------- */
function welcome(note = '') {
  const button = h('button', { class: 'main', type: 'button' }, 'Sign in with GitHub');
  const message = h('p', { class: 'error', role: 'alert' }, note);
  button.addEventListener('click', async () => {
    button.disabled = true;
    message.textContent = '';
    try {
      await github.signIn();
      await start();
    } catch (error) {
      message.textContent = error instanceof github.Problem ? error.message : 'Something went wrong. Try again.';
      button.disabled = false;
    }
  });
  app.replaceChildren(
    h('main', { class: 'welcome' }, h('img', { src: '/uploads/maayin-logo.svg', alt: 'Maayin' }), h('h1', {}, 'Admin'), h('p', {}, 'Sales, orders, stock, products, tickets and invoices.'), button, message, h('p', { class: 'small' }, h('a', { href: '/' }, 'Back to the website'))),
  );
}

/** Shows a picture, including one that has not been published yet. */
export function picture(src) {
  if (!src) return h('span', { class: 'no-picture' }, 'No picture');
  const waiting = state.pictures.get(src);
  const url = waiting?.url ?? (src.includes('images.unsplash.com') ? `${src}&w=480` : src);
  const img = h('img', { src: url, alt: '', loading: 'lazy' });
  // Just published pictures are on GitHub a minute before they are on the website.
  img.addEventListener('error', () => src.startsWith('/uploads/') && (img.src = `https://raw.githubusercontent.com/${github.site.repo}/${github.site.branch}/static${src}`), { once: true });
  return img;
}
export function addPicture(blob, name) {
  const base = (name || 'picture').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'picture';
  const path = `/uploads/${base}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}.jpg`;
  state.pictures.set(path, { blob, url: URL.createObjectURL(blob) });
  return path;
}

let last = '';
export function show() {
  const [page, id, extra] = location.hash.slice(1).split('/');
  const nav = (href, label, on) => h('a', { href, 'aria-current': on && 'page' }, label);
  const context = { docs: state.docs, id, extra, state, login: state.login, token: github.token };
  const pages = { products, invoices, tickets, orders, inventory, reviews };
  const body = (Object.hasOwn(pages, page) ? pages[page] : dashboard)(context);
  app.replaceChildren(
    h(
      'header',
      { class: 'top' },
      h('a', { class: 'logo', href: '#' }, h('img', { src: '/uploads/maayin-logo.svg', alt: '' }), 'Admin'),
      h('nav', { 'aria-label': 'Admin' }, nav('#', 'Dashboard', !Object.hasOwn(pages, page)), nav('#orders', 'Orders', page === 'orders'), nav('#tickets', 'Tickets', page === 'tickets'), nav('#invoices', 'Invoices', page === 'invoices'), nav('#inventory', 'Inventory', page === 'inventory'), nav('#products/baby', 'Products and pictures', page === 'products'), nav('#reviews', 'Reviews', page === 'reviews'), nav('/admin/texts/', 'Texts and settings')),
      h('p', {}, h('a', { href: '/' }, 'Website'), h('button', { class: 'plain', type: 'button', onclick: leave }, `Sign out ${state.login}`)),
    ),
    body,
  );
  bar();
  if (last !== location.hash) scrollTo(0, 0);
  last = location.hash;
}
async function leave() {
  if (changed().length && !(await confirmBox('Sign out without publishing?', 'Sign out', 'Your changes will be lost.'))) return;
  state.docs = {};
  state.saved = {};
  state.unsaved = false;
  github.signOut();
  location.hash = '';
  bar();
  welcome();
}
async function start() {
  app.replaceChildren(h('main', { class: 'welcome' }, h('p', { role: 'status' }, 'Opening')));
  try {
    state.login = await github.whoAmI();
    const { docs, shas } = await github.load();
    keys(docs);
    Object.assign(state, { docs, shas, saved: copy(docs), past: [] });
    show();
  } catch (error) {
    if (error.signedOut) github.signOut();
    if (!(error instanceof github.Problem)) console.error(error);
    welcome(error instanceof github.Problem ? error.message : 'The website content could not be opened. Reload the page and try again.');
  }
}
addEventListener('hashchange', async () => {
  if (!state.login || !github.token) return;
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
if (!github.site.repo) welcome('This page only works on the published website.');
else if (github.token) start();
else welcome();
