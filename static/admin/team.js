// The owner adds people here and chooses what each of them may do.
import { h, field, say, confirmBox } from './dom.js';
import { failed, show } from './admin.js';
import { api, page } from './api.js';
import { AREAS, TASKS, me } from './areas.js';
import { newPassword } from './sign-in.js';

const call = (query, method, body) => api(query, method, body, '/api/team');
const nice = (at) => (at ? new Date(at).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Never');
const summary = (p) => (p.owner ? 'Everything' : [p.tasks.map((t) => TASKS[t].name).join('; '), h('br'), h('small', {}, p.areas.map((a) => AREAS[a].name).join(', '))]);
let fresh = null; // a link that was just made, shown once

export function team(context) {
  if (context.id === 'new') return h('main', { class: 'wrap' }, editor(context, { name: '', email: '', owner: false, areas: [], tasks: [] }));
  return page('Team', 'Opening the team', async () => {
    const { people, email } = await call();
    if (!context.id) return list(people);
    const one = people.find((p) => p.id === context.id);
    return one ? editor(context, one, email) : [h('h1', {}, 'Person not found'), h('p', {}, h('a', { href: '#team' }, 'Team'))];
  });
}
function list(people) {
  people.sort((a, b) => b.owner - a.owner || a.name.localeCompare(b.name));
  return [
    h('div', { class: 'title' }, h('h1', {}, 'Team'), h('a', { class: 'button main', href: '#team/new' }, 'Add a person')),
    h('div', { class: 'scroll' }, h('table', { class: 'list' }, h('thead', {}, h('tr', {}, ['Name', 'Can do', 'Status', 'Last signed in'].map((x) => h('th', { scope: 'col' }, x)))), h('tbody', {}, people.map((p) => h('tr', {}, h('th', { scope: 'row' }, h('a', { href: `#team/${p.id}` }, p.name), p.id === me.user.id && ' (you)', h('br'), h('small', {}, p.email)), h('td', {}, summary(p)), h('td', {}, h('span', { class: `status ${p.ready ? 'paid' : 'low'}` }, p.ready ? 'Active' : 'Invited')), h('td', {}, nice(p.lastSeen))))))),
  ];
}
function editor({ state }, p) {
  const isNew = !p.id;
  const self = p.id === me.user.id;
  const v = { name: p.name, email: p.email, owner: p.owner, areas: [...p.areas], tasks: [...p.tasks] };
  const touch = () => (state.unsaved = location.hash);
  const toggle = (key, id, label, hint) => h('label', { class: 'tick' }, h('input', { type: 'checkbox', checked: v[key].includes(id), onchange: (e) => ((v[key] = e.target.checked ? [...v[key], id] : v[key].filter((x) => x !== id)), touch(), explain()) }), h('span', {}, label, hint && h('small', {}, hint)));
  const gap = h('p', { class: 'small', role: 'status' });
  const explain = () => {
    const kinds = v.areas.map((a) => AREAS[a].kind);
    const idle = v.tasks.filter((t) => TASKS[t].kind && kinds.length && !kinds.includes(TASKS[t].kind)).map((t) => TASKS[t].name);
    gap.textContent = idle.length ? `${idle.join(' and ')}: choose a ${TASKS[v.tasks.find((t) => TASKS[t].name === idle[0])].kind === 'shop' ? 'shop' : 'service business'} too, or this does nothing.` : '';
  };
  const choices = h(
    'div',
    { class: 'choices', hidden: v.owner },
    h('fieldset', {}, h('legend', {}, 'Which tasks?'), Object.entries(TASKS).map(([id, t]) => toggle('tasks', id, t.name, t.hint))),
    h('fieldset', {}, h('legend', {}, 'For which businesses?'), Object.entries(AREAS).map(([id, a]) => toggle('areas', id, a.name))),
    gap,
  );
  explain();
  const level = (owner, name, hint) => h('label', { class: 'tick' }, h('input', { type: 'radio', name: 'level', checked: v.owner === owner, disabled: self && !owner, onchange: () => ((v.owner = owner), (choices.hidden = owner), touch()) }), h('span', {}, name, h('small', {}, hint)));
  const save = async (e) => {
    e.target.disabled = true;
    try {
      const answer = await call(isNew ? '' : `?id=${p.id}`, isNew ? 'POST' : 'PUT', v);
      state.unsaved = false;
      if (isNew) {
        fresh = { id: answer.person.id, link: answer.link, mail: answer.mail };
        location.hash = `#team/${answer.person.id}`;
      } else {
        say(`Saved. The change works at once for ${answer.person.name}.`);
        if (self) me.user = answer.person;
        show();
      }
    } catch (error) {
      failed(error);
      e.target.disabled = false;
    }
  };
  const relink = async (e) => {
    e.target.disabled = true;
    try {
      const { link, mail } = await call(`?id=${p.id}`, 'POST', {});
      fresh = { id: p.id, link, mail };
      show();
    } catch (error) {
      failed(error);
      e.target.disabled = false;
    }
  };
  const remove = async () => {
    if (!(await confirmBox(`Remove ${p.name}?`, 'Remove', 'They are signed out at once and can no longer sign in. What they did stays.'))) return;
    try {
      await call(`?id=${p.id}`, 'DELETE');
      state.unsaved = false;
      say(`${p.name} is removed.`);
      location.hash = '#team';
    } catch (error) {
      failed(error);
    }
  };
  const made = fresh?.id === p.id && fresh;
  fresh = null;
  const bind = (key, props) => h('input', { type: 'text', value: v[key], autocomplete: 'off', oninput: (e) => ((v[key] = e.target.value), touch()), ...props });
  return [
    h('p', { class: 'back' }, h('a', { href: '#team' }, 'Team')),
    h('div', { class: 'title' }, h('h1', {}, isNew ? 'Add a person' : p.name)),
    made && invited(p, made),
    h(
      'div',
      { class: 'form narrow' },
      field('Name', bind('name', { maxlength: 80 })),
      field('Email', bind('email', { type: 'email', readonly: !isNew }), isNew ? 'They sign in with this address.' : 'To use another address, remove this person and add them again.'),
      h('fieldset', {}, h('legend', {}, 'Access'), level(false, 'Only what you choose', 'They see and do only the tasks and businesses you tick.'), level(true, 'Full access', 'Everything, including company settings and this team page.')),
      choices,
      h('div', { class: 'row' }, h('button', { class: 'main', type: 'button', onclick: save }, isNew ? 'Add and make sign-in link' : 'Save')),
    ),
    !isNew && !self && h('div', { class: 'form narrow after' }, h('h2', {}, 'Sign-in'), h('p', { class: 'small' }, p.ready ? 'If they forgot their password, make a new link and send it to them.' : 'They have not chosen a password yet.'), h('div', { class: 'row' }, h('button', { type: 'button', onclick: relink }, 'Make a new sign-in link'), h('button', { class: 'plain danger', type: 'button', onclick: remove }, 'Remove from the team'))),
    self && h('p', { class: 'after' }, h('a', { href: '#account' }, 'Change your password')),
  ].filter(Boolean);
}
function invited(p, { link, mail }) {
  const url = `${location.origin}/admin/#welcome=${link}`;
  const box = h('input', { type: 'text', readonly: true, value: url, 'aria-label': 'Sign-in link', onfocus: (e) => e.target.select() });
  return h(
    'div',
    { class: 'form narrow invited' },
    h('h2', {}, mail === 'sent' ? `We emailed ${p.name} a sign-in link` : `Send this link to ${p.name}`),
    h('p', {}, `${mail === 'sent' ? 'You can also send it yourself.' : mail === 'failed' ? 'The email could not be sent.' : 'Emails are not switched on yet, so send it yourself.'} They use it to choose a password. It works once and for 7 days, and is only shown now. Send it to nobody else.`),
    box,
    h('div', { class: 'row' }, h('button', { type: 'button', onclick: () => navigator.clipboard.writeText(url).then(() => say('Link copied.'), () => (box.focus(), say('Copy the marked link.'))) }, 'Copy link')),
  );
}

/* ---------- your own account ---------- */
export function account() {
  const box = (name, label, auto) => field(label, h('input', { type: 'password', name, autocomplete: auto, maxlength: 200 }));
  const form = h('form', { class: 'form narrow', novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(form));
    if (!d.old || !d.next) return say('Fill in every field.', true);
    if (d.next !== d.again) return say('The two new passwords are not the same.', true);
    try {
      await newPassword(d.old, d.next);
      form.reset();
      say('Your password is changed. Every other device is signed out.');
    } catch (error) {
      failed(error);
    }
  } }, h('h2', {}, 'Change your password'), box('old', 'Current password', 'current-password'), box('next', 'New password', 'new-password'), box('again', 'New password again', 'new-password'), h('div', { class: 'row' }, h('button', { class: 'main', type: 'submit' }, 'Change password')));
  return h('main', { class: 'wrap' }, h('div', { class: 'title' }, h('h1', {}, me.user.name), h('p', {}, me.user.email)), form);
}
