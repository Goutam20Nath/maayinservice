// The vendor area: open jobs, sending a quote, and the vendor's own details.
import { confirmBox, field, h, money, readMoney, say } from '/admin/dom.js';
import { Problem, api, ask } from '/admin/ask.js';
import { link, password, screen } from '/admin/sign-in.js';
import { INCLUDES, KINDS, days, facts, nice, quoteFacts, stamp } from './shared.js';

const app = document.querySelector('#app');
const account = (body) => api('', 'POST', body, '/api/vendor');
const send = (body) => api('', 'POST', body, '/api/vendor-jobs');
const STATE = { open: ['Open for quotes', 'sent'], closed: ['Being reviewed', ''], chosen: ['You were chosen', 'low'], accepted: ['Your job', 'paid'], done: ['Finished', 'paid'], lost: ['Another vendor was chosen', ''], cancelled: ['Cancelled', ''] };
let me = null;
let trades = [];
let mailing = false;
let unsaved = '';
const failed = (error) => {
  if (!(error instanceof Problem)) console.error(error);
  if (me) say(error instanceof Problem ? error.message : 'Something went wrong. Reload the page and try again.', true);
};

/* ---------- pages ---------- */
async function show() {
  if (!me) return;
  const [page] = location.hash.slice(1).split('/');
  const nav = (href, label, on) => h('a', { href, 'aria-current': on && 'page' }, label);
  const main = h('main', { class: 'wrap' }, h('p', { role: 'status' }, 'Opening'));
  app.replaceChildren(h('header', { class: 'top' }, h('a', { class: 'logo', href: '#' }, h('img', { src: '/uploads/maayin-logo.svg', alt: '' }), 'Vendor area'), h('nav', { 'aria-label': 'Vendor area' }, nav('#', 'Jobs', page !== 'details'), nav('#details', 'Your details', page === 'details')), h('p', {}, h('span', {}, me.company), h('button', { class: 'plain', type: 'button', onclick: leave }, 'Sign out'))), main);
  scrollTo(0, 0);
  if (page === 'details') return main.replaceChildren(...details());
  try {
    const { jobs } = await api('', 'GET', undefined, '/api/vendor-jobs');
    if (!main.isConnected) return;
    const j = jobs.find((x) => x.id === page);
    main.replaceChildren(...(j ? job(j) : list(jobs, page)).filter(Boolean));
  } catch (error) {
    if (!me) return;
    main.replaceChildren(h('h1', {}, 'Jobs'), h('p', { class: 'error' }, error instanceof Problem ? error.message : 'The jobs could not be opened.'), h('div', { class: 'row' }, h('button', { type: 'button', onclick: show }, 'Try again')));
    if (!(error instanceof Problem)) console.error(error);
  }
}
function list(jobs, wanted) {
  jobs.sort((a, b) => b.openedAt.localeCompare(a.openedAt));
  const card = (j) => h('li', { class: 'form job-card' }, h('div', { class: 'title' }, h('h3', {}, h('a', { href: `#${j.id}` }, j.title)), h('span', { class: `status ${STATE[j.state][1]}` }, STATE[j.state][0])), h('p', { class: 'small' }, [j.trades.join(', '), j.area].filter(Boolean).join('. ')), h('p', {}, j.state === 'open' && `Quotes until ${nice(j.deadline)}. `, j.quote ? h('strong', {}, `Your quote: ${money(j.quote.total)}, ${days(j.quote.days)}.`) : j.state === 'open' && h('strong', {}, 'You have not sent a quote yet.')), j.changed && h('p', { class: 'warning' }, 'The details changed after you sent your quote.'));
  const group = (title, some, none) => (some.length || none) && h('section', { class: 'group' }, h('h2', {}, title), some.length ? h('ul', { class: 'job-cards' }, some.map(card)) : h('p', {}, none));
  const won = jobs.filter((j) => j.state === 'chosen' || j.state === 'accepted');
  return [
    h('div', { class: 'title' }, h('h1', {}, 'Jobs')),
    /^J-/.test(wanted) && h('p', { class: 'warning' }, 'That job is not available any more.'),
    group('You were chosen', won),
    group('Open for quotes', jobs.filter((j) => j.state === 'open'), `No open jobs for your trades right now.${mailing ? ' We email you when there is one.' : ' Look here again soon.'}`),
    group('Waiting for our decision', jobs.filter((j) => j.state === 'closed')),
    group('Earlier', jobs.filter((j) => ['done', 'lost', 'cancelled'].includes(j.state))),
  ];
}
function job(j) {
  const q = j.quote;
  const answer = async (action) => {
    const yes = action === 'accept';
    if (!(await confirmBox(yes ? `Accept ${j.title}?` : 'Decline this job?', yes ? 'Accept job' : 'Decline job', yes ? `For ${money(q.total)}, in ${days(q.days)}, as in your quote.` : 'We will choose another vendor.'))) return;
    try {
      await send({ action, job: j.id });
      say(yes ? 'You accepted the job. We will contact you.' : 'You declined the job.');
      show();
    } catch (error) {
      failed(error);
      show();
    }
  };
  return [
    h('p', { class: 'back' }, h('a', { href: '#' }, 'All jobs')),
    h('div', { class: 'title' }, h('h1', {}, j.title), h('span', { class: `status ${STATE[j.state][1]}` }, STATE[j.state][0])),
    h('p', { class: 'owed' }, `${j.id}. ${j.trades.join(', ')}.`, j.state === 'open' && ` Send your quote by ${nice(j.deadline)}.`),
    j.state === 'chosen' && h('section', { class: 'form invited' }, h('h2', {}, 'We would like you to do this job'), h('p', {}, `Your quote was ${money(q.total)} for ${days(q.days)}. Do you accept?`), h('div', { class: 'row' }, h('button', { class: 'main', type: 'button', onclick: () => answer('accept') }, 'Accept job'), h('button', { type: 'button', onclick: () => answer('decline') }, 'Decline'))),
    (j.address || j.handover) && h('section', { class: 'form invited' }, h('h2', {}, 'For you only'), j.address && h('p', { class: 'long' }, h('strong', {}, 'Address'), h('br'), j.address), j.handover && h('p', { class: 'long' }, j.handover)),
    h('div', { class: 'desk' }, h('section', { class: 'form' }, h('h2', {}, 'The work'), facts(j)), j.state === 'open' ? quoteForm(j) : q ? h('section', { class: 'form' }, h('h2', {}, 'Your quote'), h('p', { class: 'total' }, money(q.total)), quoteFacts(q)) : ''),
  ];
}

/* ---------- the quote ---------- */
function quoteForm(j) {
  const old = j.quote;
  const q = { labor: 0, materials: 0, includes: j.materials === 'us' ? 'none' : j.materials === 'vendor' ? 'all' : '', days: '', start: '', crew: '', included: '', excluded: '', warranty: '', validUntil: '', note: '', file: '', fileName: '', ...old };
  const touch = () => {
    unsaved = location.hash;
    total.textContent = money(q.labor + (q.includes === 'none' ? 0 : q.materials));
    goods.hidden = q.includes === 'none' || !q.includes;
  };
  const price = (key) => h('input', { type: 'text', inputmode: 'decimal', placeholder: '0.00', value: q[key] ? q[key].toFixed(2) : '', oninput: (e) => {
    const n = e.target.value.trim() ? readMoney(e.target.value) : 0;
    e.target.toggleAttribute('data-wrong', n === null);
    if (n !== null) q[key] = n;
    touch();
  } });
  const bind = (key, props) => h('input', { type: 'text', value: q[key] || '', oninput: (e) => ((q[key] = e.target.value), touch()), ...props });
  const long = (key, props) => h('textarea', { rows: 3, value: q[key], maxlength: 2000, oninput: (e) => ((q[key] = e.target.value), touch()), ...props });
  const total = h('strong', {}, '');
  const goods = field('Price for materials, $', price('materials'));
  const doc = h('p', { class: 'row' });
  const drawFile = () => doc.replaceChildren(...(q.file ? [h('span', {}, q.fileName), h('button', { class: 'plain danger', type: 'button', onclick: () => ((q.file = q.fileName = ''), drawFile(), touch()) }, 'Remove file')] : []));
  const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const button = h('button', { class: 'main', type: 'button', onclick: save }, old ? 'Save changes' : 'Send quote');
  async function save() {
    if (form.querySelector('[data-wrong]')) return say('One of the prices is not a number.', true);
    button.disabled = true;
    try {
      await send({ action: 'quote', job: j.id, quote: q });
      unsaved = '';
      say(old ? 'Your quote is updated.' : 'Your quote is sent. Only we can see it.');
      show();
    } catch (error) {
      failed(error);
      button.disabled = false;
    }
  }
  const withdraw = async () => {
    if (!(await confirmBox('Withdraw your quote?', 'Withdraw', `You can send a new one until ${nice(j.deadline)}.`))) return;
    try {
      await send({ action: 'withdraw', job: j.id });
      unsaved = '';
      say('Your quote is withdrawn.');
      show();
    } catch (error) {
      failed(error);
    }
  };
  const form = h(
    'section',
    { class: 'form' },
    h('h2', {}, 'Your quote'),
    old && h('p', { class: 'small' }, `Sent ${stamp(old.updatedAt)}. You can change it until ${nice(j.deadline)}.`),
    j.changed && h('p', { class: 'warning' }, 'The details of this job changed after you sent your quote. Check it, then select Save changes.'),
    field('Price for labor, $', price('labor')),
    h('fieldset', {}, h('legend', {}, 'Are materials included?'), Object.entries(INCLUDES).map(([id, name]) => h('label', { class: 'tick' }, h('input', { type: 'radio', name: 'includes', checked: q.includes === id, onchange: () => ((q.includes = id), touch()) }), name))),
    goods,
    h('p', { class: 'owed' }, 'Total ', total),
    h('div', { class: 'two' }, field('Working days needed', bind('days', { type: 'number', min: 1, max: 2000, inputmode: 'numeric' })), field('First day you can start', bind('start', { type: 'date', min: today }))),
    h('div', { class: 'two' }, field('People on the job (optional)', bind('crew', { type: 'number', min: 1, max: 500, inputmode: 'numeric' })), field('Price is valid until (optional)', bind('validUntil', { type: 'date', min: today }))),
    field('What is included? (optional)', long('included', { placeholder: 'Preparation, two coats, cleaning up' })),
    field('What is not included? (optional)', long('excluded')),
    field('Warranty (optional)', bind('warranty', { maxlength: 300 })),
    field('Anything else? (optional)', long('note')),
    upload('Add your estimate as a file (optional)', (f) => ((q.file = f.id), (q.fileName = f.name), drawFile(), touch())),
    doc,
    h('p', { class: 'small' }, 'Only we see your quote. Other vendors never see it, and you cannot see theirs.'),
    h('div', { class: 'row' }, button, old && h('button', { class: 'plain danger', type: 'button', onclick: withdraw }, 'Withdraw quote')),
  );
  drawFile();
  touch();
  unsaved = '';
  return form;
}
function upload(label, done) {
  const input = h('input', { type: 'file', accept: '.pdf,.jpg,.jpeg,.png', onchange: async () => {
    const f = input.files[0];
    if (!f) return;
    if (f.size > 4e6) return (input.value = ''), say('This file is too big. Use one smaller than 4 MB.', true);
    input.disabled = true;
    try {
      done(await ask(`/api/vendor-file?name=${encodeURIComponent(f.name)}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: f }));
    } catch (error) {
      failed(error);
    }
    input.value = '';
    input.disabled = false;
  } });
  return field(label, input, 'PDF, JPG or PNG, up to 4 MB.');
}

/* ---------- the vendor's own details ---------- */
function details() {
  const v = { ...me, kinds: [...me.kinds], trades: [...me.trades] };
  const touch = () => (unsaved = location.hash);
  const bind = (key, props) => h('input', { type: 'text', value: v[key] || '', oninput: (e) => ((v[key] = e.target.value), touch()), ...props });
  const tick = (key, id, name) => h('label', { class: 'tick' }, h('input', { type: 'checkbox', checked: v[key].includes(id), onchange: (e) => ((v[key] = e.target.checked ? [...v[key], id] : v[key].filter((x) => x !== id)), touch()) }), name);
  const until = field('Insured until', bind('insuredUntil', { type: 'date' }));
  until.hidden = v.insured !== 'yes';
  const paper = h('p', {}, v.certificate ? `Insurance certificate: ${v.certificate.name}` : 'No insurance certificate added yet.');
  const save = async (e) => {
    e.target.disabled = true;
    try {
      me = (await account({ action: 'profile', ...v })).vendor;
      unsaved = '';
      say('Your details are saved.');
      show();
    } catch (error) {
      failed(error);
      e.target.disabled = false;
    }
  };
  const box = (name, label, auto) => field(label, h('input', { type: 'password', name, autocomplete: auto, maxlength: 200 }));
  const pass = h('form', { class: 'form narrow after', novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(pass));
    if (!d.old || !d.next) return say('Fill in every field.', true);
    if (d.next !== d.again) return say('The two new passwords are not the same.', true);
    try {
      await account({ action: 'password', old: d.old, password: d.next });
      pass.reset();
      say('Your password is changed.');
    } catch (error) {
      failed(error);
    }
  } }, h('h2', {}, 'Change your password'), box('old', 'Current password', 'current-password'), box('next', 'New password', 'new-password'), box('again', 'New password again', 'new-password'), h('div', { class: 'row' }, h('button', { type: 'submit' }, 'Change password')));
  return [
    h('div', { class: 'title' }, h('h1', {}, 'Your details'), h('p', {}, me.email)),
    h(
      'div',
      { class: 'form narrow' },
      field('Company name', bind('company', { maxlength: 120 })),
      h('div', { class: 'two' }, field('Contact person', bind('name', { maxlength: 80 })), field('Phone', bind('phone', { type: 'tel' }))),
      h('fieldset', {}, h('legend', {}, 'What are you?'), h('div', { class: 'ticks' }, Object.entries(KINDS).map(([id, name]) => tick('kinds', id, name)))),
      h('fieldset', {}, h('legend', {}, 'Your trades'), h('p', { class: 'small' }, 'You see jobs for the trades you choose.'), h('div', { class: 'ticks' }, [...new Set([...trades, ...me.trades])].map((t) => tick('trades', t, t)))),
      h('div', { class: 'two' }, field('Where you work', bind('area', { maxlength: 300 })), field('Years in business', bind('years', { type: 'number', min: 0, max: 100 }))),
      field('Contractor registration or license number', bind('registration', { maxlength: 60 })),
      field('Do you have liability insurance?', h('select', { onchange: (e) => ((v.insured = e.target.value), (until.hidden = v.insured !== 'yes'), touch()) }, h('option', { value: 'yes', selected: v.insured === 'yes' }, 'Yes'), h('option', { value: 'no', selected: v.insured !== 'yes' }, 'No'))),
      until,
      upload('Insurance certificate', (f) => ((v.certificate = f), (paper.textContent = `${f.name} is added. Select Save to keep it.`), touch())),
      paper,
      field('Website', bind('website', { maxlength: 200 })),
      field('About your work', h('textarea', { rows: 4, maxlength: 1500, value: v.about, oninput: (e) => ((v.about = e.target.value), touch()) })),
      h('div', { class: 'row' }, h('button', { class: 'main', type: 'button', onclick: save }, 'Save')),
    ),
    pass,
  ];
}

/* ---------- signing in ---------- */
const email = () => field('Email', h('input', { type: 'email', name: 'email', required: true, autocomplete: 'username' }));
const register = () => h('p', {}, 'Not registered yet? ', h('a', { href: '/vendors/' }, 'Become a vendor'), '.');
function enter(note) {
  screen(app, {
    title: 'Vendor sign-in',
    fields: [email(), password('Password', 'password')],
    action: 'Sign in',
    note,
    submit: async (data) => start((await account({ action: 'in', ...data })).vendor),
    below: [
      mailing
        ? link('I forgot my password', () =>
            screen(app, {
              title: 'Forgot your password?',
              intro: 'We email you a link to choose a new one.',
              fields: email(),
              action: 'Send link',
              submit: async (data) => {
                await account({ action: 'forgot', ...data });
                enter('If this address belongs to an approved vendor, the link is on its way.');
              },
              below: link('Back to sign in', () => enter()),
            }),
          )
        : h('p', { class: 'small' }, 'Forgot your password? Contact us for a new link.'),
      register(),
    ],
  });
}
async function welcome(key) {
  let person;
  try {
    person = await account({ action: 'look', link: key });
  } catch (error) {
    history.replaceState(null, '', location.pathname);
    return enter(error instanceof Problem ? error.message : 'This link could not be opened.');
  }
  screen(app, {
    title: `Welcome, ${person.name}`,
    intro: 'Choose a password for the vendor area.',
    fields: [field('Email', h('input', { type: 'email', name: 'email', value: person.email, readonly: true, autocomplete: 'username' })), password('Password', 'password', true), password('Password again', 'again')],
    action: 'Save and sign in',
    submit: async (data) => {
      const { vendor } = await account({ action: 'accept', link: key, password: data.password });
      history.replaceState(null, '', location.pathname);
      start(vendor);
    },
  });
}
function start(vendor) {
  me = vendor;
  show();
}
async function leave() {
  if (unsaved && !(await confirmBox('Sign out without saving?', 'Sign out', 'What you typed will be lost.'))) return;
  await account({ action: 'out' }).catch(() => {});
  me = null;
  unsaved = '';
  history.replaceState(null, '', location.pathname);
  enter();
}
async function begin() {
  const key = /^#welcome=([\w-]+)$/.exec(location.hash)?.[1];
  app.replaceChildren(h('main', { class: 'welcome' }, h('p', { role: 'status' }, 'Opening')));
  try {
    const answer = await api('', 'GET', undefined, '/api/vendor');
    trades = answer.trades;
    mailing = answer.email;
    if (key) return welcome(key);
    if (answer.vendor) return start(answer.vendor);
    enter();
  } catch (error) {
    app.replaceChildren(h('main', { class: 'welcome' }, h('p', { class: 'error', role: 'alert' }, error instanceof Problem ? error.message : 'The vendor area could not be opened.'), h('button', { type: 'button', onclick: begin }, 'Try again')));
  }
}
addEventListener('beforeunload', (e) => unsaved && e.preventDefault());
addEventListener('signed-out', () => {
  if (!me) return;
  me = null;
  unsaved = '';
  enter('You are signed out. Sign in again to go on.');
});
addEventListener('hashchange', async () => {
  if (/^#welcome=/.test(location.hash)) return begin();
  if (!me) return;
  if (unsaved) {
    const target = location.hash;
    if (target === unsaved) return;
    history.replaceState(null, '', unsaved);
    if (!(await confirmBox('Leave without saving?', 'Leave', 'What you typed will be lost.'))) return;
    unsaved = '';
    history.replaceState(null, '', target || '#');
  }
  show();
});
begin();
