// Buying: what a bulk order really costs per unit, what to sell it for, and whether it is worth it.
// Calculations are kept in private storage. Only owners can open them.
import { confirmBox, download, field, h, money, say } from './dom.js';
import { edit, failed, show } from './admin.js';
import { api, page } from './api.js';
import { AREAS } from './areas.js';
import { CUSTOMS, evaluate } from './costs.js';

const call = (query, method, body) => api(query, method, body, '/api/costs');
const day = (at) => new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const count = (n) => n.toLocaleString('en-US');
const percent = (n) => `${n.toLocaleString('en-US', { maximumFractionDigits: 1 })}%`;
const minus = (n) => (n < 0 ? `-${money(-n)}` : money(n));
const NEW = {
  name: '', supplier: '', business: '', origin: 'us', currency: 'USD', rate: 1, travel: 'sea', quantity: 0, price: 0, bankFee: 0, setup: 0, freight: 0, insurance: 0, duty: 0, tariff: 0, processing: null, broker: 0, delivery: 0, testing: 0, bad: 0, other: [],
  packing: 0, shipping: 0, ads: 0, feeRate: 2.9, feeFixed: 0.3, perOrder: 1, returns: 0, storage: 0, fixed: 0,
  how: 'margin', margin: 30, markup: 100, sell: 0, round: 'none', others: 0, sold: 100, months: 0, clearance: 0, goal: null, note: '',
};

/** One short judgement, against the owner's own goal. */
function verdict(r) {
  if (!r.ready) return ['Not finished', ''];
  if (r.plan.profit < 0) return ['Loses money', 'late'];
  if (r.meets === null) return r.plan.profit > 0 ? ['Makes money', 'paid'] : ['Breaks even', 'low'];
  return r.meets ? ['Meets your goal', 'paid'] : ['Below your goal', 'low'];
}

export function buying(context) {
  const { id, extra, state } = context;
  return page('Buying', 'Opening your calculations', async () => {
    if (id === 'new' && !extra) return editor(context, structuredClone(NEW));
    const { costs } = await call('', 'GET');
    if (!id) return list(costs);
    // #buying/new/ID starts from a copy, to try another supplier or quantity.
    const from = costs.find((c) => c.id === (id === 'new' ? extra : id));
    if (!from) return [h('h1', {}, 'Calculation not found'), h('p', {}, h('a', { href: '#buying' }, 'All calculations'))];
    if (id !== 'new') return editor(context, { ...structuredClone(NEW), ...from });
    const { id: _, rev, createdAt, updatedAt, updatedBy, ...copy } = from;
    state.unsaved = location.hash;
    return editor(context, { ...structuredClone(NEW), ...copy, name: `${copy.name} (copy)`.slice(0, 120) });
  });
}

/* ---------- all calculations, side by side ---------- */
function list(costs) {
  const all = costs.map((v) => ({ v, r: evaluate(v) }));
  const newOne = h('a', { class: 'button main', href: '#buying/new' }, 'New calculation');
  const title = h('div', { class: 'title' }, h('h1', {}, 'Buying'), newOne);
  const about = h('p', { class: 'owed' }, 'See what a bulk order costs per unit with everything included, what to sell it for, and what is left for you.');
  if (!all.length) return [title, about, h('p', {}, 'You have no calculations yet.')];

  const SORT = {
    newest: ['Newest first', (a, b) => b.v.updatedAt.localeCompare(a.v.updatedAt)],
    back: ['Highest return', (a, b) => b.r.ready - a.r.ready || b.r.plan.back - a.r.plan.back],
    profit: ['Highest profit', (a, b) => b.r.ready - a.r.ready || b.r.plan.profit - a.r.plan.profit],
    unit: ['Lowest unit cost', (a, b) => (a.r.unitCost || Infinity) - (b.r.unitCost || Infinity)],
  };
  const search = h('input', { type: 'search', oninput: draw });
  const business = h('select', { onchange: draw }, h('option', { value: '' }, 'All businesses'), Object.entries(AREAS).map(([a, x]) => h('option', { value: a }, x.name)));
  const sort = h('select', { onchange: draw }, Object.entries(SORT).map(([key, [name]]) => h('option', { value: key }, name)));
  const rows = h('tbody');
  const none = h('p', { hidden: true }, 'Nothing matches.');
  const chosen = () => {
    const parts = search.value.toLowerCase().split(/\s+/).filter(Boolean);
    return all.filter(({ v }) => (!business.value || v.business === business.value) && parts.every((w) => `${v.name} ${v.supplier}`.toLowerCase().includes(w))).sort(SORT[sort.value][1]);
  };
  function draw() {
    const shown = chosen();
    none.hidden = shown.length > 0;
    rows.replaceChildren(
      ...shown.map(({ v, r }) => {
        const [word, look] = verdict(r);
        const sum = (x) => h('td', { class: 'sum' }, r.ready ? x : '');
        return h('tr', {}, h('th', { scope: 'row' }, h('a', { href: `#buying/${v.id}` }, v.name)), h('td', {}, [v.supplier, AREAS[v.business]?.name, day(v.updatedAt)].filter(Boolean).join(', ')), h('td', { class: 'sum' }, r.unitCost ? money(r.unitCost) : ''), sum(money(r.price)), sum(money(r.money)), sum(minus(r.plan.profit)), sum(percent(r.plan.margin)), sum(percent(r.plan.back)), h('td', {}, h('span', { class: `status ${look}` }, word)));
      }),
    );
  }
  draw();
  const save = () =>
    download(`maayin-buying-${new Date().toLocaleDateString('en-CA')}`, [
      ['Product', 'Supplier', 'Business', 'Units bought', 'Unit cost', 'Sell price', 'Money you put in', 'Revenue', 'Profit', 'Margin %', 'Return %', 'Units to break even', 'Result'],
      ...chosen().map(({ v, r }) => [v.name, v.supplier, AREAS[v.business]?.name ?? '', { plain: r.quantity }, r.unitCost, ...(r.ready ? [r.price, r.money, r.plan.revenue, r.plan.profit, { plain: Math.round(r.plan.margin * 10) / 10 }, { plain: Math.round(r.plan.back * 10) / 10 }, Number.isFinite(r.even) ? { plain: r.even } : 'Never'] : ['', '', '', '', '', '', '']), verdict(r)[0]]),
    ]);
  const head = (t, sum) => h('th', { scope: 'col', class: sum && 'sum' }, t);
  return [
    title,
    about,
    h('div', { class: 'filters' }, field('Search', search), field('Business', business), field('Sort by', sort), h('button', { type: 'button', onclick: save }, 'Download as spreadsheet')),
    h('div', { class: 'scroll' }, h('table', { class: 'list' }, h('thead', {}, h('tr', {}, head('Product'), head('Supplier'), head('Unit cost', true), head('Sell price', true), head('You put in', true), head('Profit', true), head('Margin', true), head('Return', true), head('Result'))), rows)),
    none,
  ];
}

/* ---------- one calculation ---------- */
function editor({ docs, state }, v) {
  let r;
  const touch = () => {
    state.unsaved = location.hash || '#buying/new';
    draw();
  };
  const text = (key, props = {}) => h('input', { type: 'text', value: v[key] ?? '', maxlength: 120, oninput: (e) => ((v[key] = e.target.value), touch()), ...props });
  /** A number. Empty means 0, or nothing at all where the website then works it out. */
  const number = (key, { most = 1e9, empty = 0, at = v, ...props } = {}) =>
    h('input', {
      type: 'text',
      inputmode: 'decimal',
      autocomplete: 'off',
      value: at[key] === null || (at[key] === 0 && empty === 0) ? '' : String(at[key]),
      placeholder: '0',
      oninput: (e) => {
        const typed = e.target.value.replace(/[$%,\s]/g, '');
        const n = typed === '' ? empty : Number(typed);
        const bad = n !== null && !(Number.isFinite(n) && n >= 0 && n <= most);
        e.target.toggleAttribute('data-wrong', bad);
        if (bad) e.target.setAttribute('aria-invalid', 'true');
        else {
          e.target.removeAttribute('aria-invalid');
          at[key] = n;
        }
        touch();
      },
      ...props,
    });
  const pick = (key, options, after) => h('select', { onchange: (e) => ((v[key] = e.target.value), after?.(), touch()) }, Object.entries(options).map(([id, name]) => h('option', { value: id, selected: id === v[key] }, name)));
  const radios = (key, options, after) => h('div', { class: 'steps' }, h('div', {}, Object.entries(options).map(([id, name]) => h('label', {}, h('input', { type: 'radio', name: `buying-${key}`, value: id, checked: v[key] === id, onchange: () => ((v[key] = id), after(), touch()) }), h('span', {}, name)))));
  const part = (title, ...content) => h('section', { class: 'form part' }, h('h2', {}, title), ...content);
  const two = (...content) => h('div', { class: 'two' }, ...content);

  /* what you buy */
  const abroadOnly = [];
  const abroad = (node) => (abroadOnly.push(node), node);
  const priceLabel = h('span', {});
  const usualFee = h('small', {});
  const currency = text('currency', { maxlength: 3, class: 'code-of-money', autocapitalize: 'characters', oninput: (e) => ((v.currency = e.target.value.toUpperCase().replace(/[^A-Z]/g, '')), place(), touch()) });
  const rate = number('rate', { most: 100000, placeholder: '1' });
  const rateField = field('Dollars for 1 unit of that currency', rate, 'Use the rate your bank gives you, not only the one in the news.');
  function place() {
    for (const node of abroadOnly) node.hidden = v.origin !== 'abroad';
    const foreign = v.origin === 'abroad' && v.currency && v.currency !== 'USD';
    rateField.hidden = !foreign;
    if (!foreign && v.rate !== 1) (v.rate = 1), (rate.value = '1');
    priceLabel.textContent = `Price of one unit, ${foreign ? v.currency : '$'} *`;
    for (const [id, node] of Object.entries(ways)) node.hidden = id !== v.how;
    rounding.hidden = v.how === 'price';
  }

  /* other costs */
  const others = h('div', { class: 'pairs' });
  const drawOthers = () =>
    others.replaceChildren(
      ...v.other.map((o) => h('div', { class: 'pair-line cost-line' }, h('input', { type: 'text', 'aria-label': 'What the cost is for', placeholder: 'What it is for', maxlength: 80, value: o.name, oninput: (e) => ((o.name = e.target.value), touch()) }), number('amount', { at: o, 'aria-label': 'Amount, $', placeholder: 'Amount, $' }), h('button', { class: 'plain danger', type: 'button', 'aria-label': `Remove ${o.name || 'this cost'}`, onclick: () => (v.other.splice(v.other.indexOf(o), 1), drawOthers(), touch()) }, 'Remove'))),
    );
  drawOthers();

  /* the price */
  const ways = {
    margin: field('Profit margin, %', number('margin', { most: 99 }), 'The share of your revenue that is left as profit after every cost on this page. The website works out the price that gets you there.'),
    markup: field('Markup, %', number('markup', { most: 100000 }), 'What you add to the unit cost. With 100%, something that costs $10 sells for $20. Selling costs still come off.'),
    price: field('Sell price, $', number('sell')),
  };
  const rounding = field('Round the price up', pick('round', { none: 'To the cent', 99: 'To .99, such as $14.99', 50: 'To .50 or a whole dollar', 1: 'To a whole dollar' }));

  const form = h(
    'div',
    { class: 'costing' },
    part(
      'What you buy',
      field('Product *', text('name')),
      two(field('Supplier', text('supplier')), field('For which business', pick('business', { '': 'Not decided yet', ...Object.fromEntries(Object.entries(AREAS).map(([id, a]) => [id, a.name])) }, () => drawProducts()))),
      h('fieldset', {}, h('legend', {}, 'Where does it come from?'), radios('origin', { us: 'Inside the United States', abroad: 'From another country' }, place)),
      abroad(two(field('Supplier\'s currency', currency, 'Three letters, such as USD, CNY, INR or BDT.'), rateField)),
      two(field('Units you buy *', number('quantity', { most: 1e8, inputmode: 'numeric' })), h('label', { class: 'field' }, priceLabel, number('price'))),
      two(field('Samples, molds and setup, $', number('setup'), 'Paid once for this order.'), field('Arrives damaged or unsellable, %', number('bad', { most: 100 }), 'The good units carry this cost.')),
    ),
    abroad(
      part(
        'Bringing it into the United States',
        two(field('How it travels', pick('travel', { sea: 'By ship', air: 'By air', land: 'By truck or rail' })), field('International freight, $', number('freight'))),
        two(field('Duty, %', number('duty', { most: 1000 }), 'It depends on the product and the country. Ask a customs broker for the rate.'), field('Extra tariffs, %', number('tariff', { most: 1000 }), 'Added on top of the duty. These change often, so check just before you order.')),
        two(field('Customs broker, $', number('broker')), h('label', { class: 'field' }, h('span', {}, 'Customs processing fee, $'), number('processing', { empty: null, placeholder: 'Worked out for you' }), usualFee)),
        field('Bank and currency fees, %', number('bankFee', { most: 100 }), 'What your bank keeps for paying abroad.'),
        h('p', { class: 'small' }, 'Duty is worked out on the price of the goods. If your supplier\'s price already includes freight to the United States, take that part out and enter it as freight.'),
      ),
    ),
    part(
      'Getting it onto your shelf',
      two(field('Delivery to you, $', number('delivery'), 'From the supplier, or from the port, to your door.'), field('Freight insurance, $', number('insurance'))),
      field('Testing and inspection, $', number('testing'), 'Products for children need safety tests and a certificate before you sell them.'),
      h('div', { class: 'field' }, h('span', {}, 'Other costs of this order'), others, h('div', {}, h('button', { type: 'button', onclick: () => (v.other.push({ name: '', amount: 0 }), drawOthers(), others.lastElementChild.querySelector('input').focus()) }, 'Add a cost'))),
    ),
    part(
      'What selling costs',
      two(field('Packaging for each unit, $', number('packing')), field('Shipping you pay for each unit, $', number('shipping'), 'Only the part the customer does not pay.')),
      two(field('Card fee, %', number('feeRate', { most: 100 })), field('Card fee for each payment, $', number('feeFixed'))),
      two(field('Units in one order', number('perOrder', { most: 1000, empty: 1, placeholder: '1' }), 'On average. The fixed card fee is shared between them.'), field('Advertising for each unit sold, $', number('ads'))),
      two(field('Returned for a refund, %', number('returns', { most: 100 }), 'Counted as money back that you cannot earn again.'), field('Storage for the whole time, $', number('storage'))),
      field('Other one-time selling costs, $', number('fixed'), 'Such as photos or a market stand.'),
    ),
    part(
      'Your price',
      h('fieldset', {}, h('legend', {}, 'Set the price by'), radios('how', { margin: 'Profit margin', markup: 'Markup', price: 'My own price' }, () => place())),
      two(h('div', {}, Object.values(ways)), rounding),
      field('What others charge for it, $ (optional)', number('others'), 'Shows whether customers are likely to accept your price.'),
    ),
    part(
      'What you expect',
      two(field('How much of it will sell, %', number('sold', { most: 100 })), field('In how many months', number('months', { most: 600 }))),
      two(field('Price for what is left over, $', number('clearance'), 'Leave empty if you could not sell it at all.'), field('Return you want at least, %', number('goal', { most: 10000, empty: null, placeholder: 'No goal' }), 'Profit compared with the money you put in. The result tells you whether you reach it.')),
      field('Notes', h('textarea', { rows: 3, maxlength: 2000, value: v.note, oninput: (e) => ((v.note = e.target.value), touch()) })),
    ),
  );

  /* ---------- results ---------- */
  const answer = h('aside', { class: 'answer', 'aria-label': 'Result' });
  const brief = h('div', { class: 'brief no-print', 'aria-hidden': 'true' });
  form.append(brief);
  const live = h('p', { class: 'hide', role: 'status' });
  const more = h('div', { class: 'boards' });
  const line = (name, amount, cls) => h('div', { class: cls }, h('dt', {}, name), h('dd', {}, amount));

  function draw() {
    r = evaluate(v);
    usualFee.textContent = `Usually ${CUSTOMS.rate}% of the goods, at least $${CUSTOMS.least} and at most $${CUSTOMS.most}. ${new Date().toLocaleDateString('en-CA') > CUSTOMS.until ? 'These amounts were for an earlier year, so check them.' : 'Leave empty to use that, or enter your own amount.'}`;
    const [word, look] = verdict(r);
    const p = r.plan;
    brief.hidden = !r.ready;
    brief.replaceChildren(...[['Unit cost', money(r.unitCost)], ['Sell price', money(r.price)], ['Profit', minus(p.profit)]].map(([name, x], i) => h('span', {}, name, h('strong', { class: i === 2 && p.profit < 0 && 'minus' }, x))));
    if (!r.ready) {
      answer.replaceChildren(h('h2', {}, 'Result'), r.unitCost ? h('dl', { class: 'sumlist' }, line('Cost of one unit', money(r.unitCost), 'lead')) : '', h('p', {}, r.problem));
      more.replaceChildren();
      drawProducts();
      return;
    }
    const over = v.others > 0 ? (r.price / v.others - 1) * 100 : 0;
    const notes = [
      v.origin === 'abroad' && !v.duty && !v.tariff && 'No duty or tariff is entered. If your product has one, the real cost is higher.',
      v.origin === 'abroad' && !v.freight && 'No international freight is entered.',
      v.others > 0 && over > 10 && `Your price is ${percent(over)} higher than what others charge.`,
      r.price < r.lowest && `Below ${money(r.lowest)} you lose money on this order.`,
      !Number.isFinite(r.even) && 'Even if you sell every unit, you do not get your money back.',
      Number.isFinite(r.even) && r.even > r.units && p.profit < 0 && `You need to sell ${count(r.even)} units to get your money back, and you expect to sell ${count(r.units)}.`,
      v.business === 'baby' && !v.testing && 'No safety testing is entered. Children\'s products need it.',
    ].filter(Boolean);
    answer.replaceChildren(
      h('div', { class: 'answer-top' }, h('h2', {}, 'Result'), h('span', { class: `status ${look}` }, word)),
      h('p', {}, `${count(r.quantity)} units${v.supplier ? ` from ${v.supplier}` : ''} at ${v.origin === 'abroad' && v.currency && v.currency !== 'USD' ? `${v.price.toLocaleString('en-US')} ${v.currency}` : `$${v.price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`} each.`),
      h('dl', { class: 'sumlist' }, line('Cost of one unit', money(r.unitCost), 'lead'), line('Sell price', money(r.price), 'lead'), line('Profit on the whole order', minus(p.profit), `lead${p.profit < 0 ? ' minus' : ''}`)),
      h(
        'dl',
        { class: 'sumlist' },
        line(`Revenue from ${count(r.units)} units`, money(p.revenue)),
        line('Buying costs', `-${money(p.buying)}`),
        line('Selling costs', `-${money(p.selling + p.fixed)}`),
        line('Profit', minus(p.profit), 'total-line'),
      ),
      h(
        'dl',
        { class: 'sumlist' },
        line('Profit margin', percent(p.margin)),
        line('Markup on unit cost', percent(r.markup)),
        line('Money you put in', money(r.money)),
        line('Return on that money', percent(p.back)),
        r.perMonth ? line('Profit each month', minus(r.perMonth)) : '',
        line('Units to sell to get your money back', Number.isFinite(r.even) ? `${count(r.even)} of ${count(r.good)}` : 'Not possible'),
        r.evenMonths ? line('Money back after about', `${r.evenMonths.toLocaleString('en-US', { maximumFractionDigits: 1 })} months`) : '',
        line('Lowest price without a loss', money(r.lowest)),
      ),
      notes.length ? h('ul', { class: 'notes' }, notes.map((n) => h('li', {}, n))) : '',
    );
    clearTimeout(draw.timer);
    draw.timer = setTimeout(() => (live.textContent = `${word}. Unit cost ${money(r.unitCost)}, sell price ${money(r.price)}, profit ${minus(p.profit)}.`), 900);

    // What one unit costs, largest first, against the price.
    const most = Math.max(...r.parts.map((x) => x.amount));
    const bar = (x) => h('li', {}, h('div', {}, h('span', {}, x.name), h('strong', {}, `${money(x.amount / r.good)}`)), h('span', { class: 'track', 'aria-hidden': 'true' }, h('span', { style: `width:${Math.max(0.5, (x.amount / most) * 100)}%` })), h('small', {}, `${money(x.amount)} in all, ${percent((x.amount / r.landed) * 100)} of the cost`));
    const row = (name, x) => h('tr', {}, h('th', { scope: 'row' }, name), h('td', { class: 'sum' }, count(x.units)), h('td', { class: 'sum' }, money(x.revenue)), h('td', { class: `sum${x.profit < 0 ? ' minus' : ''}` }, minus(x.profit)), h('td', { class: 'sum' }, percent(x.back)));
    const table = (first, rows) => h('div', { class: 'scroll', tabindex: 0, role: 'region', 'aria-label': first }, h('table', { class: 'list' }, h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, first), ['Units sold', 'Revenue', 'Profit', 'Return'].map((t) => h('th', { scope: 'col', class: 'sum' }, t)))), h('tbody', {}, rows)));
    more.replaceChildren(
      h('section', { class: 'panel' }, h('h2', {}, `What makes up the ${money(r.unitCost)} for one unit`), h('ul', { class: 'ranks' }, [...r.parts].sort((a, b) => b.amount - a.amount).map(bar)), r.good < r.quantity && h('p', { class: 'small' }, `Shared by the ${count(r.good)} of ${count(r.quantity)} units you can sell.`)),
      h('div', { class: 'pair' }, h('section', { class: 'panel' }, h('h2', {}, 'If less of it sells'), table('Share sold', r.less.map((x) => row(`${x.share}%`, x))), h('p', { class: 'small' }, v.clearance ? `What is left over goes for ${money(v.clearance)} a unit.` : 'What is left over earns nothing.')), h('section', { class: 'panel' }, h('h2', {}, 'If things go differently'), table('What changes', r.worse.map((x) => row(x.name, x))))),
      h('p', { class: 'small' }, 'These are estimates from the numbers you enter. Sales tax you collect for the state and your income tax are not included. Ask your accountant before a large order.'),
    );
    drawProducts();
  }

  /* ---------- using the price in a shop ---------- */
  const products = h('div', { class: 'use no-print' });
  let chosen = '';
  function drawProducts() {
    const doc = docs[`content/${v.business}-products.json`];
    const options = doc && r?.ready ? doc.categories.flatMap((c) => (c.products ?? []).map((p) => [p, `${p.name}, now ${money(p.price)}`])) : [];
    if (!options.length) return products.replaceChildren();
    if (products.contains(document.activeElement)) return;
    const choose = h('select', { onchange: (e) => (chosen = e.target.value) }, h('option', { value: '' }, 'Choose a product'), options.map(([p, name], i) => h('option', { value: String(i), selected: chosen === String(i) }, name)));
    products.replaceChildren(
      field(`Use ${money(r.price)} in ${AREAS[v.business].name}`, choose),
      h('button', { type: 'button', onclick: () => {
        const p = options[Number(choose.value)]?.[0];
        if (!choose.value || !p) return say('Choose a product first.', true);
        edit(() => (p.price = r.price));
        chosen = '';
        say(`${p.name} now costs ${money(r.price)}. Select Publish to put it on the website.`);
        document.activeElement.blur();
        drawProducts();
      } }, 'Set this price'),
    );
  }

  /* ---------- saving ---------- */
  const heading = h('h1', {}, v.id ? v.name : 'New calculation');
  const keep = h('button', { class: 'main', type: 'button', onclick: save }, 'Save');
  const actions = h('div', { class: 'actions' });
  const buttons = () =>
    actions.replaceChildren(
      ...[
        keep,
        h('button', { type: 'button', onclick: print }, 'Print'),
        v.id && h('button', { type: 'button', onclick: copy }, 'Copy to compare'),
        v.id && h('button', { class: 'plain danger', type: 'button', onclick: drop }, 'Delete'),
      ].filter(Boolean),
    );
  async function save() {
    const wrong = form.querySelector('[data-wrong]');
    if (wrong) return wrong.focus(), say('One of the amounts is not a number we can use.', true), false;
    if (!v.name.trim()) return form.querySelector('input').focus(), say('Add the name of the product.', true), false;
    keep.disabled = true;
    try {
      const isNew = !v.id;
      const { cost } = isNew ? await call('', 'POST', { cost: v }) : await call(`?id=${v.id}&rev=${v.rev}`, 'PUT', { cost: v });
      Object.assign(v, { id: cost.id, rev: cost.rev });
      state.unsaved = false;
      heading.textContent = cost.name;
      if (isNew) history.replaceState(null, '', `#buying/${v.id}`);
      buttons();
      say('Saved. Only owners can see it.');
      return true;
    } catch (error) {
      failed(error);
      return false;
    } finally {
      keep.disabled = false;
    }
  }
  async function copy() {
    if (state.unsaved && !(await save())) return;
    location.hash = `#buying/new/${v.id}`;
  }
  async function drop() {
    if (!(await confirmBox(`Delete ${v.name}?`, 'Delete', 'This cannot be undone.'))) return;
    try {
      await call(`?id=${v.id}`, 'DELETE');
      state.unsaved = false;
      location.hash = '#buying';
    } catch (error) {
      failed(error);
    }
  }
  function print() {
    const title = document.title;
    document.title = `Buying ${v.name || 'calculation'}`.replace(/[\\/:*?"<>|]/g, '');
    addEventListener('afterprint', () => (document.title = title), { once: true });
    window.print();
  }

  buttons();
  place();
  draw();
  return [h('p', { class: 'back' }, h('a', { href: '#buying' }, 'All calculations')), h('div', { class: 'title' }, heading), actions, h('div', { class: 'desk buying' }, form, h('div', { class: 'stay' }, answer, products)), live, more];
}
