// A customer's own progress page. The part of the address after # is their key; browsers do not pass it on.
import { STAGES, WHERE, isOpen, stageOf, when } from '/stages.js';
import { words } from '/words.js';

const tx = words('progress');

const place = document.querySelector('[data-ticket]');
const { phone, email } = document.querySelector('.track').dataset;
const key = location.hash.slice(1);
const el = (tag, props, ...children) => {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) k.startsWith('on') ? node.addEventListener(k.slice(2), v) : v !== undefined && v !== false && node.setAttribute(k, v === true ? '' : v);
  node.append(...children.flat(2).filter((c) => c !== undefined && c !== null && c !== false && c !== ''));
  return node;
};
const contact = () => el('p', {}, tx('Questions? '), phone && [tx('Call '), el('a', { href: `tel:${phone.replace(/[^\d+]/g, '')}` }, phone)], phone && email && tx(' or '), email && [phone ? tx('write to ') : tx('Write to '), el('a', { href: `mailto:${email}` }, email)], '.');

async function ask(body = {}) {
  const response = await fetch('/api/track', { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key, ...body }) });
  const answer = await response.json().catch(() => ({}));
  return { ...answer, status: response.status };
}
const say = (...text) => place.replaceChildren(el('p', {}, ...text), contact());

function show({ ticket: t, brand }, note = '') {
  const stage = stageOf(t.business, t.stage);
  const all = STAGES[t.business] ?? [];
  const at = all.findIndex((s) => s.id === t.stage);
  const a = t.appointment;
  document.title = `${t.id} | ${brand}`;
  document.querySelector('.track h1').textContent = tx('Your request {id}', { id: t.id });
  const error = el('p', { class: 'error', role: 'alert' }, note);
  const answer = async (button, body) => {
    button.disabled = true;
    error.textContent = '';
    try {
      const result = await ask({ ...body, date: a.date, time: a.time });
      if (result.ticket) return show(result, result.message);
      error.textContent = result.message || tx('Your answer was not saved. Try again.');
    } catch {
      error.textContent = tx('Your answer was not saved. Check your connection and try again.');
    }
    button.disabled = false;
  };
  const another = () => {
    const text = el('textarea', { id: 'ask', rows: 3, maxlength: 300, required: true });
    const form = el('form', { onsubmit: (e) => (e.preventDefault(), answer(form.querySelector('button'), { action: 'change', text: text.value })) }, el('label', { for: 'ask' }, tx('Which days or times suit you?')), text, el('button', { class: 'button', type: 'submit' }, tx('Send')));
    return form;
  };
  const appointment = () => {
    const box = el('section', { class: 'track-card' }, el('h2', {}, a.state === 'proposed' ? tx('Does this time suit you?') : a.state === 'confirmed' ? tx('Your appointment') : tx('You asked for another time')), a.state === 'change' ? el('p', {}, tx('We will contact you with a new time. You wrote: '), a.ask) : [el('p', { class: 'when' }, when(a)), el('p', {}, WHERE[a.where], a.note && [el('br'), a.note])]);
    if (a.state === 'change') return box;
    const row = el('div', { class: 'row' }, a.state === 'proposed' && el('button', { class: 'button', type: 'button', onclick: (e) => answer(e.target, { action: 'confirm' }) }, tx('Confirm appointment')), el('button', { class: 'button quiet', type: 'button', onclick: () => { row.lastChild.remove(); box.insertBefore(another(), error); box.querySelector('textarea').focus(); } }, tx('Ask for another time')));
    if (a.state === 'confirmed') box.append(el('p', {}, tx('This appointment is confirmed.')));
    box.append(row, error);
    return box;
  };
  const line = (h) => el('li', {}, el('time', { datetime: h.at }, new Date(h.at).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })), el('p', {}, h.stage ? tx('Stage: {stage}', { stage: stageOf(t.business, h.stage)?.name }) : h.text));
  place.replaceChildren(
    ...[
      el('p', { class: 'track-now' }, el('strong', {}, stage.name), stage.text),
      at >= 0 && el('ol', { class: 'stages' }, all.map((s, n) => el('li', { class: n < at || t.stage === 'done' ? 'past' : n === at ? 'now' : undefined, 'aria-current': n === at ? 'step' : undefined }, s.name))),
      a && isOpen(t) && appointment(),
      note && !(a && isOpen(t)) && error,
      el('h2', {}, tx('What has happened')),
      el('ul', { class: 'track-log' }, [...t.history].reverse().map(line)),
      (t.services || t.message) && [el('h2', {}, tx('What you asked for')), el('p', {}, t.services), t.message && el('p', { style: 'white-space:pre-line;overflow-wrap:anywhere' }, t.message)],
      contact(),
    ].flat().filter(Boolean),
  );
}

async function open() {
  if (!key) return say(tx('Open the link in the email we sent you to see your request.'));
  // A new request takes a few seconds to appear.
  for (let tries = 0; ; tries++) {
    let result;
    try {
      result = await ask();
    } catch {
      return say(tx('Your request could not be opened. Check your connection and reload the page.'));
    }
    if (result.ticket) return show(result);
    if (result.status === 429) return say(tx('Too many tries. Wait a minute, then reload the page.'));
    if (result.status !== 404) return say(tx('Your request could not be opened. Try again in a minute.'));
    if (tries === 5) return say(tx('We could not find this request yet. If you sent it a moment ago, reload the page in a minute. Otherwise check that you opened the whole link.'));
    place.replaceChildren(el('p', {}, tx('Looking for your request')));
    await new Promise((done) => setTimeout(done, 3000));
  }
}
addEventListener('hashchange', () => location.reload());
open();
