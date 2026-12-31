// Pictures, products and prices for every business.
import { h, field, readMoney, say, shrink } from './dom.js';
import { me, mine } from './areas.js';
import { TAX_TYPES } from '/catalogue.js';
import { AREAS, addPicture, edit, picture, show, typing } from './admin.js';

const EXTRA = {
  bazaar: { key: 'from', label: 'Made in (never shown on the website)' },
  pets: { key: 'pet', label: 'For', options: ['Dogs', 'Cats', 'Dogs and cats'] },
};
const open = new Set(); // products whose details are open
let focusNew = false;

/** A picture that is changed with one click, or by dropping a file on it. */
export function photo(item, name, key = 'photo', put, clear = false) {
  put ??= (path) => edit(() => (item[key] = path));
  const set = async (file) => {
    if (!file) return;
    box.classList.add('busy');
    const blob = await shrink(file, clear);
    box.classList.remove('busy');
    if (!blob) return say(`${file.name} could not be opened. Use a JPG, PNG or WebP picture.`, true);
    put(addPicture(blob, name() || file.name.replace(/\.\w+$/, '')));
    show();
  };
  const input = h('input', { type: 'file', accept: 'image/*', onchange: (e) => set(e.target.files[0]) });
  const box = h(
    'div',
    { class: 'photo' },
    h('label', {}, picture(item[key]), h('span', {}, item[key] ? 'Change picture' : 'Add picture'), input),
    item[key] && h('button', { type: 'button', 'aria-label': `Delete picture of ${name() || 'this item'}`, onclick: () => (put(''), show()) }, 'Delete picture'),
  );
  box.addEventListener('dragover', (e) => (e.preventDefault(), box.classList.add('over')));
  box.addEventListener('dragleave', () => box.classList.remove('over'));
  box.addEventListener('drop', (e) => {
    e.preventDefault();
    box.classList.remove('over');
    set(e.dataTransfer.files[0]);
  });
  return box;
}

/** Turns each chosen file into a new item. */
function adder(label, list, make) {
  const input = h('input', {
    type: 'file',
    accept: 'image/*',
    multiple: true,
    onchange: async (e) => {
      const files = [...e.target.files];
      tile.classList.add('busy');
      const made = [];
      for (const file of files) {
        const blob = await shrink(file);
        if (blob) made.push(make(addPicture(blob, file.name.replace(/\.\w+$/, ''))));
        else say(`${file.name} could not be opened. Use a JPG, PNG or WebP picture.`, true);
      }
      tile.classList.remove('busy');
      if (!made.length) return;
      edit(() => list().push(...made));
      focusNew = made[0];
      show();
    },
  });
  const tile = h('label', { class: 'add' }, h('b', { 'aria-hidden': 'true' }, '+'), h('span', {}, label), h('small', {}, 'Choose one or more pictures'), input);
  return tile;
}

const input = (item, key, props = {}) => h('input', { type: 'text', value: item[key] ?? '', onchange: (e) => edit(() => (item[key] = e.target.value.trim())), ...props });
const area = (item, key) => h('textarea', { rows: 3, value: item[key] ?? '', onchange: (e) => edit(() => (item[key] = e.target.value.trim())) });
const tick = (item, key, label, normal) =>
  h('label', { class: 'tick' }, h('input', { type: 'checkbox', checked: item[key] ?? normal, onchange: (e) => edit(() => (item[key] = e.target.checked)) }), label);
const remove = (list, item, what) =>
  h('button', { class: 'plain danger', type: 'button', 'aria-label': `Delete ${item.name || item.caption || what}`, onclick: () => (edit(() => list.splice(list.indexOf(item), 1)), show(), say('Deleted. Select Undo to bring it back.')) }, `Delete ${what}`);
const named = (item, control) => {
  if (item === focusNew) {
    focusNew = false;
    setTimeout(() => (control.scrollIntoView({ block: 'center' }), control.focus()));
  }
  return control;
};

export function price(item) {
  return h('span', { class: 'price' }, '$', h('input', {
    type: 'text',
    inputmode: 'decimal',
    value: item.price ? Number(item.price).toFixed(2) : '',
    placeholder: '0.00',
    onchange: (e) => {
      const n = readMoney(e.target.value);
      if (n === null) {
        e.target.value = item.price ? Number(item.price).toFixed(2) : '';
        return say('Type the price as a number, for example 24.99.', true);
      }
      edit(() => (item.price = n));
      e.target.value = n.toFixed(2);
    },
  }));
}

function choices(p) {
  p.options ??= [];
  return h(
    'fieldset',
    {},
    h('legend', {}, 'Sizes, colors and other choices'),
    p.options.map((o) =>
      h(
        'div',
        { class: 'choice' },
        field('Name', input(o, 'name', { placeholder: 'Size' })),
        field('Choices, with commas between them', h('input', { type: 'text', value: (o.choices ?? []).join(', '), placeholder: 'S, M, L', onchange: (e) => edit(() => (o.choices = e.target.value.split(',').map((c) => c.trim()).filter(Boolean))) })),
        h('button', { class: 'plain danger', type: 'button', onclick: () => (edit(() => p.options.splice(p.options.indexOf(o), 1)), show()) }, 'Remove'),
      ),
    ),
    h('button', { type: 'button', onclick: () => (edit(() => p.options.push({ name: '', choices: [] })), show()) }, 'Add a choice'),
  );
}

const taxType = (item, same) =>
  h('select', { onchange: (e) => (edit(() => (item.tax_type = e.target.value)), show()) }, same && h('option', { value: '' }, `Same as the category (${TAX_TYPES[same]?.[0] ?? TAX_TYPES.general[0]})`), Object.entries(TAX_TYPES).map(([key, [name]]) => h('option', { value: key, selected: (item.tax_type || (same ? '' : 'general')) === key }, name)));

function product(p, category, categories, id) {
  const extra = EXTRA[id];
  const details = h(
    'details',
    { open: open.has(p), ontoggle: (e) => (e.target.open ? open.add(p) : open.delete(p)) },
    h('summary', {}, 'More details'),
    field('Short line', input(p, 'summary')),
    field('Description', area(p, 'details')),
    field('Made from', input(p, 'material')),
    extra && field(extra.label, extra.options ? h('select', { onchange: (e) => edit(() => (p[extra.key] = e.target.value)) }, extra.options.map((o) => h('option', { selected: p[extra.key] === o }, o))) : input(p, extra.key)),
    choices(p),
    field('Category', h('select', { onchange: (e) => (edit(() => (category.products.splice(category.products.indexOf(p), 1), categories[e.target.value].products.push(p))), show()) }, categories.map((c, n) => h('option', { value: String(n), selected: c === category }, c.name || 'New category')))),
    field('Sales tax type', taxType(p, category.tax_type || 'general'), 'Some states do not tax some kinds of products. Ask your accountant if unsure.'),
    field('Picture description', input(p, 'photo_description'), 'Read aloud to blind visitors.'),
    tick(p, 'featured', 'Show in favorites', false),
    tick(p, 'visible', 'Show in the shop', true),
  );
  return h(
    'li',
    { class: 'item' },
    photo(p, () => p.name),
    field('Name', named(p, input(p, 'name'))),
    field('Price', price(p)),
    tick(p, 'in_stock', 'Can be ordered', true),
    p.sku && h('a', { href: `#inventory/${id}/${encodeURIComponent(p.sku)}` }, 'Stock'),
    details,
    remove(category.products, p, 'product'),
  );
}

function shop(id, docs) {
  const doc = docs[`content/${id}-products.json`];
  if (!doc) return h('p', {}, 'This shop is not on the website yet. Upload the latest website files first.');
  doc.categories ??= [];
  return [
    doc.categories.map((c) => {
      c.products ??= [];
      return h(
        'section',
        { class: 'group' },
        h('div', { class: 'group-head' }, h('div', { class: 'cover' }, photo(c, () => c.name)), field('Category', named(c, input(c, 'name'))), field('Short line', input(c, 'text')), field('Sales tax type', taxType(c)), c.products.length ? h('p', { class: 'small' }, 'To delete this category, delete or move its products first.') : remove(doc.categories, c, 'category')),
        h(
          'ul',
          { class: 'items' },
          c.products.map((p) => product(p, c, doc.categories, id)),
          h('li', {}, adder('Add product', () => c.products, (path) => ({ name: '', visible: true, in_stock: true, featured: false, price: 0, photo: path, photo_description: '', summary: '', details: '', material: '', ...(EXTRA[id] && { [EXTRA[id].key]: EXTRA[id].options?.[0] ?? '' }), options: [] }))),
        ),
      );
    }),
    h('button', { type: 'button', onclick: () => {
      const c = { name: '', visible: true, text: '', photo: '', photo_description: '', products: [] };
      edit(() => doc.categories.push(c));
      focusNew = c;
      show();
    } }, 'Add a category'),
  ];
}

function services(id, docs) {
  const all = docs['content/services.json'].services;
  const photos = docs['content/gallery.json'].photos;
  const offers = (docs[`content/${id}.json`]?.sections ?? []).filter((s) => s.type === 'offers').flatMap((s) => s.items ?? []);
  return [
    h('section', { class: 'group' }, h('h2', {}, 'Services'), h(
      'ul',
      { class: 'items' },
      all.filter((s) => s.kind === id).map((s) =>
        h(
          'li',
          { class: 'item' },
          photo(s, () => s.name),
          field('Name', named(s, input(s, 'name'))),
          field('Price, if you want to show one', input(s, 'price', { placeholder: 'From $250' })),
          h(
            'details',
            { open: open.has(s), ontoggle: (e) => (e.target.open ? open.add(s) : open.delete(s)) },
            h('summary', {}, 'More details'),
            field('Short line', input(s, 'summary')),
            field('Description', area(s, 'details')),
            field('What is included, one on each line', h('textarea', { rows: 5, value: (s.includes ?? []).join('\n'), onchange: (e) => edit(() => (s.includes = e.target.value.split('\n').map((l) => l.trim()).filter(Boolean))) })),
            field('Picture description', input(s, 'photo_description'), 'Read aloud to blind visitors.'),
            tick(s, 'visible', 'Show on the website', true),
          ),
          remove(all, s, 'service'),
        ),
      ),
      h('li', {}, adder('Add service', () => all, (path) => ({ name: '', visible: true, kind: id, size: 'medium', photo: path, photo_description: '', summary: '', price: '', highlight: '', details: '', includes: [] }))),
    )),
    offers.some((o) => o.prices?.length) &&
      h('section', { class: 'group' }, h('h2', {}, 'Consultation prices'), h('div', { class: 'offers' }, offers.map((o) => h('fieldset', {}, h('legend', {}, o.title), (o.prices ?? []).map((p) => field(p.label, input(p, 'price'))))))),
    h('section', { class: 'group' }, h('h2', {}, 'Photo gallery'), h(
      'ul',
      { class: 'items' },
      photos.filter((p) => !p.page || p.page === 'both' || p.page === id).map((p) =>
        h('li', { class: 'item' }, photo(p, () => p.caption), field('Caption', named(p, input(p, 'caption'))), field('Picture description', input(p, 'photo_description'), 'Read aloud to blind visitors.'), remove(photos, p, 'from gallery')),
      ),
      h('li', {}, adder('Add photos', () => photos, (path) => ({ photo: path, photo_description: '', caption: '', page: id }))),
    )),
  ];
}

function mainPage(docs) {
  const items = (docs['content/home.json']?.sections ?? []).flatMap((s) => (s.type === 'choices' ? (s.items ?? []) : []));
  return h('section', { class: 'group' }, h('ul', { class: 'items' }, items.map((x) => h('li', { class: 'item' }, photo(x, () => x.title), field('Title', input(x, 'title')), field('Text', input(x, 'text'))))));
}

export function products({ id, extra, docs }) {
  const areas = mine('products');
  if (!areas.some(([key]) => key === id) && !(id === 'home' && me.user.owner)) id = areas[0][0];
  // Coming from the inventory: open that product.
  const wanted = extra && (docs[`content/${id}-products.json`]?.categories ?? []).flatMap((c) => c.products ?? []).find((p) => p.sku === decodeURIComponent(extra));
  if (wanted) {
    open.add(wanted);
    focusNew = wanted;
    history.replaceState(null, '', `#products/${id}`);
  }
  const area = AREAS[id];
  const tab = (key, label) => h('a', { href: `#products/${key}`, 'aria-current': key === id && 'page' }, label);
  return h(
    'main',
    { class: 'wrap', oninput: typing },
    h('nav', { class: 'tabs', 'aria-label': 'Business' }, areas.map(([key, a]) => tab(key, a.name)), me.user.owner && tab('home', 'Main page')),
    h('div', { class: 'title' }, h('h1', {}, area ? area.name : 'Main page pictures'), h('a', { href: area?.url ?? '/', target: '_blank', rel: 'noopener' }, 'See this page')),
    area?.kind === 'shop' ? shop(id, docs) : area ? services(id, docs) : mainPage(docs),
  );
}
