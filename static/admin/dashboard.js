// The whole company on one page: what was sold, what came in, and what needs attention.
import { h, download, field, money } from './dom.js';
import { AREAS, show } from './admin.js';
import { api, page } from './api.js';
import { PERIODS, OTHER, best, buckets, categoriesOf, ledger, only, range, stockList, sum, within } from './data.js';
import { can, me, mine } from './areas.js';
import { needs } from './tickets.js';
import { vendorNeeds } from './vendors.js';

const usd = (c) => money(c / 100);
const round = (c) => (c / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: c % 100 ? 2 : 0 });
const many = (n, one, more = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : more}`;
const count = (n) => (Number.isInteger(n) ? n : Math.round(n * 100) / 100).toLocaleString('en-US');

export function dashboard(context) {
  const main = page('Dashboard', 'Opening the dashboard', async () => {
    // Everyone sees only the numbers of their own tasks and businesses.
    const load = (task, path) => (mine(task).length ? api('', 'GET', undefined, `/api/${path}`) : {});
    const [{ orders = [] }, { invoices = [] }, { tickets = [] }, { stock = {} }, { reviews = [] }] = await Promise.all([load('orders', 'orders'), load('invoices', 'invoices'), load('tickets', 'tickets'), load('orders', 'stock'), load('orders', 'reviews?all')]);
    const vendors = me.user.owner ? await api('', 'GET', undefined, '/api/vendors') : null;
    return board(context, { orders, invoices, tickets, stock, reviews, vendors });
  });
  main.classList.add('dash');
  return main;
}

function board({ docs, state }, data) {
  // Payments made with a Stripe test key are left out, unless someone wants to try the dashboard with them.
  const tried = data.orders.filter((o) => o.test && o.status !== 'cancelled');
  const trying = tried.length > 0 && state.trying === true;
  if (trying) data = { ...data, orders: data.orders.map((o) => ({ ...o, test: false })) };
  const books = ledger(docs, data);
  const areas = Object.entries(AREAS).filter(([id]) => ['orders', 'invoices', 'tickets'].some((t) => mine(t).some(([x]) => x === id)));
  const items = stockList(docs, data.stock).filter((p) => can('orders', p.shop));
  const first = [...books.sales, ...books.received].reduce((a, x) => (!a || x.date < a ? x.date : a), '');
  const f = (state.dash ??= { period: '30', business: '', category: '' });
  const place = h('div', { class: 'boards' });
  const category = h('select', { onchange: (e) => ((f.category = e.target.value), draw()) });
  const fill = () => {
    const names = f.business ? [...categoriesOf(docs, f.business), OTHER] : [];
    if (!names.includes(f.category)) f.category = '';
    category.disabled = !f.business;
    category.replaceChildren(h('option', { value: '' }, f.business ? 'All categories' : 'Choose a business first'), ...names.map((n) => h('option', { value: n, selected: n === f.category }, n)));
  };
  const select = (key, options) => h('select', { onchange: (e) => ((f[key] = e.target.value), fill(), draw()) }, options.map(([value, name]) => h('option', { value, selected: value === f[key] }, name)));
  const business = select('business', [['', 'All businesses'], ...areas.map(([id, a]) => [id, a.name])]);
  const focus = (id) => {
    f.business = business.value = id;
    f.category = '';
    fill();
    draw();
    business.focus();
  };

  function draw() {
    const when = range(f.period, first);
    const mine = (list) => only(list, f.business, f.category);
    const sales = within(mine(books.sales), when.from, when.to);
    const received = within(mine(books.received), when.from, when.to);
    const owed = mine(books.owed);
    const goods = items.filter((p) => (!f.business || p.shop === f.business) && (!f.category || p.category === f.category));
    const jobs = books.jobs.filter((j) => (!f.business || j.business === f.business) && (!f.category || j.categories.includes(f.category)));
    const before = (list) => (when.before && first && first <= when.before[1] ? `${round(sum(within(mine(list), ...when.before)))} ${when.beforeName}` : '');
    const deals = new Set(sales.map((s) => s.id)).size;
    const late = owed.filter((o) => o.late);
    const tile = (label, value, note) => h('div', { class: 'tile' }, h('h2', {}, label), h('p', { class: 'big' }, value), h('p', { class: 'small' }, note));

    place.replaceChildren(
      ...[
        attention(data, items, f),
        h(
          'section',
          { class: 'tiles', 'aria-label': 'Totals' },
          tile('Sales', round(sum(sales)), before(books.sales) || 'Before tax and delivery'),
          tile('Money received', round(sum(received)), before(books.received) || 'With tax and delivery'),
          tile('Waiting to be paid', round(sum(owed)), late.length ? `${round(sum(late))} is overdue` : 'As of today'),
          tile('Orders and jobs sold', deals.toLocaleString('en-US'), deals ? `${round(sum(sales) / deals)} on average` : 'None in this period'),
        ),
        standing(when, sales, received, owed, jobs, goods),
        h('section', { class: 'panel' }, h('h2', {}, 'Sales over time'), sales.length ? chart(buckets(when, sales), when.step) : h('p', {}, 'No sales in this period. A sale appears here when an order arrives, or when you mark an invoice as sent.')),
        h('div', { class: 'pair' }, top(best(sales), items, !!f.business && AREAS[f.business].kind === 'services'), low(goods)),
        reports(when, sales, received, owed, goods),
      ].filter(Boolean),
    );
  }

  /** The businesses side by side, or the categories of one business. */
  function standing(when, sales, received, owed, jobs, goods) {
    const by = f.business ? 'category' : 'business';
    const names = f.business ? (f.category ? [f.category] : [...categoriesOf(docs, f.business), OTHER]) : areas.map(([id]) => id);
    const rows = names
      .map((key) => {
        const part = (list) => (f.business ? sum(only(list, f.business, key)) : sum(list.filter((x) => x.business === key)));
        const own = goods.filter((p) => (f.business ? p.category === key : p.shop === key));
        const rated = data.reviews.filter((r) => !r.hidden && own.some((p) => p.shop === r.shop && p.ref === r.ref));
        return {
          key,
          sales: sum(sales.filter((x) => x[by] === key)),
          received: part(received),
          owed: part(owed),
          open: jobs.filter((j) => (f.business ? j.categories.includes(key) : j.business === key)).length,
          low: own.length ? own.filter((p) => p.state === 'low' || p.state === 'out').length : null,
          rating: rated.length ? `${(rated.reduce((n, r) => n + r.rating, 0) / rated.length).toFixed(1)} (${rated.length})` : '',
        };
      })
      .filter((r) => r.key !== OTHER || r.sales || r.received || r.owed);
    const most = Math.max(...rows.map((r) => r.sales), 1);
    const shops = f.business ? AREAS[f.business].kind === 'shop' : true;
    const label = (r) => (f.business ? r.key : h('button', { class: 'plain', type: 'button', onclick: () => focus(r.key) }, AREAS[r.key].name));
    return h(
      'section',
      { class: 'panel' },
      h('h2', {}, f.business ? `${AREAS[f.business].name} by ${shops ? 'category' : 'service'}` : 'Where each business stands'),
      h(
        'div',
        { class: 'scroll' },
        h(
          'table',
          { class: 'list standing' },
          h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, f.business ? (shops ? 'Category' : 'Service') : 'Business'), h('th', { scope: 'col' }, 'Sales'), ['Received', 'Waiting to be paid', 'Open now', shops && 'Low stock', shops && 'Rating'].filter(Boolean).map((x) => h('th', { scope: 'col', class: 'sum' }, x)))),
          h(
            'tbody',
            {},
            rows.map((r) =>
              h('tr', {}, h('th', { scope: 'row' }, label(r)), h('td', { class: 'meter' }, h('span', { style: `width:${r.sales ? Math.max(1, (r.sales / most) * 60) : 0}%` }), usd(r.sales)), h('td', { class: 'sum' }, usd(r.received)), h('td', { class: 'sum' }, usd(r.owed)), h('td', { class: 'sum' }, String(r.open)), shops && h('td', { class: 'sum' }, r.low === null ? '' : String(r.low)), shops && h('td', { class: 'sum' }, r.rating)),
            ),
          ),
        ),
      ),
      h('p', { class: 'small' }, 'Open now is orders to send and jobs in progress. ', !f.business && 'Select a business to see its categories.'),
    );
  }

  function reports(when, sales, received, owed, goods) {
    const label = [trying && 'practice', f.business && AREAS[f.business].name, f.category].filter(Boolean).join(' ') || 'all';
    const save = (name, rows, dated = true) => download(`maayin-${name}-${label}${dated ? `-${when.from}-to-${when.to}` : `-${when.to}`}`, rows);
    const d = (c) => c / 100;
    const salesRows = () => [['Date', 'Order or invoice', 'Business', 'Category', 'Item', 'Choices', 'Quantity', 'Sales'], ...[...sales].sort((a, b) => a.date.localeCompare(b.date)).map((s) => [s.date, s.id, AREAS[s.business].name, s.category, s.name, s.chosen, { plain: s.qty }, d(s.amount)])];
    const revenueRows = () => {
      const rows = [['Month', 'Business', 'Sales before tax and delivery', 'Money received']];
      for (const b of buckets({ ...when, step: 'month' }, [])) {
        for (const [id, a] of areas) {
          if (f.business && f.business !== id) continue;
          const part = (list) => sum(within(list, b.from, b.to).filter((x) => x.business === id));
          rows.push([b.from.slice(0, 7), a.name, d(part(sales)), d(part(received))]);
        }
      }
      return rows;
    };
    const stockRows = () => [['Business', 'Category', 'Product', 'Choices', 'In stock', 'Price', 'Value at selling price', 'Status'], ...goods.flatMap((p) => (p.state === 'none' ? [[AREAS[p.shop].name, p.category, p.name, '', 'Not counted', p.price, '', '']] : p.variants.map((v) => [AREAS[p.shop].name, p.category, p.name, v, { plain: p.counts[v] ?? 0 }, p.price, Math.max(0, p.counts[v] ?? 0) * p.price, (p.counts[v] ?? 0) <= 0 ? 'Sold out' : p.state === 'low' ? 'Product is low' : ''])))];
    const bestRows = () => [['Place', 'Item', 'Business', 'Category', 'Sold', 'Sales'], ...best(sales).map((b, n) => [{ plain: n + 1 }, b.name, AREAS[b.business].name, b.category, { plain: b.qty }, d(b.amount)])];
    const owedRows = () => [['Order or invoice', 'Business', 'Still to pay', 'Overdue'], ...owed.map((o) => [o.id, AREAS[o.business].name, d(o.amount), o.late ? 'Yes' : ''])];
    const one = (name, text, go) => h('li', {}, h('button', { type: 'button', onclick: go }, name), h('span', {}, text));
    return h(
      'section',
      { class: 'panel no-print' },
      h('h2', {}, 'Reports'),
      h('p', { class: 'small' }, 'Each report uses the filters at the top and opens in Excel or Google Sheets.'),
      h(
        'ul',
        { class: 'reports' },
        one('Sales', 'Every item sold, with date and category.', () => save('sales', salesRows())),
        one('Revenue', 'Sales and money received for each month and business.', () => save('revenue', revenueRows())),
        one('Inventory', 'What is in stock now and what it is worth.', () => save('inventory', stockRows(), false)),
        one('Best sellers', 'How many of each item were sold, and for how much.', () => save('best-sellers', bestRows())),
        one('Waiting to be paid', 'Unpaid orders and invoices as of today.', () => save('unpaid', owedRows(), false)),
        one('This page as PDF', 'Print it, or choose Save as PDF.', () => print()),
      ),
    );
  }

  fill();
  draw();
  return [
    h('div', { class: 'title' }, h('h1', {}, 'Dashboard'), !me.user.owner && h('p', { class: 'small' }, 'Shows only the tasks and businesses you have access to.')), h('div', { class: 'filters three-same' }, field('Period', select('period', Object.entries(PERIODS))), field('Business', business), field('Category or service', category)),
    tried.length > 0 &&
      h(
        'section',
        { class: 'attention', 'aria-label': 'Practice orders' },
        h('strong', {}, trying ? 'Practice numbers. This includes orders where no real money was paid.' : `${many(tried.length, 'practice order')} not counted. ${tried.length === 1 ? 'It was' : 'They were'} paid in Stripe test mode, so no real money came in.`),
        h('button', { type: 'button', class: 'no-print', onclick: () => ((state.trying = !trying), show()) }, trying ? 'Show real numbers' : 'Try with practice orders'),
      ),
    place,
  ].filter(Boolean);
}

function attention({ orders, invoices, tickets, vendors }, items, f) {
  const today = range('30').to;
  const mine = (id) => !f.business || f.business === id;
  const n = {
    orders: orders.filter((o) => o.status === 'new' && !o.test && mine(o.shop)).length,
    tickets: tickets.filter((t) => needs(t) && mine(t.business)).length,
    late: invoices.filter((v) => v.status === 'sent' && v.due && v.due < today && mine(v.business)).length,
    low: items.filter((p) => (p.state === 'low' || p.state === 'out') && mine(p.shop)).length,
    none: items.filter((p) => p.state === 'none' && mine(p.shop)).length,
  };
  const shop = f.business && AREAS[f.business].kind === 'shop' ? f.business : 'all';
  const list = [
    n.orders && ['#orders', many(n.orders, 'new order')],
    n.tickets && ['#tickets', `${many(n.tickets, 'ticket')} to answer`],
    n.late && ['#invoices', many(n.late, 'overdue invoice')],
    n.low && [`#inventory/${shop}/low`, `${many(n.low, 'product')} low or sold out`],
    n.none && [`#inventory/${shop}/none`, `${many(n.none, 'product')} not counted yet`],
    ...(vendors && !f.business ? vendorNeeds(vendors) : []),
  ].filter(Boolean);
  if (!list.length) return null;
  return h('section', { class: 'attention no-print', 'aria-label': 'Needs you' }, h('strong', {}, 'Needs you'), h('ul', {}, list.map(([href, words]) => h('li', {}, h('a', { href }, words)))));
}

/** Products by how many were sold, services by what they brought in. */
function top(all, items, services) {
  const amount = (b) => (services ? b.amount : b.qty);
  const shown = all.filter((b) => (AREAS[b.business].kind === 'services') === services).sort((a, b) => amount(b) - amount(a) || b.amount - a.amount).slice(0, 8);
  const most = Math.max(...shown.map(amount), 1);
  return h(
    'section',
    { class: 'panel' },
    h('h2', {}, services ? 'Best-selling services' : 'Best-selling products'),
    shown.length
      ? h('ol', { class: 'ranks' }, shown.map((b) => {
          const p = items.find((x) => x.shop === b.business && x.ref === b.ref);
          const left = p && p.total !== null ? `, ${Math.max(0, p.total)} left` : '';
          return h('li', {}, h('div', {}, h('strong', {}, b.name), h('b', {}, services ? usd(b.amount) : `${count(b.qty)} sold`)), h('span', { class: 'track' }, h('span', { style: `width:${Math.max(1, (amount(b) / most) * 100)}%` })), h('small', {}, services ? many(b.qty, 'job') : `${AREAS[b.business].name}. ${usd(b.amount)}${left}`));
        }))
      : h('p', {}, 'Nothing sold in this period.'),
  );
}
function low(goods) {
  const list = goods.filter((p) => p.state === 'low' || p.state === 'out').sort((a, b) => a.total - b.total);
  const counted = goods.some((p) => p.state !== 'none');
  return h(
    'section',
    { class: 'panel' },
    h('h2', {}, 'Low stock'),
    list.length
      ? h('ul', { class: 'lows' }, list.slice(0, 8).map((p) => h('li', {}, h('a', { href: `#inventory/${p.shop}/${p.ref}` }, p.name), h('span', { class: `status ${p.state === 'out' ? 'late' : 'low'}` }, p.state === 'out' ? 'Sold out' : `${p.total} left`))))
      : h('p', {}, !goods.length ? 'This business sells services, so it has no stock.' : counted ? 'Every counted product has enough stock.' : ['No product has been counted yet. ', h('a', { href: '#inventory' }, 'Enter your stock'), ' and you will be warned when one runs low.']),
    list.length > 8 && h('p', {}, h('a', { href: '#inventory/all/low' }, `See all ${list.length}`)),
  );
}

/** Columns with one color. Hover, tap or use the keyboard to read a value. */
function chart(bars, step) {
  const max = Math.max(...bars.map((b) => b.value));
  const size = 10 ** Math.floor(Math.log10(max / 4 || 1));
  const gap = [1, 2, 2.5, 5, 10].map((n) => n * size).find((n) => n * 4 >= max) || 1;
  const ticks = [0, 1, 2, 3, 4].map((n) => n * gap).filter((n, i, all) => i === 0 || all[i - 1] < max);
  const roof = ticks.at(-1);
  const every = Math.ceil(bars.length / (innerWidth < 700 ? 4 : 10));
  const tip = h('p', { class: 'tip', hidden: true });
  const plot = h(
    'div',
    { class: 'plot', onpointerleave: () => (tip.hidden = true) },
    ticks.map((t) => h('span', { class: 'grid', style: `bottom:${(t / roof) * 100}%` }, h('small', {}, round(t)))),
    h(
      'div',
      { class: 'cols', role: 'list', 'aria-label': `Sales for each ${step}` },
      bars.map((b, i) => {
        const read = () => {
          tip.replaceChildren(h('strong', {}, usd(b.value)), h('span', {}, b.name));
          tip.hidden = false;
          const x = ((i + 0.5) / bars.length) * 100;
          tip.style.cssText = `left:${x}%;bottom:${(b.value / roof) * 100}%;translate:${x < 15 ? '0' : x > 85 ? '-100%' : '-50%'} -8px`;
        };
        return h('div', { role: 'listitem', tabindex: 0, 'aria-label': `${b.name}: ${usd(b.value)}`, onpointerenter: read, onfocus: read, onblur: () => (tip.hidden = true) }, h('span', { style: `height:${(b.value / roof) * 100}%` }), i % every === 0 && h('small', { 'aria-hidden': 'true' }, b.short));
      }),
      tip,
    ),
  );
  return h('div', { class: 'chart' }, plot, h('details', { class: 'no-print' }, h('summary', {}, 'Show as table'), h('table', { class: 'list' }, h('tbody', {}, bars.filter((b) => b.value || bars.length < 15).map((b) => h('tr', {}, h('th', { scope: 'row' }, b.name), h('td', { class: 'sum' }, usd(b.value))))))));
}
