// Preparing, saving and printing invoices. They are kept in private storage, not on the website.
import { h, download, field, money, readMoney, say, confirmBox } from './dom.js';
import { AREAS, failed, show } from './admin.js';
import { Problem, api } from './api.js';
import { can, me, mine } from './areas.js';
import { totals } from './totals.js';
import { words } from '/words.js';

const tx = words('invoices'); // what customers read

const STATUS = { draft: 'Draft', sent: 'Sent', paid: 'Paid', void: 'Void' };
const day = (d) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
const today = () => day(new Date());
const nice = (d) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : '');

export function invoices(context) {
  const main = h('main', { class: 'wrap' }, h('p', { role: 'status' }, 'Opening invoices'));
  (async () => {
    try {
      if (context.id === 'new') return main.replaceChildren(...editor(context, fresh(context)));
      const { invoices: all } = await api();
      if (!context.id) return main.replaceChildren(...list(all));
      const one = all.find((v) => v.id === context.id);
      main.replaceChildren(...(one ? editor(context, one) : [h('h1', {}, 'Invoice not found'), h('p', {}, h('a', { href: '#invoices' }, 'All invoices'))]));
    } catch (error) {
      main.replaceChildren(h('h1', {}, 'Invoices'), h('p', { class: 'error' }, error instanceof Problem ? error.message : 'Something went wrong. Reload the page and try again.'), h('button', { type: 'button', onclick: show }, 'Try again'));
      if (!(error instanceof Problem)) console.error(error);
    }
  })();
  return main;
}

/* ---------- all invoices ---------- */
function list(all) {
  all.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const late = (v) => v.status === 'sent' && v.due && v.due < today() && totals(v).due > 0;
  const sent = all.filter((v) => v.status === 'sent');
  const owed = sent.reduce((n, v) => n + totals(v).due, 0);
  const search = h('input', { type: 'search', oninput: draw });
  const business = h('select', { onchange: draw }, h('option', { value: '' }, 'All businesses'), mine('invoices').map(([id, a]) => h('option', { value: id }, a.name)));
  const status = h('select', { onchange: draw }, h('option', { value: '' }, 'Any status'), Object.entries(STATUS).map(([id, s]) => h('option', { value: id }, s)));
  const rows = h('tbody');
  const none = h('p', { hidden: true }, 'No invoices match.');
  const chosen = () => {
    const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
    return all.filter((v) => (!business.value || v.business === business.value) && (!status.value || v.status === status.value) && words.every((w) => `${v.id} ${v.customer.name} ${v.customer.email}`.toLowerCase().includes(w)));
  };
  function draw() {
    const shown = chosen();
    none.hidden = shown.length > 0;
    rows.replaceChildren(
      ...shown.map((v) => {
        const t = totals(v);
        return h('tr', {}, h('th', { scope: 'row' }, h('a', { href: `#invoices/${v.id}` }, v.id)), h('td', {}, v.customer.name), h('td', {}, AREAS[v.business]?.name), h('td', {}, nice(v.date)), h('td', {}, h('span', { class: `status ${late(v) ? 'late' : v.status}` }, late(v) ? 'Overdue' : STATUS[v.status])), h('td', { class: 'sum' }, money(t.total)), h('td', { class: 'sum' }, v.status === 'void' ? '' : money(t.due)));
      }),
    );
  }
  draw();
  const save = () =>
    download(`maayin-invoices-${today()}`, [['Number', 'Business', 'Customer', 'Date', 'Due', 'Status', 'Subtotal', 'Discount', 'Tax', 'Total', 'Paid', 'Balance'], ...chosen().map((v) => {
      const t = totals(v);
      return [v.id, AREAS[v.business]?.name, v.customer.name, v.date, v.due, STATUS[v.status], t.subtotal, t.discount, t.tax, t.total, t.paid, v.status === 'void' ? 0 : t.due];
    })]);
  const newOne = h('a', { class: 'button main', href: '#invoices/new' }, 'New invoice');
  if (!all.length) return [h('div', { class: 'title' }, h('h1', {}, 'Invoices')), h('p', {}, 'You have no invoices yet.'), newOne];
  return [
    h('div', { class: 'title' }, h('h1', {}, 'Invoices'), newOne),
    h('p', { class: 'owed' }, sent.length ? [h('strong', {}, money(owed)), ` waiting to be paid on ${sent.length} sent ${sent.length === 1 ? 'invoice' : 'invoices'}.`] : 'Nothing is waiting to be paid.'),
    h('div', { class: 'filters' }, field('Search', search), field('Business', business), field('Status', status), h('button', { type: 'button', onclick: save }, 'Download as spreadsheet')),
    h('div', { class: 'scroll' }, h('table', { class: 'list' }, h('thead', {}, h('tr', {}, ['Number', 'Customer', 'Business', 'Date', 'Status'].map((t) => h('th', { scope: 'col' }, t)), h('th', { scope: 'col', class: 'sum' }, 'Total'), h('th', { scope: 'col', class: 'sum' }, 'Balance'))), rows)),
    none,
  ];
}

/* ---------- one invoice ---------- */
function fresh({ docs, extra, state }) {
  const from = state.forTicket;
  state.forTicket = null;
  const usual = docs['content/settings.json']?.invoice ?? {};
  const due = new Date();
  due.setDate(due.getDate() + (Number(usual.days_to_pay) || 0));
  return { ticket: from?.ticket ?? '', business: from?.business ?? (can('invoices', extra) ? extra : mine('invoices')[0][0]), status: 'draft', customer: { name: '', email: '', phone: '', address: '', ...from?.customer }, date: today(), due: day(due), order: from?.order ?? '', paidOn: '', lines: from?.lines ?? (from?.services ? [{ description: from.services, quantity: 1, price: 0, taxable: false }] : []), discount: 0, taxRate: Number(usual.tax_rate) || 0, paid: from?.paid ?? 0, payLink: '', notes: usual.notes ?? '' };
}

/** The services or products of a business, to pick from. */
function choices(docs, id) {
  if (AREAS[id].kind === 'shop') return (docs[`content/${id}-products.json`]?.categories ?? []).map((c) => [c.name, (c.products ?? []).map((p) => ({ name: p.name, price: Number(p.price) || 0, taxable: false }))]);
  const from = (v) => readMoney(/\d[\d,]*(\.\d+)?/.exec(v ?? '')?.[0] ?? '') ?? 0;
  const services = (docs['content/services.json']?.services ?? []).filter((s) => s.kind === id).map((s) => ({ name: s.name, price: from(s.price) }));
  const visits = (docs[`content/${id}.json`]?.sections ?? []).filter((s) => s.type === 'offers').flatMap((s) => (s.items ?? []).flatMap((o) => (o.prices ?? []).map((p) => ({ name: `Consultation, ${o.title.toLowerCase()}: ${p.label}`, price: from(p.price) }))));
  return [['Services', services], ['Consultations', visits]];
}

function editor(context, original) {
  const { docs, state } = context;
  let v = JSON.parse(JSON.stringify(original));
  const settings = docs['content/settings.json'] ?? {};
  const sheetPlace = h('div', { class: 'sheet-place' });
  const linesPlace = h('div', { class: 'lines' });
  const picker = h('select', { 'aria-label': 'Add a service or product', onchange: pick });
  const sums = h('p', { class: 'sums' });

  const touch = () => {
    state.unsaved = location.hash || '#invoices/new';
    preview();
  };
  const bind = (item, key, props = {}) => h('input', { type: 'text', value: item[key] ?? '', oninput: (e) => ((item[key] = e.target.value), touch()), ...props });
  const amount = (item, key, props = {}) =>
    h('input', {
      type: 'text',
      inputmode: 'decimal',
      value: item[key] ? String(item[key]) : '',
      placeholder: '0.00',
      oninput: (e) => {
        const n = e.target.value.trim() ? readMoney(e.target.value) : 0;
        e.target.toggleAttribute('data-wrong', n === null);
        if (n !== null) item[key] = n;
        touch();
      },
      ...props,
    });

  function fillPicker() {
    picker.replaceChildren(
      h('option', { value: '' }, AREAS[v.business].kind === 'shop' ? 'Add a product' : 'Add a service'),
      ...choices(docs, v.business).filter(([, items]) => items.length).map(([name, items]) => h('optgroup', { label: name }, items.map((i) => h('option', { value: JSON.stringify(i) }, i.price ? `${i.name}, ${money(i.price)}` : i.name)))),
    );
  }
  function pick() {
    if (!picker.value) return;
    const { name, price } = JSON.parse(picker.value);
    v.lines.push({ description: name, item: name, quantity: 1, price, taxable: false });
    picker.value = '';
    drawLines();
    touch();
    // Service prices are only a starting point, so go straight to the amount.
    if (!price || AREAS[v.business].kind === 'services') linesPlace.lastElementChild?.querySelector('[data-price]').select();
  }
  function drawLines() {
    linesPlace.replaceChildren(
      ...v.lines.map((l) =>
        h(
          'div',
          { class: 'line' },
          field('Description', h('textarea', { rows: 2, value: l.description, oninput: (e) => ((l.description = e.target.value), touch()) })),
          field('Quantity', amount(l, 'quantity', { placeholder: '0' })),
          field('Price each, $', amount(l, 'price', { 'data-price': true })),
          h('label', { class: 'tick' }, h('input', { type: 'checkbox', checked: l.taxable, onchange: (e) => ((l.taxable = e.target.checked), touch()) }), 'Taxable'),
          h('button', { class: 'plain danger', type: 'button', 'aria-label': `Remove ${l.description || 'this line'}`, onclick: () => (v.lines.splice(v.lines.indexOf(l), 1), drawLines(), touch()) }, 'Remove'),
        ),
      ),
    );
  }

  function preview() {
    const t = totals(v);
    sums.replaceChildren(h('span', {}, 'Total ', h('strong', {}, money(t.total))), h('span', {}, 'Still to pay ', h('strong', {}, money(t.due))));
    const brand = docs[`content/${v.business}.json`]?.brand_name || AREAS[v.business].name;
    const row = (label, n, cls) => h('tr', { class: cls }, h('th', { scope: 'row', colspan: 3 }, label), h('td', {}, n));
    const lines = (text) => String(text ?? '').split('\n').flatMap((l, n) => (n ? [h('br'), l] : [l]));
    sheetPlace.replaceChildren(
      h(
        'article',
        { class: 'sheet' },
        h('header', {}, settings.logo && h('img', { src: settings.logo, alt: '' }), h('div', {}, h('h2', {}, brand), h('p', {}, lines([settings.address, settings.phone, settings.email].filter(Boolean).join('\n'))), v.business === 'improvement' && settings.registration && h('p', {}, tx('Pennsylvania Home Improvement Contractor registration: {number}', { number: settings.registration })))),
        h('div', { class: 'facts' }, h('div', {}, h('h3', {}, tx('Bill to')), h('p', {}, h('strong', {}, v.customer.name || 'Customer name'), v.customer.address && [h('br'), ...lines(v.customer.address)], v.customer.phone && [h('br'), v.customer.phone], v.customer.email && [h('br'), v.customer.email])), h('dl', {}, h('dt', {}, tx('Invoice')), h('dd', {}, v.id ?? tx('Not saved yet')), h('dt', {}, tx('Date')), h('dd', {}, nice(v.date)), v.due && [h('dt', {}, tx('Due')), h('dd', {}, nice(v.due))])),
        v.status === 'void' && h('p', { class: 'voided' }, tx('This invoice is void')),
        h(
          'table',
          {},
          h('thead', {}, h('tr', {}, [tx('Description'), tx('Quantity'), tx('Price'), tx('Amount')].map((x) => h('th', { scope: 'col' }, x)))),
          h('tbody', {}, v.lines.map((l, n) => h('tr', {}, h('td', {}, lines(l.description)), h('td', {}, String(Number(l.quantity) || 0)), h('td', {}, money(l.price)), h('td', {}, money(t.lines[n]))))),
          h('tfoot', {}, (t.discount > 0 || t.tax > 0) && row(tx('Subtotal'), money(t.subtotal)), t.discount > 0 && row(tx('Discount'), `-${money(t.discount)}`), t.tax > 0 && row(tx('Sales tax ({rate}%)', { rate: Number(v.taxRate) }), money(t.tax)), row(tx('Total'), money(t.total), t.paid > 0 ? '' : 'big'), t.paid > 0 && row(tx('Paid'), `-${money(t.paid)}`), t.paid > 0 && row(tx('Still to pay'), money(t.due), 'big')),
        ),
        /^https:\/\/\S+$/.test(v.payLink) && t.due > 0 && h('p', {}, tx('Pay online: '), h('a', { href: v.payLink }, v.payLink)),
        v.notes && h('p', {}, lines(v.notes)),
      ),
    );
  }

  function problem() {
    if (linesPlace.querySelector('[data-wrong]') || form.querySelector('[data-wrong]')) return 'One of the amounts is not a number.';
    if (!v.customer.name.trim()) return 'Add the customer name.';
    if (!v.date) return 'Add the invoice date.';
    if (!v.lines.length) return 'Add at least one service or product.';
    if (v.lines.some((l) => !l.description.trim())) return 'One of the lines has no description.';
    if (v.customer.email && !/^\S+@\S+\.\S+$/.test(v.customer.email)) return 'The customer email address is not complete.';
    if (v.payLink && !/^https:\/\/\S+$/.test(v.payLink)) return 'The payment link must start with https://.';
    return '';
  }
  let saving = false;
  async function save() {
    const wrong = problem();
    if (wrong) return say(wrong, true), false;
    if (v.id && !state.unsaved) return true;
    if (saving) return false;
    saving = true;
    try {
      const answer = v.id ? await api(`?id=${v.id}&rev=${v.rev}`, 'PUT', { invoice: v }) : await api('', 'POST', { invoice: v });
      const isNew = !v.id;
      Object.assign(v, answer.invoice, { lines: v.lines, customer: v.customer });
      state.unsaved = false;
      if (isNew) {
        history.replaceState(null, '', `#invoices/${v.id}`);
        business.disabled = true;
        heading.textContent = v.id;
      }
      preview();
      buttons();
      say(`Saved as ${v.id}.`);
      return true;
    } catch (error) {
      failed(error);
      return false;
    } finally {
      saving = false;
    }
  }
  async function print() {
    if (!(await save())) return;
    const title = document.title;
    document.title = `Invoice ${v.id} ${v.customer.name}`.replace(/[\\/:*?"<>|]/g, '');
    addEventListener('afterprint', () => (document.title = title), { once: true });
    window.print();
  }
  async function email() {
    if (!v.customer.email) return say('Add the customer email address first.', true);
    if (!(await save())) return;
    const t = totals(v);
    const brand = docs[`content/${v.business}.json`]?.brand_name || 'Maayin';
    const body = [tx('Hello {name},', { name: v.customer.name }), v.due ? tx('Your invoice {id} from {company} is attached. The amount to pay is {amount}, due {date}.', { id: v.id, company: brand, amount: money(t.due), date: nice(v.due) }) : tx('Your invoice {id} from {company} is attached. The amount to pay is {amount}.', { id: v.id, company: brand, amount: money(t.due) }), v.payLink && `${tx('Pay online: ')}${v.payLink}`, `${tx('Thank you,')}\n${brand}${settings.phone ? `\n${settings.phone}` : ''}`].filter(Boolean).join('\n\n');
    location.href = `mailto:${encodeURIComponent(v.customer.email)}?subject=${encodeURIComponent(tx('Invoice {id} from {company}', { id: v.id, company: brand }))}&body=${encodeURIComponent(body)}`;
    say('Your email app opens. Attach the PDF before you send it.');
  }
  async function drop() {
    if (!(await confirmBox(`Delete draft ${v.id}?`, 'Delete', 'This cannot be undone.'))) return;
    try {
      await api(`?id=${v.id}`, 'DELETE');
      state.unsaved = false;
      location.hash = '#invoices';
    } catch (error) {
      failed(error);
    }
  }

  const actions = h('div', { class: 'actions' });
  const savedAs = original.status;
  function buttons() {
    actions.replaceChildren(
      h('button', { class: 'main', type: 'button', onclick: save }, 'Save'),
      h('button', { type: 'button', onclick: print }, 'Print or save as PDF'),
      h('button', { type: 'button', onclick: email }, 'Email customer'),
      ...(v.id && v.status === 'draft' && savedAs === 'draft' ? [h('button', { class: 'plain danger', type: 'button', onclick: drop }, 'Delete draft')] : []),
    );
  }

  const business = h('select', { disabled: !!v.id, onchange: (e) => ((v.business = e.target.value), fillPicker(), touch()) }, mine('invoices').map(([id, a]) => h('option', { value: id, selected: id === v.business }, a.name)));
  const paid = amount(v, 'paid');
  const paidOn = bind(v, 'paidOn', { type: 'date' });
  const datePaid = () => {
    if (!v.paidOn && v.paid) paidOn.value = v.paidOn = today();
  };
  paid.addEventListener('input', datePaid);
  const status = h('select', { onchange: (e) => {
    v.status = e.target.value;
    if (v.status === 'paid') {
      v.paid = totals(v).total;
      paid.value = v.paid.toFixed(2);
      datePaid();
    }
    touch();
  } }, Object.entries(STATUS).map(([id, s]) => h('option', { value: id, selected: id === v.status }, s)));
  const heading = h('h1', {}, v.id ?? 'New invoice');
  const form = h(
    'div',
    { class: 'form' },
    h('div', { class: 'two' }, field('Business', business), field('Status', status)),
    h('fieldset', {}, h('legend', {}, 'Customer'), field('Name', bind(v.customer, 'name', { autocomplete: 'off' })), h('div', { class: 'two' }, field('Email', bind(v.customer, 'email', { type: 'email', autocomplete: 'off' })), field('Phone', bind(v.customer, 'phone', { type: 'tel', autocomplete: 'off' }))), field('Address', h('textarea', { rows: 2, value: v.customer.address, oninput: (e) => ((v.customer.address = e.target.value), touch()) }))),
    h('fieldset', {}, h('legend', {}, 'Services and products'), linesPlace, h('div', { class: 'row' }, picker, h('button', { type: 'button', onclick: () => (v.lines.push({ description: '', quantity: 1, price: 0, taxable: false }), drawLines(), touch(), linesPlace.lastElementChild.querySelector('textarea').focus()) }, 'Add another line'))),
    h('div', { class: 'two' }, field('Invoice date', bind(v, 'date', { type: 'date' })), field('Due date', bind(v, 'due', { type: 'date' }))),
    h('div', { class: 'three' }, field('Discount, $', amount(v, 'discount')), field('Sales tax, %', amount(v, 'taxRate', { placeholder: '0' })), field('Already paid, $', paid)),
    h('div', { class: 'three' }, field('Paid on', paidOn)),
    field('Stripe payment link', bind(v, 'payLink', { placeholder: 'https://', type: 'url' }), 'Leave empty if the customer does not pay online.'),
    field('Note', h('textarea', { rows: 3, value: v.notes, oninput: (e) => ((v.notes = e.target.value), touch()) })),
    !settings.address && me.user.owner && h('p', { class: 'small' }, 'Your business address is not on invoices yet. Add it under ', h('a', { href: '#settings/settings' }, 'Settings'), '.'),
    v.business === 'improvement' && !settings.registration && me.user.owner && h('p', { class: 'small' }, 'Your Pennsylvania contractor registration number is not on invoices yet. Add it in the same place.'),
  );
  if (!v.id) datePaid();
  fillPicker();
  drawLines();
  preview();
  buttons();
  return [h('p', { class: 'back row' }, h('a', { href: '#invoices' }, 'All invoices'), v.ticket && can('tickets', v.business) && h('a', { href: `#tickets/${v.ticket}` }, `Ticket ${v.ticket}`), v.order && can('orders', v.business) && h('a', { href: `#orders/${v.order}` }, `Order ${v.order}`)), h('div', { class: 'title' }, heading, sums), actions, h('div', { class: 'desk' }, form, sheetPlace)];
}
