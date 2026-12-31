// The registration page. First how someone wants to work with us, then only the questions for that.
import { h } from '/admin/dom.js';
import { AGREE, KINDS, clean } from './fields.js';
import { goTo, papers, questions } from './form.js';
import { words } from '/words.js';

const tx = words('vendors');

const place = document.querySelector('[data-register]');
const sent = document.querySelector('[data-sent]');
const lists = JSON.parse(document.querySelector('#vendor-lists').textContent);
const v = { kinds: [], email: '', docs: [], agree: false, fax: '' };
const body = h('div', { class: 'enquiry-form' });
const error = h('p', { class: 'error', role: 'alert', hidden: true });
const say = (words, key) => {
  error.textContent = words;
  error.hidden = false;
  if (key) goTo(form, key);
};
const pick = h('fieldset', { class: 'kinds', 'data-key': 'kinds' }, h('legend', {}, tx('How do you want to work with us?')), Object.entries(KINDS).map(([id, k]) => h('label', {}, h('input', { type: 'radio', name: 'kind', value: id, onchange: () => ((v.kinds = [id]), (v.trades = []), draw()) }), h('span', {}, h('strong', {}, k.name), k.text))));
const form = h('form', { novalidate: true, oninput: () => (error.hidden = true), onsubmit: (e) => (e.preventDefault(), send()) }, pick, body);
place.replaceChildren(form);

function draw() {
  let docs;
  const big = h('p', { class: 'error', role: 'alert' });
  docs = papers(v, {
    chips: true,
    add: (type, file, input) => {
      big.textContent = '';
      if (file.size > 4e6) big.textContent = tx('{name} is too big. Use a file smaller than 4 MB.', { name: file.name });
      else if (v.docs.length >= 10) big.textContent = tx('You can add up to 10 files.');
      else v.docs.push({ type, name: file.name, file });
      input.value = '';
      docs.draw();
    },
    drop: (d) => {
      v.docs.splice(v.docs.indexOf(d), 1);
      docs.draw();
    },
  });
  const parts = questions(v, { lists, chips: true, touch: () => docs.draw() });
  // The email address is only asked here. Afterwards it is how they sign in.
  parts[0].querySelector('[data-key="phone"]').after(h('div', { class: 'field', 'data-key': 'email' }, h('label', { for: 'v-email' }, tx('Email')), h('input', { id: 'v-email', type: 'email', autocomplete: 'email', maxlength: 254, value: v.email, oninput: (e) => (v.email = e.target.value) })));
  body.replaceChildren(
    ...parts,
    h('section', { class: 'part' }, h('h2', {}, tx('Documents')), h('p', { class: 'count' }, tx('PDF, JPG or PNG, up to 4 MB each. We approve you sooner with your certificates. Please leave out Social Security, tax and bank numbers.')), docs.place, big),
    h('p', { hidden: true }, h('label', {}, tx('Leave this empty'), h('input', { tabindex: -1, autocomplete: 'off', oninput: (e) => (v.fax = e.target.value) }))),
    h('label', { class: 'agree', 'data-key': 'agree' }, h('input', { type: 'checkbox', checked: v.agree, onchange: (e) => (v.agree = e.target.checked) }), h('span', {}, AGREE)),
    error,
    h('button', { class: 'button', type: 'submit' }, tx('Register')),
  );
}
async function post(path, options) {
  const response = await fetch(path, { method: 'POST', ...options });
  const answer = await response.json().catch(() => null);
  if (!response.ok || !answer) throw Object.assign(new Error(response.status === 429 ? tx('That was too many tries. Wait a minute and try again.') : (answer?.message ?? tx('Your registration was not sent. Try again in a minute.'))), { known: true, key: answer?.key });
  return answer;
}
async function send() {
  const { problem, key } = clean(v, lists);
  if (problem && ['kinds', 'company', 'business', 'name', 'phone'].includes(key)) return say(problem, key);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim())) return say(tx('Add your full email address.'), 'email');
  if (problem) return say(problem, key);
  if (!v.agree) return say(tx('Tick the box to confirm that your answers are true.'), 'agree');
  const button = form.querySelector('[type="submit"]');
  button.disabled = true;
  try {
    const { docs, ...answers } = v;
    const { upload } = await post('/api/vendor', { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'register', ...answers }) });
    const lost = [];
    for (const [i, d] of docs.entries()) {
      button.textContent = tx('Sending document {n} of {all}', { n: i + 1, all: docs.length });
      await post(`/api/vendor-file?for=registration&key=${upload}&type=${d.type}&name=${encodeURIComponent(d.name)}`, { headers: { 'Content-Type': 'application/octet-stream' }, body: d.file }).catch(() => lost.push(d.name));
    }
    if (lost.length) sent.append(h('p', {}, tx('We could not save: {files}. You can add this after you are approved.', { files: lost.join(', ') })));
    place.hidden = true;
    sent.hidden = false;
    sent.focus();
    sent.scrollIntoView({ block: 'center' });
  } catch (e) {
    say(e.known ? e.message : tx('Your registration was not sent. Check your connection and try again.'), e.key);
    button.disabled = false;
    button.textContent = tx('Register');
  }
}
