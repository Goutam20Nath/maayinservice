// What is in stock. Counts are saved straight away; prices go out with Publish.
import { h, field, money, say } from './dom.js';
import { AREAS, failed, picture, show, typing } from './admin.js';
import { api, mailOff, page } from './api.js';
import { price } from './products.js';
import { can, mine } from './areas.js';
import { day, ledger, stockList } from './data.js';

const STATE = { ok: 'Enough', low: 'Low', out: 'Sold out', none: 'Not counted' };

export function inventory(context) {
  return page('Inventory', 'Opening inventory', async () => {
    const [{ stock, email }, { orders }] = await Promise.all([api('', 'GET', undefined, '/api/stock'), api('', 'GET', undefined, '/api/orders')]);
    return table(context, stock, email, orders);
  });
}

function table({ docs, id, extra }, stock, email, orders) {
  const ago = new Date();
  ago.setDate(ago.getDate() - 30);
  const sold = new Map();
  for (const s of ledger(docs, { orders, invoices: [], tickets: [] }).sales) if (s.date >= day(ago)) sold.set(`${s.business}/${s.ref}`, (sold.get(`${s.business}/${s.ref}`) ?? 0) + s.qty);
  const shopIds = mine('orders').map(([key]) => key);
  const listed = () => stockList(docs, stock).filter((p) => shopIds.includes(p.shop));
  let all = listed();
  const sales = (p) => sold.get(`${p.shop}/${p.ref}`) ?? 0;

  const search = h('input', { type: 'search', oninput: draw });
  const pick = (options, value) => h('select', { onchange: draw }, options.map(([v, name]) => h('option', { value: v, selected: v === value }, name)));
  const shop = pick([['', 'All shops'], ...shopIds.map((s) => [s, AREAS[s].name])], shopIds.includes(id) ? id : '');
  const category = h('select', { onchange: draw });
  const which = pick([['', 'All products'], ['low', 'Low or sold out'], ['none', 'Not counted yet']], extra === 'low' || extra === 'none' ? extra : '');
  const sort = pick([['shop', 'Shop and category'], ['left', 'Least left'], ['sold', 'Best selling']], 'shop');
  const rows = h('tbody');
  const none = h('p', { hidden: true }, 'No products match.');
  const facts = h('p', { class: 'owed' });
  const fill = () => {
    const old = category.value;
    const names = [...new Set(all.filter((p) => !shop.value || p.shop === shop.value).map((p) => p.category))];
    category.replaceChildren(h('option', { value: '' }, 'All categories'), ...names.map((n) => h('option', { value: n, selected: n === old }, n)));
  };
  shop.addEventListener('change', () => (fill(), draw()));

  function draw() {
    const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
    const shown = all.filter((p) => (!shop.value || p.shop === shop.value) && (!category.value || p.category === category.value) && (!which.value || (which.value === 'low' ? p.state === 'low' || p.state === 'out' : p.state === 'none')) && words.every((w) => `${p.name} ${p.category}`.toLowerCase().includes(w)));
    if (sort.value === 'left') shown.sort((a, b) => (a.total ?? Infinity) - (b.total ?? Infinity) || 0);
    if (sort.value === 'sold') shown.sort((a, b) => sales(b) - sales(a));
    const n = (s) => all.filter((p) => p.state === s).length;
    facts.replaceChildren(h('strong', {}, String(n('low'))), ' low, ', h('strong', {}, String(n('out'))), ' sold out, ', h('strong', {}, String(n('none'))), ' not counted yet.');
    none.hidden = shown.length > 0;
    rows.replaceChildren(
      ...shown.map((p) =>
        h(
          'tr',
          { 'data-ref': `${p.shop}/${p.ref}` },
          h('td', { class: 'thumb' }, picture(p.photo)),
          h('td', {}, can('products', p.shop) ? h('a', { href: `#products/${p.shop}/${p.ref}` }, h('strong', {}, p.name)) : h('strong', {}, p.name), h('br'), h('small', {}, `${AREAS[p.shop].name}, ${p.category}`)),
          can('products', p.shop) ? h('td', { oninput: typing }, price(p.source)) : h('td', {}, money(p.price)),
          h('td', { class: 'sum' }, String(sales(p))),
          h('td', { class: 'sum' }, p.total === null ? '' : h('strong', {}, String(p.total)), p.state !== 'none' && p.variants.length > 1 && p.empty.length > 0 && p.state !== 'out' && [h('br'), h('small', {}, `${p.empty.length} of ${p.variants.length} choices sold out`)]),
          h('td', {}, h('span', { class: `status ${{ out: 'late', low: 'low', ok: 'paid', none: '' }[p.state]}` }, STATE[p.state])),
          h('td', {}, h('button', { type: 'button', 'aria-label': `Update stock of ${p.name}`, onclick: () => update(p) }, p.state === 'none' ? 'Enter stock' : 'Update stock')),
        ),
      ),
    );
  }

  function update(p) {
    const counts = Object.fromEntries(p.variants.map((v) => [v, Math.max(0, p.counts[v] ?? 0)]));
    const whole = (e, set) => {
      const n = e.target.value.trim() === '' ? 0 : Number(e.target.value);
      const good = Number.isInteger(n) && n >= 0 && n <= 100000;
      e.target.toggleAttribute('data-wrong', !good);
      if (good) set(n);
    };
    let limit = p.limit;
    const number = (value, set) => h('input', { type: 'number', min: 0, step: 1, inputmode: 'numeric', value, onfocus: (e) => e.target.select(), oninput: (e) => whole(e, set) });
    const inputs = p.variants.map((v) => field(v || 'In stock', number(counts[v], (n) => (counts[v] = n))));
    const send = async (e, body, done) => {
      if (box.querySelector('[data-wrong]')) return say('Type whole numbers, 0 or more.', true);
      e.target.disabled = true;
      try {
        const { items } = await api('', 'PUT', { shop: p.shop, ref: p.ref, ...body }, '/api/stock');
        stock[p.shop] = items;
        all = listed();
        box.close();
        draw();
        say(done);
      } catch (error) {
        failed(error);
        e.target.disabled = false;
      }
    };
    const save = (e) => send(e, { counts: Object.fromEntries(p.variants.filter((v) => p.state === 'none' || counts[v] !== (p.counts[v] ?? 0)).map((v) => [v, { from: p.counts[v] ?? 0, to: counts[v] }])), low: limit }, `Saved. ${p.name} is updated in the shop.`);
    const box = h(
      'dialog',
      { class: 'confirm stock', 'aria-label': `Stock of ${p.name}` },
      h('h2', {}, p.name),
      h('p', { class: 'small' }, 'Type how many you have now. Orders lower these numbers by themselves.'),
      p.variants.length > 2 && field('Set all to', h('input', { type: 'number', min: 0, step: 1, oninput: (e) => whole(e, (n) => inputs.forEach((f, i) => ((counts[p.variants[i]] = n), (f.querySelector('input').value = n), f.querySelector('input').removeAttribute('data-wrong')))) })),
      h('div', { class: 'counts' }, inputs),
      field('Warn me below', number(limit, (n) => (limit = n)), 'For the whole product, all choices together.'),
      h('div', { class: 'row' }, h('button', { class: 'main', type: 'button', onclick: save }, 'Save'), h('button', { type: 'button', onclick: () => box.close() }, 'Cancel'), p.state !== 'none' && h('button', { class: 'plain danger', type: 'button', onclick: (e) => send(e, { stop: true }, `${p.name} is no longer counted. It can be sold without a limit.`) }, 'Stop counting')),
    );
    box.addEventListener('close', () => box.remove());
    document.body.append(box);
    box.showModal();
    inputs[0].querySelector('input').focus();
  }

  fill();
  draw();
  const wanted = extra && all.find((p) => p.shop === id && p.ref === decodeURIComponent(extra));
  if (wanted) {
    search.value = wanted.name;
    draw();
  }
  return [
    h('div', { class: 'title' }, h('h1', {}, 'Inventory'), mine('products').some(([, a]) => a.kind === 'shop') && h('a', { class: 'button', href: `#products/${shop.value || shopIds[0]}` }, 'Add or edit products')),
    !email && mailOff('low stock only shows here and on the dashboard.'),
    facts,
    h('div', { class: 'filters five' }, field('Search', search), field('Shop', shop), field('Category', category), field('Show', which), field('Sort by', sort)),
    h('div', { class: 'scroll' }, h('table', { class: 'list goods' }, h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, h('span', { class: 'hide' }, 'Picture')), ['Product', 'Price'].map((x) => h('th', { scope: 'col' }, x)), ['Sold in 30 days', 'In stock'].map((x) => h('th', { scope: 'col', class: 'sum' }, x)), h('th', { scope: 'col' }, 'Status'), h('th', { scope: 'col' }, h('span', { class: 'hide' }, 'Stock')))), rows)),
    none,
  ];
}
