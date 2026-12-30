// Tickets: every request for a service, from the first message to the finished work.
import { h, field, say, confirmBox, money } from './dom.js';
import { AREAS, failed, show } from './admin.js';
import { Problem, api } from './api.js';
import { can, me } from './areas.js';
import { totals } from './totals.js';
import { CANCELLED, STAGES, WHERE, isOpen, stageOf, when } from '/stages.js';

const sides = () => Object.keys(STAGES).filter((id) => can('tickets', id));
const call = (query, method, body) => api(query, method, body, '/api/tickets');
const stamp = (at) => new Date(at).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const today = () => {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
};
/** Why a ticket needs someone to act, or nothing. */
export const needs = (t) => {
  if (!isOpen(t)) return '';
  if (t.appointment?.state === 'change') return 'Wants another time';
  if (t.stage === 'received') return 'New';
  if (t.appointment?.state === 'proposed' && t.appointment.date < today()) return 'Appointment never confirmed';
  return '';
};

export function tickets(context) {
  const main = h('main', { class: 'wrap' }, h('p', { role: 'status' }, 'Opening tickets'));
  (async () => {
    try {
      if (context.id === 'new') return main.replaceChildren(...manual(context));
      if (context.id) return main.replaceChildren(...one(context, await call(`?id=${encodeURIComponent(context.id)}`)));
      main.replaceChildren(...list(await call()));
    } catch (error) {
      main.replaceChildren(h('h1', {}, 'Tickets'), h('p', { class: 'error' }, error instanceof Problem ? error.message : 'Something went wrong. Reload the page and try again.'), h('div', { class: 'row' }, h('button', { type: 'button', onclick: show }, 'Try again'), context.id && h('a', { class: 'button', href: '#tickets' }, 'All tickets')));
      if (!(error instanceof Problem)) console.error(error);
    }
  })();
  return main;
}
const mailOff = () => h('p', { class: 'warning' }, 'Emails to customers are not switched on yet, so nobody is notified. Add RESEND_API_KEY in Netlify. The README explains how. Until then you can copy each customer their progress link.');

/* ---------- all tickets ---------- */
function list({ tickets: all, email }) {
  all.sort((a, b) => !!needs(b) - !!needs(a) || b.updatedAt.localeCompare(a.updatedAt));
  const search = h('input', { type: 'search', oninput: draw });
  const side = h('select', { onchange: draw }, h('option', { value: '' }, 'All services'), sides().map((id) => h('option', { value: id }, AREAS[id].name)));
  const which = h('select', { onchange: draw }, [['open', 'Open'], ['needs', 'Needs you'], ['closed', 'Finished or cancelled'], ['', 'All']].map(([id, name]) => h('option', { value: id }, name)));
  const rows = h('tbody');
  const none = h('p', { hidden: true }, 'No tickets match.');
  function draw() {
    const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
    const shown = all.filter((t) => (!side.value || t.business === side.value) && (!which.value || (which.value === 'needs' ? needs(t) : isOpen(t) === (which.value === 'open'))) && words.every((w) => `${t.id} ${t.customer.name} ${t.customer.email} ${t.customer.phone} ${t.services}`.toLowerCase().includes(w)));
    none.hidden = shown.length > 0;
    rows.replaceChildren(
      ...shown.map((t) =>
        h('tr', {}, h('th', { scope: 'row' }, h('a', { href: `#tickets/${t.id}` }, t.id)), h('td', {}, t.customer.name, h('br'), h('small', {}, t.services)), h('td', {}, AREAS[t.business]?.name), h('td', {}, stageOf(t.business, t.stage)?.name), h('td', {}, needs(t) ? h('span', { class: 'status late' }, needs(t)) : t.appointment && isOpen(t) ? [when(t.appointment), h('br'), h('small', {}, t.appointment.state === 'confirmed' ? 'Confirmed' : 'Waiting for the customer')] : ''), h('td', {}, stamp(t.updatedAt))),
      ),
    );
  }
  draw();
  const add = h('a', { class: 'button main', href: '#tickets/new' }, 'New ticket');
  const waiting = all.filter(needs).length;
  return [
    h('div', { class: 'title' }, h('h1', {}, 'Tickets'), add),
    !email && mailOff(),
    !all.length
      ? h('p', {}, 'No tickets yet. Every enquiry from the home improvement and interior pages will appear here by itself. For a request by phone, make one yourself.')
      : [
          h('p', { class: 'owed' }, waiting ? [h('strong', {}, String(waiting)), ` ${waiting === 1 ? 'ticket needs' : 'tickets need'} you.`] : 'Nothing is waiting for you.'),
          h('div', { class: 'filters three-wide' }, field('Search', search), field('Service', side), field('Show', which)),
          h('div', { class: 'scroll' }, h('table', { class: 'list' }, h('thead', {}, h('tr', {}, ['Number', 'Customer', 'Service', 'Stage', 'Next', 'Last change'].map((x) => h('th', { scope: 'col' }, x)))), rows)),
          none,
        ],
  ].flat().filter(Boolean);
}

/* ---------- a request by phone or in person ---------- */
function manual({ state }) {
  const t = { business: sides()[0], customer: { name: '', email: '', phone: '', address: '' }, services: '', message: '', notify: true };
  const touch = () => (state.unsaved = location.hash);
  const bind = (item, key, props = {}) => h('input', { type: 'text', autocomplete: 'off', oninput: (e) => ((item[key] = e.target.value), touch()), ...props });
  const save = async (e) => {
    if (!t.customer.name.trim()) return say('Add the customer name.', true);
    if (t.customer.email && !/^\S+@\S+\.\S+$/.test(t.customer.email.trim())) return say('The customer email address is not complete.', true);
    e.target.disabled = true;
    try {
      const { ticket } = await call('', 'POST', t);
      state.unsaved = false;
      told(ticket.mail, `Made ${ticket.id}.`);
      location.hash = `#tickets/${ticket.id}`;
    } catch (error) {
      failed(error);
      e.target.disabled = false;
    }
  };
  return [
    h('p', { class: 'back' }, h('a', { href: '#tickets' }, 'All tickets')),
    h('div', { class: 'title' }, h('h1', {}, 'New ticket')),
    h(
      'div',
      { class: 'form narrow' },
      field('Service', h('select', { onchange: (e) => ((t.business = e.target.value), touch()) }, sides().map((id) => h('option', { value: id }, AREAS[id].name)))),
      field('Customer name', bind(t.customer, 'name')),
      h('div', { class: 'two' }, field('Email', bind(t.customer, 'email', { type: 'email' })), field('Phone', bind(t.customer, 'phone', { type: 'tel' }))),
      field('Address', h('textarea', { rows: 2, oninput: (e) => ((t.customer.address = e.target.value), touch()) })),
      field('What they need', bind(t, 'services', { placeholder: 'Bathroom remodel' })),
      field('Details', h('textarea', { rows: 4, oninput: (e) => ((t.message = e.target.value), touch()) }), 'The customer can read this on their progress page.'),
      h('label', { class: 'tick' }, h('input', { type: 'checkbox', checked: true, onchange: (e) => (t.notify = e.target.checked) }), 'Email the customer a confirmation'),
      h('div', { class: 'row' }, h('button', { class: 'main', type: 'button', onclick: save }, 'Make ticket')),
    ),
  ];
}
function told(mail, start) {
  if (mail === 'sent') return say(`${start} The customer was emailed.`);
  if (mail === 'failed') return say(`${start} But the email was not sent. Check the email address, or call the customer.`, true);
  if (mail === 'off') return say(`${start} No email was sent, because emails are not switched on yet.`, true);
  say(start);
}

/* ---------- one ticket ---------- */
function one(context, { ticket: t, email }) {
  const { state } = context;
  const draft = { stage: t.stage, customer: { ...t.customer }, notes: t.notes, message: '', notify: true };
  const a = { date: '', time: '', where: t.business === 'interior' ? 'online' : 'home', note: '', ...t.appointment, state: t.appointment?.state === 'confirmed' ? 'confirmed' : 'proposed' };
  const touch = () => {
    state.unsaved = location.hash;
    explain();
  };
  const hint = h('p', { class: 'small', role: 'status' });
  const button = h('button', { class: 'main', type: 'button', onclick: save }, 'Save');
  const bind = (item, key, props = {}) => h('input', { type: 'text', autocomplete: 'off', value: item[key] ?? '', oninput: (e) => ((item[key] = e.target.value), touch()), ...props });
  const news = () => {
    const old = t.appointment;
    const moved = a.date ? !old || ['date', 'time', 'where', 'note'].some((k) => a[k] !== old[k]) || (a.state === 'confirmed') !== (old.state === 'confirmed') : !!old;
    return [draft.stage !== t.stage && 'the new stage', moved && (a.date ? 'the appointment' : 'that the appointment is cancelled'), draft.message.trim() && 'your message'].filter(Boolean);
  };
  function explain() {
    const list = news();
    const mailing = list.length && draft.notify;
    button.textContent = mailing ? 'Save and email customer' : 'Save';
    hint.textContent = mailing ? `The email tells ${t.customer.name}: ${list.join(', ')}.` : list.length ? 'The customer sees this on their progress page, but gets no email.' : '';
  }
  async function save() {
    if (a.date && !a.time) return say('Add a time to the appointment.', true);
    button.disabled = true;
    try {
      const { mail, ticket } = await call(`?id=${t.id}&rev=${t.rev}`, 'PUT', { ...draft, appointment: a.date ? a : null });
      state.unsaved = false;
      told(mail, `Saved ${ticket.id}.`);
      show();
    } catch (error) {
      failed(error);
      button.disabled = false;
    }
  }
  const stages = [...STAGES[t.business], CANCELLED];
  const steps = h(
    'fieldset',
    { class: 'steps' },
    h('legend', {}, 'Stage'),
    h('div', {}, stages.map((s) => h('label', {}, h('input', { type: 'radio', name: 'stage', value: s.id, checked: s.id === t.stage, onchange: () => ((draft.stage = s.id), touch()) }), h('span', {}, s.name)))),
  );
  const dates = h('input', { type: 'date', value: a.date, oninput: (e) => ((a.date = e.target.value), suggest(), touch()) });
  // Setting a first appointment usually means the ticket has reached that stage.
  function suggest() {
    if (!a.date || draft.stage !== 'received') return;
    draft.stage = 'visit';
    steps.querySelector('[value="visit"]').checked = true;
  }
  const clock = bind(a, 'time', { type: 'time' });
  const agreed = h('select', { onchange: (e) => ((a.state = e.target.value), touch()) }, h('option', { value: 'proposed', selected: a.state === 'proposed' }, 'Ask the customer to confirm'), h('option', { value: 'confirmed', selected: a.state === 'confirmed' }, 'Already agreed'));
  const drop = async () => {
    if (!(await confirmBox(`Delete ticket ${t.id}?`, 'Delete', 'The customer’s progress link stops working. This cannot be undone. To close a request, choose Cancelled instead.'))) return;
    try {
      await call(`?id=${t.id}`, 'DELETE');
      state.unsaved = false;
      location.hash = '#tickets';
    } catch (error) {
      failed(error);
    }
  };
  const link = `${location.origin}/track/#${t.key}`;
  const bills = h('p', {}, 'Looking for invoices');
  if (can('invoices', t.business)) api().then(({ invoices }) => {
    const mine = invoices.filter((v) => v.ticket === t.id);
    bills.replaceChildren(...(mine.length ? mine.flatMap((v, n) => [n ? h('br') : '', h('a', { href: `#invoices/${v.id}` }, v.id), ` ${money(totals(v).total)}, ${v.status}`]) : ['None yet.']));
  }, () => (bills.textContent = 'The invoices could not be opened.'));
  explain();
  return [
    h('p', { class: 'back' }, h('a', { href: '#tickets' }, 'All tickets')),
    h('div', { class: 'title' }, h('h1', {}, t.id), h('p', {}, `${AREAS[t.business].name}. ${stageOf(t.business, t.stage)?.name}.`)),
    !email && mailOff(),
    t.mail === 'failed' && h('p', { class: 'warning' }, 'The last email to this customer was not sent. Check the address, or call them.'),
    t.appointment?.state === 'change' && isOpen(t) && h('p', { class: 'warning' }, h('strong', {}, 'The customer asked for another time: '), t.appointment.ask),
    h(
      'div',
      { class: 'desk ticket' },
      h(
        'div',
        { class: 'form' },
        steps,
        h('fieldset', {}, h('legend', {}, 'Appointment'), t.appointment && h('p', {}, t.appointment.state === 'confirmed' ? 'Confirmed: ' : t.appointment.state === 'change' ? 'Not agreed: ' : 'Waiting for the customer: ', when(t.appointment)), h('div', { class: 'two' }, field('Date', dates), field('Time', clock)), h('div', { class: 'two' }, field('Where', h('select', { onchange: (e) => ((a.where = e.target.value), touch()) }, Object.entries(WHERE).map(([id, name]) => h('option', { value: id, selected: id === a.where }, name)))), field('Is it agreed?', agreed)), field('Note for the customer', bind(a, 'note', { placeholder: 'Please have parking ready' })), h('button', { class: 'plain', type: 'button', onclick: () => ((a.date = a.time = ''), (dates.value = ''), clock.value = '', touch()) }, 'Clear the date to cancel the appointment')),
        field('Message to the customer', h('textarea', { rows: 4, oninput: (e) => ((draft.message = e.target.value), touch()) }), 'It is added to their progress page.'),
        h('label', { class: 'tick' }, h('input', { type: 'checkbox', checked: true, onchange: (e) => ((draft.notify = e.target.checked), explain()) }), 'Email the customer about these changes'),
        hint,
        h('div', { class: 'row' }, button),
      ),
      h(
        'div',
        { class: 'side' },
        h('section', { class: 'form' }, h('h2', {}, 'Customer'), field('Name', bind(draft.customer, 'name')), field('Phone', bind(draft.customer, 'phone', { type: 'tel' })), field('Email', bind(draft.customer, 'email', { type: 'email' })), field('Address', h('textarea', { rows: 2, value: draft.customer.address, oninput: (e) => ((draft.customer.address = e.target.value), touch()) })), h('p', { class: 'row' }, t.customer.phone && h('a', { href: `tel:${t.customer.phone.replace(/[^\d+]/g, '')}` }, 'Call'), t.customer.email && h('a', { href: `mailto:${encodeURIComponent(t.customer.email)}?subject=${encodeURIComponent(`Your request ${t.id}`)}` }, 'Write an email'), h('a', { href: link, target: '_blank', rel: 'noopener' }, 'See their progress page'), h('button', { class: 'plain', type: 'button', onclick: () => navigator.clipboard.writeText(link).then(() => say('Progress link copied.'), () => say('The link could not be copied. Open the progress page and copy its address.', true)) }, 'Copy their link'))),
        h('section', { class: 'form' }, h('h2', {}, 'What they asked for'), h('p', {}, t.services || 'No service named.'), t.message && h('p', { class: 'long' }, t.message), t.answers.map((x) => h('p', {}, h('strong', {}, x.label), h('br'), x.value))),
        can('invoices', t.business) && h('section', { class: 'form' }, h('h2', {}, 'Invoices'), bills, h('div', { class: 'row' }, h('button', { type: 'button', onclick: () => ((state.forTicket = { business: t.business, customer: { ...t.customer }, ticket: t.id, services: t.services }), (location.hash = '#invoices/new')) }, 'New invoice for this ticket'))),
        me.user.owner && h('section', { class: 'form' }, h('h2', {}, 'Vendors'), h('p', { class: 'small' }, 'Starts a job that vendors can quote for. The customer\'s name and address stay private until you choose a vendor.'), h('div', { class: 'row' }, h('button', { type: 'button', onclick: () => ((state.forJob = { ticket: t.id, title: t.services, description: t.message, address: t.customer.address, handover: [t.customer.name, t.customer.phone].filter(Boolean).join(', ') }), (location.hash = '#vendors/new')) }, 'Ask vendors for quotes'))),
        h('section', { class: 'form' }, field('Private notes', h('textarea', { rows: 4, value: t.notes, oninput: (e) => ((draft.notes = e.target.value), touch()) }), 'Only admins see these. Select Save to keep them.')),
        h('section', { class: 'form' }, h('h2', {}, 'History'), h('ul', { class: 'log' }, [...t.history].reverse().map((x) => h('li', {}, h('small', {}, `${stamp(x.at)}, ${x.by === 'customer' ? 'customer' : 'you'}`), h('p', { class: 'long' }, x.stage ? `Stage: ${stageOf(t.business, x.stage)?.name}` : x.text))))),
        h('p', {}, h('button', { class: 'plain danger', type: 'button', onclick: drop }, 'Delete ticket')),
      ),
    ),
  ].filter(Boolean);
}
