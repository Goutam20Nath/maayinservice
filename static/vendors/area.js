// The vendor area: open jobs, sending a quote, and the vendor's own details.
import { confirmBox, field, h, money, readMoney, say } from '/admin/dom.js';
import { Problem, api, ask } from '/admin/ask.js';
import { link, password, screen } from '/admin/sign-in.js';
import { KINDS, clean, isGoods, kindOf } from './fields.js';
import { goTo, papers, questions } from './form.js';
import { INCLUDES, days, facts, nice, quoteFacts, stamp } from './shared.js';
import { site, words } from '/words.js';

const tx = words('vendors');

const app = document.querySelector('#app');
const account = (body) => api('', 'POST', body, '/api/vendor');
const send = (body) => api('', 'POST', body, '/api/vendor-jobs');
const STATE = { open: [tx('Open for quotes'), 'sent'], closed: [tx('Being reviewed'), ''], chosen: [tx('You were chosen'), 'low'], accepted: [tx('Your job'), 'paid'], done: [tx('Finished'), 'paid'], lost: [tx('Another vendor was chosen'), ''], cancelled: [tx('Cancelled'), ''] };
let me = null;
let lists = {};
let mailing = false;
let unsaved = '';
const failed = (error) => {
  if (!(error instanceof Problem)) console.error(error);
  if (me) say(error instanceof Problem ? error.message : tx('Something went wrong. Reload the page and try again.'), true);
};

/* ---------- pages ---------- */
async function show() {
  if (!me) return;
  const [page] = location.hash.slice(1).split('/');
  const nav = (href, label, on) => h('a', { href, 'aria-current': on && 'page' }, label);
  const main = h('main', { class: 'wrap' }, h('p', { role: 'status' }, tx('Opening')));
  app.replaceChildren(h('header', { class: 'top' }, h('a', { class: 'logo', href: '#' }, site.logo && h('img', { src: site.logo, alt: '' }), tx('Vendor area')), h('nav', { 'aria-label': tx('Vendor area') }, nav('#', tx('Jobs'), page !== 'details'), nav('#details', tx('Your details'), page === 'details')), h('p', {}, h('span', {}, me.company), h('button', { class: 'plain', type: 'button', onclick: leave }, tx('Sign out')))), main);
  scrollTo(0, 0);
  if (page === 'details') return main.replaceChildren(...details());
  try {
    const { jobs } = await api('', 'GET', undefined, '/api/vendor-jobs');
    if (!main.isConnected) return;
    const j = jobs.find((x) => x.id === page);
    main.replaceChildren(...(j ? job(j) : list(jobs, page)).filter(Boolean));
  } catch (error) {
    if (!me) return;
    main.replaceChildren(h('h1', {}, tx('Jobs')), h('p', { class: 'error' }, error instanceof Problem ? error.message : tx('The jobs could not be opened.')), h('div', { class: 'row' }, h('button', { type: 'button', onclick: show }, tx('Try again'))));
    if (!(error instanceof Problem)) console.error(error);
  }
}
function list(jobs, wanted) {
  jobs.sort((a, b) => b.openedAt.localeCompare(a.openedAt));
  const card = (j) => h('li', { class: 'form job-card' }, h('div', { class: 'title' }, h('h3', {}, h('a', { href: `#${j.id}` }, j.title)), h('span', { class: `status ${STATE[j.state][1]}` }, STATE[j.state][0])), h('p', { class: 'small' }, [j.trades.join(', '), j.area].filter(Boolean).join('. ')), h('p', {}, j.state === 'open' && tx('Quotes until {deadline}. ', { deadline: nice(j.deadline) }), j.quote ? h('strong', {}, tx('Your quote: {total}, {days}.', { total: money(j.quote.total), days: days(j.quote.days) })) : j.state === 'open' && h('strong', {}, tx('You have not sent a quote yet.'))), j.changed && h('p', { class: 'warning' }, tx('The details changed after you sent your quote.')));
  const group = (title, some, none) => (some.length || none) && h('section', { class: 'group' }, h('h2', {}, title), some.length ? h('ul', { class: 'job-cards' }, some.map(card)) : h('p', {}, none));
  const won = jobs.filter((j) => j.state === 'chosen' || j.state === 'accepted');
  return [
    h('div', { class: 'title' }, h('h1', {}, tx('Jobs'))),
    /^J-/.test(wanted) && h('p', { class: 'warning' }, tx('That job is not available any more.')),
    group(tx('You were chosen'), won),
    group(tx('Open for quotes'), jobs.filter((j) => j.state === 'open'), `${kindOf(me) === 'seller' ? tx('No requests for your products right now. We contact you about selling in our shops.') : tx('No open jobs for you right now.')}${mailing ? tx(' We email you when there is one.') : tx(' Look here again soon.')}`),
    group(tx('Waiting for our decision'), jobs.filter((j) => j.state === 'closed')),
    group(tx('Earlier'), jobs.filter((j) => ['done', 'lost', 'cancelled'].includes(j.state))),
  ];
}
function job(j) {
  const q = j.quote;
  const answer = async (action) => {
    const yes = action === 'accept';
    if (!(await confirmBox(yes ? tx('Accept {title}?', { title: j.title }) : tx('Decline this job?'), yes ? tx('Accept job') : tx('Decline job'), yes ? tx('For {total}, in {days}, as in your quote.', { total: money(q.total), days: days(q.days) }) : tx('We will choose another vendor.')))) return;
    try {
      await send({ action, job: j.id });
      say(yes ? tx('You accepted the job. We will contact you.') : tx('You declined the job.'));
      show();
    } catch (error) {
      failed(error);
      show();
    }
  };
  return [
    h('p', { class: 'back' }, h('a', { href: '#' }, tx('All jobs'))),
    h('div', { class: 'title' }, h('h1', {}, j.title), h('span', { class: `status ${STATE[j.state][1]}` }, STATE[j.state][0])),
    h('p', { class: 'owed' }, `${j.id}. ${j.trades.join(', ')}.`, j.state === 'open' && tx(' Send your quote by {deadline}.', { deadline: nice(j.deadline) })),
    j.state === 'chosen' && h('section', { class: 'form invited' }, h('h2', {}, tx('We would like you to do this job')), h('p', {}, tx('Your quote was {total} for {days}. Do you accept?', { total: money(q.total), days: days(q.days) })), h('div', { class: 'row' }, h('button', { class: 'main', type: 'button', onclick: () => answer('accept') }, tx('Accept job')), h('button', { type: 'button', onclick: () => answer('decline') }, tx('Decline')))),
    (j.address || j.handover) && h('section', { class: 'form invited' }, h('h2', {}, tx('For you only')), j.address && h('p', { class: 'long' }, h('strong', {}, tx('Address')), h('br'), j.address), j.handover && h('p', { class: 'long' }, j.handover)),
    h('div', { class: 'desk' }, h('section', { class: 'form' }, h('h2', {}, tx('Details')), facts(j)), j.state === 'open' ? quoteForm(j) : q ? h('section', { class: 'form' }, h('h2', {}, tx('Your quote')), h('p', { class: 'total' }, money(q.total)), quoteFacts(q)) : ''),
  ];
}

/* ---------- the quote ---------- */
function quoteForm(j) {
  const old = j.quote;
  const goodsOnly = isGoods(kindOf(me));
  const q = { labor: 0, materials: 0, includes: goodsOnly ? 'all' : j.materials === 'us' ? 'none' : j.pays === 'vendor' ? 'all' : '', days: '', start: '', crew: '', included: '', excluded: '', warranty: '', validUntil: '', note: '', file: '', fileName: '', ...old };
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
  const goods = field(goodsOnly ? tx('Price for the goods, $') : tx('Price for materials, $'), price('materials'));
  const doc = h('p', { class: 'row' });
  const drawFile = () => doc.replaceChildren(...(q.file ? [h('span', {}, q.fileName), h('button', { class: 'plain danger', type: 'button', onclick: () => ((q.file = q.fileName = ''), drawFile(), touch()) }, tx('Remove file'))] : []));
  const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const button = h('button', { class: 'main', type: 'button', onclick: save }, old ? tx('Save changes') : tx('Send quote'));
  async function save() {
    if (form.querySelector('[data-wrong]')) return say(tx('One of the prices is not a number.'), true);
    button.disabled = true;
    try {
      await send({ action: 'quote', job: j.id, quote: q });
      unsaved = '';
      say(old ? tx('Your quote is updated.') : tx('Your quote is sent. Only we can see it.'));
      show();
    } catch (error) {
      failed(error);
      button.disabled = false;
    }
  }
  const withdraw = async () => {
    if (!(await confirmBox(tx('Withdraw your quote?'), tx('Withdraw'), tx('You can send a new one until {deadline}.', { deadline: nice(j.deadline) })))) return;
    try {
      await send({ action: 'withdraw', job: j.id });
      unsaved = '';
      say(tx('Your quote is withdrawn.'));
      show();
    } catch (error) {
      failed(error);
    }
  };
  const form = h(
    'section',
    { class: 'form' },
    h('h2', {}, tx('Your quote')),
    old && h('p', { class: 'small' }, tx('Sent {date}. You can change it until {deadline}.', { date: stamp(old.updatedAt), deadline: nice(j.deadline) })),
    j.changed && h('p', { class: 'warning' }, tx('The details of this job changed after you sent your quote. Check it, then select Save changes.')),
    goodsOnly
      ? [goods, field(tx('Delivery cost, $'), price('labor'), tx('Leave empty if delivery is free.'))]
      : [field(tx('Price for labor, $'), price('labor')), h('fieldset', {}, h('legend', {}, tx('Are materials included?')), Object.entries(INCLUDES).map(([id, name]) => h('label', { class: 'tick' }, h('input', { type: 'radio', name: 'includes', checked: q.includes === id, onchange: () => ((q.includes = id), touch()) }), name))), goods],
    h('p', { class: 'owed' }, tx('Total '), total),
    goodsOnly
      ? h('div', { class: 'two' }, field(tx('Days until delivery'), bind('days', { type: 'number', min: 1, max: 2000, inputmode: 'numeric' })), field(tx('Price is valid until (optional)'), bind('validUntil', { type: 'date', min: today })))
      : [h('div', { class: 'two' }, field(tx('Working days needed'), bind('days', { type: 'number', min: 1, max: 2000, inputmode: 'numeric' })), field(tx('First day you can start'), bind('start', { type: 'date', min: today }))), h('div', { class: 'two' }, field(tx('People on the job (optional)'), bind('crew', { type: 'number', min: 1, max: 500, inputmode: 'numeric' })), field(tx('Price is valid until (optional)'), bind('validUntil', { type: 'date', min: today })))],
    field(tx('What is included? (optional)'), long('included', { placeholder: goodsOnly ? tx('Sizes, quantities, brand') : tx('Preparation, two coats, cleaning up') })),
    field(tx('What is not included? (optional)'), long('excluded')),
    field(tx('Warranty (optional)'), bind('warranty', { maxlength: 300 })),
    field(tx('Anything else? (optional)'), long('note')),
    upload(tx('Add your estimate as a file (optional)'), (f) => ((q.file = f.id), (q.fileName = f.name), drawFile(), touch())),
    doc,
    h('p', { class: 'small' }, tx('Only we see your quote. Other vendors never see it, and you cannot see theirs.')),
    h('div', { class: 'row' }, button, old && h('button', { class: 'plain danger', type: 'button', onclick: withdraw }, tx('Withdraw quote'))),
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
    if (f.size > 4e6) return (input.value = ''), say(tx('This file is too big. Use one smaller than 4 MB.'), true);
    input.disabled = true;
    try {
      done(await ask(`/api/vendor-file?name=${encodeURIComponent(f.name)}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: f }));
    } catch (error) {
      failed(error);
    }
    input.value = '';
    input.disabled = false;
  } });
  return field(label, input, tx('PDF, JPG or PNG, up to 4 MB.'));
}

/* ---------- the vendor's own details ---------- */
function details() {
  const v = structuredClone(me);
  const touch = () => (unsaved = location.hash);
  const docs = papers(v, {
    add: async (type, file, input) => {
      if (file.size > 4e6) return (input.value = ''), say(tx('This file is too big. Use one smaller than 4 MB.'), true);
      input.disabled = true;
      try {
        v.docs.push({ type, ...(await ask(`/api/vendor-file?name=${encodeURIComponent(file.name)}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: file })) });
        touch();
        say(tx('{name} is added. Select Save to keep it.', { name: file.name }));
      } catch (error) {
        failed(error);
      }
      docs.draw();
    },
    drop: (d) => {
      v.docs.splice(v.docs.indexOf(d), 1);
      docs.draw();
      touch();
    },
  });
  const save = async (e) => {
    const { problem, key } = clean(v, lists, me);
    if (problem) return goTo(form, key), say(problem, true);
    e.target.disabled = true;
    try {
      me = (await account({ action: 'profile', ...v })).vendor;
      unsaved = '';
      say(tx('Your details are saved.'));
      show();
    } catch (error) {
      failed(error);
      e.target.disabled = false;
    }
  };
  const form = h('div', { class: 'form narrow' }, questions(v, { lists, touch: () => (touch(), docs.draw()) }), h('section', { class: 'part' }, h('h2', {}, tx('Documents')), h('p', { class: 'small' }, tx('PDF, JPG or PNG, up to 4 MB each. Please leave out Social Security, tax and bank numbers.')), docs.place), h('div', { class: 'row' }, h('button', { class: 'main', type: 'button', onclick: save }, tx('Save'))));
  const box = (name, label, auto) => field(label, h('input', { type: 'password', name, autocomplete: auto, maxlength: 200 }));
  const pass = h('form', { class: 'form narrow after', novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(pass));
    if (!d.old || !d.next) return say(tx('Fill in every field.'), true);
    if (d.next !== d.again) return say(tx('The two new passwords are not the same.'), true);
    try {
      await account({ action: 'password', old: d.old, password: d.next });
      pass.reset();
      say(tx('Your password is changed.'));
    } catch (error) {
      failed(error);
    }
  } }, h('h2', {}, tx('Change your password')), box('old', tx('Current password'), 'current-password'), box('next', tx('New password'), 'new-password'), box('again', tx('New password again'), 'new-password'), h('div', { class: 'row' }, h('button', { type: 'submit' }, tx('Change password'))));
  return [
    h('div', { class: 'title' }, h('h1', {}, tx('Your details')), h('p', {}, me.email)),
    h('p', { class: 'owed' }, tx('Registered as {name}. Contact us to change this.', { name: KINDS[kindOf(me)].name.toLowerCase() })),
    form,
    pass,
  ];
}

/* ---------- signing in ---------- */
const email = () => field(tx('Email'), h('input', { type: 'email', name: 'email', required: true, autocomplete: 'username' }));
const register = () => h('p', {}, tx('Not registered yet? '), h('a', { href: '/vendors/' }, tx('Become a vendor')), '.');
function enter(note) {
  screen(app, {
    title: tx('Vendor sign-in'),
    fields: [email(), password(tx('Password'), 'password')],
    action: tx('Sign in'),
    note,
    submit: async (data) => start((await account({ action: 'in', ...data })).vendor),
    below: [
      mailing
        ? link(tx('I forgot my password'), () =>
            screen(app, {
              title: tx('Forgot your password?'),
              intro: tx('We email you a link to choose a new one.'),
              fields: email(),
              action: tx('Send link'),
              submit: async (data) => {
                await account({ action: 'forgot', ...data });
                enter(tx('If this address belongs to an approved vendor, the link is on its way.'));
              },
              below: link(tx('Back to sign in'), () => enter()),
            }),
          )
        : h('p', { class: 'small' }, tx('Forgot your password? Contact us for a new link.')),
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
    return enter(error instanceof Problem ? error.message : tx('This link could not be opened.'));
  }
  screen(app, {
    title: tx('Welcome, {name}', { name: person.name }),
    intro: tx('Choose a password for the vendor area.'),
    fields: [field(tx('Email'), h('input', { type: 'email', name: 'email', value: person.email, readonly: true, autocomplete: 'username' })), password(tx('Password'), 'password', true), password(tx('Password again'), 'again')],
    action: tx('Save and sign in'),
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
  if (unsaved && !(await confirmBox(tx('Sign out without saving?'), tx('Sign out'), tx('What you typed will be lost.')))) return;
  await account({ action: 'out' }).catch(() => {});
  me = null;
  unsaved = '';
  history.replaceState(null, '', location.pathname);
  enter();
}
async function begin() {
  const key = /^#welcome=([\w-]+)$/.exec(location.hash)?.[1];
  app.replaceChildren(h('main', { class: 'welcome' }, h('p', { role: 'status' }, tx('Opening'))));
  try {
    const answer = await api('', 'GET', undefined, '/api/vendor');
    lists = answer.lists;
    mailing = answer.email;
    if (key) return welcome(key);
    if (answer.vendor) return start(answer.vendor);
    enter();
  } catch (error) {
    app.replaceChildren(h('main', { class: 'welcome' }, h('p', { class: 'error', role: 'alert' }, error instanceof Problem ? error.message : tx('The vendor area could not be opened.')), h('button', { type: 'button', onclick: begin }, tx('Try again'))));
  }
}
addEventListener('beforeunload', (e) => unsaved && e.preventDefault());
addEventListener('signed-out', () => {
  if (!me) return;
  me = null;
  unsaved = '';
  enter(tx('You are signed out. Sign in again to go on.'));
});
addEventListener('hashchange', async () => {
  if (/^#welcome=/.test(location.hash)) return begin();
  if (!me) return;
  if (unsaved) {
    const target = location.hash;
    if (target === unsaved) return;
    history.replaceState(null, '', unsaved);
    if (!(await confirmBox(tx('Leave without saving?'), tx('Leave'), tx('What you typed will be lost.')))) return;
    unsaved = '';
    history.replaceState(null, '', target || '#');
  }
  show();
});
begin();
