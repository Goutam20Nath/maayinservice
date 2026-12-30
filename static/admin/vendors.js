// Vendors, the jobs they quote for, and comparing the quotes. Only owners can open this.
import { confirmBox, field, h, money, say, shrink } from './dom.js';
import { failed, show } from './admin.js';
import { api, ask, mailOff, page } from './api.js';
import { KINDS, WHERE, days, facts, file, nice, quoteFacts, stamp } from '/vendors/shared.js';

const call = (body) => api('', 'POST', body, '/api/vendors');
const act = async (body, words) => {
  try {
    const answer = await call(body);
    if (words) say(typeof words === 'function' ? words(answer) : words);
    return answer;
  } catch (error) {
    failed(error);
    return null;
  }
};
const live = (d, id) => d.quotes.filter((q) => q.job === id && !q.withdrawn);
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
/** Where a job is, in words. */
const stateOf = (j, d) =>
  j.status === 'draft' ? ['Draft', ''] : j.status === 'cancelled' ? ['Cancelled', 'void'] : j.status === 'done' ? ['Finished', 'paid'] : j.status === 'chosen' ? (j.answer === 'accepted' ? ['Vendor accepted', 'paid'] : ['Waiting for the vendor', 'low']) : j.taking ? ['Open for quotes', 'sent'] : live(d, j.id).length ? ['Choose a vendor', 'late'] : ['No quotes', 'late'];

/** For the dashboard. */
export function vendorNeeds(d) {
  const waiting = d.vendors.filter((v) => v.status === 'pending').length;
  const fresh = d.quotes.filter((q) => !q.seen && !q.withdrawn && d.jobs.some((j) => j.id === q.job && j.status === 'open')).length;
  const decide = d.jobs.filter((j) => j.status === 'open' && !j.taking).length;
  return [waiting && ['#vendors/list', `${many(waiting, 'vendor')} to approve`], fresh && ['#vendors', many(fresh, 'new quote')], decide && ['#vendors', `${many(decide, 'job')} to decide on`]];
}

export function vendors(context) {
  const { id, extra } = context;
  return page('Vendors', 'Opening vendors', async () => {
    const d = await api('', 'GET', undefined, '/api/vendors');
    if (id === 'new') return editor(context, d, null);
    if (id === 'list') return people(d);
    if (/^J-/.test(id ?? '')) {
      const j = d.jobs.find((x) => x.id === id);
      if (!j) return [h('h1', {}, 'Job not found'), h('p', {}, h('a', { href: '#vendors' }, 'All jobs'))];
      return extra === 'edit' || j.status === 'draft' ? editor(context, d, j) : job(context, d, j);
    }
    if (id) {
      const v = d.vendors.find((x) => x.id === id);
      return v ? person(context, d, v) : [h('h1', {}, 'Vendor not found'), h('p', {}, h('a', { href: '#vendors/list' }, 'All vendors'))];
    }
    return jobs(d);
  });
}
const tabs = (d, on) => {
  const waiting = d.vendors.filter((v) => v.status === 'pending').length;
  return h('nav', { class: 'tabs', 'aria-label': 'Vendors' }, h('a', { href: '#vendors', 'aria-current': on === 'jobs' && 'page' }, 'Jobs and quotes'), h('a', { href: '#vendors/list', 'aria-current': on === 'list' && 'page' }, `Vendors${waiting ? ` (${waiting} to approve)` : ''}`));
};
const head = (names) => h('thead', {}, h('tr', {}, names.map((x) => h('th', { scope: 'col' }, x))));

/* ---------- all jobs ---------- */
function jobs(d) {
  d.jobs.sort((a, b) => b.id.localeCompare(a.id));
  const which = h('select', { onchange: draw }, [['now', 'Current'], ['past', 'Finished and cancelled'], ['', 'All']].map(([v, n]) => h('option', { value: v }, n)));
  const trade = h('select', { onchange: draw }, h('option', { value: '' }, 'All trades'), d.trades.map((t) => h('option', { value: t }, t)));
  const rows = h('tbody');
  const none = h('p', { hidden: true }, 'No jobs match.');
  function draw() {
    const past = (j) => j.status === 'done' || j.status === 'cancelled';
    const shown = d.jobs.filter((j) => (!which.value || past(j) === (which.value === 'past')) && (!trade.value || j.trades.includes(trade.value)));
    none.hidden = shown.length > 0;
    rows.replaceChildren(
      ...shown.map((j) => {
        const q = live(d, j.id);
        const fresh = q.filter((x) => !x.seen).length;
        const [name, look] = stateOf(j, d);
        return h('tr', {}, h('th', { scope: 'row' }, h('a', { href: `#vendors/${j.id}` }, j.id)), h('td', {}, h('strong', {}, j.title), h('br'), h('small', {}, j.trades.join(', '))), h('td', {}, String(q.length), fresh > 0 && j.status === 'open' && [' ', h('span', { class: 'status low' }, `${fresh} new`)]), h('td', { class: 'sum' }, j.won ? money(j.won.total) : q.length ? `from ${money(Math.min(...q.map((x) => x.total)))}` : ''), h('td', {}, nice(j.deadline, false)), h('td', {}, h('span', { class: `status ${look}` }, name)));
      }),
    );
  }
  draw();
  const approved = d.vendors.filter((v) => v.status === 'approved').length;
  return [
    h('div', { class: 'title' }, h('h1', {}, 'Vendors'), h('a', { class: 'button main', href: '#vendors/new' }, 'New job')),
    tabs(d, 'jobs'),
    !d.email && mailOff('vendors get no email about new jobs. They see them when they sign in.'),
    !d.jobs.length
      ? h('p', {}, approved ? 'No jobs yet. Describe the work once, and every vendor of that trade can send you a quote.' : ['No vendors are approved yet. Send them to ', h('a', { href: '/vendors/', target: '_blank', rel: 'noopener' }, `${location.host}/vendors/`), ' to register. You can prepare jobs in the meantime.'])
      : [h('div', { class: 'filters two-same' }, field('Show', which), field('Trade', trade)), h('div', { class: 'scroll' }, h('table', { class: 'list' }, head(['Number', 'Job', 'Quotes', 'Price', 'Quotes until', 'Status']), rows)), none],
  ].flat();
}

/* ---------- writing a job ---------- */
const ASK = {
  Painting: ['Ceilings too?', 'Number of coats', 'Ceiling height', 'Condition of the walls', 'Trim and doors', 'Colors'],
  'Drywall and plaster': ['New drywall or repair', 'Ceiling height', 'Finish level'],
  'Carpentry and framing': ['What to build', 'Wood or material'],
  'Kitchen and bathroom': ['Which room', 'Remove the old one?', 'Moving pipes or walls?', 'Cabinets and counters', 'Fixtures'],
  'Flooring and tile': ['Kind of floor', 'Remove the old floor?', 'Stairs?', 'Subfloor condition'],
  Plumbing: ['What needs doing', 'Pipe material', 'Is the water off?'],
  Electrical: ['What needs doing', 'Panel size', 'Number of outlets or lights'],
  'Heating and cooling': ['Kind of system', 'Age of the system', 'Ductwork?'],
  'Roofing and gutters': ['Kind of roof', 'Remove the old roof?', 'Roof pitch', 'Number of layers'],
  'Siding, windows and doors': ['Number of windows', 'Number of doors', 'Siding material'],
  'Masonry and concrete': ['What to build or repair', 'Thickness', 'Access for a truck?'],
  'Insulation and waterproofing': ['Where', 'Kind of insulation', 'Signs of water?'],
  'Landscaping, patio and pool': ['Yard size', 'What to build', 'Access for machines?'],
  'Cleaning and junk removal': ['What to clean or remove', 'How much', 'Elevator or stairs?'],
  'Building materials': ['Items and quantities', 'Delivery needed?', 'Brand or quality'],
  'Fixtures, furniture and finishes': ['Items and quantities', 'Delivery needed?', 'Style or color'],
};
function editor({ state }, d, old) {
  const from = old ? null : state.forJob;
  state.forJob = null;
  const j = { title: '', trades: [], audience: 'trade', picked: [], property: '', where: '', rooms: '', size: '', floors: '', area: '', description: '', details: [], materials: 'either', start: '', finish: '', deadline: '', visit: '', photos: [], address: '', handover: '', notes: '', ticket: '', ...from, ...structuredClone(old ?? {}) };
  const draft = !old || old.status === 'draft';
  const fixed = old && !['draft', 'open'].includes(old.status);
  let notify = true;
  const touch = () => (state.unsaved = location.hash);
  const bind = (key, props) => h('input', { type: 'text', value: j[key], autocomplete: 'off', oninput: (e) => ((j[key] = e.target.value), touch()), ...props });
  const long = (key, rows, props) => h('textarea', { rows, value: j[key], oninput: (e) => ((j[key] = e.target.value), touch()), ...props });
  const pick = (key, options) => h('select', { onchange: (e) => ((j[key] = e.target.value), touch(), reach()) }, options.map(([v, n]) => h('option', { value: v, selected: j[key] === v }, n)));

  /* extra details that belong to the trade */
  const details = h('div', { class: 'pairs' });
  const drawDetails = () =>
    details.replaceChildren(
      ...j.details.map((x) => h('div', { class: 'pair-line' }, h('input', { type: 'text', value: x.label, placeholder: 'Detail', 'aria-label': 'Detail', maxlength: 80, oninput: (e) => ((x.label = e.target.value), touch()) }), h('input', { type: 'text', value: x.value, placeholder: 'Answer', 'aria-label': `Answer for ${x.label || 'this detail'}`, maxlength: 500, oninput: (e) => ((x.value = e.target.value), touch()) }), h('button', { class: 'plain danger', type: 'button', 'aria-label': `Remove ${x.label || 'detail'}`, onclick: () => (j.details.splice(j.details.indexOf(x), 1), drawDetails(), touch()) }, 'Remove'))),
      h('div', {}, h('button', { type: 'button', onclick: () => (j.details.push({ label: '', value: '' }), drawDetails(), details.querySelector('.pair-line:nth-last-child(2) input').focus()) }, 'Add a detail')),
    );
  const suggest = (t, on) => {
    for (const label of ASK[t] ?? []) {
      const at = j.details.findIndex((x) => x.label === label);
      if (on && at < 0) j.details.push({ label, value: '' });
      if (!on && at >= 0 && !j.details[at].value) j.details.splice(at, 1);
    }
    drawDetails();
  };
  if (draft) for (const t of j.trades) suggest(t, true);

  /* who gets it */
  const approved = d.vendors.filter((v) => v.status === 'approved').sort((a, b) => a.company.localeCompare(b.company));
  const reached = h('p', { class: 'small', role: 'status' });
  const picker = h('fieldset', {}, h('legend', {}, 'Which vendors?'), approved.length ? h('div', { class: 'ticks' }, approved.map((v) => h('label', { class: 'tick' }, h('input', { type: 'checkbox', checked: j.picked.includes(v.id), onchange: (e) => ((j.picked = e.target.checked ? [...j.picked, v.id] : j.picked.filter((x) => x !== v.id)), touch(), reach()) }), h('span', {}, v.company, h('small', {}, v.trades.join(', ')))))) : h('p', {}, 'No vendors are approved yet.'));
  const reach = () => {
    const n = approved.filter((v) => (j.audience === 'all' ? true : j.audience === 'picked' ? j.picked.includes(v.id) : v.trades.some((t) => j.trades.includes(t)))).length;
    picker.hidden = j.audience !== 'picked';
    reached.textContent = `${many(n, 'approved vendor')} will see this job.${n ? '' : ' Vendors you approve later see it too, while it is open.'}`;
  };

  /* photos */
  const shots = h('div', { class: 'shots' });
  const drawShots = () => shots.replaceChildren(...j.photos.map((p) => h('figure', {}, h('img', { src: file(p), alt: '' }), h('button', { class: 'plain danger', type: 'button', onclick: () => ((j.photos = j.photos.filter((x) => x !== p)), drawShots(), touch()) }, 'Remove'))));
  const adder = h('input', { type: 'file', accept: 'image/*', multiple: true, onchange: async () => {
    adder.disabled = true;
    for (const f of [...adder.files].slice(0, 12 - j.photos.length)) {
      const blob = await shrink(f);
      if (!blob) {
        say(`${f.name} could not be opened. Use a JPG, PNG or WebP picture.`, true);
        continue;
      }
      try {
        j.photos.push((await ask(`/api/vendor-file?for=job&name=${encodeURIComponent(f.name.replace(/\.\w+$/, '.jpg'))}`, { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: blob })).id);
        touch();
        drawShots();
      } catch (error) {
        failed(error);
      }
    }
    adder.value = '';
    adder.disabled = false;
  } });

  const save = async (e, out) => {
    const row = e.target.parentNode;
    row.inert = true;
    const answer = await act({ action: 'save', id: old?.id, rev: old?.rev, job: j, notify });
    if (!answer) return (row.inert = false);
    state.unsaved = false;
    if (!out) {
      say(draft ? 'Saved as a draft. Vendors cannot see it yet.' : answer.mail === 'sent' ? 'Saved. The vendors were emailed.' : 'Saved.');
      const next = draft ? `#vendors/${answer.job.id}` : `#vendors/${old.id}`;
      return location.hash === next ? show() : (location.hash = next);
    }
    // Later errors leave the draft in place, so nothing typed is lost.
    const opened = await act({ action: 'open', id: answer.job.id, rev: answer.job.rev }, (a) => `${answer.job.id} is out. ${many(a.sent, 'vendor')} can see it${a.mail === 'sent' ? ' and got an email' : ''}.`);
    if (!opened) history.replaceState(null, '', `#vendors/${answer.job.id}`);
    else location.hash = `#vendors/${answer.job.id}`;
    if (!opened || location.hash === `#vendors/${old?.id}`) show();
  };
  const drop = async () => {
    if (!(await confirmBox('Delete this draft?', 'Delete'))) return;
    if (await act({ action: 'delete', id: old.id })) {
      state.unsaved = false;
      location.hash = '#vendors';
    }
  };
  drawDetails();
  drawShots();
  reach();
  const secret = h('fieldset', {}, h('legend', {}, 'Only for the vendor you choose'), h('p', { class: 'small' }, 'Nobody else sees this. The chosen vendor sees it as soon as you choose them.'), field('Full address', long('address', 2)), field('Contact on site, keys, parking', long('handover', 2)));
  const own = field('Private notes', long('notes', 2), 'Your budget or anything else. Only owners see this.');
  return [
    h('p', { class: 'back' }, h('a', { href: old && !draft ? `#vendors/${old.id}` : '#vendors' }, old && !draft ? 'Back to the job' : 'All jobs')),
    h('div', { class: 'title' }, h('h1', {}, old ? (draft ? `Draft ${old.id}` : `Change ${old.id}`) : 'New job'), j.ticket && h('p', {}, 'For ', h('a', { href: `#tickets/${j.ticket}` }, `ticket ${j.ticket}`))),
    h(
      'div',
      { class: 'form narrow' },
      !fixed && [
        field('Title', bind('title', { maxlength: 140, placeholder: 'Paint a three-bedroom house' })),
        h('fieldset', {}, h('legend', {}, 'Trades'), h('div', { class: 'ticks' }, d.trades.map((t) => h('label', { class: 'tick' }, h('input', { type: 'checkbox', checked: j.trades.includes(t), onchange: (e) => ((j.trades = e.target.checked ? [...j.trades, t] : j.trades.filter((x) => x !== t)), suggest(t, e.target.checked), reach(), touch()) }), t)))),
        field('Describe the work', long('description', 6, { maxlength: 5000 }), 'Vendors see this. Leave out the customer\'s name and address.'),
        h('div', { class: 'two' }, field('Property', bind('property', { placeholder: 'House, apartment, office' })), field('Inside or outside?', pick('where', [['', 'Not given'], ...Object.entries(WHERE)]))),
        h('div', { class: 'three' }, field('Rooms', bind('rooms', { placeholder: '3 bedrooms, hallway' })), field('Size', bind('size', { placeholder: '1,800 sq ft' })), field('Floors', bind('floors'))),
        field('Town or ZIP code', bind('area', { maxlength: 120, placeholder: 'Norristown, 19401' }), 'Vendors see this instead of the full address.'),
        h('fieldset', {}, h('legend', {}, 'More details'), h('p', { class: 'small' }, 'These fit the trades you chose. Vendors only see the ones you fill in.'), details),
        h('fieldset', {}, h('legend', {}, 'Photos'), shots, field('Add photos', adder, 'Up to 12.')),
        h('fieldset', {}, h('legend', {}, 'Terms'), field('Who supplies the materials?', pick('materials', [['either', 'Vendor may include them or not'], ['vendor', 'The vendor'], ['us', 'We do']])), h('div', { class: 'three' }, field('Last day for quotes', bind('deadline', { type: 'date', min: d.today })), field('Preferred start', bind('start', { type: 'date' })), field('Finished by', bind('finish', { type: 'date' }))), field('Can vendors see the place first?', bind('visit', { maxlength: 500, placeholder: 'Yes, call us to arrange a time' }))),
        h('fieldset', {}, h('legend', {}, 'Who gets this job?'), pick('audience', [['trade', 'Vendors of these trades'], ['all', 'All approved vendors'], ['picked', 'Only vendors I pick']]), picker, reached),
      ],
      secret,
      own,
      old?.status === 'open' && h('label', { class: 'tick' }, h('input', { type: 'checkbox', checked: true, onchange: (e) => (notify = e.target.checked) }), 'Email the vendors if the details changed'),
      h('div', { class: 'row' }, draft ? [h('button', { class: 'main', type: 'button', onclick: (e) => save(e, true) }, 'Send to vendors'), h('button', { type: 'button', onclick: (e) => save(e) }, 'Save draft'), old && h('button', { class: 'plain danger', type: 'button', onclick: drop }, 'Delete draft')] : h('button', { class: 'main', type: 'button', onclick: (e) => save(e) }, 'Save')),
    ),
  ];
}

/* ---------- one job and its quotes ---------- */
function job({ state }, d, j) {
  const [name, look] = stateOf(j, d);
  const who = (id) => d.vendors.find((v) => v.id === id);
  const quotes = live(d, j.id);
  const titleOf = (q) => who(q.vendor)?.company ?? q.company ?? 'Removed vendor';
  const go = async (body, words) => {
    if (await act({ id: j.id, rev: j.rev, ...body }, words)) state.unsaved = false;
    show();
  };
  const sure = async (question, action, detail, body, words) => (await confirmBox(question, action, detail)) && go(body, words);
  const lowest = Math.min(...quotes.map((q) => q.total));
  const fastest = Math.min(...quotes.map((q) => q.days));
  const chosen = j.chosen && who(j.chosen);
  const readyBy = (q) => {
    // Working days, Monday to Friday.
    const at = new Date(`${q.start}T12:00:00`);
    let left = q.days;
    for (let n = 0; n < 6000; n++) {
      if (at.getDay() % 6) left--;
      if (left <= 0) break;
      at.setDate(at.getDate() + 1);
    }
    return at.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };
  const sort = h('select', { onchange: draw }, [['total', 'Lowest price'], ['days', 'Fewest days'], ['start', 'Earliest start'], ['at', 'Newest']].map(([v, n]) => h('option', { value: v }, n)));
  const cards = h('ul', { class: 'quotes' });
  function draw() {
    const s = sort.value;
    const by = [...quotes].sort((a, b) => (s === 'total' || s === 'days' ? a[s] - b[s] : s === 'start' ? a.start.localeCompare(b.start) : b.updatedAt.localeCompare(a.updatedAt)));
    by.sort((a, b) => (b.vendor === j.chosen) - (a.vendor === j.chosen));
    cards.replaceChildren(...by.map(one));
  }
  function one(q) {
    const v = who(q.vendor);
    let notes = q.ourNote ?? '';
    const lapsed = v?.insured === 'yes' && v.insuredUntil && v.insuredUntil < d.today;
    const tags = [quotes.length > 1 && q.total === lowest && (q.includes !== 'all' && quotes.some((x) => x.includes === 'all') ? 'Lowest, not all materials' : 'Lowest price'), quotes.length > 1 && q.days === fastest && 'Fewest days', !q.seen && 'New'].filter(Boolean);
    const warn = [j.changedAt && q.updatedAt < j.changedAt && 'Sent before you last changed the details', j.refused?.includes(q.vendor) && 'Declined when you chose them', q.validUntil && q.validUntil < d.today && 'Price is no longer valid', lapsed && 'Insurance has run out', v && v.status !== 'approved' && 'No longer approved', !v && 'Removed from your vendors'].filter(Boolean);
    const choose = () => sure(`Choose ${titleOf(q)}?`, 'Choose', `For ${money(q.total)}, in ${days(q.days)}.${j.taking ? ` Quotes are still open until ${nice(j.deadline)}. Choosing now closes them.` : ''} They see the full address and are asked to accept.`, { action: 'choose', vendor: q.vendor, quote: q.updatedAt }, (a) => (a.mail === 'sent' ? `${titleOf(q)} was emailed and can now accept.` : `${titleOf(q)} is chosen. No email was sent, so call them. They can accept in the vendor area.`));
    return h(
      'li',
      { class: `form quote${q.vendor === j.chosen ? ' picked' : ''}` },
      h('div', { class: 'title' }, h('div', {}, h('h3', {}, v ? h('a', { href: `#vendors/${v.id}` }, titleOf(q)) : titleOf(q)), h('p', { class: 'small' }, v ? [v.kinds.map((k) => KINDS[k]).join(', '), v.years ? `${many(v.years, 'year')} in business` : ''].filter(Boolean).join('. ') : '')), h('p', {}, tags.map((t) => [h('span', { class: `status ${t === 'New' ? 'low' : 'paid'}` }, t), ' ']))),
      h('dl', { class: 'key' }, [['Price', money(q.total)], ['Time', days(q.days)], ['Can start', nice(q.start, false)], ['Ready about', readyBy(q)], ['Materials', { all: 'All included', some: 'Some included', none: 'Not included' }[q.includes]], ['Insurance', v ? (v.insured === 'yes' ? (lapsed ? 'Run out' : v.certificate ? 'Yes, certificate added' : 'Yes, no certificate') : 'No') : '']].filter(([, x]) => x).map(([k, x]) => h('div', {}, h('dt', {}, k), h('dd', {}, x)))),
      warn.length > 0 && h('p', { class: 'warning' }, `${warn.join('. ')}.`),
      h('details', {}, h('summary', {}, 'Full quote'), quoteFacts(q), q.history?.length > 0 && h('p', { class: 'small' }, `Earlier versions: ${q.history.map((x) => `${money(x.total)} and ${days(x.days)} (${stamp(x.at)})`).join('; ')}`)),
      field('Your private note', h('textarea', { rows: 2, value: notes, onchange: async (e) => ((notes = e.target.value), await act({ action: 'quote-note', id: j.id, vendor: q.vendor, notes }, 'Note saved.')) })),
      h('div', { class: 'row' }, j.status === 'open' && v?.status === 'approved' && h('button', { class: 'main', type: 'button', onclick: choose }, 'Choose this vendor'), v?.phone && h('a', { class: 'button', href: `tel:${v.phone.replace(/[^\d+]/g, '')}` }, 'Call')),
      h('p', { class: 'small' }, `Sent ${stamp(q.updatedAt)}`),
    );
  }
  draw();
  if (quotes.some((q) => !q.seen)) call({ action: 'seen', id: j.id }).catch(() => {});
  return [
    h('p', { class: 'back' }, h('a', { href: '#vendors' }, 'All jobs')),
    h('div', { class: 'title' }, h('h1', {}, j.title), h('p', {}, h('span', { class: `status ${look}` }, name))),
    h('p', { class: 'owed' }, `${j.id}. ${j.trades.join(', ')}. `, j.status === 'open' && (j.taking ? `Quotes until ${nice(j.deadline)}.` : 'Quotes are closed.'), j.ticket && [' For ', h('a', { href: `#tickets/${j.ticket}` }, `ticket ${j.ticket}`), '.']),
    !d.email && mailOff('vendors are not notified. Call them, or ask them to sign in.'),
    j.status === 'chosen' && h('section', { class: 'form invited' }, h('h2', {}, j.answer === 'accepted' ? `${titleOf(j.won)} accepted this job` : `Waiting for ${titleOf(j.won)} to accept`), h('p', {}, `Agreed: ${money(j.won.total)}, ${days(j.won.days)}, starting ${nice(j.won.start)}.`, chosen?.phone && ` ${chosen.name}, ${chosen.phone}.`), h('div', { class: 'row' }, j.answer === 'waiting' ? h('button', { type: 'button', onclick: () => go({ action: 'accepted' }, 'Marked as accepted.') }, 'They accepted by phone') : h('button', { class: 'main', type: 'button', onclick: () => go({ action: 'done' }, 'This job is finished.') }, 'Mark as finished'), h('button', { type: 'button', onclick: () => sure('Choose another vendor?', 'Take back', `${titleOf(j.won)} no longer sees the address. Tell them yourself.`, { action: 'unchoose' }, 'You can choose again.') }, 'Choose someone else'))),
    j.status === 'open' && j.refused?.length > 0 && h('p', { class: 'warning' }, `${j.refused.map((id) => who(id)?.company ?? 'A vendor').join(' and ')} declined this job. Choose another quote.`),
    h('div', { class: 'title' }, h('h2', {}, quotes.length ? many(quotes.length, 'quote') : 'No quotes yet'), quotes.length > 1 && h('label', { class: 'sorter' }, 'Sort by ', sort)),
    quotes.length ? cards : h('p', {}, j.taking ? 'Quotes appear here as they arrive. Only owners can see them.' : j.status === 'open' ? 'Give vendors more time: select Change job and choose a later last day.' : 'Nobody sent a quote.'),
    h(
      'div',
      { class: 'desk after' },
      h('section', { class: 'form' }, h('h2', {}, 'What vendors see'), facts(j, true)),
      h('div', { class: 'side' }, h('section', { class: 'form' }, h('h2', {}, 'Kept private'), h('p', { class: 'long' }, h('strong', {}, 'Address, for the chosen vendor'), h('br'), j.address || 'Not given yet'), j.handover && h('p', { class: 'long' }, h('strong', {}, 'Contact, keys, parking'), h('br'), j.handover), j.notes && h('p', { class: 'long' }, h('strong', {}, 'Your notes'), h('br'), j.notes)), j.status !== 'done' && h('section', { class: 'form' }, h('div', { class: 'row' }, ['open', 'chosen'].includes(j.status) && h('a', { class: 'button', href: `#vendors/${j.id}/edit` }, 'Change job'), j.taking && h('button', { type: 'button', onclick: () => sure('Close this job for quotes?', 'Close', 'Vendors can no longer send or change a quote. You can open it again with a later last day.', { action: 'close' }, 'Quotes are closed.') }, 'Close for quotes'), ['open', 'chosen'].includes(j.status) && h('button', { class: 'plain danger', type: 'button', onclick: () => sure('Cancel this job?', 'Cancel job', 'Every vendor who sent a quote is told.', { action: 'cancel' }, 'The job is cancelled.') }, 'Cancel job'), j.status === 'cancelled' && h('button', { class: 'plain danger', type: 'button', onclick: async () => (await confirmBox('Delete this job and its quotes?', 'Delete', 'This cannot be undone.')) && (await act({ action: 'delete', id: j.id })) && (location.hash = '#vendors') }, 'Delete job')))),
    ),
  ];
}

/* ---------- the vendors ---------- */
const VENDOR = { pending: ['To approve', 'low'], approved: ['Approved', 'paid'], blocked: ['Not approved', ''] };
function people(d) {
  const order = ['pending', 'approved', 'blocked'];
  d.vendors.sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status) || a.company.localeCompare(b.company));
  const search = h('input', { type: 'search', oninput: draw });
  const trade = h('select', { onchange: draw }, h('option', { value: '' }, 'All trades'), d.trades.map((t) => h('option', { value: t }, t)));
  const kind = h('select', { onchange: draw }, h('option', { value: '' }, 'All kinds'), Object.entries(KINDS).map(([id, n]) => h('option', { value: id }, n)));
  const rows = h('tbody');
  const none = h('p', { hidden: true }, 'No vendors match.');
  function draw() {
    const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
    const shown = d.vendors.filter((v) => (!trade.value || v.trades.includes(trade.value)) && (!kind.value || v.kinds.includes(kind.value)) && words.every((w) => `${v.company} ${v.name} ${v.email} ${v.area}`.toLowerCase().includes(w)));
    none.hidden = shown.length > 0;
    rows.replaceChildren(...shown.map((v) => h('tr', {}, h('th', { scope: 'row' }, h('a', { href: `#vendors/${v.id}` }, v.company), h('br'), h('small', {}, v.name)), h('td', {}, v.kinds.map((k) => KINDS[k]).join(', '), h('br'), h('small', {}, v.trades.join(', '))), h('td', {}, v.insured === 'yes' ? (v.insuredUntil && v.insuredUntil < d.today ? 'Run out' : 'Yes') : 'No'), h('td', {}, String(d.jobs.filter((j) => j.chosen === v.id && ['chosen', 'done'].includes(j.status)).length)), h('td', {}, h('span', { class: `status ${VENDOR[v.status][1]}` }, VENDOR[v.status][0])))));
  }
  draw();
  const url = `${location.origin}/vendors/`;
  return [
    h('div', { class: 'title' }, h('h1', {}, 'Vendors'), h('button', { type: 'button', onclick: () => navigator.clipboard.writeText(url).then(() => say('Registration link copied.'), () => say(url)) }, 'Copy registration link')),
    tabs(d, 'list'),
    !d.vendors.length ? h('p', {}, 'No vendors have registered yet. Send them to ', h('a', { href: '/vendors/', target: '_blank', rel: 'noopener' }, `${location.host}/vendors/`), '.') : [h('div', { class: 'filters three-same' }, field('Search', search), field('Trade', trade), field('Kind', kind)), h('div', { class: 'scroll' }, h('table', { class: 'list' }, head(['Company', 'What they do', 'Insured', 'Jobs won', 'Status']), rows)), none],
  ].flat();
}
let fresh = null; // a sign-in link that was just made, shown once
function person({ state }, d, v) {
  let notes = v.notes;
  const link = async (action, words) => {
    const answer = await act({ action, id: v.id }, words);
    if (!answer) return;
    if (answer.link) fresh = { id: v.id, ...answer };
    state.unsaved = false;
    show();
  };
  const made = fresh?.id === v.id && fresh;
  fresh = null;
  const theirs = d.quotes.filter((q) => q.vendor === v.id && !q.withdrawn).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const url = made && `${location.origin}/vendors/area/#welcome=${made.link}`;
  const box = made && h('input', { type: 'text', readonly: true, value: url, 'aria-label': 'Sign-in link', onfocus: (e) => e.target.select() });
  const site = v.website && h('a', { href: v.website, target: '_blank', rel: 'noopener nofollow' }, v.website.replace(/^https?:\/\//, ''));
  const rows = [['Contact', v.name], ['Phone', h('a', { href: `tel:${v.phone.replace(/[^\d+]/g, '')}` }, v.phone)], ['Email', h('a', { href: `mailto:${encodeURIComponent(v.email)}` }, v.email)], ['Kind', v.kinds.map((k) => KINDS[k]).join(', ')], ['Trades', v.trades.join(', ')], ['Works in', v.area], ['Years in business', v.years || ''], ['Registration or license', v.registration || 'Not given'], ['Liability insurance', v.insured === 'yes' ? `Yes${v.insuredUntil ? `, until ${nice(v.insuredUntil)}` : ''}` : 'No'], ['Certificate', v.certificate ? h('a', { href: file(v.certificate.id) }, v.certificate.name) : 'Not added'], ['Website', site], ['About', v.about], ['Registered', stamp(v.createdAt)], ['Last signed in', v.lastSeen ? stamp(v.lastSeen) : 'Never']].filter(([, x]) => x);
  return [
    h('p', { class: 'back' }, h('a', { href: '#vendors/list' }, 'All vendors')),
    h('div', { class: 'title' }, h('h1', {}, v.company), h('p', {}, h('span', { class: `status ${VENDOR[v.status][1]}` }, VENDOR[v.status][0]))),
    made && h('div', { class: 'form narrow invited' }, h('h2', {}, made.mail === 'sent' ? `We emailed ${v.name} a link to choose a password` : `Send this link to ${v.name}`), h('p', {}, `${made.mail === 'sent' ? 'You can also send it yourself.' : made.mail === 'failed' ? 'The email could not be sent.' : 'Emails are not switched on yet, so send it yourself.'} It works once and for 7 days, and is only shown now.`), box, h('div', { class: 'row' }, h('button', { type: 'button', onclick: () => navigator.clipboard.writeText(url).then(() => say('Link copied.'), () => (box.focus(), say('Copy the marked link.'))) }, 'Copy link'))),
    h(
      'div',
      { class: 'desk' },
      h('section', { class: 'form' }, v.status === 'pending' && h('p', { class: 'warning' }, 'Check their registration, insurance and references before you approve them. What you see here is what they wrote themselves.'), h('dl', { class: 'facts-list' }, rows.map(([k, x]) => h('div', {}, h('dt', {}, k), h('dd', { class: 'long' }, x)))), h('div', { class: 'row' }, v.status !== 'approved' && h('button', { class: 'main', type: 'button', onclick: () => link('approve', `${v.company} is approved.`) }, 'Approve'), v.status === 'approved' && h('button', { type: 'button', onclick: () => link('link') }, v.ready ? 'Make a new password link' : 'Make a new sign-in link'), v.status !== 'blocked' && h('button', { class: v.status === 'pending' ? '' : 'plain danger', type: 'button', onclick: async () => (await confirmBox(v.status === 'pending' ? `Turn down ${v.company}?` : `Block ${v.company}?`, v.status === 'pending' ? 'Turn down' : 'Block', v.status === 'pending' ? 'They cannot sign in. They are not told, so contact them if you like.' : 'They are signed out at once and get no more jobs.')) && link('block', 'Saved.') }, v.status === 'pending' ? 'Turn down' : 'Block'), h('button', { class: 'plain danger', type: 'button', onclick: async () => (await confirmBox(`Delete ${v.company}?`, 'Delete', 'Their details are removed. This cannot be undone.')) && (await act({ action: 'vendor-delete', id: v.id }, 'Deleted.')) && (location.hash = '#vendors/list') }, 'Delete'))),
      h('div', { class: 'side' }, h('section', { class: 'form' }, field('Private notes', h('textarea', { rows: 5, value: notes, oninput: (e) => ((notes = e.target.value), (state.unsaved = location.hash)) }), 'References, quality of work, anything to remember.'), h('div', { class: 'row' }, h('button', { type: 'button', onclick: async () => (await act({ action: 'vendor-notes', id: v.id, notes }, 'Notes saved.')) && (state.unsaved = false) }, 'Save notes'))), h('section', { class: 'form' }, h('h2', {}, 'Their quotes'), theirs.length ? h('ul', { class: 'lows' }, theirs.map((q) => {
        const j = d.jobs.find((x) => x.id === q.job);
        return h('li', {}, h('a', { href: `#vendors/${q.job}` }, j?.title ?? q.job), h('span', {}, `${money(q.total)}${j?.chosen === v.id ? ', chosen' : ''}`));
      })) : h('p', {}, 'None yet.'))),
    ),
  ];
}
